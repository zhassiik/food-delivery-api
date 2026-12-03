// admin.html: the administrator's overview.
// Numbers come from GET /stats/overview (COUNT, SUM, GROUP BY in PostgreSQL). Refreshes every 30 seconds.

import { request } from "../api.js";
import { initPage } from "../layout.js";
import { ALL_STATUSES, orderCardHtml } from "../orders.js";
import { $, barList, emptyHtml, errorHtml, every, formatPrice, loadingHtml, statCard } from "../ui.js";

async function main() {
  const user = await initPage({ roles: ["admin"] });
  if (!user) return;

  $("#stats").innerHTML = loadingHtml();
  await load();
  every(30000, load);
}

async function load() {
  try {
    const [stats, latest] = await Promise.all([request("/stats/overview"), request("/orders?limit=5")]);

    $("#stats").innerHTML =
      statCard("Revenue", formatPrice(stats.revenue), "delivered orders") +
      statCard("Orders", stats.total_orders, `${stats.active_orders} active · ${stats.delivered_orders} delivered`) +
      statCard("Customers", stats.customers) +
      statCard("Restaurants", stats.restaurants, `${stats.couriers_on_shift} couriers on shift`);

    // Every status, also those with 0 orders, in the natural order
    $("#by-status").innerHTML = barList(
      ALL_STATUSES.map((status) => ({
        label: status,
        value: stats.orders_by_status.find((row) => row.status === status)?.count || 0,
        className: `fill-${status}`,
      })),
    );

    $("#top").innerHTML = barList(
      stats.top_restaurants.map((r) => ({
        label: r.name,
        value: r.revenue,
        text: `${formatPrice(r.revenue)} · ${r.orders} ${r.orders === 1 ? "order" : "orders"}`,
      })),
    );

    $("#latest").innerHTML = latest.length
      ? latest.map((order) => orderCardHtml(order, { showCustomer: true })).join("")
      : emptyHtml("No orders yet");
  } catch (err) {
    $("#stats").innerHTML = errorHtml(err.message);
  }
}

main();
