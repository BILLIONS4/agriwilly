import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
import { StoreProvider } from "@/lib/store";
import { ToastProvider } from "@/components/ui";
import { PeriodeProvider } from "@/lib/periode";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StoreProvider>
      <ToastProvider>
        <PeriodeProvider>
          <App />
        </PeriodeProvider>
      </ToastProvider>
    </StoreProvider>
  </StrictMode>,
);

// Application installable et utilisable hors connexion (sauf dans la version « fichier unique »)
if ("serviceWorker" in navigator && location.protocol === "https:" && import.meta.env.MODE !== "unfichier") {
  addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
