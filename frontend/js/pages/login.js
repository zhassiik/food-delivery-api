// login.html: log in with the email or the username

import { HOME_BY_ROLE, login } from "../auth.js";
import { IS_LOCAL } from "../config.js";
import { initPage } from "../layout.js";
import { $, alertHtml, errorHtml, formData, getParam, whileBusy } from "../ui.js";

// Sample accounts from app/seed.py, to try every role with one click.
// Shown only on localhost: a deployed site must not advertise passwords.
const DEMO_ACCOUNTS = [
  ["customer", "alex@example.com", "alex12345"],
  ["owner", "owner@fooddelivery.com", "owner12345"],
  ["courier", "courier@fooddelivery.com", "courier12345"],
  ["admin", "admin@fooddelivery.com", "admin12345"],
];

async function main() {
  const user = await initPage();
  if (user) {
    location.href = HOME_BY_ROLE[user.role]; // already logged in
    return;
  }

  if (getParam("expired")) {
    $("#message").innerHTML = alertHtml("warning", "Your session has expired. Please log in again.");
  }

  const form = $("#login-form");
  form.addEventListener("submit", (event) => {
    event.preventDefault(); // stop the browser from reloading the page
    const { username, password } = formData(form);
    logIn(username, password, form.querySelector("button"));
  });

  if (IS_LOCAL) {
    const demo = $("#demo");
    demo.hidden = false;
    demo.innerHTML = `
      <p class="small"><strong>Demo accounts</strong> (from <code>python -m app.seed</code>, shown only on localhost)</p>
      <div class="actions">
        ${DEMO_ACCOUNTS.map(([role], index) => `<button class="btn btn-light btn-sm" data-index="${index}">${role}</button>`).join("")}
      </div>`;
    demo.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-index]");
      if (!button) return;
      const [, email, password] = DEMO_ACCOUNTS[button.dataset.index];
      logIn(email, password, button);
    });
  }
}

async function logIn(loginName, password, button) {
  await whileBusy(button, async () => {
    $("#message").innerHTML = "";
    try {
      const me = await login(loginName, password);
      location.href = safeNextPage() || HOME_BY_ROLE[me.role];
    } catch (err) {
      // 401 "Incorrect email or password", 403 "This account is disabled"
      $("#message").innerHTML = errorHtml(err.message);
    }
  });
}

// ?next=orders.html -> go back there after logging in.
// Only our own pages are allowed, so a link cannot send the user to another website.
function safeNextPage() {
  const next = getParam("next");
  return next && /^[a-z-]+\.html(\?[\w=&%-]*)?$/.test(next) ? next : null;
}

main();
