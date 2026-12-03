import { request } from "../api";
import { useAuth } from "../AuthContext";
import { useAction } from "../hooks";
import { useToast } from "../ToastContext";
import { ACTION_LABELS, NEXT_STATUSES, STATUSES_BY_ROLE } from "../utils";

// The buttons a user may press for an order, depending on the role and the order status:
//   customer -> Cancel          owner -> Confirm / Start preparing / Cancel
//   courier  -> Take / Picked up / Delivered          admin -> everything
// The backend checks the same rules again (403 for the wrong role, 409 for a wrong status).
export default function OrderActions({ order, onChanged }) {
  const { user } = useAuth();
  const toast = useToast();

  const [run, busy] = useAction(async (path, method, body, text) => {
    try {
      const updated = await request(path, { method, body });
      toast.success(text);
      onChanged?.(updated);
    } catch (err) {
      toast.error(err.message);
      onChanged?.(); // reload: someone else may have changed the order
    }
  });

  const allowedForRole = STATUSES_BY_ROLE[user.role] || [];
  let statuses = NEXT_STATUSES[order.status].filter((status) => allowedForRole.includes(status));

  if (user.role === "courier") {
    // A courier moves only their own delivery
    statuses = order.courier_id === user.courier_id ? statuses : [];
  }
  if (!order.courier_id) {
    statuses = statuses.filter((status) => status !== "delivering"); // the food needs a courier first
  }

  const canTake =
    user.role === "courier" && !order.courier_id && ["confirmed", "preparing"].includes(order.status);

  function changeStatus(status) {
    if (status === "cancelled" && !window.confirm(`Cancel order #${order.id}?`)) return;
    run(`/orders/${order.id}/status`, "PATCH", { status }, `Order #${order.id}: ${status}`);
  }

  if (!statuses.length && !canTake) return null;

  return (
    <>
      {canTake && (
        <button className="btn btn-sm" disabled={busy}
          onClick={() => run(`/orders/${order.id}/courier`, "PUT", {}, `You took order #${order.id}`)}>
          Take this order
        </button>
      )}
      {statuses.map((status) => (
        <button
          key={status}
          className={`btn btn-sm ${status === "cancelled" ? "btn-danger-outline" : ""}`}
          disabled={busy}
          onClick={() => changeStatus(status)}
        >
          {ACTION_LABELS[status]}
        </button>
      ))}
    </>
  );
}
