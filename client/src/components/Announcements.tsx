import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { PERSONAL_VARS, type AnnouncementDTO, type PublicSettings } from "@shared/api";
import { renderTemplate } from "@shared/rules";
import { api, type CustomerDTO } from "@/lib/api";
import { waLink } from "@/lib/format";
import { WhatsAppIcon } from "./icons";

export const TONES: Record<AnnouncementDTO["tone"], { box: string; icon: string; text: string; label: string }> = {
  viola: { box: "bg-plum text-cream", icon: "bg-white/15 text-cream", text: "text-cream/90", label: "Viola" },
  oro: { box: "bg-gold-soft text-ink border border-gold/40", icon: "bg-gold text-white", text: "text-ink/80", label: "Oro" },
  verde: { box: "bg-[#E6F4EC] text-ink border border-open/25", icon: "bg-open text-white", text: "text-ink/80", label: "Verde" },
};

export function AnnouncementCard({ a, settings, customer }: { a: AnnouncementDTO; settings: PublicSettings; customer?: CustomerDTO | null }) {
  const ctx = {
    firstName: customer?.firstName ?? "", lastName: customer?.lastName ?? "", dogName: customer?.dogName ?? "",
    points: customer?.points ?? 0, stampsRequired: settings.stampsRequired, reward: settings.rewardDescription,
    businessName: settings.businessName, nextAppointmentAt: customer?.nextAppointmentAt ?? null,
  };
  const title = renderTemplate(a.title, ctx);
  const body = renderTemplate(a.body, ctx);
  const t = TONES[a.tone] ?? TONES.viola;
  const waText = `Ciao! Ho visto l'avviso "${title}" nell'app${customer ? `, sono ${customer.firstName}` : ""}. Vorrei maggiori informazioni.`;
  return (
    <article className={`rounded-3xl p-4 ${t.box}`}>
      <div className="flex gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${t.icon}`}><Megaphone className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-xl leading-tight">{title}</h3>
          {body && <p className={`mt-1 text-[15px] leading-snug whitespace-pre-line ${t.text}`}>{body}</p>}
        </div>
      </div>
      {a.showWhatsapp && settings.whatsapp && (
        <a href={waLink(settings.whatsapp, waText)} target="_blank" rel="noopener" className="btn mt-3 min-h-11 w-full bg-white text-sm text-wa border border-wa/30 hover:bg-white/90">
          <WhatsAppIcon className="h-4 w-4" /> Prenota su WhatsApp
        </a>
      )}
    </article>
  );
}

/** Bacheca pubblica: avvisi attivi oggi. Senza cliente collegato nasconde quelli personalizzati. */
export function AnnouncementsBoard({ settings, customer }: { settings: PublicSettings; customer?: CustomerDTO | null }) {
  const [items, setItems] = useState<AnnouncementDTO[]>([]);
  useEffect(() => {
    const load = () => api<AnnouncementDTO[]>("/api/announcements").then(setItems).catch(() => {});
    load();
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  const visible = customer ? items : items.filter((a) => !PERSONAL_VARS.test(a.title + a.body));
  if (visible.length === 0) return null;
  return (
    <section className="space-y-3" aria-label="Novità dal salone">
      {visible.map((a) => <AnnouncementCard key={a.id} a={a} settings={settings} customer={customer} />)}
    </section>
  );
}
