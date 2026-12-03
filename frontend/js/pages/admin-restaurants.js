// admin-restaurants.html: every restaurant with its owner. Create, open / close, delete.

import { request } from "../api.js";
import { initPage } from "../layout.js";
import { $, emptyHtml, errorHtml, escapeHtml, formatPrice, formData, loadingHtml, toast, whileBusy } from "../ui.js";

let restaurants = [];
let owners = [];

async function main() {
  const user = await initPage({ roles: ["admin"] });
  if (!user) return;

  $("#restaurants").innerHTML = loadingHtml();
  try {
    owners = await request("/users?role=owner&limit=100");
    $("#owner-select").innerHTML += owners
      .map((u) => `<option value="${u.id}">${escapeHtml(u.username)}</option>`)
      .join("");
  } catch (err) {
    toast("error", err.message);
  }
  loadRestaurants();

  $("#restaurants").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const restaurant = restaurants.find((r) => r.id === Number(button.dataset.id));
    if (button.dataset.action === "toggle") toggleOpen(restaurant);
    if (button.dataset.action === "delete") remove(restaurant);
  });
  $("#create-form").addEventListener("submit", create);
}

async function loadRestaurants() {
  try {
    restaurants = await request("/restaurants?limit=100");
    render();
  } catch (err) {
    $("#restaurants").innerHTML = errorHtml(err.message);
  }
}

function ownerName(id) {
  if (!id) return `<span class="muted">—</span>`;
  const owner = owners.find((u) => u.id === id);
  return owner ? escapeHtml(owner.username) : `#${id}`;
}

function render() {
  if (!restaurants.length) {
    $("#restaurants").innerHTML = emptyHtml("No restaurants yet", "Create the first one.");
    return;
  }
  const rows = restaurants
    .map(
      (r) => `
      <tr>
        <td>
          <a href="restaurant.html?id=${r.id}"><strong>${escapeHtml(r.name)}</strong></a>
          <div class="muted small">${escapeHtml(r.cuisine_type)} &middot; ${escapeHtml(r.address)}</div>
        </td>
        <td class="small">${ownerName(r.owner_id)}</td>
        <td class="small nowrap">${formatPrice(r.delivery_fee)}<div class="muted">min ${formatPrice(r.min_order_amount)}</div></td>
        <td>
          <button class="badge as-button ${r.is_open ? "badge-delivered" : "badge-cancelled"}" data-action="toggle" data-id="${r.id}"
            title="Click to open / close">${r.is_open ? "open" : "closed"}</button>
        </td>
        <td class="nowrap right">
          <a href="manage.html?id=${r.id}" class="btn btn-light btn-sm">Manage</a>
          <button class="btn btn-light btn-sm" data-action="delete" data-id="${r.id}">Delete</button>
        </td>
      </tr>`,
    )
    .join("");
  $("#restaurants").innerHTML = `
    <div class="table-wrap"><table>
      <thead><tr><th>Restaurant</th><th>Owner</th><th>Fees</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

async function toggleOpen(restaurant) {
  try {
    await request(`/restaurants/${restaurant.id}`, { method: "PATCH", body: { is_open: !restaurant.is_open } });
    toast("success", `${restaurant.name} is now ${restaurant.is_open ? "closed" : "open"}`);
    loadRestaurants();
  } catch (err) {
    toast("error", err.message);
  }
}

async function remove(restaurant) {
  if (!confirm(`Delete ${restaurant.name} and its menu?`)) return;
  try {
    await request(`/restaurants/${restaurant.id}`, { method: "DELETE" });
    toast("success", `${restaurant.name} deleted`);
    loadRestaurants();
  } catch (err) {
    toast("error", err.message); // 409: it has orders -> close it instead
  }
}

async function create(event) {
  event.preventDefault();
  const form = event.target;
  const values = formData(form);
  await whileBusy(form.querySelector("button"), async () => {
    $("#create-message").innerHTML = "";
    try {
      const created = await request("/restaurants", {
        method: "POST",
        body: {
          ...values,
          delivery_fee: Number(values.delivery_fee),
          min_order_amount: Number(values.min_order_amount),
          owner_id: values.owner_id ? Number(values.owner_id) : null,
        },
      });
      toast("success", `${created.name} created`);
      form.reset();
      loadRestaurants();
    } catch (err) {
      $("#create-message").innerHTML = errorHtml(err.message); // 409: the name is already used
    }
  });
}

main();
