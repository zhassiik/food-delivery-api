// A red (error) or green (success) message box. Shows nothing when there is no message.
export default function Alert({ type = "error", children }) {
  if (!children) {
    return null;
  }
  return <div className={`alert alert-${type}`}>{children}</div>;
}
