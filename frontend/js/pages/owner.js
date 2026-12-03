// owner.html: the restaurant owner's dashboard.
// Own restaurants with quick numbers, and the order board: New -> In the kitchen -> On the way.

import { request, withQuery } from "../api.js";
import { initPage } from "../layout.js";
import { listenForOrderActions, orderActionsHtml, orderCardHtml } from "../orders.js";
import { $, emptyHtml, errorHtml, escapeHtml, every, formatPrice, loadingHtml, statCard } from "../ui.js";

const COLUMNS = [
  ["New", ["pending"], "Confirm or cancel"],
  ["In the kitchen", ["confirmed", "preparing"], "Waiting for a courier"],
  ["On the way", ["delivering"], "The courier has the food"],
];

let user = null;

async function main() {
  user = await initPage({ roles: ["owner"] });
  if (!user) return;

  $("#restaurants").innerHTML = loadingHtml();
  $("#board").innerHTML = loadingHtml();
  listenForOrderActions($("#board"), loadBoard);

  loadRestaurants();
  loadBoard();
  every(10000, loadBoard);
}

async function loadRestaurants() {
  try {
    const restaurants = await request(withQuery("/restaurants", { owner_id: user.id }));
    if (!restaurants.length) {
      $("#restaurants").innerHTML = emptyHtml("You have no restaurants yet", "An administrator assigns restaurants to owners.");
      return;
    }
    // The statistics of all restaurants at the same time
    const stats = await Promise.all(restaurants.map((r) => request(`/restaurants/${r.id}/stats`)));
    $("#restaurants").innerHTML = `<div class="grid">${restaurants
      .map((r, index) => restaurantSummary(r, stats[index]))
      .join("")}</div>`;
  } catch (err) {
    $("#restaurants").innerHTML = errorHtml(err.message);
  }
}

function restaurantSummary(restaurant, stats) {
  return `
    <div class="card restaurant-summary">
      <div class="row-between">
        <h3>${escapeHtml(restaurant.name)}</h3>
        <span class="badge ${restaurant.is_open ? "badge-delivered" : "badge-cancelled"}">${restaurant.is_open ? "open" : "closed"}</span>
      </div>
      <div class="mini-stats">
        ${statCard("Active", stats.active_orders)}
        ${statCard("Revenue", formatPrice(stats.revenue))}
        ${statCard("Rating", stats.average_rating ? stats.average_rating.toFixed(1) : "—")}
      </div>
      <a href="manage.html?id=${restaurant.id}" class="btn btn-light btn-sm">Manage menu &amp; settings</a>
    </div>`;
}

async function loadBoard() {
  try {
    // For an owner the backend returns only orders of THEIR restaurants
    const orders = await request("/orders?limit=100");
    $("#board").innerHTML = `<div class="board">${COLUMNS.map(([title, statuses, hint]) => {
      const list = orders.filter((order) => statuses.includes(order.status));
      const cards = list.length
        ? list
            .map((order) => orderCardHtml(order, { showCustomer: true, actions: orderActionsHtml(order, user) }))
            .join("")
        : `<p class="muted small board-empty">Nothing here</p>`;
      return `
        <div class="board-column">
          <div class="row-between"><h3>${title}</h3><span class="count">${list.length}</span></div>
          <p class="muted small">${hint}</p>
          ${cards}
        </div>`;
    }).join("")}</div>`;
  } catch (err) {
    $("#board").innerHTML = errorHtml(err.message);
  }
}

main();
