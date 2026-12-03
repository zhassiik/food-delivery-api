// Small helpers used on every page: formatting, pieces of HTML, messages.

export function $(selector, parent = document) {
  return parent.querySelector(selector);
}

// IMPORTANT for security: text from the database (names, comments ...) is put into the page with
// innerHTML. escapeHtml turns "<script>" into harmless text, so nobody can inject code (XSS).
export function escapeHtml(value) {
  const replacements = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (char) => replacements[char]);
}

// Prices are in tenge: 1650 -> "1 650 ₸"
const tenge = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });

export function formatPrice(value) {
  return `${tenge.format(Number(value))} ₸`;
}

export function formatDate(value) {
  return new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

// "5 min ago", "2 h ago" ...
export function timeAgo(value) {
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

// ?id=5 in the address -> getParam("id") === "5"
export function getParam(name) {
  return new URLSearchParams(location.search).get(name);
}

// groupBy(menu, "category") -> [["Бургерлер", [...]], ["Сусындар", [...]]]
export function groupBy(list, key) {
  const groups = new Map();
  for (const element of list) {
    const name = element[key];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(element);
  }
  return [...groups.entries()];
}

// ---------- pieces of HTML ----------

export function statusBadge(status) {
  return `<span class="badge badge-${status}">${status}</span>`;
}

export function roleBadge(role) {
  return `<span class="role role-${role}">${role}</span>`;
}

// ★★★★☆
export function stars(value) {
  const full = Math.round(value);
  return `<span class="stars">${"★".repeat(full)}<span class="stars-off">${"★".repeat(5 - full)}</span></span>`;
}

export function loadingHtml(text = "Loading...") {
  return `<div class="state"><span class="spinner"></span><span class="muted">${text}</span></div>`;
}

export function errorHtml(message) {
  return message ? `<div class="alert alert-error">${escapeHtml(message)}</div>` : "";
}

export function alertHtml(type, message) {
  return `<div class="alert alert-${type}">${escapeHtml(message)}</div>`;
}

export function emptyHtml(title, text = "") {
  return `<div class="state empty card"><strong>${title}</strong><span class="muted small">${text}</span></div>`;
}

export function statCard(label, value, hint = "") {
  return `
    <div class="card stat-card">
      <span class="muted small">${label}</span>
      <span class="stat-value">${value}</span>
      ${hint ? `<span class="muted small">${hint}</span>` : ""}
    </div>`;
}

// Horizontal bars made with CSS: rows = [{label, value, text, className}]
export function barList(rows, empty = "No data yet.") {
  if (!rows.length) return `<p class="muted small">${empty}</p>`;
  const max = Math.max(...rows.map((row) => row.value), 1);
  return `<div class="bar-list">${rows
    .map(
      (row) => `
      <div class="bar-row">
        <span class="bar-label">${escapeHtml(row.label)}</span>
        <span class="bar-track"><span class="bar-fill ${row.className || ""}" style="width: ${(row.value / max) * 100}%"></span></span>
        <span class="bar-value small">${row.text ?? row.value}</span>
      </div>`,
    )
    .join("")}</div>`;
}

// ---------- behaviour ----------

// A small message in the corner that disappears after 4 seconds
export function toast(type, text) {
  let box = $("#toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    box.className = "toasts";
    document.body.append(box);
  }
  const element = document.createElement("div");
  element.className = `toast toast-${type}`;
  element.textContent = text;
  element.addEventListener("click", () => element.remove());
  box.append(element);
  setTimeout(() => element.remove(), 4000);
}

// Disables the button while the request runs, so a double click cannot send it twice
export async function whileBusy(button, action) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    await action();
  } finally {
    button.disabled = false;
  }
}

// Waits until the user stops typing (350 ms), so we do not send a request for every letter
export function debounce(callback, delay = 350) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(...args), delay);
  };
}

// Runs callback every `ms` milliseconds, but not while the browser tab is hidden
export function every(ms, callback) {
  return setInterval(() => {
    if (!document.hidden) callback();
  }, ms);
}

// Reads all fields of a <form> into an object: {email: "...", password: "..."}
export function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}
