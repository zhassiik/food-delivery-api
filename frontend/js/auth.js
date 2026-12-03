// Login, registration and "who is logged in".

import { getToken, removeToken, request, saveToken } from "./api.js";

// The start page of each role after logging in
export const HOME_BY_ROLE = {
  customer: "index.html",
  owner: "owner.html",
  courier: "courier.html",
  admin: "admin.html",
};

// Asks the backend who owns the saved token. Returns the user object or null (guest).
export async function getCurrentUser() {
  if (!getToken()) {
    return null;
  }
  try {
    return await request("/auth/me");
  } catch {
    removeToken(); // expired or invalid token
    return null;
  }
}

// loginName = the email OR the username. The login form field is always called "username".
export async function login(loginName, password) {
  const data = await request("/auth/login", { method: "POST", form: { username: loginName, password } });
  saveToken(data.access_token);
  return request("/auth/me");
}

// Sign up, then log in right away, so the user does not type the password twice
export async function register(fields) {
  await request("/auth/register", { method: "POST", body: fields });
  return login(fields.email, fields.password);
}

export function logout() {
  removeToken();
  location.href = "login.html";
}
