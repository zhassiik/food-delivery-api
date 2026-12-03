// Simple charts made only with HTML and CSS (no chart library needed)

// A big number with a label
export function StatCard({ label, value, hint }) {
  return (
    <div className="card stat-card">
      <span className="muted small">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="muted small">{hint}</span>}
    </div>
  );
}

// Horizontal bars: rows = [{label, value, text}]
export function BarList({ rows, empty = "No data yet." }) {
  if (!rows.length) return <p className="muted small">{empty}</p>;
  const max = Math.max(...rows.map((row) => row.value), 1);
  return (
    <div className="bar-list">
      {rows.map((row) => (
        <div key={row.label} className="bar-row">
          <span className="bar-label">{row.label}</span>
          <span className="bar-track">
            <span className={`bar-fill ${row.className || ""}`} style={{ width: `${(row.value / max) * 100}%` }} />
          </span>
          <span className="bar-value small">{row.text ?? row.value}</span>
        </div>
      ))}
    </div>
  );
}
