// manage.html?id=1: statistics, settings and menu of one restaurant.
// Owner: only their own restaurants (the backend answers 403 otherwise). Admin: every restaurant.

import { request } from "../api.js";
import { initPage } from "../layout.js";
import {
  $, barList, emptyHtml, errorHtml, escapeHtml, formatPrice, formData, getParam, groupBy, loadingHtml, statCard,
  toast, whileBusy,
} from "../ui.js";

const restaurantId = getParam("id");
let user = null;
let menu = [];

async function main() {
  user = await initPage({ roles: ["owner", "admin"] });
  if (!user) return;

  $("#back").href = `restaurant.html?id=${restaurantId}`;
  $("#menu").innerHTML = loadingHtml();

  try {
    const restaurant = await request(`/restaurants/${restaurantId}`);
    $("#name").textContent = restaurant.name;
    document.title = `${restaurant.name} · Manage`;
    fillSettings(restaurant);
    await loadStats(); // 403 here if this owner does not own the restaurant
  } catch (err) {
    $("#app").innerHTML = `<a class="muted small" href="index.html">&larr; Restaurants</a>${errorHtml(err.message)}`;
    return;
  }

  loadMenu();
  $("#settings-form").addEventListener("submit", saveSettings);
  $("#settings-form").elements.is_open.addEventListener("change", updateOpenText);
  $("#item-form").addEventListener("submit", addItem);

  // Buttons and checkboxes of the menu table (event delegation)
  $("#menu").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const item = menu.find((element) => element.id === Number(button.dataset.item));
    if (button.dataset.action === "price") editPrice(item);
    if (button.dataset.action === "delete") deleteItem(item);
  });
  $("#menu").addEventListener("change", (event) => {
    if (event.target.dataset.action !== "available") return;
    const item = menu.find((element) => element.id === Number(event.target.dataset.item));
    const available = event.target.checked;
    updateItem(item, { is_available: available }, available ? `${item.name} is available` : `${item.name} is sold out`);
  });
}

// ---------- statistics ----------

async function loadStats() {
  const stats = await request(`/restaurants/${restaurantId}/stats`);
  $("#stats").innerHTML = `
    <div class="stat-grid">
      ${statCard("Orders", stats.total_orders, `${stats.active_orders} active now`)}
      ${statCard("Revenue", formatPrice(stats.revenue), "delivered orders")}
      ${statCard("Average order", stats.average_order_value ? formatPrice(stats.average_order_value) : "—")}
      ${statCard("Rating", stats.average_rating ? stats.average_rating.toFixed(1) : "—", `${stats.review_count} reviews`)}
    </div>
    <div class="two-columns even">
      <section class="card">
        <h2>Orders by status</h2>
        ${barList(stats.orders_by_status.map((s) => ({ label: s.status, value: s.count, className: `fill-${s.status}` })))}
      </section>
      <section class="card">
        <h2>Best sellers</h2>
        ${barList(stats.popular_items.map((i) => ({ label: i.name, value: i.quantity, text: `${i.quantity} sold` })))}
      </section>
    </div>`;
}

// ---------- settings ----------

async function fillSettings(restaurant) {
  const form = $("#settings-form");
  for (const field of ["name", "cuisine_type", "address", "delivery_fee", "min_order_amount"]) {
    form.elements[field].value = restaurant[field];
  }
  form.elements.is_open.checked = restaurant.is_open;
  updateOpenText();

  // Only an admin can choose the owner
  if (user.role === "admin") {
    $("#owner-field").hidden = false;
    const owners = await request("/users?role=owner&limit=100");
    form.elements.owner_id.innerHTML =
      `<option value="">— no owner —</option>` +
      owners.map((u) => `<option value="${u.id}">${escapeHtml(u.username)} (${escapeHtml(u.email)})</option>`).join("");
    form.elements.owner_id.value = restaurant.owner_id ?? "";
  }
}

function updateOpenText() {
  const open = $("#settings-form").elements.is_open.checked;
  $("#open-text").textContent = open ? "Open: accepting orders" : "Closed: not accepting orders";
}

