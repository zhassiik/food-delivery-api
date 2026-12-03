import { Link } from "react-router-dom";

import { withQuery } from "../../api";
import { useAuth } from "../../AuthContext";
import { StatCard } from "../../components/Charts";
import OrderActions from "../../components/OrderActions";
import OrderCard from "../../components/OrderCard";
import { Empty, PageState } from "../../components/PageState";
import { useApi } from "../../hooks";
import { formatPrice } from "../../utils";

// The kitchen board: new orders -> in the kitchen -> on the way. Refreshes every 10 seconds.
const COLUMNS = [
  ["New", ["pending"], "Confirm or cancel"],
  ["In the kitchen", ["confirmed", "preparing"], "Waiting for a courier"],
  ["On the way", ["delivering"], "The courier has the food"],
];

export default function OwnerDashboard() {
  const { user } = useAuth();
  const restaurants = useApi(withQuery("/restaurants", { owner_id: user.id }));
  // The backend returns only orders of MY restaurants for an owner
  const orders = useApi("/orders?limit=100", { poll: 10000 });

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Restaurant dashboard</h1>
          <p className="muted small">Incoming orders update automatically every 10 seconds.</p>
        </div>
      </div>

      <h2>My restaurants</h2>
      <PageState loading={restaurants.loading} error={restaurants.error} onRetry={restaurants.reload}>
        {restaurants.data?.length === 0 ? (
          <Empty title="You have no restaurants yet">An administrator assigns restaurants to owners.</Empty>
        ) : (
          <div className="grid">
            {(restaurants.data || []).map((r) => <RestaurantSummary key={r.id} restaurant={r} />)}
          </div>
        )}
      </PageState>

      <h2 className="section-title">Order board</h2>
      <PageState loading={orders.loading && !orders.data} error={orders.error} onRetry={orders.reload}>
        <div className="board">
          {COLUMNS.map(([title, statuses, hint]) => {
            const list = (orders.data || []).filter((o) => statuses.includes(o.status));
            return (
              <div key={title} className="board-column">
                <div className="row-between">
                  <h3>{title}</h3>
                  <span className="count">{list.length}</span>
                </div>
                <p className="muted small">{hint}</p>
                {list.length === 0 && <p className="muted small board-empty">Nothing here</p>}
                {list.map((order) => (
                  <OrderCard key={order.id} order={order} showCustomer>
                    <OrderActions order={order} onChanged={() => orders.reload({ silent: true })} />
                  </OrderCard>
                ))}
              </div>
            );
          })}
        </div>
      </PageState>
    </>
  );
}

function RestaurantSummary({ restaurant }) {
  const stats = useApi(`/restaurants/${restaurant.id}/stats`);
  const s = stats.data;
  return (
    <div className="card restaurant-summary">
      <div className="row-between">
        <h3>{restaurant.name}</h3>
        <span className={`badge ${restaurant.is_open ? "badge-delivered" : "badge-cancelled"}`}>
          {restaurant.is_open ? "open" : "closed"}
        </span>
      </div>
      {s && (
        <div className="mini-stats">
          <StatCard label="Active" value={s.active_orders} />
          <StatCard label="Revenue" value={formatPrice(s.revenue)} />
          <StatCard label="Rating" value={s.average_rating ? s.average_rating.toFixed(1) : "—"} />
        </div>
      )}
      <Link to={`/manage/restaurants/${restaurant.id}`} className="btn btn-light btn-sm">Manage menu &amp; settings</Link>
    </div>
  );
}
