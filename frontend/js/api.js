// All communication with the FastAPI backend goes through this file (fetch + async/await + JSON).

import { API_URL } from "./config.js";

const TOKEN_KEY = "food_delivery_token";

// The JWT token is kept in localStorage, so the user stays logged in after a page reload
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

// Builds "/restaurants?search=pizza&sort=rating" from an object. Empty values are skipped.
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
//   await request("/restaurants")
//   await request("/orders", { method: "POST", body: { restaurant_id: 1, items: [...] } })
export async function request(path, { method = "GET", body, form } = {}) {
  const headers = {};

  // JWT: every request carries the token, so the backend knows who is asking
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let requestBody;
  if (form) {
    // /auth/login expects an HTML-form style body, not JSON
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
    throw new ApiError(0, "Cannot reach the server. Check that the backend is running and try again.");
  }

  // 204 No Content (after DELETE) has no body
  if (response.status === 204) {
    return null;
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    // 401 while we had a token: it expired or the user was deleted -> log out and go to the login page
    if (response.status === 401 && token) {
      removeToken();
      if (path !== "/auth/me") {
        const here = location.pathname.split("/").pop() + location.search;
        location.href = `login.html?expired=1&next=${encodeURIComponent(here)}`;
      }
    }
    throw new ApiError(response.status, errorMessage(data, response.status));
  }

  return data;
}