async function saveSettings(event) {
  event.preventDefault();
  const form = event.target;
  const values = formData(form);
  const body = {
    name: values.name,
    cuisine_type: values.cuisine_type,
    address: values.address,
    is_open: form.elements.is_open.checked, // an unchecked checkbox is missing from FormData
    delivery_fee: Number(values.delivery_fee),
    min_order_amount: Number(values.min_order_amount),
  };
  if (user.role === "admin") body.owner_id = values.owner_id ? Number(values.owner_id) : null;

  await whileBusy(form.querySelector("button"), async () => {
    $("#settings-message").innerHTML = "";
    try {
      const saved = await request(`/restaurants/${restaurantId}`, { method: "PATCH", body });
      $("#name").textContent = saved.name;
      toast("success", "Settings saved");
    } catch (err) {
      $("#settings-message").innerHTML = errorHtml(err.message);
    }
  });
}

// ---------- menu ----------

async function loadMenu() {
  try {
    menu = await request(`/restaurants/${restaurantId}/menu-items`);
    renderMenu();
  } catch (err) {
    $("#menu").innerHTML = errorHtml(err.message);
  }
}

function renderMenu() {
  const groups = groupBy(menu, "category");
  $("#categories").innerHTML = groups.map(([name]) => `<option value="${escapeHtml(name)}"></option>`).join("");

  if (!groups.length) {
    $("#menu").innerHTML = emptyHtml("No dishes yet", "Add the first one above.");
    return;
  }
  $("#menu").innerHTML = groups
    .map(
      ([category, items]) => `
      <div class="menu-group">
        <h3 class="muted">${escapeHtml(category)}</h3>
        <div class="table-wrap"><table><tbody>
          ${items
            .map(
              (item) => `
              <tr class="${item.is_available ? "" : "unavailable"}">
                <td><strong>${escapeHtml(item.name)}</strong><div class="muted small">${escapeHtml(item.description)}</div></td>
                <td class="nowrap">
                  <button class="link-button" data-action="price" data-item="${item.id}" title="Change price">${formatPrice(item.price)}</button>
                </td>
                <td class="nowrap">
                  <label class="checkbox small">
                    <input type="checkbox" data-action="available" data-item="${item.id}" ${item.is_available ? "checked" : ""} /> available
                  </label>
                </td>
                <td class="nowrap right"><button class="btn btn-light btn-sm" data-action="delete" data-item="${item.id}">Delete</button></td>
              </tr>`,
            )
            .join("")}
        </tbody></table></div>
      </div>`,
    )
    .join("");
}

async function addItem(event) {
  event.preventDefault();
  const form = event.target;
  const values = formData(form);
  await whileBusy(form.querySelector("button"), async () => {
    $("#item-message").innerHTML = "";
    try {
      await request(`/restaurants/${restaurantId}/menu-items`, {
        method: "POST",
        body: { ...values, category: values.category || "Main", price: Number(values.price) },
      });
      toast("success", `${values.name} added`);
      form.reset();
      form.elements.category.value = values.category; // keep the category for the next dish
      loadMenu();
    } catch (err) {
      $("#item-message").innerHTML = errorHtml(err.message);
    }
  });
}

async function updateItem(item, changes, successText) {
  try {
    await request(`/menu-items/${item.id}`, { method: "PATCH", body: changes });
    toast("success", successText);
  } catch (err) {
    toast("error", err.message);
  }
  loadMenu();
}

function editPrice(item) {
  const value = prompt(`New price for ${item.name} (₸):`, item.price);
  if (value === null) return;
  updateItem(item, { price: Number(value) }, "Price updated");
}

async function deleteItem(item) {
  if (!confirm(`Delete "${item.name}" from the menu?`)) return;
  try {
    await request(`/menu-items/${item.id}`, { method: "DELETE" });
    toast("success", `${item.name} deleted`);
  } catch (err) {
    toast("error", err.message); // 409 if it is in an active order
  }
  loadMenu();
}

main();
