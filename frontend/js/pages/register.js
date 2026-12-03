// register.html: sign up = a customer account.
// Owners, couriers and admins are created by an admin on the Users page.

import { register } from "../auth.js";
import { initPage } from "../layout.js";
import { $, errorHtml, formData, whileBusy } from "../ui.js";

async function main() {
  const user = await initPage();
  if (user) {
    location.href = "index.html";
    return;
  }

  const form = $("#register-form");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await whileBusy(form.querySelector("button"), async () => {
      $("#message").innerHTML = "";
      try {
        await register(formData(form));
        location.href = "index.html";
      } catch (err) {
        // 409 "Email ... is already registered", 422 "password: String should have at least 8 characters"
        $("#message").innerHTML = errorHtml(err.message);
      }
    });
  });
}

main();
