import { PROGRESS_STEPS } from "../utils";

const LABELS = {
  pending: "Placed",
  confirmed: "Confirmed",
  preparing: "Preparing",
  delivering: "On the way",
  delivered: "Delivered",
};

// A step-by-step bar: Placed -> Confirmed -> Preparing -> On the way -> Delivered
export default function OrderProgress({ status }) {
  if (status === "cancelled") {
    return <div className="alert alert-warning">This order was cancelled.</div>;
  }
  const current = PROGRESS_STEPS.indexOf(status);
  return (
    <ol className="progress">
      {PROGRESS_STEPS.map((step, index) => (
        <li key={step} className={index < current ? "done" : index === current ? "current" : ""}>
          <span className="dot">{index < current ? "✓" : index + 1}</span>
          <span className="small">{LABELS[step]}</span>
        </li>
      ))}
    </ol>
  );
}
