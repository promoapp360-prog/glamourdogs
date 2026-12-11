import { BellRing } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons";

/** Indicatore canale: Push attive oppure WhatsApp consigliato */
export function ChannelBadge({ hasPush }: { hasPush: boolean }) {
  return hasPush ? (
    <span className="chip bg-open/12 text-open"><BellRing className="h-3.5 w-3.5" /> Push attive</span>
  ) : (
    <span className="chip bg-wa/10 text-wa"><WhatsAppIcon className="h-3.5 w-3.5" /> Meglio WhatsApp</span>
  );
}
