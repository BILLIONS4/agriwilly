import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import path from "node:path";

// "npm run build" : site classique (dossier dist/) ; "npm run build:unfichier" : une seule page HTML autonome
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "unfichier" ? [viteSingleFile()] : [])],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  build: { outDir: mode === "unfichier" ? "dist-unfichier" : "dist", assetsInlineLimit: mode === "unfichier" ? 100000000 : 4096 },
}));
