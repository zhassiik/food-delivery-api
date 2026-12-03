// admin-couriers.html: every courier, who is on shift and who has a login account.

import { request } from "../api.js";
import { initPage } from "../layout.js";
import { $, emptyHtml, errorHtml, escapeHtml, every, loadingHtml, toast } from "../ui.js";

let couriers = [];

async function main() {
  const user = await initPage({ roles: ["admin"] });
  if (!user) return;

  $("#couriers").innerHTML = loadingHtml();
  loadCouriers();
  every(30000, loadCouriers);

  $("#couriers").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const courier = couriers.find((c) => c.id === Number(button.dataset.id));
    if (button.dataset.action === "shift") {
      run(
        request(`/couriers/${courier.id}`, { method: "PATCH", body: { is_available: !courier.is_available } }),
        `${courier.name} is ${courier.is_available ? "off" : "on"} shift`,
      );
    }
    if (button.dataset.action === "delete" && confirm(`Delete courier ${courier.name}?`)) {
      run(request(`/couriers/${courier.id}`, { method: "DELETE" }), `${courier.name} deleted`);
    }
  });
}

async function run(promise, successText) {
  try {
    await promise;
    toast("success", successText);
    loadCouriers();
  } catch (err) {
    toast("error", err.message); // 409: busy with a delivery
  }
}

async function loadCouriers() {
  try {
    couriers = await request("/couriers");
    render();
  } catch (err) {
    $("#couriers").innerHTML = errorHtml(err.message);
  }
}

function render() {
  if (!couriers.length) {
    $("#couriers").innerHTML = emptyHtml("No couriers yet");
    return;
  }
  const rows = couriers
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(c.name)}</strong></td>
        <td class="small">${escapeHtml(c.phone)}</td>
        <td class="small">${c.user_id ? "yes" : `<span class="muted">no login</span>`}</td>
        <td>
          <button class="badge as-button ${c.is_available ? "badge-delivered" : "badge-cancelled"}" data-action="shift" data-id="${c.id}"
            title="Click to change">${c.is_available ? "on shift" : "off shift"}</button>
        </td>
        <td class="right"><button class="btn btn-light btn-sm" data-action="delete" data-id="${c.id}">Delete</button></td>
      </tr>`,
    )
    .join("");
  $("#couriers").innerHTML = `
    <div class="table-wrap"><table>
      <thead><tr><th>Courier</th><th>Phone</th><th>Account</th><th>Shift</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

main();
