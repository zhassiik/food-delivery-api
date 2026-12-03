import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "../AuthContext";
import Alert from "../components/Alert";
import { useAction } from "../hooks";

const EMPTY = { email: "", username: "", password: "", name: "", phone: "", address: "" };

// Sign up = a customer account. Owners, couriers and admins are created by an admin.
export default function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [fields, setFields] = useState(EMPTY);
  const [error, setError] = useState("");

  const [submit, busy] = useAction(async () => {
    setError("");
    try {
      await register(fields);
      navigate("/");
    } catch (err) {
      setError(err.message); // 409 "Email is already registered", 422 "password: String should have at least 8 characters"
    }
  });

  if (user) return <Navigate to="/" replace />;

  function field(name, label, props = {}) {
    return (
      <label>
        {label}
        <input
          value={fields[name]}
          onChange={(e) => setFields({ ...fields, [name]: e.target.value })}
          required
          {...props}
        />
      </label>
    );
  }

  return (
    <div className="auth-box">
      <div className="card">
        <h1>Create an account</h1>
        <p className="muted">Order food from the best places in town.</p>
        <Alert>{error}</Alert>
        <form
          className="form"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          {field("email", "Email", { type: "email", autoComplete: "email" })}
          {field("username", "Username", {
            minLength: 3,
            maxLength: 30,
            pattern: "[A-Za-z0-9_]+",
            title: "Letters, numbers and _ only",
            autoComplete: "username",
          })}
          {field("password", "Password (at least 8 characters)", { type: "password", minLength: 8, autoComplete: "new-password" })}
          <hr />
          {field("name", "Full name", { autoComplete: "name" })}
          {field("phone", "Phone", { autoComplete: "tel" })}
          {field("address", "Delivery address", { autoComplete: "street-address" })}
          <button className="btn" disabled={busy}>{busy ? "Creating..." : "Sign up"}</button>
        </form>
        <p className="small muted">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>
    </div>
  );
}
