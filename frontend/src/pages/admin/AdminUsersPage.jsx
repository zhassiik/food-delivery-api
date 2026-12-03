import { useState } from "react";

import { request, withQuery } from "../../api";
import { useAuth } from "../../AuthContext";
import Alert from "../../components/Alert";
import { Empty, PageState } from "../../components/PageState";
import { useAction, useApi, useDebounce } from "../../hooks";
import { useToast } from "../../ToastContext";
import { formatDate } from "../../utils";

const ROLES = ["customer", "owner", "courier", "admin"];
const EMPTY_FORM = { role: "owner", email: "", username: "", password: "", name: "", phone: "" };

// Admin: all accounts. Create owners / couriers / admins and enable or disable accounts.
export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [role, setRole] = useState("");
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search);
  const users = useApi(withQuery("/users", { role, search: debounced.trim() }));

  async function setActive(user, isActive) {
    try {
      await request(`/users/${user.id}`, { method: "PATCH", body: { is_active: isActive } });
      toast.success(`${user.username} is ${isActive ? "enabled" : "disabled"}`);
      users.reload({ silent: true });
    } catch (err) {
      toast.error(err.message); // 409: you cannot disable yourself
    }
  }

  return (
    <>
      <h1>Users</h1>
      <div className="two-columns wide-left">
        <section>
          <div className="inline-form">
            <input type="search" placeholder="Search email or username..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role">
              <option value="">All roles</option>
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <PageState loading={users.loading && !users.data} error={users.error} onRetry={users.reload}>
            {users.data?.length === 0 ? (
              <Empty title="No users found" />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>User</th><th>Role</th><th>Created</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {(users.data || []).map((u) => (
                      <tr key={u.id} className={u.is_active ? "" : "unavailable"}>
                        <td>
                          <strong>{u.username}</strong>
                          <div className="muted small">{u.email}</div>
                        </td>
                        <td><span className={`role role-${u.role}`}>{u.role}</span></td>
                        <td className="small muted nowrap">{formatDate(u.created_at)}</td>
                        <td className="nowrap">
                          {u.id === me.id ? (
                            <span className="muted small">you</span>
                          ) : (
                            <button className={`btn btn-sm ${u.is_active ? "btn-light" : ""}`} onClick={() => setActive(u, !u.is_active)}>
                              {u.is_active ? "Disable" : "Enable"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PageState>
        </section>
        <CreateStaffForm onCreated={() => users.reload({ silent: true })} />
      </div>
    </>
  );
}

function CreateStaffForm({ onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const isCourier = form.role === "courier";

  const [create, creating] = useAction(async () => {
    setError("");
    const body = { role: form.role, email: form.email, username: form.username, password: form.password };
    if (isCourier) Object.assign(body, { name: form.name, phone: form.phone }); // a courier profile is created too
    try {
      const created = await request("/users", { method: "POST", body });
      toast.success(`${created.role} ${created.username} created`);
      setForm({ ...EMPTY_FORM, role: form.role });
      onCreated();
    } catch (err) {
      setError(err.message);
    }
  });

  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  return (
    <aside className="card">
      <h2>New staff account</h2>
      <p className="muted small">Customers sign up themselves. Staff accounts are created here.</p>
      <form className="form" onSubmit={(event) => { event.preventDefault(); create(); }}>
        <Alert>{error}</Alert>
        <label>Role
          <select name="role" value={form.role} onChange={change}>
            <option value="owner">Restaurant owner</option>
            <option value="courier">Courier</option>
            <option value="admin">Administrator</option>
          </select>
        </label>
        <label>Email<input type="email" name="email" value={form.email} onChange={change} required /></label>
        <label>Username<input name="username" value={form.username} onChange={change} required minLength={3} maxLength={30} pattern="[A-Za-z0-9_]+" /></label>
        <label>Temporary password<input type="password" name="password" value={form.password} onChange={change} required minLength={8} autoComplete="new-password" /></label>
        {isCourier && (
          <>
            <label>Courier name<input name="name" value={form.name} onChange={change} required /></label>
            <label>Phone<input name="phone" value={form.phone} onChange={change} required minLength={3} /></label>
          </>
        )}
        <button className="btn" disabled={creating}>{creating ? "Creating..." : "Create account"}</button>
      </form>
    </aside>
  );
}
