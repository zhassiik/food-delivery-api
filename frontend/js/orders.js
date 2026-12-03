// Everything about orders that several pages share: status rules, order cards, action buttons.

import { request } from "./api.js";
import { escapeHtml, formatPrice, statusBadge, timeAgo, toast } from "./ui.js";

export const ALL_STATUSES = ["pending", "confirmed", "preparing", "delivering", "delivered", "cancelled"];
export const ACTIVE_STATUSES = ["pending", "confirmed", "preparing", "delivering"];
const PROGRESS_STEPS = ["pending", "confirmed", "preparing", "delivering", "delivered"];

// The same rules as ALLOWED_TRANSITIONS and STATUSES_BY_ROLE in the backend (order_service.py).
// Only used to show the right buttons: the backend checks everything again.
const NEXT_STATUSES = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["delivering"],
  delivering: ["delivered"],
  delivered: [],
  cancelled: [],
};

const STATUSES_BY_ROLE = {
  customer: ["cancelled"],
  owner: ["confirmed", "preparing", "cancelled"],
  courier: ["delivering", "delivered"],
  admin: ["confirmed", "preparing", "delivering", "delivered", "cancelled"],
};

const ACTION_LABELS = {
  confirmed: "Confirm",
  preparing: "Start preparing",
  delivering: "Picked up",
  delivered: "Delivered",
  cancelled: "Cancel order",
};

// The buttons this user may press for this order:
//   customer -> Cancel     owner -> Confirm / Start preparing / Cancel
//   courier  -> Take / Picked up / Delivered     admin -> everything
export function orderActionsHtml(order, user) {
  const allowed = STATUSES_BY_ROLE[user.role] || [];
  let statuses = NEXT_STATUSES[order.status].filter((status) => allowed.includes(status));

  if (user.role === "courier" && order.courier_id !== user.courier_id) {
    statuses = []; // a courier moves only their own delivery
  }
  if (!order.courier_id) {
    statuses = statuses.filter((status) => status !== "delivering"); // the food needs a courier first
  }
  const canTake = user.role === "courier" && !order.courier_id && ["confirmed", "preparing"].includes(order.status);

  let html = "";
  if (canTake) {
    html += `<button class="btn btn-sm" data-action="take" data-order="${order.id}">Take this order</button>`;
  }
  for (const status of statuses) {
    const style = status === "cancelled" ? "btn-danger-outline" : "";
    html += `<button class="btn btn-sm ${style}" data-action="status" data-status="${status}" data-order="${order.id}">${ACTION_LABELS[status]}</button>`;
  }
  return html;
}

// ONE click listener for all order buttons inside `container` (event delegation),
// so the buttons keep working after the list is drawn again.
export function listenForOrderActions(container, onDone) {
  container.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button || !["take", "status"].includes(button.dataset.action) || button.disabled) return;

    const orderId = button.dataset.order;
    const status = button.dataset.status;
    if (status === "cancelled" && !confirm(`Cancel order #${orderId}?`)) return;

    button.disabled = true; // no double click
    try {
      if (button.dataset.action === "take") {
        await request(`/orders/${orderId}/courier`, { method: "PUT", body: {} });
        toast("success", `You took order #${orderId}`);
      } else {
        await request(`/orders/${orderId}/status`, { method: "PATCH", body: { status } });
        toast("success", `Order #${orderId}: ${status}`);
      }
    } catch (err) {
      toast("error", err.message); // 403 wrong role, 409 wrong status / courier busy
    }
    onDone(); // draw again: the order (or someone else) may have changed it
  });
}

// One order in a list
export function orderCardHtml(order, { showCustomer = false, link = true, actions = "", extra = "" } = {}) {
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const title = `<strong>#${order.id}</strong> ${escapeHtml(order.restaurant_name)}`;
  return `
    <div class="card order-card">
      <div class="row-between">
        ${link ? `<a href="order.html?id=${order.id}" class="order-title">${title}</a>` : `<span class="order-title">${title}</span>`}
        ${statusBadge(order.status)}
      </div>
      <p class="muted small">
        ${itemCount} ${itemCount === 1 ? "item" : "items"} · ${formatPrice(order.total_price)} · ${timeAgo(order.created_at)}
        ${showCustomer ? ` · ${escapeHtml(order.customer_name)}` : ""}
        ${order.courier_name ? ` · courier ${escapeHtml(order.courier_name)}` : ""}
      </p>
      <p class="small order-items">${order.items.map((item) => `${item.quantity}× ${escapeHtml(item.name)}`).join(", ")}</p>
      ${actions || extra ? `<div class="actions">${actions}${extra}</div>` : ""}
    </div>`;
}

// Placed -> Confirmed -> Preparing -> On the way -> Delivered
export function progressHtml(status) {
  if (status === "cancelled") {
    return `<div class="alert alert-warning">This order was cancelled.</div>`;
  }
  const labels = ["Placed", "Confirmed", "Preparing", "On the way", "Delivered"];
  const current = PROGRESS_STEPS.indexOf(status);
  const steps = PROGRESS_STEPS.map((step, index) => {
    const state = index < current ? "done" : index === current ? "current" : "";
    return `<li class="${state}"><span class="dot">${index < current ? "✓" : index + 1}</span><span class="small">${labels[index]}</span></li>`;
  });
  return `<ol class="progress">${steps.join("")}</ol>`;
}
