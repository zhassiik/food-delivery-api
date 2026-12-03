import { Link } from "react-router-dom";

import { BarList, StatCard } from "../../components/Charts";
import OrderCard from "../../components/OrderCard";
import { PageState } from "../../components/PageState";
import { useApi } from "../../hooks";
import { ALL_STATUSES, formatPrice } from "../../utils";

// Admin overview: numbers from GET /stats/overview (COUNT, SUM, GROUP BY in PostgreSQL)
export default function AdminDashboard() {
  const stats = useApi("/stats/overview", { poll: 30000 });
  const recent = useApi("/orders?limit=5", { poll: 30000 });
  const s = stats.data;

  // Show every status, also those with 0 orders, in the natural order
  const byStatus = s
    ? ALL_STATUSES.map((status) => ({
        label: status,
        value: s.orders_by_status.find((row) => row.status === status)?.count || 0,
        className: `fill-${status}`,
      }))
    : [];

  return (
    <PageState loading={stats.loading} error={stats.error} onRetry={stats.reload}>
      {s && (
        <>
          <h1>Overview</h1>
          <div className="stat-grid">
            <StatCard label="Revenue" value={formatPrice(s.revenue)} hint="delivered orders" />
            <StatCard label="Orders" value={s.total_orders} hint={`${s.active_orders} active · ${s.delivered_orders} delivered`} />
            <StatCard label="Customers" value={s.customers} />
            <StatCard label="Restaurants" value={s.restaurants} hint={`${s.couriers_on_shift} on shift`} />
          </div>

          <div className="two-columns even">
            <section className="card">
              <h2>Orders by status</h2>
              <BarList rows={byStatus} />
            </section>
            <section className="card">
              <h2>Top restaurants by revenue</h2>
              <BarList
                rows={s.top_restaurants.map((r) => ({
                  label: r.name,
                  value: r.revenue,
                  text: `${formatPrice(r.revenue)} · ${r.orders} ${r.orders === 1 ? "order" : "orders"}`,
                }))}
              />
            </section>
          </div>

          <div className="row-between">
            <h2>Latest orders</h2>
            <Link to="/orders" className="small">All orders &rarr;</Link>
          </div>
          <div className="list">
            {(recent.data || []).map((order) => <OrderCard key={order.id} order={order} showCustomer />)}
          </div>
        </>
      )}
    </PageState>
  );
}
