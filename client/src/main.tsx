import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { SettingsProvider } from "./lib/settings";
import { registerSW } from "./lib/pwa";
import { startUpdateChecks } from "./lib/updates";
import "./index.css";

registerSW();
startUpdateChecks();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SettingsProvider>
      <App />
    </SettingsProvider>
  </StrictMode>,
);
