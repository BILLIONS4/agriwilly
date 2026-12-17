import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import "./theme.css";
import App from "./App";
import { StoreProvider } from "@/lib/store";
import { ToastProvider } from "@/components/ui";
import { PeriodeProvider } from "@/lib/periode";
import { demarrerPwa } from "@/lib/pwa";
import { demarrerCartesMobiles } from "@/lib/cartesMobiles";
import { appliquerTheme, lireTheme } from "@/lib/theme";

// Thème appliqué avant le premier affichage (pas de flash clair)
appliquerTheme(lireTheme());
import { BandeauMiseAJour } from "@/components/pwa";

// Application installable et utilisable hors connexion (sauf dans la version « fichier unique »)
demarrerPwa();
// Sur téléphone, les tableaux s'affichent en cartes
demarrerCartesMobiles();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StoreProvider>
      <ToastProvider>
        <PeriodeProvider>
          <App />
          <BandeauMiseAJour />
        </PeriodeProvider>
      </ToastProvider>
    </StoreProvider>
  </StrictMode>,
);
