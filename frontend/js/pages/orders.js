// orders.html: the orders this user may see.
// The BACKEND decides which orders: customer -> own, owner -> own restaurants, courier -> own deliveries, admin -> all.
// This page only adds a status filter and pages (limit + offset).

import { request, withQuery } from "../api.js";
import { initPage } from "../layout.js";
import { listenForOrderActions, orderActionsHtml, orderCardHtml } from "../orders.js";
import { $, emptyHtml, errorHtml, every, loadingHtml } from "../ui.js";

const PAGE_SIZE = 10;
const TITLES = {
  customer: "My orders",
  owner: "Orders of my restaurants",
  courier: "My deliveries",
  admin: "All orders",
};

let user = null;
let status = "";
let page = 0;

async function main() {
  user = await initPage({ roles: ["customer", "owner", "courier", "admin"] });
  if (!user) return;

  $("#title").textContent = TITLES[user.role];
  $("#list").innerHTML = loadingHtml();

  $("#status-filter").addEventListener("change", (event) => {
    status = event.target.value;
    page = 0;
    loadOrders();
  });
  $("#prev").addEventListener("click", () => {
    page -= 1;
    loadOrders();
  });
  $("#next").addEventListener("click", () => {
    page += 1;
    loadOrders();
  });
  listenForOrderActions($("#list"), loadOrders);

  loadOrders();
  every(15000, loadOrders); // refresh every 15 seconds
}

async function loadOrders() {
  try {
    // Ask for one more than a page: if it comes back, there is a next page
    const orders = await request(withQuery("/orders", { status, limit: PAGE_SIZE + 1, offset: page * PAGE_SIZE }));
    const shown = orders.slice(0, PAGE_SIZE);
    const hasNext = orders.length > PAGE_SIZE;

    if (!shown.length) {
      const hint = user.role === "customer" && !status ? `<a href="index.html">Find something to eat</a>` : "Try another filter.";
      $("#list").innerHTML = emptyHtml("No orders here", hint);
    } else {
      $("#list").innerHTML = `<div class="list">${shown
        .map((order) =>
          orderCardHtml(order, {
            showCustomer: user.role !== "customer",
            actions: user.role !== "customer" ? orderActionsHtml(order, user) : "",
          }),
        )
        .join("")}</div>`;
    }

    $("#pager").hidden = page === 0 && !hasNext;
    $("#prev").disabled = page === 0;
    $("#next").disabled = !hasNext;
    $("#page-number").textContent = `Page ${page + 1}`;
  } catch (err) {
    $("#list").innerHTML = errorHtml(err.message);
  }
}

main();
