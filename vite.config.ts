import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Entra ID sign-in redirects to http://localhost:3000 in development (see src/authConfig.ts).
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
  // Keep the same output folder as before, so the Netlify publish directory doesn't change.
  build: { outDir: "build" },
});
