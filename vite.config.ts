import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/tape-to-cart/",
  plugins: [react()],
  server: {
    port: 5176,
  },
});
