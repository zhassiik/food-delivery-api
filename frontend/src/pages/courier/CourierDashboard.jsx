import { request } from "../../api";
import { StatCard } from "../../components/Charts";
import OrderActions from "../../components/OrderActions";
import OrderCard from "../../components/OrderCard";
import { Empty, PageState } from "../../components/PageState";
import { useAction, useApi } from "../../hooks";
import { useToast } from "../../ToastContext";
import { formatPrice } from "../../utils";

// The courier's screen: shift on/off, the current delivery, and orders waiting for a courier.
export default function CourierDashboard() {
  const toast = useToast();
  const me = useApi("/couriers/me");
  // The backend returns only MY deliveries for a courier
  const mine = useApi("/orders?limit=100", { poll: 10000 });
  const available = useApi(me.data?.is_available ? "/orders/available" : null, { poll: 10000 });

  const current = (mine.data || []).find((o) => ["confirmed", "preparing", "delivering"].includes(o.status));
  const delivered = (mine.data || []).filter((o) => o.status === "delivered");
  const earned = delivered.reduce((sum, o) => sum + o.delivery_fee, 0);

  function reloadAll() {
    mine.reload({ silent: true });
    available.reload({ silent: true });
  }

  const [toggleShift, switching] = useAction(async () => {
    try {
      const updated = await request("/couriers/me", { method: "PATCH", body: { is_available: !me.data.is_available } });
      me.setData(updated);
      toast.success(updated.is_available ? "Your shift has started" : "Your shift has ended");
    } catch (err) {
      toast.error(err.message); // 409: cannot end the shift during a delivery
    }
  });

  return (
    <PageState loading={me.loading} error={me.error} onRetry={me.reload}>
      {me.data && (
        <>
          <div className="page-header">
            <div>
              <h1>Hi, {me.data.name.split(" ")[0]}!</h1>
              <p className="muted small">New orders appear here automatically.</p>
            </div>
            <button className={`btn ${me.data.is_available ? "btn-light" : ""}`} onClick={toggleShift} disabled={switching}>
              {me.data.is_available ? "End shift" : "Start shift"}
            </button>
          </div>

          <div className="stat-grid">
            <StatCard label="Status" value={me.data.is_available ? "On shift" : "Off shift"} />
            <StatCard label="Delivered" value={delivered.length} />
            <StatCard label="Delivery fees" value={formatPrice(earned)} />
          </div>

          <h2 className="section-title">Current delivery</h2>
          {current ? (
            <OrderCard order={current} showCustomer>
              <OrderActions order={current} onChanged={reloadAll} />
              <span className="muted small">Deliver to: {current.delivery_address}</span>
            </OrderCard>
          ) : (
            <Empty title="No active delivery">Take one of the orders below.</Empty>
          )}

          <h2 className="section-title">Waiting for a courier</h2>
          {!me.data.is_available ? (
            <Empty title="You are off shift">Start your shift to see and take orders.</Empty>
          ) : (
            <PageState loading={available.loading && !available.data} error={available.error}>
              {available.data?.length === 0 && <Empty title="No orders right now">We will show them here as soon as restaurants confirm them.</Empty>}
              <div className="list">
                {(available.data || []).map((order) => (
                  <OrderCard key={order.id} order={order} link={false}>
                    {!current && <OrderActions order={order} onChanged={reloadAll} />}
                    <span className="muted small">to {order.delivery_address}</span>
                  </OrderCard>
                ))}
              </div>
            </PageState>
          )}
        </>
      )}
    </PageState>
  );
}
