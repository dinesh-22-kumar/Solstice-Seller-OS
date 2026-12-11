import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  devtools: {
    apply: "serve",
  },
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-pdf": ["pdf-lib", "pdfjs-dist"],
          "vendor-xlsx": ["xlsx"],
        },
      },
    },
  },
});