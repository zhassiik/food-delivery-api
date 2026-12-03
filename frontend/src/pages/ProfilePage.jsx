import { useEffect, useState } from "react";

import { request } from "../api";
import { useAuth } from "../AuthContext";
import Alert from "../components/Alert";
import { PageState } from "../components/PageState";
import { useAction, useApi } from "../hooks";
import { useToast } from "../ToastContext";

// Account page for every role: account info + change password.
// Customers also edit their delivery profile (GET/PATCH /customers/{id}, own id only).
export default function ProfilePage() {
  const { user } = useAuth();
  return (
    <div className="narrow">
      <h1>Account</h1>
      <section className="card">
        <h2>Login details</h2>
        <dl className="details">
          <dt>Username</dt><dd>{user.username}</dd>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>Role</dt><dd><span className={`role role-${user.role}`}>{user.role}</span></dd>
          <dt>Member since</dt><dd>{new Date(user.created_at).toLocaleDateString()}</dd>
        </dl>
      </section>
      {user.customer_id && <CustomerProfile customerId={user.customer_id} />}
      <ChangePassword />
    </div>
  );
}

function CustomerProfile({ customerId }) {
  const toast = useToast();
  const { data, loading, error } = useApi(`/customers/${customerId}`);
  const [form, setForm] = useState(null);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    if (data) setForm({ name: data.name, phone: data.phone, address: data.address });
  }, [data]);

  const [save, saving] = useAction(async () => {
    setSaveError("");
    try {
      await request(`/customers/${customerId}`, { method: "PATCH", body: form });
      toast.success("Profile saved");
    } catch (err) {
      setSaveError(err.message); // 409 phone already used, 422 empty field
    }
  });

  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  return (
    <section className="card">
      <h2>Delivery profile</h2>
      <PageState loading={loading || !form} error={error}>
        {form && (
          <form className="form" onSubmit={(event) => { event.preventDefault(); save(); }}>
            <Alert>{saveError}</Alert>
            <label>Full name<input name="name" value={form.name} onChange={change} required /></label>
            <label>Phone<input name="phone" value={form.phone} onChange={change} required /></label>
            <label>Delivery address<input name="address" value={form.address} onChange={change} required /></label>
            <button className="btn" disabled={saving}>{saving ? "Saving..." : "Save"}</button>
          </form>
        )}
      </PageState>
    </section>
  );
}

function ChangePassword() {
  const toast = useToast();
  const [form, setForm] = useState({ current_password: "", new_password: "", repeat: "" });
  const [error, setError] = useState("");

  const [save, saving] = useAction(async () => {
    setError("");
    if (form.new_password !== form.repeat) {
      setError("The new passwords do not match.");
      return;
    }
    try {
      await request("/auth/me/password", {
        method: "PATCH",
        body: { current_password: form.current_password, new_password: form.new_password },
      });
      setForm({ current_password: "", new_password: "", repeat: "" });
      toast.success("Password changed");
    } catch (err) {
      setError(err.message); // 400 "Current password is incorrect"
    }
  });

  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  return (
    <section className="card">
      <h2>Change password</h2>
      <form className="form" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <Alert>{error}</Alert>
        <label>Current password
          <input type="password" name="current_password" value={form.current_password} onChange={change} required autoComplete="current-password" />
        </label>
        <label>New password (at least 8 characters)
          <input type="password" name="new_password" value={form.new_password} onChange={change} required minLength={8} autoComplete="new-password" />
        </label>
        <label>Repeat the new password
          <input type="password" name="repeat" value={form.repeat} onChange={change} required minLength={8} autoComplete="new-password" />
        </label>
        <button className="btn" disabled={saving}>{saving ? "Saving..." : "Change password"}</button>
      </form>
    </section>
  );
}
