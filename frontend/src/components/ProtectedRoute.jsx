import { Navigate, useLocation } from "react-router-dom";

import { useAuth } from "../AuthContext";
import { Loading } from "./PageState";

// Hides a page from guests (sends them to /login) and from the wrong roles.
//   <ProtectedRoute roles={["owner", "admin"]}>...</ProtectedRoute>
// This only makes the interface nicer: the real protection is in the backend (401 / 403).
export default function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Loading />;
  }
  if (!user) {
    // Remember where the user wanted to go, to return there after login
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (roles && !roles.includes(user.role)) {
    return <div className="alert alert-error">This page is only for: {roles.join(", ")}.</div>;
  }
  return children;
}
