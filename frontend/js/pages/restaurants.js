// index.html: search, filter and sort restaurants.
// The filtering is done by the backend with query parameters: /restaurants?search=...&sort=...

import { request, withQuery } from "../api.js";
import { initPage } from "../layout.js";
import { $, debounce, emptyHtml, errorHtml, escapeHtml, formatPrice, loadingHtml, stars } from "../ui.js";

// What the user chose in the filters
const filters = { search: "", cuisine: "", sort: "name", openOnly: false };
let cuisines = [];
let lastRequest = 0;

async function main() {
  const user = await initPage();
  if (user && user.role === "courier") {
    location.href = "courier.html"; // couriers start on their own page
    return;
  }

  $("#search").addEventListener(
    "input",
    debounce((event) => {
      filters.search = event.target.value.trim();
      loadRestaurants();
    }),
  );
  $("#open-only").addEventListener("change", (event) => {
    filters.openOnly = event.target.checked;
    loadRestaurants();
  });
  $("#sort").addEventListener("change", (event) => {
    filters.sort = event.target.value;
    loadRestaurants();
  });
  // One listener for all chips (event delegation)
  $("#chips").addEventListener("click", (event) => {
    const chip = event.target.closest("[data-cuisine]");
    if (!chip) return;
    filters.cuisine = chip.dataset.cuisine;
    renderChips();
    loadRestaurants();
  });

  loadCuisines();
  loadRestaurants();
}

async function loadCuisines() {
  try {
    cuisines = await request("/restaurants/cuisines");
  } catch {
    cuisines = [];
  }
  renderChips();
}

function renderChips() {
  $("#chips").innerHTML = ["", ...cuisines]
    .map((name) => {
      const active = filters.cuisine === name ? "active" : "";
      return `<button class="chip ${active}" data-cuisine="${escapeHtml(name)}">${name ? escapeHtml(name) : "All"}</button>`;
    })
    .join("");
}

async function loadRestaurants() {
  const list = $("#list");
  const thisRequest = ++lastRequest;
  if (!list.innerHTML) list.innerHTML = loadingHtml();

  try {
    const path = withQuery("/restaurants", {
      search: filters.search,
      cuisine_type: filters.cuisine,
      sort: filters.sort,
      is_open: filters.openOnly ? "true" : "",
    });
    const restaurants = await request(path);

    // The user typed again while we waited: an older answer must not replace a newer one
    if (thisRequest !== lastRequest) return;

    list.innerHTML = restaurants.length
      ? `<div class="grid">${restaurants.map(restaurantCard).join("")}</div>`
      : emptyHtml("No restaurants found", "Try another search or remove the filters.");
  } catch (err) {
    list.innerHTML = errorHtml(err.message);
  }
}

function restaurantCard(r) {
  const rating =
    r.average_rating !== null
      ? `<span class="small">${stars(r.average_rating)} ${r.average_rating.toFixed(1)}</span>`
      : `<span class="muted small">new</span>`;
  const fee = r.delivery_fee > 0 ? `Delivery ${formatPrice(r.delivery_fee)}` : "Free delivery";
  const minimum = r.min_order_amount > 0 ? `<span class="muted"> · min. ${formatPrice(r.min_order_amount)}</span>` : "";

  return `
    <a href="restaurant.html?id=${r.id}" class="card restaurant-card ${r.is_open ? "" : "closed"}">
      <div class="restaurant-cover" data-letter="${escapeHtml(r.name[0])}">
        ${r.is_open ? "" : `<span class="badge badge-cancelled">closed</span>`}
      </div>
      <div class="restaurant-card-top">
        <h3>${escapeHtml(r.name)}</h3>
        ${rating}
      </div>
      <p class="muted small">${escapeHtml(r.cuisine_type)} · ${escapeHtml(r.address)}</p>
      <p class="small">${fee}${minimum}</p>
    </a>`;
}

main();
