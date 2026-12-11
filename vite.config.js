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
        manualChunks(id) {
          if (id.includes("node_modules/pdf-lib") || id.includes("node_modules/pdfjs-dist")) {
            return "vendor-pdf";
          }
          if (id.includes("node_modules/xlsx")) {
            return "vendor-xlsx";
          }
        },
      },
    },
  },
});