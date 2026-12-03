// profile.html: account info + change password for every role.
// Customers also edit their delivery profile (GET/PATCH /customers/{id}, only their own id).

import { request } from "../api.js";
import { initPage } from "../layout.js";
import { $, alertHtml, errorHtml, escapeHtml, formData, roleBadge, toast, whileBusy } from "../ui.js";

let user = null;

async function main() {
  user = await initPage({ roles: ["customer", "owner", "courier", "admin"] });
  if (!user) return;

  $("#details").innerHTML = `
    <dt>Username</dt><dd>${escapeHtml(user.username)}</dd>
    <dt>Email</dt><dd>${escapeHtml(user.email)}</dd>
    <dt>Role</dt><dd>${roleBadge(user.role)}</dd>
    <dt>Member since</dt><dd>${new Date(user.created_at).toLocaleDateString()}</dd>`;

  if (user.customer_id) {
    $("#customer-section").hidden = false;
    loadCustomerProfile();
    $("#profile-form").addEventListener("submit", saveProfile);
  }
  $("#password-form").addEventListener("submit", changePassword);
}

async function loadCustomerProfile() {
  const form = $("#profile-form");
  try {
    const customer = await request(`/customers/${user.customer_id}`);
    form.elements.name.value = customer.name;
    form.elements.phone.value = customer.phone;
    form.elements.address.value = customer.address;
  } catch (err) {
    $("#profile-message").innerHTML = errorHtml(err.message);
  }
}

async function saveProfile(event) {
  event.preventDefault();
  const form = event.target;
  await whileBusy(form.querySelector("button"), async () => {
    $("#profile-message").innerHTML = "";
    try {
      await request(`/customers/${user.customer_id}`, { method: "PATCH", body: formData(form) });
      toast("success", "Profile saved");
    } catch (err) {
      $("#profile-message").innerHTML = errorHtml(err.message); // 409 phone already used, 422 empty field
    }
  });
}

async function changePassword(event) {
  event.preventDefault();
  const form = event.target;
  const { current_password, new_password, repeat } = formData(form);

  if (new_password !== repeat) {
    $("#password-message").innerHTML = alertHtml("error", "The new passwords do not match.");
    return;
  }
  await whileBusy(form.querySelector("button"), async () => {
    $("#password-message").innerHTML = "";
    try {
      await request("/auth/me/password", { method: "PATCH", body: { current_password, new_password } });
      form.reset();
      toast("success", "Password changed");
    } catch (err) {
      $("#password-message").innerHTML = errorHtml(err.message); // 400 "Current password is incorrect"
    }
  });
}

main();
