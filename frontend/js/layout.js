// Things every page does when it opens: draw the top menu and check who may see the page.

import { getCurrentUser, logout } from "./auth.js";
import { cartTotals, getCart } from "./cart.js";
import { $, escapeHtml, roleBadge } from "./ui.js";

// The menu links of each role. The backend still checks the role on every request.
const LINKS = {
  guest: [["index.html", "Restaurants"]],
  customer: [["index.html", "Restaurants"], ["orders.html", "My orders"], ["profile.html", "Profile"]],
  owner: [["owner.html", "Dashboard"], ["orders.html", "Orders"], ["index.html", "Restaurants"], ["profile.html", "Account"]],
  courier: [["courier.html", "Deliveries"], ["orders.html", "History"], ["profile.html", "Account"]],
  admin: [
    ["admin.html", "Overview"],
    ["orders.html", "Orders"],
    ["admin-restaurants.html", "Restaurants"],
    ["admin-users.html", "Users"],
    ["admin-couriers.html", "Couriers"],
    ["admin-customers.html", "Customers"],
  ],
};

export function currentPageName() {
  return location.pathname.split("/").pop() || "index.html";
}

export function renderNavbar(user) {
  const here = currentPageName();
  const links = LINKS[user ? user.role : "guest"]
    .map(([href, label]) => `<a href="${href}" class="${href === here ? "active" : ""}">${label}</a>`)
    .join("");

  // The cart button is shown to guests and customers when the cart is not empty
  const cart = getCart();
  const { count } = cartTotals(cart);
  const cartButton =
    (!user || user.role === "customer") && count > 0
      ? `<a href="restaurant.html?id=${cart.restaurant.id}" class="cart-pill">Cart <span>${count}</span></a>`
      : "";

  const userArea = user
    ? `<span class="muted small">${escapeHtml(user.username)} ${roleBadge(user.role)}</span>
       <button class="btn btn-light btn-sm" id="logout">Log out</button>`
    : `<a href="login.html" class="btn btn-light btn-sm">Log in</a>
       <a href="register.html" class="btn btn-sm">Sign up</a>`;

  $("#navbar").innerHTML = `
    <div class="container navbar-inner">
      <a href="index.html" class="brand"><span class="brand-logo">F</span> Food Delivery</a>
      <nav class="nav-links">${links}</nav>
      <div class="nav-user">${cartButton}${userArea}</div>
    </div>`;

  $("#logout")?.addEventListener("click", logout);
}

// Call at the start of every page:
//   const user = await initPage();                         -> public page, user or null
//   const user = await initPage({ roles: ["admin"] });     -> only these roles
// Returns null when the page must not be shown (the message is already on the screen).
// Hiding a page here only makes the interface nicer: the real protection is in the backend (401 / 403).
export async function initPage({ roles } = {}) {
  const user = await getCurrentUser();
  renderNavbar(user);

  if (roles && !user) {
    location.href = `login.html?next=${encodeURIComponent(currentPageName() + location.search)}`;
    return null;
  }
  if (roles && !roles.includes(user.role)) {
    $("#app").innerHTML = `<div class="alert alert-error">This page is only for: ${roles.join(", ")}.</div>`;
    return null;
  }
  return user;
}
