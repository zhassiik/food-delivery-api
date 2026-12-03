// admin-users.html: every account. Search, filter by role, enable / disable,
// and create staff accounts (owner, courier, admin). Customers sign up themselves.

import { request, withQuery } from "../api.js";
import { initPage } from "../layout.js";
import {
  $, debounce, emptyHtml, errorHtml, escapeHtml, formatDate, formData, loadingHtml, roleBadge, toast, whileBusy,
} from "../ui.js";

let me = null;
let users = [];

async function main() {
  me = await initPage({ roles: ["admin"] });
  if (!me) return;

  $("#users").innerHTML = loadingHtml();
  loadUsers();

  // debounce: wait until the admin stops typing, then send one request
  $("#search").addEventListener("input", debounce(loadUsers));
  $("#role-filter").addEventListener("change", loadUsers);

  $("#users").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-user]");
    if (!button) return;
    const user = users.find((u) => u.id === Number(button.dataset.user));
    setActive(user, !user.is_active);
  });

  const form = $("#create-form");
  form.elements.role.addEventListener("change", showCourierFields);
  form.addEventListener("submit", createAccount);
  showCourierFields();
}

async function loadUsers() {
  const url = withQuery("/users", { role: $("#role-filter").value, search: $("#search").value.trim() });
  try {
    users = await request(url);
    renderUsers();
  } catch (err) {
    $("#users").innerHTML = errorHtml(err.message);
  }
}

function renderUsers() {
  if (!users.length) {
    $("#users").innerHTML = emptyHtml("No users found");
    return;
  }
  const rows = users
    .map(
      (u) => `
      <tr class="${u.is_active ? "" : "unavailable"}">
        <td><strong>${escapeHtml(u.username)}</strong><div class="muted small">${escapeHtml(u.email)}</div></td>
        <td>${roleBadge(u.role)}</td>
        <td class="small muted nowrap">${formatDate(u.created_at)}</td>
        <td class="nowrap">
          ${u.id === me.id
            ? `<span class="muted small">you</span>`
            : `<button class="btn btn-sm ${u.is_active ? "btn-light" : ""}" data-user="${u.id}">${u.is_active ? "Disable" : "Enable"}</button>`}
        </td>
      </tr>`,
    )
    .join("");
  $("#users").innerHTML = `
    <div class="table-wrap"><table>
      <thead><tr><th>User</th><th>Role</th><th>Created</th><th>Status</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

async function setActive(user, isActive) {
  try {
    await request(`/users/${user.id}`, { method: "PATCH", body: { is_active: isActive } });
    toast("success", `${user.username} is ${isActive ? "enabled" : "disabled"}`);
    loadUsers();
  } catch (err) {
    toast("error", err.message);
  }
}

// A courier account also gets a courier profile, so name and phone are needed
function showCourierFields() {
  const form = $("#create-form");
  const isCourier = form.elements.role.value === "courier";
  $("#courier-fields").hidden = !isCourier;
  form.elements.name.required = isCourier;
  form.elements.phone.required = isCourier;
}

async function createAccount(event) {
  event.preventDefault();
  const form = event.target;
  const values = formData(form);
  const body = { role: values.role, email: values.email, username: values.username, password: values.password };
  if (values.role === "courier") Object.assign(body, { name: values.name, phone: values.phone });

  await whileBusy(form.querySelector("button"), async () => {
    $("#create-message").innerHTML = "";
    try {
      const created = await request("/users", { method: "POST", body });
      toast("success", `${created.role} ${created.username} created`);
      form.reset();
      form.elements.role.value = values.role; // keep the chosen role
      showCourierFields();
      loadUsers();
    } catch (err) {
      $("#create-message").innerHTML = errorHtml(err.message); // 409: email or username already used
    }
  });
}

main();
