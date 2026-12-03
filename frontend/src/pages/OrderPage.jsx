import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { request } from "../api";
import { useAuth } from "../AuthContext";
import Alert from "../components/Alert";
import OrderActions from "../components/OrderActions";
import OrderProgress from "../components/OrderProgress";
import { PageState } from "../components/PageState";
import StatusBadge from "../components/StatusBadge";
import Stars from "../components/Stars";
import { useAction, useApi, useInterval } from "../hooks";
import { useToast } from "../ToastContext";
import { ACTIVE_STATUSES, formatDate, formatPrice } from "../utils";

// One order: progress, items, status history (who changed what), role actions and the review.
// While the order is active the page refreshes itself every 10 seconds.
export default function OrderPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const order = useApi(`/orders/${id}`);
  const history = useApi(`/orders/${id}/history`);
  const o = order.data;

  function refresh(updated) {
    if (updated) order.setData(updated);
    order.reload({ silent: true });
    history.reload({ silent: true });
  }

  // Auto-refresh only while the order is still moving; finished orders do not change
  useInterval(() => refresh(), o && ACTIVE_STATUSES.includes(o.status) ? 10000 : 0);

  const [deleteOrder, deleting] = useAction(async () => {
    if (!window.confirm(`Delete order #${id}? This cannot be undone.`)) return;
    try {
      await request(`/orders/${id}`, { method: "DELETE" });
      toast.success(`Order #${id} deleted`);
      navigate("/orders");
    } catch (err) {
      toast.error(err.message); // 409: only finished orders can be deleted
    }
  });

  return (
    <>
      <Link to="/orders" className="muted small">&larr; Orders</Link>
      <PageState loading={order.loading && !o} error={order.error} onRetry={order.reload}>
        {o && (
          <>
            <div className="page-header">
              <div>
                <h1>Order #{o.id}</h1>
                <p className="muted">
                  <Link to={`/restaurants/${o.restaurant_id}`}>{o.restaurant_name}</Link> &middot; {formatDate(o.created_at)}
                </p>
              </div>
              <StatusBadge status={o.status} />
            </div>

            <OrderProgress status={o.status} />

            <div className="actions action-bar">
              <OrderActions order={o} onChanged={refresh} />
              {user.role === "admin" && !o.courier_id && ["confirmed", "preparing"].includes(o.status) && (
                <AssignCourier orderId={o.id} onDone={refresh} />
              )}
            </div>

            <div className="two-columns">
              <section className="card">
                <h2>Items</h2>
                {o.items.map((item, index) => (
                  <div key={index} className="cart-line">
                    <span>{item.quantity} &times; {item.name} <span className="muted small">({formatPrice(item.unit_price)})</span></span>
                    <span>{formatPrice(item.subtotal)}</span>
                  </div>
                ))}
                <div className="cart-line muted"><span>Food</span><span>{formatPrice(o.items_total)}</span></div>
                <div className="cart-line muted"><span>Delivery</span><span>{formatPrice(o.delivery_fee)}</span></div>
                <div className="cart-line cart-total"><span>Total</span><span>{formatPrice(o.total_price)}</span></div>
                <dl className="details small">
                  <dt>Customer</dt><dd>{o.customer_name}</dd>
                  <dt>Address</dt><dd>{o.delivery_address}</dd>
                  <dt>Courier</dt><dd>{o.courier_name || <span className="muted">not assigned yet</span>}</dd>
                </dl>
              </section>

              <aside className="card">
                <h2>History</h2>
                <ol className="timeline">
                  {(history.data || []).map((record, index) => (
                    <li key={index}>
                      <div>
                        <StatusBadge status={record.new_status} />
                        <div className="muted small">
                          {record.changed_by_username ? `by ${record.changed_by_username} (${record.changed_by_role})` : ""}
                        </div>
                      </div>
                      <span className="muted small">{formatDate(record.changed_at)}</span>
                    </li>
                  ))}
                </ol>
              </aside>
            </div>

            <ReviewSection order={o} onReviewed={refresh} />

            {user.role === "admin" && (
              <section className="card danger-zone">
                <h2>Danger zone</h2>
                <p className="muted small">Only finished (delivered or cancelled) orders can be deleted.</p>
                <button className="btn btn-danger btn-sm" onClick={deleteOrder} disabled={deleting}>Delete order</button>
              </section>
            )}
          </>
        )}
      </PageState>
    </>
  );
}

// Admin: choose a courier who is on shift
function AssignCourier({ orderId, onDone }) {
  const toast = useToast();
  const couriers = useApi("/couriers?is_available=true");
  const [courierId, setCourierId] = useState("");
  const [assign, busy] = useAction(async () => {
    try {
      const updated = await request(`/orders/${orderId}/courier`, { method: "PUT", body: { courier_id: Number(courierId) } });
      toast.success("Courier assigned");
      onDone(updated);
    } catch (err) {
      toast.error(err.message); // 409 busy / not on shift
    }
  });
  return (
    <div className="inline-form compact">
      <select value={courierId} onChange={(e) => setCourierId(e.target.value)}>
        <option value="">Assign a courier...</option>
        {(couriers.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <button className="btn btn-sm" disabled={!courierId || busy} onClick={assign}>Assign</button>
    </div>
  );
}

function ReviewSection({ order, onReviewed }) {
  const { user } = useAuth();
  const review = useApi(order.has_review ? `/orders/${order.id}/review` : null);

  if (order.has_review) {
    return review.data ? (
      <section className="card">
        <h2>Review</h2>
        <Stars value={review.data.rating} />
        <p>{review.data.comment || <span className="muted">No comment</span>}</p>
      </section>
    ) : null;
  }
  if (user.role === "customer" && order.status === "delivered") {
    return <ReviewForm orderId={order.id} onDone={onReviewed} />;
  }
  return null;
}

function ReviewForm({ orderId, onDone }) {
  const toast = useToast();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");

  const [submit, busy] = useAction(async () => {
    setError("");
    try {
      await request(`/orders/${orderId}/review`, { method: "POST", body: { rating, comment } });
      toast.success("Thank you for your review!");
      onDone();
    } catch (err) {
      setError(err.message);
    }
  });

  return (
    <section className="card">
      <h2>How was your food?</h2>
      <Alert>{error}</Alert>
      <form className="form" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <div className="star-picker" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button type="button" key={value} className={value <= rating ? "on" : ""} onClick={() => setRating(value)}
              aria-label={`${value} stars`}>★</button>
          ))}
        </div>
        <textarea placeholder="Comment (optional)" value={comment} maxLength={500} onChange={(e) => setComment(e.target.value)} />
        <button className="btn" disabled={busy}>{busy ? "Sending..." : "Send review"}</button>
      </form>
    </section>
  );
}
