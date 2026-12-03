// order.html?id=5: one order with progress, items, status history (who changed what),
// the buttons of the user's role, the review, and admin tools.
// While the order is still moving, the page checks for changes every 10 seconds.

import { request } from "../api.js";
import { initPage } from "../layout.js";
import { ACTIVE_STATUSES, listenForOrderActions, orderActionsHtml, progressHtml } from "../orders.js";
import {
  $, errorHtml, escapeHtml, every, formatDate, formatPrice, formData, getParam, loadingHtml, stars, statusBadge,
  toast, whileBusy,
} from "../ui.js";

const orderId = getParam("id");
let user = null;
let lastVersion = ""; // status + courier: draw the page again only when one of them changes

async function main() {
  user = await initPage({ roles: ["customer", "owner", "courier", "admin"] });
  if (!user) return;

  const box = $("#order");
  box.innerHTML = loadingHtml();

  // Event delegation: these listeners keep working after the page is drawn again
  listenForOrderActions(box, () => loadOrder(true));
  box.addEventListener("click", (event) => {
    if (event.target.id === "assign-courier") assignCourier(event.target);
    if (event.target.id === "delete-order") deleteOrder(event.target);
    const star = event.target.closest("[data-rating]");
    if (star) pickRating(Number(star.dataset.rating));
  });
  box.addEventListener("submit", (event) => {
    if (event.target.id === "review-form") {
      event.preventDefault();
      sendReview(event.target);
    }
  });

  await loadOrder(true);
  // Finished orders (delivered / cancelled) do not change any more, so only active ones are checked
  every(10000, () => {
    if (isActive) loadOrder(false);
  });
}

let isActive = false;

async function loadOrder(force) {
  try {
    const [order, history] = await Promise.all([
      request(`/orders/${orderId}`),
      request(`/orders/${orderId}/history`),
    ]);
    isActive = ACTIVE_STATUSES.includes(order.status);
    const version = `${order.status}-${order.courier_id}-${order.has_review}`;
    if (!force && version === lastVersion) return; // nothing changed
    lastVersion = version;

    const review = order.has_review ? await request(`/orders/${orderId}/review`) : null;
    render(order, history, review);
  } catch (err) {
    if (force) $("#order").innerHTML = errorHtml(err.message); // 403: not your order, 404: not found
  }
}

function render(order, history, review) {
  document.title = `Order #${order.id} · Food Delivery`;
  const items = order.items
    .map(
      (item) => `
      <div class="cart-line">
        <span>${item.quantity} × ${escapeHtml(item.name)} <span class="muted small">(${formatPrice(item.unit_price)})</span></span>
        <span>${formatPrice(item.subtotal)}</span>
      </div>`,
    )
    .join("");

  const historyRows = history
    .map(
      (record) => `
      <li>
        <div>
          ${statusBadge(record.new_status)}
          <div class="muted small">${record.changed_by_username ? `by ${escapeHtml(record.changed_by_username)} (${record.changed_by_role})` : ""}</div>
        </div>
        <span class="muted small">${formatDate(record.changed_at)}</span>
      </li>`,
    )
    .join("");

  const adminCanAssign = user.role === "admin" && !order.courier_id && ["confirmed", "preparing"].includes(order.status);

  $("#order").innerHTML = `
    <div class="page-header">
      <div>
        <h1>Order #${order.id}</h1>
        <p class="muted"><a href="restaurant.html?id=${order.restaurant_id}">${escapeHtml(order.restaurant_name)}</a> · ${formatDate(order.created_at)}</p>
      </div>
      ${statusBadge(order.status)}
    </div>

    ${progressHtml(order.status)}

    <div class="actions action-bar">
      ${orderActionsHtml(order, user)}
      ${adminCanAssign ? `<div class="inline-form compact"><select id="courier-select"><option value="">Assign a courier...</option></select>
        <button class="btn btn-sm" id="assign-courier">Assign</button></div>` : ""}
    </div>

    <div class="two-columns">
      <section class="card">
        <h2>Items</h2>
        ${items}
        <div class="cart-line muted"><span>Food</span><span>${formatPrice(order.items_total)}</span></div>
        <div class="cart-line muted"><span>Delivery</span><span>${formatPrice(order.delivery_fee)}</span></div>
        <div class="cart-line cart-total"><span>Total</span><span>${formatPrice(order.total_price)}</span></div>
        <dl class="details small">
          <dt>Customer</dt><dd>${escapeHtml(order.customer_name)}</dd>
          <dt>Address</dt><dd>${escapeHtml(order.delivery_address)}</dd>
          <dt>Courier</dt><dd>${order.courier_name ? escapeHtml(order.courier_name) : `<span class="muted">not assigned yet</span>`}</dd>
        </dl>
      </section>
      <aside class="card">
        <h2>History</h2>
        <ol class="timeline">${historyRows}</ol>
      </aside>
    </div>

    ${reviewHtml(order, review)}

    ${user.role === "admin" ? `
      <section class="card danger-zone">
        <h2>Danger zone</h2>
        <p class="muted small">Only finished (delivered or cancelled) orders can be deleted.</p>
        <button class="btn btn-danger btn-sm" id="delete-order">Delete order</button>
      </section>` : ""}`;

  if (adminCanAssign) loadCouriersOnShift();
}

