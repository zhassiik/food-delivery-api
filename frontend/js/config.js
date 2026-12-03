// Where the FastAPI backend runs.
// On your computer the backend is http://localhost:8000.
// Online (after deployment) change ONLINE_API_URL to your Render address.

const ONLINE_API_URL = "https://food-delivery-api.onrender.com";

export const IS_LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);

export const API_URL = IS_LOCAL ? "http://localhost:8000" : ONLINE_API_URL;
