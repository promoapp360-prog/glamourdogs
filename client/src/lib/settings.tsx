import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { PublicSettings } from "@shared/api";
import { api } from "./api";

interface Ctx { settings: PublicSettings | null; reload: () => Promise<void> }
const SettingsCtx = createContext<Ctx>({ settings: null, reload: async () => {} });

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const reload = useCallback(async () => {
    try {
      const s = await api<PublicSettings>("/api/settings");
      setSettings(s);
      localStorage.setItem("gd.settings", JSON.stringify(s));
    } catch {
      const cached = localStorage.getItem("gd.settings");
      if (cached) setSettings(JSON.parse(cached));
    }
  }, []);
  useEffect(() => {
    const cached = localStorage.getItem("gd.settings");
    if (cached) try { setSettings(JSON.parse(cached)); } catch { /* ignora */ }
    reload();
  }, [reload]);
  useEffect(() => {
    if (settings) document.title = `${settings.businessName} – Fidelity Card`;
  }, [settings]);
  return <SettingsCtx.Provider value={{ settings, reload }}>{children}</SettingsCtx.Provider>;
}

export const useSettings = () => useContext(SettingsCtx);
