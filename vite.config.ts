import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import path from "node:path";
import fs from "node:fs";
import type { Plugin } from "vite";

// Service worker : numéro de version et liste des fichiers à garder hors connexion (code et styles)
// Vercel : le dossier dist/ reçoit un vercel.json réduit aux en-têtes et au routage,
// pour déployer le site déjà construit (vercel deploy depuis dist/) avec les mêmes protections
function configVercel(): Plugin {
  return {
    name: "ppm-vercel",
    apply: "build",
    writeBundle(opts) {
      const racine = path.resolve(__dirname, "vercel.json");
      if (!fs.existsSync(racine)) return;
      const c = JSON.parse(fs.readFileSync(racine, "utf8"));
      const site = { $schema: c.$schema, cleanUrls: false, rewrites: c.rewrites, headers: c.headers };
      fs.writeFileSync(path.join(opts.dir ?? "dist", "vercel.json"), JSON.stringify(site, null, 2) + "\n");
    },
  };
}

function serviceWorker(): Plugin {
  return {
    name: "ppm-service-worker",
    apply: "build",
    writeBundle(opts, bundle) {
      const dir = opts.dir ?? "dist";
      const sw = path.join(dir, "sw.js");
      if (!fs.existsSync(sw)) return;
      // Tout le code des pages (Excel compris) et les polices latines ; la 3D et l'export PowerPoint
      // et les alphabets non latins ne sont mis en cache qu'au premier usage, pour ménager les forfaits mobiles
      const lourd = /(three|exportPptx|pptxgen)/i, horsLatin = /(cyrillic|greek|vietnamese|latin-ext|-ext-)/i;
      const fichiers = Object.keys(bundle).filter((f) => /^assets\/.+\.(js|css|woff2)$/.test(f) && !lourd.test(f) && !horsLatin.test(f)).map((f) => "/" + f);
      const version = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
      const code = fs.readFileSync(sw, "utf8").replace("__VERSION__", version).replace("self.__PRECACHE__ || []", JSON.stringify(fichiers));
      fs.writeFileSync(sw, code);
    },
  };
}

// "npm run build" : site classique (dossier dist/) ; "npm run build:unfichier" : une seule page HTML autonome
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "unfichier" ? [viteSingleFile()] : [serviceWorker(), configVercel()])],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  build: { outDir: mode === "unfichier" ? "dist-unfichier" : "dist", assetsInlineLimit: mode === "unfichier" ? 100000000 : 4096 },
}));
