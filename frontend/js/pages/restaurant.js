// restaurant.html?id=1: menu grouped by category, the cart, rating and reviews.
// Anyone can look; only a logged-in customer can order.

import { request, withQuery } from "../api.js";
import { addToCart, cartTotals, changeQuantity, clearCart, getCart, quantityOf } from "../cart.js";
import { initPage, renderNavbar } from "../layout.js";
import {
  $, alertHtml, emptyHtml, errorHtml, escapeHtml, formatDate, formatPrice, getParam, groupBy, loadingHtml,
  stars, toast, whileBusy,
} from "../ui.js";

const REVIEWS_PAGE = 5;

let user = null;
let restaurant = null;
let menu = [];
let category = ""; // "" = all categories
let address = ""; // the delivery address typed in the cart box
let reviewsLimit = REVIEWS_PAGE;

async function main() {
  user = await initPage();
  const id = getParam("id");
  $("#menu").innerHTML = loadingHtml();

  try {
    // Three requests at the same time; continue when all of them are done
    let rating;
    [restaurant, menu, rating] = await Promise.all([
      request(`/restaurants/${id}`),
      request(`/restaurants/${id}/menu-items`),
      request(`/restaurants/${id}/rating`),
    ]);
    document.title = `${restaurant.name} · Food Delivery`;
    renderHeader(rating);
  } catch (err) {
    $("#app").innerHTML = `<a href="index.html" class="muted small">&larr; All restaurants</a>${errorHtml(err.message)}`;
    return;
  }

  renderCategories();
  renderMenu();
  renderCart();
  loadReviews();

  $("#categories").addEventListener("click", (event) => {
    const chip = event.target.closest("[data-category]");
    if (!chip) return;
    category = chip.dataset.category;
    renderCategories();
    renderMenu();
  });

  // + and - buttons of the menu (event delegation: one listener for all buttons)
  $("#menu").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-item]");
    if (!button) return;
    const itemId = Number(button.dataset.item);
    if (button.dataset.action === "add") {
      addToCart(restaurant, menu.find((item) => item.id === itemId));
    } else {
      changeQuantity(itemId, -1);
    }
    cartChanged();
  });

  $("#cart").addEventListener("input", (event) => {
    if (event.target.name === "address") address = event.target.value;
  });
  $("#cart").addEventListener("click", (event) => {
    if (event.target.id === "place-order") placeOrder(event.target);
    if (event.target.id === "clear-cart") {
      clearCart();
      cartChanged();
    }
  });

  $("#more-reviews").addEventListener("click", () => {
    reviewsLimit += REVIEWS_PAGE;
    loadReviews();
  });
}

function canManage() {
  return user && (user.role === "admin" || (user.role === "owner" && restaurant.owner_id === user.id));
}

function renderHeader(rating) {
  const r = restaurant;
  const ratingBox =
    rating.average_rating !== null
      ? `<span class="rating-number">${rating.average_rating.toFixed(1)}</span>
         ${stars(rating.average_rating)}
         <span class="muted small">${rating.review_count} reviews</span>`
      : `<span class="muted small">No reviews yet</span>`;

  $("#header").innerHTML = `
    <div class="page-header">
      <div>
        <h1>${escapeHtml(r.name)}</h1>
        <p class="muted">${escapeHtml(r.cuisine_type)} · ${escapeHtml(r.address)}</p>
        <p class="small">
          ${r.delivery_fee > 0 ? `Delivery ${formatPrice(r.delivery_fee)}` : "Free delivery"}
          ${r.min_order_amount > 0 ? ` · minimum order ${formatPrice(r.min_order_amount)}` : ""}
        </p>
      </div>
      <div class="rating-box">
        ${ratingBox}
        ${canManage() ? `<a href="manage.html?id=${r.id}" class="btn btn-light btn-sm">Manage</a>` : ""}
      </div>
    </div>
    ${r.is_open ? "" : alertHtml("warning", "This restaurant is closed now. You can look at the menu, but not order.")}`;
}

function renderCategories() {
  const groups = groupBy(menu, "category");
  if (groups.length < 2) {
    $("#categories").hidden = true;
    return;
  }
  $("#categories").innerHTML = [["", []], ...groups]
    .map(([name]) => {
      const active = category === name ? "active" : "";
      return `<button class="chip ${active}" data-category="${escapeHtml(name)}">${name ? escapeHtml(name) : "All"}</button>`;
    })
    .join("");
}

function renderMenu() {
  const groups = groupBy(menu, "category").filter(([name]) => !category || name === category);
  if (!groups.length) {
    $("#menu").innerHTML = emptyHtml("The menu is empty");
    return;
  }
  $("#menu").innerHTML = groups
    .map(
      ([name, items]) => `
      <div class="menu-group">
        <h2>${escapeHtml(name)}</h2>
        <div class="list">${items.map(menuItemHtml).join("")}</div>
      </div>`,
    )
    .join("");
}