function reviewHtml(order, review) {
  if (review) {
    return `
      <section class="card">
        <h2>Review</h2>
        ${stars(review.rating)}
        <p>${review.comment ? escapeHtml(review.comment) : `<span class="muted">No comment</span>`}</p>
      </section>`;
  }
  if (user.role === "customer" && order.status === "delivered") {
    return `
      <section class="card">
        <h2>How was your food?</h2>
        <div id="review-error"></div>
        <form id="review-form" class="form">
          <input type="hidden" name="rating" value="5" />
          <div class="star-picker" aria-label="Rating">
            ${[1, 2, 3, 4, 5].map((value) => `<button type="button" class="on" data-rating="${value}" aria-label="${value} stars">★</button>`).join("")}
          </div>
          <textarea name="comment" placeholder="Comment (optional)" maxlength="500"></textarea>
          <button class="btn" type="submit">Send review</button>
        </form>
      </section>`;
  }
  return "";
}

// Clicking the 3rd star colours stars 1-3 and saves 3 in the hidden input
function pickRating(value) {
  $("#review-form [name=rating]").value = value;
  document.querySelectorAll("[data-rating]").forEach((star) => {
    star.classList.toggle("on", Number(star.dataset.rating) <= value);
  });
}

async function sendReview(form) {
  await whileBusy(form.querySelector("button[type=submit]"), async () => {
    const { rating, comment } = formData(form);
    try {
      await request(`/orders/${orderId}/review`, { method: "POST", body: { rating: Number(rating), comment } });
      toast("success", "Thank you for your review!");
      loadOrder(true);
    } catch (err) {
      $("#review-error").innerHTML = errorHtml(err.message);
    }
  });
}

async function loadCouriersOnShift() {
  try {
    const couriers = await request("/couriers?is_available=true");
    $("#courier-select").innerHTML += couriers
      .map((courier) => `<option value="${courier.id}">${escapeHtml(courier.name)}</option>`)
      .join("");
  } catch (err) {
    toast("error", err.message);
  }
}

async function assignCourier(button) {
  const courierId = $("#courier-select").value;
  if (!courierId) return;
  await whileBusy(button, async () => {
    try {
      await request(`/orders/${orderId}/courier`, { method: "PUT", body: { courier_id: Number(courierId) } });
      toast("success", "Courier assigned");
    } catch (err) {
      toast("error", err.message); // 409: courier busy or not on shift
    }
    loadOrder(true);
  });
}

async function deleteOrder(button) {
  if (!confirm(`Delete order #${orderId}? This cannot be undone.`)) return;
  await whileBusy(button, async () => {
    try {
      await request(`/orders/${orderId}`, { method: "DELETE" });
      location.href = "orders.html";
    } catch (err) {
      toast("error", err.message); // 409: only finished orders can be deleted
    }
  });
}

main();
