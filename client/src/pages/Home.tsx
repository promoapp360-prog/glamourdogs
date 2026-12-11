import { useCallback, useEffect, useState } from "react";
import { api, type CustomerDTO } from "@/lib/api";
import { Onboarding } from "./Onboarding";
import { CardView } from "./CardView";
import { Spinner, toast } from "@/components/ui";

export default function Home() {
  const [customer, setCustomer] = useState<CustomerDTO | null | undefined>(undefined);
  const [justJoined, setJustJoined] = useState(false);

  useEffect(() => {
    api<{ customer: CustomerDTO }>("/api/me")
      .then((r) => setCustomer(r.customer))
      .catch(() => setCustomer(null));
  }, []);

  const logout = useCallback(() => setCustomer(null), []);

  if (customer === undefined) {
    return <div className="grid min-h-dvh place-items-center text-plum"><Spinner className="h-8 w-8" /></div>;
  }
  if (!customer) {
    return <Onboarding onLogged={(c, isNew) => {
      setCustomer(c);
      setJustJoined(true);
      toast(isNew ? `Ciao ${c.firstName}, la tua tessera è pronta 🐾` : `Che bello rivederti, ${c.firstName}!`);
      window.scrollTo(0, 0);
    }} />;
  }
  return <CardView initial={customer} onLogout={logout} justJoined={justJoined} />;
}
