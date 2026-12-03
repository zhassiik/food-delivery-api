// Keeps the logged-in user for the whole app.
// Any component can call useAuth() to get { user, login, logout, register, hasRole }.

import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { getToken, removeToken, request, saveToken } from "./api";

const AuthContext = createContext(null);

// Where each role starts after logging in
export const HOME_BY_ROLE = {
  customer: "/",
  owner: "/owner",
  courier: "/courier",
  admin: "/admin",
};

export function AuthProvider({ children }) {
  // {id, email, username, role, is_active, customer_id, courier_id} or null
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true while we check a saved token

  // When the page opens: if a token was saved earlier, ask the backend who it belongs to
  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    request("/auth/me")
      .then(setUser)
      .catch(() => removeToken())
      .finally(() => setLoading(false));
  }, []);

  // api.js sends this event when the backend answers 401 (token expired / user deleted)
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener("auth-expired", onExpired);
    return () => window.removeEventListener("auth-expired", onExpired);
  }, []);

  // loginName: the email OR the username. The OAuth2 form always calls this field "username".
  async function login(loginName, password) {
    const data = await request("/auth/login", { method: "POST", form: { username: loginName, password } });
    saveToken(data.access_token);
    const me = await request("/auth/me");
    setUser(me);
    return me;
  }

  async function register(fields) {
    await request("/auth/register", { method: "POST", body: fields });
    // Log in right away, so the user does not have to type the password twice
    return login(fields.email, fields.password);
  }

  function logout() {
    removeToken();
    setUser(null);
  }

  // hasRole("owner", "admin") -> true if the user has one of these roles
  const hasRole = useCallback((...roles) => Boolean(user && roles.includes(user.role)), [user]);

  const value = { user, loading, login, register, logout, hasRole, isAdmin: user?.role === "admin" };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
