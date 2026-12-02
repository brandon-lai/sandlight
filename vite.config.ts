import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
  build: {
    rollupOptions: {
      // tools/ holds dev-only pages that render the stills; they are never built
      input: {
        main: path.resolve(import.meta.dirname, "index.html"),
        notFound: path.resolve(import.meta.dirname, "404.html"),
      },
    },
  },
})
