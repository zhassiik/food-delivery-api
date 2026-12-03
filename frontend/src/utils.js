// Small helpers used on several pages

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

// The same transition rules as ALLOWED_TRANSITIONS in the backend (order_service.py)
export const NEXT_STATUSES = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["delivering"],
  delivering: ["delivered"],
  delivered: [],
  cancelled: [],
};

// Which status each role may set (STATUSES_BY_ROLE in the backend).
// Only used to show the right buttons: the backend checks everything again.
export const STATUSES_BY_ROLE = {
  customer: ["cancelled"],
  owner: ["confirmed", "preparing", "cancelled"],
  courier: ["delivering", "delivered"],
  admin: ["confirmed", "preparing", "delivering", "delivered", "cancelled"],
};

export const ALL_STATUSES = ["pending", "confirmed", "preparing", "delivering", "delivered", "cancelled"];
export const ACTIVE_STATUSES = ["pending", "confirmed", "preparing", "delivering"];
export const PROGRESS_STEPS = ["pending", "confirmed", "preparing", "delivering", "delivered"];

// Button text for a status change
export const ACTION_LABELS = {
  confirmed: "Confirm",
  preparing: "Start preparing",
  delivering: "Picked up",
  delivered: "Delivered",
  cancelled: "Cancel order",
};

// Group a list by a key: groupBy(menu, "category") -> [["Burgers", [...]], ["Drinks", [...]]]
export function groupBy(list, key) {
  const groups = new Map();
  for (const element of list) {
    const name = element[key];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(element);
  }
  return [...groups.entries()];
}
