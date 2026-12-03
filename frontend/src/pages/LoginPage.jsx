import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { HOME_BY_ROLE, useAuth } from "../AuthContext";
import Alert from "../components/Alert";
import { useAction } from "../hooks";

// Sample accounts from app/seed.py, to try every role quickly.
// Shown ONLY by the dev server (npm run dev): a deployed site must never show passwords.
const DEMO_ACCOUNTS = [
  ["customer", "alex@example.com", "alex12345"],
  ["owner", "owner@fooddelivery.com", "owner12345"],
  ["courier", "courier@fooddelivery.com", "courier12345"],
  ["admin", "admin@fooddelivery.com", "admin12345"],
];

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [loginName, setLoginName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const [submit, busy] = useAction(async (name, pass) => {
    setError("");
    try {
      const me = await login(name, pass);
      // Go back to the page the user wanted, or to the start page of their role
      navigate(location.state?.from || HOME_BY_ROLE[me.role], { replace: true });
    } catch (err) {
      setError(err.message); // 401 "Incorrect email/username or password", 403 "This account is disabled"
    }
  });

  if (user) {
    return <Navigate to={HOME_BY_ROLE[user.role]} replace />;
  }

  return (
    <div className="auth-box">
      <div className="card">
        <h1>Log in</h1>
        <p className="muted">Welcome back! Use your email or username.</p>
        <Alert>{error}</Alert>
        <form
          className="form"
          onSubmit={(event) => {
            event.preventDefault();
            submit(loginName, password);
          }}
        >
          <label>
            Email or username
            <input value={loginName} onChange={(e) => setLoginName(e.target.value)} required autoComplete="username" />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </label>
          <button className="btn" disabled={busy}>{busy ? "Logging in..." : "Log in"}</button>
        </form>
        <p className="small muted">
          No account yet? <Link to="/register">Create one</Link>
        </p>
      </div>

      {import.meta.env.DEV && (
      <div className="card demo">
        <p className="small"><strong>Demo accounts</strong> (sample data from <code>python -m app.seed</code>)</p>
        <div className="actions">
          {DEMO_ACCOUNTS.map(([role, name, pass]) => (
            <button key={role} className="btn btn-light btn-sm" disabled={busy} onClick={() => submit(name, pass)}>
              {role}
            </button>
          ))}
        </div>
      </div>
      )}
    </div>
  );
}
