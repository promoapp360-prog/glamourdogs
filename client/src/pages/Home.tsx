import { useCallback, useEffect, useState } from "react";
import { api, type CustomerDTO } from "@/lib/api";
import { Onboarding } from "./Onboarding";
import { CardView } from "./CardView";
import { Spinner, toast } from "@/components/ui";

/** Il manifest con il pass personale fa sì che l'app installata si apra già sulla tessera */
function setAppManifest(token?: string) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (link) link.href = token ? `/manifest.webmanifest?t=${encodeURIComponent(token)}` : "/manifest.webmanifest";
}

export default function Home() {
  const [customer, setCustomer] = useState<CustomerDTO | null | undefined>(undefined);
  const [justJoined, setJustJoined] = useState(false);

  useEffect(() => {
    (async () => {
      // app appena installata: entra con il pass personale, poi lo toglie dall'indirizzo
      const token = new URLSearchParams(location.search).get("app");
      if (token) {
        history.replaceState(null, "", "/");
        try { await api("/api/auth/app", { body: { token } }); } catch { /* si entra col numero */ }
      }
      try {
        const r = await api<{ customer: CustomerDTO; appToken?: string }>("/api/me");
        setCustomer(r.customer);
        setAppManifest(r.appToken);
      } catch { setCustomer(null); }
    })();
  }, []);

  const logout = useCallback(() => { setCustomer(null); setAppManifest(undefined); }, []);

  if (customer === undefined) {
    return <div className="grid min-h-dvh place-items-center text-plum"><Spinner className="h-8 w-8" /></div>;
  }
  if (!customer) {
    return <Onboarding onLogged={(c, isNew) => {
      setCustomer(c);
      api<{ appToken?: string }>("/api/me").then((r) => setAppManifest(r.appToken)).catch(() => {});
      setJustJoined(true);
      toast(isNew ? `Ciao ${c.firstName}, la tua tessera è pronta 🐾` : `Che bello rivederti, ${c.firstName}!`);
      window.scrollTo(0, 0);
    }} />;
  }
  return <CardView initial={customer} onLogout={logout} justJoined={justJoined} />;
}
