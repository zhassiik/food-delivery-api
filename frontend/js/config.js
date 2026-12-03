// Where the FastAPI backend runs.
//
// - Opened from "python3 -m http.server 5173": the backend is a separate server on port 8000.
// - Opened from the FastAPI server itself (http://localhost:8000 or the Render address online):
//   the site and the API share one address, so requests go to the same origin ("" = same address).

export const IS_LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);

export const API_URL = location.port === "5173" ? `http://${location.hostname}:8000` : "";
