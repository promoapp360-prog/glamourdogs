import { Clock, MapPin, Navigation } from "lucide-react";
import type { PublicSettings } from "@shared/api";
import { DAY_NAMES, formatDayHours, openStatus, romeParts } from "@shared/hours";
import { useEffect, useState } from "react";
import { FacebookIcon, InstagramIcon, TikTokIcon } from "./icons";

export function OpenBadge({ settings, light = false }: { settings: PublicSettings; light?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const st = openStatus(settings.hours, now);
  return (
    <span className={`chip ${st.open ? "bg-open/12 text-open" : "bg-closed/10 text-closed"} ${light ? "bg-white" : ""}`}>
      <span className={`h-2 w-2 rounded-full ${st.open ? "bg-open animate-pulse" : "bg-closed"}`} aria-hidden />
      {st.label}
    </span>
  );
}

export function InfoSection({ settings }: { settings: PublicSettings }) {
  const today = romeParts().dayIndex;
  const socials = [
    { url: settings.instagram, label: "Instagram", Icon: InstagramIcon },
    { url: settings.facebook, label: "Facebook", Icon: FacebookIcon },
    { url: settings.tiktok, label: "TikTok", Icon: TikTokIcon },
  ].filter((s) => s.url);
  const maps = settings.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`;

  return (
    <section className="card p-5 space-y-5" aria-labelledby="info-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="info-title" className="font-display text-xl font-semibold whitespace-nowrap">Info e orari</h2>
        <OpenBadge settings={settings} />
      </div>

      {settings.address && (
        <a href={maps} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-2xl bg-sand/70 p-3.5 hover:bg-sand transition">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-plum text-cream"><MapPin className="h-5 w-5" /></span>
          <span className="flex-1 min-w-0">
            <span className="block font-bold leading-tight">{settings.address}</span>
            <span className="text-sm text-plum font-bold inline-flex items-center gap-1">Apri in Google Maps <Navigation className="h-3.5 w-3.5" /></span>
          </span>
        </a>
      )}

      <div>
        <h3 className="flex items-center gap-2 text-sm font-bold text-muted mb-2"><Clock className="h-4 w-4" /> Orari di apertura</h3>
        <table className="w-full text-[15px]">
          <tbody>
            {DAY_NAMES.map((d, i) => (
              <tr key={d} className={i === today ? "font-bold text-plum" : ""}>
                <th scope="row" className="py-1.5 text-left font-[inherit]">{d}{i === today && <span className="sr-only"> (oggi)</span>}</th>
                <td className={`py-1.5 text-right tabular-nums ${!settings.hours[i]?.length ? "text-muted" : ""}`}>{formatDayHours(settings.hours[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {socials.length > 0 && (
        <div className="flex gap-3">
          {socials.map(({ url, label, Icon }) => (
            <a key={label} href={url} target="_blank" rel="noopener" aria-label={label}
              className="grid h-12 w-12 place-items-center rounded-2xl border border-ink/10 bg-white text-plum hover:bg-blush transition">
              <Icon />
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
