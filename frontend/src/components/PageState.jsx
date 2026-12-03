// The states every page that loads data can be in: loading, error, empty.

export function Loading({ text = "Loading..." }) {
  return (
    <div className="state">
      <span className="spinner" aria-hidden="true" />
      <span className="muted">{text}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="alert alert-error row-between">
      <span>{message}</span>
      {onRetry && <button className="btn btn-light btn-sm" onClick={() => onRetry()}>Try again</button>}
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="state empty card">
      <strong>{title}</strong>
      {children && <span className="muted small">{children}</span>}
    </div>
  );
}

// Shows loading / error first, and the children only when the data is there
export function PageState({ loading, error, onRetry, children }) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (loading) return <Loading />;
  return children;
}
