import { ArrowLeft } from "lucide-react";
import { Link } from "wouter";
import { useSettings } from "@/lib/settings";

export default function Privacy() {
  const { settings } = useSettings();
  const owner = settings?.legalName || settings?.businessName || "il titolare";
  return (
    <div className="mx-auto max-w-lg px-5 py-6 safe-top">
      <Link href="/" className="inline-flex items-center gap-2 font-bold text-plum min-h-11"><ArrowLeft className="h-5 w-5" /> Torna alla tessera</Link>
      <h1 className="mt-4 font-display text-3xl font-semibold">Informativa privacy</h1>
      <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-ink/85">
        <p><b>Titolare del trattamento:</b> {owner}{settings?.vatNumber && <> – P.IVA {settings.vatNumber}</>}{settings?.address && <>, {settings.address}</>}.</p>
        <p><b>Dati raccolti:</b> nome, cognome, numero di telefono, nome del cane, timbri raccolti, date delle visite e degli appuntamenti, e (se le attivi) l'iscrizione alle notifiche del dispositivo.</p>
        <p><b>Finalità:</b> gestire la tessera fedeltà digitale, riconoscerti in negozio, inviarti promemoria degli appuntamenti e avvisi relativi ai tuoi timbri. Base giuridica: esecuzione del servizio da te richiesto e consenso.</p>
        <p><b>Conservazione:</b> i dati restano finché usi la tessera; puoi chiederne la cancellazione in qualsiasi momento.</p>
        <p><b>Comunicazione:</b> i dati non sono ceduti a terzi né usati per pubblicità di altre aziende. Sono conservati su server del fornitore di hosting dell'app.</p>
        <p><b>I tuoi diritti:</b> accesso, rettifica, cancellazione, limitazione, opposizione e reclamo al Garante Privacy. Per esercitarli scrivi su WhatsApp o chiedi direttamente in negozio.</p>
        <p><b>Notifiche:</b> puoi disattivarle quando vuoi dalle impostazioni del telefono o del browser.</p>
      </div>
    </div>
  );
}
