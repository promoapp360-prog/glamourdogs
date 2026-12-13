import { useEffect, useState, type FormEvent } from "react";
import { Link, Route, Switch, useLocation, useParams } from "wouter";
import { BellRing, CalendarDays, Lock, LogOut, Megaphone, Settings as SettingsIcon, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { Logo, Spinner, toast } from "@/components/ui";
import Customers from "./Customers";
import CustomerDetail from "./CustomerDetail";
import Notifications from "./Notifications";
import SettingsPage from "./SettingsPage";
import Bacheca from "./Bacheca";
import Agenda from "./Agenda";

export default function Admin() {
  const [admin, setAdmin] = useState<boolean | null>(null);
  useEffect(() => { api<{ admin: boolean }>("/api/admin/session").then((r) => setAdmin(r.admin)).catch(() => setAdmin(false)); }, []);
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", "#2B2233");
    return () => meta?.setAttribute("content", "#714B8F");
  }, []);

  if (admin === null) return <div className="grid min-h-dvh place-items-center text-plum"><Spinner className="h-8 w-8" /></div>;
  if (!admin) return <Login onOk={() => setAdmin(true)} />;
  return <Shell onLogout={() => setAdmin(false)} />;
}

function Login({ onOk }: { onOk: () => void }) {
  const { settings } = useSettings();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try { await api("/api/admin/login", { body: { pin } }); onOk(); }
    catch (err: any) { setError(err.message); setPin(""); }
    finally { setBusy(false); }
  }
  return (
    <div className="grid min-h-dvh place-items-center bg-ink px-6">
      <form onSubmit={submit} className="w-full max-w-sm text-center">
        <div className="mx-auto w-fit"><Logo src={settings?.logoDataUrl} name={settings?.businessName ?? ""} size={64} /></div>
        <h1 className="mt-4 font-display text-2xl font-semibold text-cream">Area riservata</h1>
        <p className="text-cream/60">{settings?.businessName}</p>
        <label htmlFor="pin" className="sr-only">Password amministratore</label>
        <div className="relative mt-8">
          <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input id="pin" type="password" autoComplete="current-password" autoFocus placeholder="Password"
            className="field pl-12 text-center text-lg" value={pin} onChange={(e) => setPin(e.target.value)} />
        </div>
        {error && <p className="mt-3 text-sm font-bold text-rose" role="alert">{error}</p>}
        <button className="btn-primary mt-4 w-full" disabled={busy || pin.length < 1}>{busy ? <Spinner className="h-5 w-5" /> : "Entra"}</button>
        <Link href="~/" className="mt-6 inline-block text-sm text-cream/50 underline">Torna alla tessera cliente</Link>
      </form>
    </div>
  );
}

function QrRedirect() {
  const { token } = useParams<{ token: string }>();
  const [, navigate] = useLocation();
  useEffect(() => {
    api<{ id: number }>(`/api/admin/customers/by-qr/${token}`)
      .then((r) => navigate(`/cliente/${r.id}`, { replace: true }))
      .catch((e) => { toast(e.message, "err"); navigate("/", { replace: true }); });
  }, [token, navigate]);
  return <div className="grid py-24 place-items-center text-plum"><Spinner className="h-8 w-8" /></div>;
}

function Shell({ onLogout }: { onLogout: () => void }) {
  const { settings } = useSettings();
  const [loc] = useLocation();
  const tabs = [
    { href: "/", label: "Agenda", Icon: CalendarDays, active: loc === "/" },
    { href: "/clienti", label: "Clienti", Icon: Users, active: loc.startsWith("/client") },
    { href: "/bacheca", label: "Bacheca", Icon: Megaphone, active: loc.startsWith("/bacheca") },
    { href: "/avvisi", label: "Notifiche", Icon: BellRing, active: loc.startsWith("/avvisi") },
    { href: "/impostazioni", label: "Altro", Icon: SettingsIcon, active: loc.startsWith("/impostazioni") },
  ];
  return (
    <div className="mx-auto min-h-dvh max-w-2xl pb-28">
      <header className="sticky top-0 z-30 bg-ink text-cream safe-top">
        <div className="flex items-center gap-3 px-4 py-3">
          <Logo src={settings?.logoDataUrl} name={settings?.businessName ?? ""} size={36} />
          <div className="flex-1 min-w-0">
            <p className="font-display font-semibold leading-tight truncate">{settings?.businessName}</p>
            <p className="text-xs text-cream/60">Agenda e fidelity</p>
          </div>
          <button className="grid h-11 w-11 place-items-center rounded-xl hover:bg-white/10" aria-label="Esci" onClick={async () => {
            await api("/api/admin/logout", { body: {} }).catch(() => {});
            onLogout();
          }}><LogOut className="h-5 w-5" /></button>
        </div>
      </header>

      <Switch>
        <Route path="/" component={Agenda} />
        <Route path="/clienti" component={Customers} />
        <Route path="/cliente/:id" component={CustomerDetail} />
        <Route path="/c/:token" component={QrRedirect} />
        <Route path="/avvisi" component={Notifications} />
        <Route path="/bacheca" component={Bacheca} />
        <Route path="/impostazioni" component={SettingsPage} />
        <Route><Agenda /></Route>
      </Switch>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-white/95 backdrop-blur safe-bottom" aria-label="Sezioni">
        <div className="mx-auto flex max-w-2xl">
          {tabs.map(({ href, label, Icon, active }) => (
            <Link key={href} href={href} className={`flex flex-1 flex-col items-center gap-0.5 pt-2.5 pb-1 text-xs font-bold ${active ? "text-plum" : "text-muted"}`}
              aria-current={active ? "page" : undefined}>
              <span className={`grid h-8 w-12 place-items-center rounded-full ${active ? "bg-blush" : ""}`}><Icon className="h-5 w-5" /></span>
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
