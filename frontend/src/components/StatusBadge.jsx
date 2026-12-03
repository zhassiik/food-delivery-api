// A coloured label for an order status: pending, confirmed, preparing, delivering, delivered, cancelled
export default function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{status}</span>;
}
