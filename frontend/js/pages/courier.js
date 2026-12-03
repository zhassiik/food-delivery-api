// courier.html: the courier's screen.
// Start / end the shift, the current delivery, and orders waiting for a courier. Refreshes every 10 seconds.

import { request } from "../api.js";
import { initPage } from "../layout.js";
import { listenForOrderActions, orderActionsHtml, orderCardHtml } from "../orders.js";
import { $, emptyHtml, errorHtml, escapeHtml, every, formatPrice, statCard, toast, whileBusy } from "../ui.js";

let user = null;
let courier = null; // {id, name, phone, is_available}

async function main() {
  user = await initPage({ roles: ["courier"] });
  if (!user) return;

  try {
    courier = await request("/couriers/me");
  } catch (err) {
    $("#app").innerHTML = errorHtml(err.message);
    return;
  }

  $("#hello").textContent = `Hi, ${courier.name.split(" ")[0]}!`;
  $("#shift-button").hidden = false;
  $("#shift-button").addEventListener("click", toggleShift);
  listenForOrderActions($("#app"), refresh);

  refresh();
  every(10000, refresh);
}

async function toggleShift(event) {
  await whileBusy(event.target, async () => {
    try {
      courier = await request("/couriers/me", { method: "PATCH", body: { is_available: !courier.is_available } });
      toast("success", courier.is_available ? "Your shift has started" : "Your shift has ended");
      refresh();
    } catch (err) {
      toast("error", err.message); // 409: cannot end the shift during a delivery
    }
  });
}

async function refresh() {
  const button = $("#shift-button");
  button.textContent = courier.is_available ? "End shift" : "Start shift";
  button.className = courier.is_available ? "btn btn-light" : "btn";

  try {
    // For a courier the backend returns only THEIR deliveries
    const mine = await request("/orders?limit=100");
    const current = mine.find((order) => ["confirmed", "preparing", "delivering"].includes(order.status));
    const delivered = mine.filter((order) => order.status === "delivered");
    const earned = delivered.reduce((sum, order) => sum + order.delivery_fee, 0);

    $("#stats").innerHTML =
      statCard("Status", courier.is_available ? "On shift" : "Off shift") +
      statCard("Delivered", delivered.length) +
      statCard("Delivery fees", formatPrice(earned));

    $("#current").innerHTML = current
      ? orderCardHtml(current, {
          showCustomer: true,
          actions: orderActionsHtml(current, user),
          extra: `<span class="muted small">Deliver to: ${escapeHtml(current.delivery_address)}</span>`,
        })
      : emptyHtml("No active delivery", "Take one of the orders below.");

    await loadAvailable(Boolean(current));
  } catch (err) {
    $("#current").innerHTML = errorHtml(err.message);
  }
}

async function loadAvailable(busy) {
  if (!courier.is_available) {
    $("#available").innerHTML = emptyHtml("You are off shift", "Start your shift to see and take orders.");
    return;
  }
  const orders = await request("/orders/available");
  if (!orders.length) {
    $("#available").innerHTML = emptyHtml("No orders right now", "They appear here as soon as restaurants confirm them.");
    return;
  }
  // link: false -> a courier cannot open an order page before taking the order (the backend would say 403)
  $("#available").innerHTML = `<div class="list">${orders
    .map((order) =>
      orderCardHtml(order, {
        link: false,
        actions: busy ? "" : orderActionsHtml(order, user), // one delivery at a time
        extra: `<span class="muted small">to ${escapeHtml(order.delivery_address)}</span>`,
      }),
    )
    .join("")}</div>`;
}

main();
