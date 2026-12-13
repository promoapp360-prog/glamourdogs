import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CalendarClock, LogOut, QrCode as QrIcon, X } from "lucide-react";
import { api, type CustomerDTO, type NotificationDTO } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { waLink, timeAgo } from "@/lib/format";
import { formatRomeDateTime } from "@shared/hours";
import { renderTemplate } from "@shared/rules";
import { StampGrid, ProgressLine } from "@/components/StampCard";
import { QrCode } from "@/components/QrCode";
import { InfoSection } from "@/components/InfoSection";
import { InstallBanner, PushBanner } from "@/components/Banners";
import { AnnouncementsBoard } from "@/components/Announcements";
import { INSTALL_SNOOZE, PUSH_SNOOZE } from "@/components/InstallPopup";
import { InstallBar, PushBar } from "@/components/NudgeBar";
import { getPushState, installMode, snoozed } from "@/lib/pwa";
import { Footer, Logo, PawIcon, Sheet, toast } from "@/components/ui";
import { WhatsAppIcon } from "@/components/icons";

interface Me { customer: CustomerDTO; unread: number; pushDevices: number }

export function CardView({ initial, onLogout, justJoined = false }: { initial: CustomerDTO; onLogout: () => void; justJoined?: boolean }) {
  const { settings } = useSettings();
  const [me, setMe] = useState<Me>({ customer: initial, unread: 0, pushDevices: 0 });
  const [prevPoints, setPrevPoints] = useState(initial.points);
  const [bellOpen, setBellOpen] = useState(() => new URLSearchParams(location.search).has("notifiche"));
  const [qrOpen, setQrOpen] = useState(false);
  const [items, setItems] = useState<NotificationDTO[] | null>(null);
  const [popup, setPopup] = useState<"install" | "push" | null>(null);
  const [pushKey, setPushKey] = useState(0);
  const [alert, setAlert] = useState<NotificationDTO | null>(null);
  const lastUnread = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const m = await api<Me>("/api/me");
      setMe((old) => { setPrevPoints(old.customer.points); return m; });
      // nuovo avviso arrivato mentre l'app è aperta → riquadro in alto
      if (lastUnread.current !== null && m.unread > lastUnread.current) {
        const list = await api<NotificationDTO[]>("/api/me/notifications");
        if (list[0] && !list[0].readAt) { setAlert(list[0]); navigator.vibrate?.([60, 40, 60]); }
      }
      lastUnread.current = m.unread;
    } catch (e: any) {
      if (e.status === 401) onLogout();
    }
  }, [onLogout]);

  // Popup automatici: prima l'installazione, poi le notifiche
  useEffect(() => {
    const t = setTimeout(async () => {
      const mode = installMode();
      if (mode !== "installed" && mode !== "desktop" && (justJoined || !snoozed(INSTALL_SNOOZE))) return setPopup("install");
      const ps = await getPushState();
      if (ps === "off" && !snoozed(PUSH_SNOOZE)) setPopup("push");
    }, justJoined ? 3400 : 2500);
    return () => clearTimeout(t);
  }, [justJoined]);

  useEffect(() => {
    if (!alert) return;
    const t = setTimeout(() => setAlert(null), 8000);
    return () => clearTimeout(t);
  }, [alert]);

  useEffect(() => {
    refresh();
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    const t = setInterval(refresh, 30_000);
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === "push-received") refresh();
      if (e.data?.type === "open-notifications") setBellOpen(true);
    };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => { document.removeEventListener("visibilitychange", onVis); clearInterval(t); navigator.serviceWorker?.removeEventListener("message", onMsg); };
  }, [refresh]);

  useEffect(() => {
    if (!bellOpen) return;
    api<NotificationDTO[]>("/api/me/notifications").then((n) => {
      setItems(n);
      setAlert(null);
      if (n.some((x) => !x.readAt)) api("/api/me/notifications/read", { body: {} }).then(() => { lastUnread.current = 0; setMe((m) => ({ ...m, unread: 0 })); });
    });
    if (location.search.includes("notifiche")) history.replaceState(null, "", "/");
  }, [bellOpen]);

  if (!settings) return null;
  const c = me.customer;
  // la barra sta sopra al pulsante WhatsApp fisso
  const barBottom = settings.whatsapp ? "bottom-[calc(env(safe-area-inset-bottom,0px)+88px)]" : "bottom-3 safe-bottom";
  const qrValue = `${settings.publicUrl || location.origin}/admin/c/${c.qrToken}`;
  const waText = renderTemplate(settings.whatsappTemplate || "Ciao! Vorrei prenotare un appuntamento.", {
    firstName: c.firstName, lastName: c.lastName, dogName: c.dogName, points: c.points,
    stampsRequired: settings.stampsRequired, reward: settings.rewardDescription, businessName: settings.businessName,
    nextAppointmentAt: c.nextAppointmentAt,
  });
  const hasAppt = c.nextAppointmentAt && new Date(c.nextAppointmentAt) > new Date();

  async function logout() {
    if (!confirm("Vuoi uscire dalla tessera su questo dispositivo? Potrai rientrare con il tuo numero.")) return;
    await api("/api/auth/logout", { body: {} }).catch(() => {});
    onLogout();
  }

  return (
    <div className="mx-auto max-w-lg">
      {/* Barra superiore */}
      <header className="sticky top-0 z-30 bg-cream/90 backdrop-blur safe-top">
        <div className="flex items-center gap-3 px-4 py-3">
          <Logo src={settings.logoDataUrl} name={settings.businessName} size={40} />
          <p className="flex-1 font-display text-lg font-semibold leading-tight truncate">{settings.businessName}</p>
          <button onClick={() => setBellOpen(true)} className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white border border-ink/10"
            aria-label={`Notifiche${me.unread ? `, ${me.unread} non lette` : ""}`}>
            <Bell className="h-6 w-6" />
            {me.unread > 0 && (
              <span className="absolute -right-1 -top-1 grid min-w-6 h-6 place-items-center rounded-full bg-closed px-1.5 text-xs font-extrabold text-white ring-2 ring-cream">
                {me.unread > 9 ? "9+" : me.unread}
              </span>
            )}
          </button>
        </div>
      </header>

      <main className="px-4 space-y-4">
        <AnnouncementsBoard settings={settings} customer={c} />

        {/* Tessera */}
        <section className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#8762A6] to-plum-dark p-5 text-cream shadow-[0_20px_40px_-20px_rgba(87,56,114,.8)]" aria-labelledby="card-title">
          <PawIcon className="absolute -right-8 -top-8 h-44 w-44 text-cream/[0.07] rotate-12" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-cream/70">Fidelity Card</p>
              <h1 id="card-title" className="font-display text-[26px] font-semibold leading-tight truncate">{c.firstName} {c.lastName}</h1>
              {c.dogName && <p className="text-cream/85 font-bold">con {c.dogName} 🐾</p>}
            </div>
            <button onClick={() => setQrOpen(true)} className="shrink-0 rounded-2xl bg-white p-1.5 shadow-lg" aria-label="Ingrandisci il QR code">
              <QrCode value={qrValue} size={76} label="QR code della tessera" />
            </button>
          </div>

          <div className="relative mt-5">
            <StampGrid points={c.points} total={settings.stampsRequired} animateLast={c.points > prevPoints} />
          </div>
          <div className="relative mt-5">
            <ProgressLine points={c.points} total={settings.stampsRequired} reward={settings.rewardDescription} />
          </div>
          {c.rewardsRedeemed > 0 && (
            <p className="relative mt-3 text-xs text-cream/70">Premi già ricevuti: {c.rewardsRedeemed}</p>
          )}
        </section>

        <button onClick={() => setQrOpen(true)} className="btn-ghost w-full">
          <QrIcon className="h-5 w-5" /> Mostra il QR in cassa
        </button>

        {hasAppt && (
          <div className="card flex items-center gap-3 p-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blush text-plum"><CalendarClock className="h-6 w-6" /></span>
            <div>
              <p className="text-sm text-muted font-bold">Prossimo appuntamento</p>
              <p className="font-display text-lg font-semibold capitalize">{formatRomeDateTime(c.nextAppointmentAt)}</p>
              {c.nextService && <p className="text-sm font-bold text-ink/80">{c.nextService}</p>}
            </div>
          </div>
        )}

        <PushBanner key={pushKey} />
        <InstallBanner compact />
        <InfoSection settings={settings} />

        <button onClick={logout} className="mx-auto flex items-center gap-2 py-3 text-sm font-bold text-muted">
          <LogOut className="h-4 w-4" /> Esci da questo dispositivo
        </button>
      </main>

      <Footer legalName={settings.legalName} vat={settings.vatNumber} />

      {/* CTA WhatsApp fissa */}
      {settings.whatsapp && (
        <div className="fixed inset-x-0 bottom-0 z-40 safe-bottom px-4 pt-3 bg-gradient-to-t from-cream via-cream/95 to-transparent">
          <a href={waLink(settings.whatsapp, waText)} target="_blank" rel="noopener" className="btn-wa mx-auto w-full max-w-lg text-lg min-h-14 shadow-[0_10px_24px_-10px_rgba(31,175,85,.8)]">
            <WhatsAppIcon className="h-6 w-6" /> Prenota su WhatsApp
          </a>
        </div>
      )}

      {alert && (
        <div className="fixed inset-x-0 top-0 z-[58] flex justify-center px-3 pt-3 safe-top">
          <div className="fade-in flex w-full max-w-lg items-start gap-3 rounded-3xl bg-ink p-4 text-cream shadow-2xl" role="alert">
            <button className="flex flex-1 items-start gap-3 text-left" onClick={() => setBellOpen(true)}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gold text-white"><Bell className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block font-bold leading-snug">{alert.title}</span>
                <span className="mt-0.5 block text-sm text-cream/80 line-clamp-2">{alert.body}</span>
              </span>
            </button>
            <button className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-white/10" onClick={() => setAlert(null)} aria-label="Chiudi avviso"><X className="h-4 w-4" /></button>
          </div>
        </div>
      )}

      {popup === "install" && <InstallBar bottomClass={barBottom} onClose={() => setPopup(null)} />}
      {popup === "push" && <PushBar bottomClass={barBottom} onClose={() => setPopup(null)} onChange={() => setPushKey((k) => k + 1)} />}

      <Sheet open={qrOpen} onClose={() => setQrOpen(false)} title="La tua tessera">
        <div className="flex flex-col items-center gap-4 pb-4 text-center">
          <div className="rounded-3xl bg-white p-4 shadow-sm"><QrCode value={qrValue} size={250} label="QR code della tessera" /></div>
          <p className="font-display text-xl font-semibold">{c.firstName} {c.lastName}</p>
          <p className="text-muted">Mostra questo codice in cassa per ricevere il tuo timbro.</p>
        </div>
      </Sheet>

      <Sheet open={bellOpen} onClose={() => setBellOpen(false)} title="Notifiche">
        {items === null ? (
          <p className="py-8 text-center text-muted">Caricamento…</p>
        ) : items.length === 0 ? (
          <div className="py-10 text-center">
            <Bell className="mx-auto h-10 w-10 text-rose" />
            <p className="mt-3 font-bold">Nessun avviso per ora</p>
            <p className="text-sm text-muted">Qui troverai promemoria e novità dalla toelettatura.</p>
          </div>
        ) : (
          <ul className="space-y-3 pb-4">
            {items.map((n) => (
              <li key={n.id} className={`rounded-2xl p-4 ${n.readAt ? "bg-white" : "bg-blush"}`}>
                <div className="flex items-start justify-between gap-3">
                  <p className="font-bold leading-snug">{n.title}</p>
                  <span className="shrink-0 text-xs text-muted">{timeAgo(n.createdAt)}</span>
                </div>
                <p className="mt-1 text-[15px] leading-snug text-ink/85">{n.body}</p>
              </li>
            ))}
          </ul>
        )}
        <PushBanner onChange={(s) => s === "on" && toast("Riceverai anche le notifiche sul telefono")} />
      </Sheet>
    </div>
  );
}
