import React, { useEffect, useState, useMemo } from "react";
import "./App.css";

const API_ROOT = "https://jsonplaceholder.typicode.com";

function useFetchUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetch(`${API_ROOT}/users`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (!mounted) return;
        // Add a department field (company.name fallback) to each user for demo filters
        const enhanced = data.map((u) => ({ ...u, department: u.company?.name || "General" }));
        setUsers(enhanced);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    return () => (mounted = false);
  }, []);

  return { users, setUsers, loading, error };
}

function App() {
  const { users, setUsers, loading, error } = useFetchUsers();

  // UI state
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState({ field: "id", dir: "asc" });
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState({ firstName: "", lastName: "", email: "", department: "" });

  const [editingUser, setEditingUser] = useState(null); // object or null
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState("");

  // local transient error message for API ops
  const [opError, setOpError] = useState("");

  // Derived users after search/filter/sort
  const processed = useMemo(() => {
    let list = [...users];

    // search across first name, last name, email
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((u) =>
        `${(u.name || "").toLowerCase()}`.includes(q) || (u.email || "").toLowerCase().includes(q)
      );
    }

    // Apply explicit filters
    if (filters.firstName) list = list.filter((u) => (u.name || "").split(" ")[0]?.toLowerCase().includes(filters.firstName.toLowerCase()));
    if (filters.lastName) list = list.filter((u) => (u.name || "").split(" ")[1]?.toLowerCase().includes(filters.lastName.toLowerCase()));
    if (filters.email) list = list.filter((u) => (u.email || "").toLowerCase().includes(filters.email.toLowerCase()));
    if (filters.department) list = list.filter((u) => (u.department || "").toLowerCase().includes(filters.department.toLowerCase()));

    // sort
    list.sort((a, b) => {
      const f = sortBy.field;
      const av = (a[f] ?? "").toString().toLowerCase();
      const bv = (b[f] ?? "").toString().toLowerCase();
      if (av < bv) return sortBy.dir === "asc" ? -1 : 1;
      if (av > bv) return sortBy.dir === "asc" ? 1 : -1;
      return 0;
    });

    return list;
  }, [users, query, filters, sortBy]);

  const total = processed.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page,totalPages]);

  const pageSlice = processed.slice((page - 1) * pageSize, page * pageSize);

  // CRUD API helpers
  async function addUserApi(payload) {
    const res = await fetch(`${API_ROOT}/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Add failed ${res.status}`);
    return res.json();
  }

  async function updateUserApi(id, payload) {
    const res = await fetch(`${API_ROOT}/users/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Update failed ${res.status}`);
    return res.json();
  }

  async function deleteUserApi(id) {
    const res = await fetch(`${API_ROOT}/users/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error(`Delete failed ${res.status}`);
    return res;
  }

  // UI actions
  const handleOpenAdd = () => {
    setEditingUser({ name: "", email: "", department: "" });
    setFormError("");
    setFormOpen(true);
  };

  const handleOpenEdit = (user) => {
    // create editable copy
    setEditingUser({ ...user });
    setFormError("");
    setFormOpen(true);
  };

  const handleDelete = async (user) => {
    if (!window.confirm(`Delete user ${user.name}?`)) return;
    setOpError("");
    try {
      await deleteUserApi(user.id);
      // remove locally
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
    } catch (e) {
      setOpError(e.message || "Delete failed");
    }
  };

  const handleSubmitForm = async (data) => {
    setFormError("");
    // client-side validation
    if (!data.name || !data.email) {
      setFormError("Name and email are required");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) {
      setFormError("Invalid email format");
      return;
    }

    try {
      if (!data.id) {
        // add
        const remote = await addUserApi({ name: data.name, email: data.email });
        // remote returns fake id; to avoid duplicate id with existing ones, generate a large id
        const newId = Math.max(0, ...users.map((u) => u.id)) + 1;
        const newUser = { ...remote, id: newId, department: data.department || "General" };
        setUsers((prev) => [newUser, ...prev]);
      } else {
        // update
        await updateUserApi(data.id, data);
        setUsers((prev) => prev.map((u) => (u.id === data.id ? { ...u, ...data } : u)));
      }
      setFormOpen(false);
      setEditingUser(null);
    } catch (e) {
      setFormError(e.message || "Operation failed");
    }
  };

  return (
    <div className="app-root">
      
      <header className="topbar">
        <h1>User Management</h1>
        <div className="actions">
          <button className="btn" onClick={handleOpenAdd}>Add User</button>
          <button className="btn muted" onClick={() => setFilterOpen((s) => !s)}>{filterOpen ? "Close Filters" : "Filters"}</button>
        </div>
      </header>

      <main>
        <section className="controls">
          <input className="search" placeholder="Search name or email" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />

          <div className="control-right">
            <label>
              Page size:
              <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>

            <label>
              Sort:
              <select value={sortBy.field} onChange={(e) => setSortBy((s) => ({ ...s, field: e.target.value }))}>
                <option value="id">ID</option>
                <option value="name">Name</option>
                <option value="email">Email</option>
                <option value="department">Department</option>
              </select>
            </label>
            <button className="btn small" onClick={() => setSortBy((s) => ({ ...s, dir: s.dir === "asc" ? "desc" : "asc" }))}>{sortBy.dir === "asc" ? "↑" : "↓"}</button>
          </div>
        </section>

        {filterOpen && (
          <div className="filter-panel">
            <label>First name <input value={filters.firstName} onChange={(e) => setFilters((f) => ({ ...f, firstName: e.target.value }))} /></label>
            <label>Last name <input value={filters.lastName} onChange={(e) => setFilters((f) => ({ ...f, lastName: e.target.value }))} /></label>
            <label>Email <input value={filters.email} onChange={(e) => setFilters((f) => ({ ...f, email: e.target.value }))} /></label>
            <label>Department <input value={filters.department} onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))} /></label>
            <div style={{ marginTop: 8 }}>
              <button className="btn" onClick={() => { setFilters({ firstName: "", lastName: "", email: "", department: "" }); }}>Clear</button>
            </div>
          </div>
        )}

        <section className="table-wrap">
          {loading ? (
            <div className="center">Loading users...</div>
          ) : error ? (
            <div className="error">Failed to load: {error}</div>
          ) : (
            <>
              <table className="users-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>First Name</th>
                    <th>Last Name</th>
                    <th>Email</th>
                    <th>Department</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageSlice.map((u) => {
                    const [first, ...rest] = (u.name || "").split(" ");
                    const last = rest.join(" ");
                    return (
                      <tr key={u.id}>
                        <td>{u.id}</td>
                        <td>{first}</td>
                        <td>{last}</td>
                        <td>{u.email}</td>
                        <td>{u.department}</td>
                        <td>
                          <button className="btn small" onClick={() => handleOpenEdit(u)}>Edit</button>
                          <button className="btn small danger" onClick={() => handleDelete(u)}>Delete</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="pagination">
                <div>Showing {Math.min(pageSize, total)} of {total} matching users</div>
                <div className="p-controls">
                  <button className="btn" onClick={() => setPage(1)} disabled={page === 1}>First</button>
                  <button className="btn" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>Prev</button>
                  <span>Page {page} / {totalPages}</span>
                  <button className="btn" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>Next</button>
                  <button className="btn" onClick={() => setPage(totalPages)} disabled={page === totalPages}>Last</button>
                </div>
              </div>

            </>
          )}
        </section>

        {opError && <div className="error">{opError}</div>}

        {formOpen && (
          <Modal onClose={() => { setFormOpen(false); setEditingUser(null); }}>
            <UserForm initial={editingUser} onCancel={() => { setFormOpen(false); setEditingUser(null); }} onSubmit={handleSubmitForm} error={formError} />
          </Modal>
        )}

      </main>

      <footer className="footer">Built with JSONPlaceholder </footer>
    </div>
  );
}

function Modal({ children, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">{children}</div>
    </div>
  );
}

function UserForm({ initial = {}, onCancel, onSubmit, error }) {
  const [form, setForm] = useState({ id: initial.id, name: initial.name || "", email: initial.email || "", department: initial.department || "" });

  useEffect(() => setForm({ id: initial.id, name: initial.name || "", email: initial.email || "", department: initial.department || "" }), [initial]);

  return (
    <div className="form-root">
      <h2>{form.id ? "Edit User" : "Add User"}</h2>
      <label>Name <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></label>
      <label>Email <input value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></label>
      <label>Department <input value={form.department} onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))} /></label>

      {error && <div className="error">{error}</div>}

      <div className="form-actions">
        <button className="btn" onClick={() => onSubmit(form)}>{form.id ? "Save" : "Create"}</button>
        <button className="btn muted" onClick={onCancel}>Cancel</button>
      </div>

      <small className="muted">Client-side validation checks name & email format. JSONPlaceholder simulates API responses only.</small>
    </div>
  );
}
export default App;
