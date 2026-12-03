import { Link } from "react-router-dom";

import { formatPrice, timeAgo } from "../utils";
import StatusBadge from "./StatusBadge";

// One order in a list. `children` = extra buttons (e.g. "Confirm" for the owner).
// link={false}: no link to the order page (a courier cannot open orders that are not theirs yet).
export default function OrderCard({ order, showCustomer = false, link = true, children }) {
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <div className="card order-card">
      <div className="row-between">
        {link ? (
          <Link to={`/orders/${order.id}`} className="order-title">
            <strong>#{order.id}</strong> {order.restaurant_name}
          </Link>
        ) : (
          <span className="order-title"><strong>#{order.id}</strong> {order.restaurant_name}</span>
        )}
        <StatusBadge status={order.status} />
      </div>
      <p className="muted small">
        {itemCount} {itemCount === 1 ? "item" : "items"} &middot; {formatPrice(order.total_price)} &middot; {timeAgo(order.created_at)}
        {showCustomer && <> &middot; {order.customer_name}</>}
        {order.courier_name && <> &middot; courier {order.courier_name}</>}
      </p>
      <p className="small order-items">
        {order.items.map((item) => `${item.quantity}× ${item.name}`).join(", ")}
      </p>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}