function menuItemHtml(item) {
  const canOrder = (!user || user.role === "customer") && item.is_available && restaurant.is_open;
  const quantity = quantityOf(item.id);

  let controls = "";
  if (canOrder && quantity === 0) {
    controls = `<button class="btn btn-sm" data-action="add" data-item="${item.id}">Add</button>`;
  } else if (canOrder) {
    controls = `
      <div class="quantity">
        <button class="btn btn-light btn-sm" data-action="less" data-item="${item.id}" aria-label="Less">−</button>
        <span>${quantity}</span>
        <button class="btn btn-sm" data-action="add" data-item="${item.id}" aria-label="More">+</button>
      </div>`;
  }

  return `
    <div class="card menu-item ${item.is_available ? "" : "unavailable"}">
      <div>
        <h3>${escapeHtml(item.name)}</h3>
        ${item.description ? `<p class="muted small">${escapeHtml(item.description)}</p>` : ""}
        <strong>${formatPrice(item.price)}</strong>
        ${item.is_available ? "" : `<span class="badge badge-cancelled">sold out</span>`}
      </div>
      ${controls}
    </div>`;
}

// After every cart change: draw the menu buttons, the cart box and the navbar (cart counter) again
function cartChanged() {
  renderMenu();
  renderCart();
  renderNavbar(user);
}

function renderCart() {
  const box = $("#cart");

  if (user && user.role !== "customer") {
    box.innerHTML = `<h2>Ordering</h2><p class="muted small">Only customer accounts place orders. You are logged in as ${user.role}.</p>`;
    return;
  }

  const cart = getCart();
  const isThisRestaurant = cart.restaurant && cart.restaurant.id === restaurant.id;
  const lines = isThisRestaurant ? cart.items : [];
  const totals = cartTotals(cart);

  let html = `<h2>Your order</h2>`;
  if (cart.restaurant && !isThisRestaurant) {
    html += `<p class="small muted">Your cart has food from
      <a href="restaurant.html?id=${cart.restaurant.id}">${escapeHtml(cart.restaurant.name)}</a>.</p>`;
  }
  if (!lines.length) {
    box.innerHTML = html + `<p class="muted small">Your cart is empty. Add something tasty from the menu.</p>`;
    return;
  }

  html += lines
    .map(
      (line) => `<div class="cart-line"><span>${line.quantity} × ${escapeHtml(line.name)}</span>
                 <span>${formatPrice(line.price * line.quantity)}</span></div>`,
    )
    .join("");
  html += `
    <div class="cart-line muted"><span>Food</span><span>${formatPrice(totals.itemsTotal)}</span></div>
    <div class="cart-line muted"><span>Delivery</span><span>${formatPrice(totals.deliveryFee)}</span></div>
    <div class="cart-line cart-total"><span>Total</span><span>${formatPrice(totals.total)}</span></div>`;

  if (totals.missingForMinimum > 0) {
    html += alertHtml("warning", `Add ${formatPrice(totals.missingForMinimum)} more to reach the minimum order.`);
  }

  if (!user) {
    html += `<a href="login.html?next=${encodeURIComponent(`restaurant.html?id=${restaurant.id}`)}" class="btn btn-block">Log in to order</a>`;
  } else {
    const disabled = totals.missingForMinimum > 0 || !restaurant.is_open ? "disabled" : "";
    html += `
      <label class="small">Delivery address <span class="muted">(empty = your profile address)</span>
        <input name="address" maxlength="200" value="${escapeHtml(address)}" />
      </label>
      <div id="order-error"></div>
      <button class="btn btn-block" id="place-order" ${disabled}>Place order · ${formatPrice(totals.total)}</button>`;
  }
  html += `<button class="btn btn-link btn-sm" id="clear-cart">Clear cart</button>`;
  box.innerHTML = html;
}

async function placeOrder(button) {
  await whileBusy(button, async () => {
    $("#order-error").innerHTML = "";
    const body = {
      restaurant_id: restaurant.id,
      items: getCart().items.map((line) => ({ menu_item_id: line.id, quantity: line.quantity })),
    };
    if (address.trim()) body.delivery_address = address.trim(); // empty = the profile address
    // customer_id is not sent: the backend takes it from the JWT token

    try {
      const order = await request("/orders", { method: "POST", body });
      clearCart();
      toast("success", `Order #${order.id} placed!`);
      location.href = `order.html?id=${order.id}`;
    } catch (err) {
      // 400 below the minimum order, 409 restaurant closed / item sold out
      $("#order-error").innerHTML = errorHtml(err.message);
    }
  });
}

// Reviews page by page: ask for one more than we show; if it comes back, there is a next page
async function loadReviews() {
  const box = $("#reviews");
  if (!box.innerHTML) box.innerHTML = loadingHtml();
  try {
    const reviews = await request(withQuery(`/restaurants/${restaurant.id}/reviews`, { limit: reviewsLimit + 1 }));
    if (!reviews.length) {
      box.innerHTML = `<p class="muted">No reviews yet. Order and be the first!</p>`;
    } else {
      box.innerHTML = `<div class="list">${reviews
        .slice(0, reviewsLimit)
        .map(
          (review) => `
          <div class="card">
            <div class="row-between"><strong>${escapeHtml(review.customer_name)}</strong>${stars(review.rating)}</div>
            <p>${review.comment ? escapeHtml(review.comment) : `<span class="muted">No comment</span>`}</p>
            <p class="muted small">${formatDate(review.created_at)}</p>
          </div>`,
        )
        .join("")}</div>`;
    }
    $("#more-reviews").hidden = reviews.length <= reviewsLimit;
  } catch (err) {
    box.innerHTML = errorHtml(err.message);
  }
}

main();
