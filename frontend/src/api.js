// All communication with the FastAPI backend goes through this file.

// The backend address comes from the .env file (VITE_API_URL).
// Vite puts its value into the code when the app is built.
export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

const TOKEN_KEY = "food_delivery_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken() {
  localStorage.removeItem(TOKEN_KEY);
}

// An error from the API: keeps the HTTP status code (401, 403, 404, 409, 422 ...) and a readable message
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// FastAPI returns errors as {"detail": "..."}.
// For 422 (validation) the detail is a list: [{"loc": ["body", "email"], "msg": "..."}, ...]
function errorMessage(data, status) {
  const detail = data && data.detail;
  if (typeof detail === "string") {
    return detail;
  }
  if (Array.isArray(detail)) {
    return detail
      .map((error) => {
        const field = error.loc ? error.loc[error.loc.length - 1] : "";
        return field ? `${field}: ${error.msg}` : error.msg;
      })
      .join("; ");
  }
  return `Request failed (HTTP ${status})`;
}

// Builds "?search=pizza&sort=rating" from an object; empty values are skipped.
//   withQuery("/restaurants", { search: "pizza", is_open: "" })  ->  "/restaurants?search=pizza"
export function withQuery(path, params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      query.append(key, value);
    }
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

// The main helper: sends a request and returns the JSON answer, or throws ApiError.
//   request("/restaurants")
//   request("/orders", { method: "POST", body: { restaurant_id: 1, items: [...] } })
export async function request(path, { method = "GET", body, form } = {}) {
  const headers = {};

  // JWT: every request carries the token, so the backend knows who is asking
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let requestBody;
  if (form) {
    // /auth/login expects an OAuth2 form, not JSON
    requestBody = new URLSearchParams(form);
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    requestBody = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(API_URL + path, { method, headers, body: requestBody });
  } catch {
    // fetch fails only when the server cannot be reached at all (offline, wrong address, CORS)
    throw new ApiError(0, "Cannot reach the server. Check your connection and try again.");
  }

  // 204 No Content (after DELETE) has no body
  if (response.status === 204) {
    return null;
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    // 401 while we had a token: it expired or is invalid -> log out everywhere
    if (response.status === 401 && token) {
      removeToken();
      window.dispatchEvent(new Event("auth-expired"));
    }
    throw new ApiError(response.status, errorMessage(data, response.status));
  }

  return data;
}
