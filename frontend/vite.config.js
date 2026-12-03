import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite: the development server (npm run dev) and the production build (npm run build)
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});
