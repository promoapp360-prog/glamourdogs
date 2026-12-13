import { Plus, X } from "lucide-react";

/** Righe compilate → elenco pulito da inviare al server */
export const cleanDogs = (dogs: string[]) => dogs.map((d) => d.trim()).filter(Boolean);

/** Uno o più cani: una riga per cane, con «Aggiungi un altro cane». */
export function DogsField({ dogs, onChange, id = "dog", optional = false }: {
  dogs: string[]; onChange: (dogs: string[]) => void; id?: string; optional?: boolean;
}) {
  const rows = dogs.length ? dogs : [""];
  return (
    <div>
      <label className="label" htmlFor={`${id}-0`}>
        {rows.length > 1 ? `I suoi cani (${rows.length})` : "Nome del cane"}{optional && <span className="font-normal text-muted"> (facoltativo)</span>}
      </label>
      <div className="space-y-2">
        {rows.map((d, i) => (
          <div key={i} className="flex gap-2">
            <input id={`${id}-${i}`} className="field" autoComplete="off" maxLength={40} placeholder={i === 0 ? "Es. Birba" : "Nome del cane"}
              aria-label={i > 0 ? `Cane ${i + 1}` : undefined} value={d}
              onChange={(e) => onChange(rows.map((x, j) => (j === i ? e.target.value : x)))} />
            {rows.length > 1 && (
              <button type="button" aria-label={`Togli ${d || `cane ${i + 1}`}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}
                className="grid h-[52px] w-12 shrink-0 place-items-center rounded-2xl bg-sand text-muted"><X className="h-5 w-5" /></button>
            )}
          </div>
        ))}
      </div>
      {rows.length < 8 && (
        <button type="button" onClick={() => onChange([...rows, ""])} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-plum">
          <Plus className="h-4 w-4" /> Aggiungi un altro cane
        </button>
      )}
    </div>
  );
}
