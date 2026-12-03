import { Link, NavLink, useNavigate } from "react-router-dom";

import { useAuth } from "../AuthContext";
import { useCart } from "../CartContext";

// The links of each role. The backend checks the role again on every request.
const LINKS = {
  guest: [["/", "Restaurants"]],
  customer: [["/", "Restaurants"], ["/orders", "My orders"], ["/profile", "Profile"]],
  owner: [["/owner", "Dashboard"], ["/orders", "Orders"], ["/", "Restaurants"], ["/profile", "Account"]],
  courier: [["/courier", "Deliveries"], ["/orders", "History"], ["/profile", "Account"]],
  admin: [
    ["/admin", "Overview"],
    ["/orders", "Orders"],
    ["/admin/restaurants", "Restaurants"],
    ["/admin/users", "Users"],
    ["/admin/couriers", "Couriers"],
    ["/admin/customers", "Customers"],
  ],
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const { count, cart } = useCart();
  const navigate = useNavigate();
  const links = LINKS[user ? user.role : "guest"];

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand">
          <span className="brand-logo">F</span> Food Delivery
        </Link>

        <nav className="nav-links">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/" || to === "/admin"}>{label}</NavLink>
          ))}
        </nav>

        <div className="nav-user">
          {(!user || user.role === "customer") && count > 0 && (
            <Link to={`/restaurants/${cart.restaurant.id}`} className="cart-pill" title="Your cart">
              Cart <span>{count}</span>
            </Link>
          )}
          {user ? (
            <>
              <span className="muted small">
                {user.username} <span className={`role role-${user.role}`}>{user.role}</span>
              </span>
              <button className="btn btn-light btn-sm" onClick={handleLogout}>Log out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-light btn-sm">Log in</Link>
              <Link to="/register" className="btn btn-sm">Sign up</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
