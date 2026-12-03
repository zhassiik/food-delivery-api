// admin-customers.html: every customer (GET /customers is admin-only in the backend).

import { request } from "../api.js";
import { initPage } from "../layout.js";
import { $, emptyHtml, errorHtml, escapeHtml, loadingHtml, toast } from "../ui.js";

let customers = [];

async function main() {
  const user = await initPage({ roles: ["admin"] });
  if (!user) return;

  $("#customers").innerHTML = loadingHtml();
  loadCustomers();

  $("#customers").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-id]");
    if (!button) return;
    remove(customers.find((c) => c.id === Number(button.dataset.id)));
  });
}

async function loadCustomers() {
  try {
    customers = await request("/customers");
    render();
  } catch (err) {
    $("#customers").innerHTML = errorHtml(err.message);
  }
}

function render() {
  if (!customers.length) {
    $("#customers").innerHTML = emptyHtml("No customers yet");
    return;
  }
  const rows = customers
    .map(
      (c) => `
      <tr>
        <td class="muted">${c.id}</td>
        <td><strong>${escapeHtml(c.name)}</strong></td>
        <td class="small">${escapeHtml(c.phone)}</td>
        <td class="small">${escapeHtml(c.address)}</td>
        <td class="right"><button class="btn btn-light btn-sm" data-id="${c.id}">Delete</button></td>
      </tr>`,
    )
    .join("");
  $("#customers").innerHTML = `
    <div class="table-wrap"><table>
      <thead><tr><th>#</th><th>Name</th><th>Phone</th><th>Address</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

async function remove(customer) {
  if (!confirm(`Delete ${customer.name}? Their login account is deleted too.`)) return;
  try {
    await request(`/customers/${customer.id}`, { method: "DELETE" });
    toast("success", `${customer.name} deleted`);
    loadCustomers();
  } catch (err) {
    toast("error", err.message); // 409 if the customer has orders
  }
}

main();
