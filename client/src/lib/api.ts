export class ApiError extends Error {
  constructor(message: string, public status: number, public data: any = null) { super(message); }
}

export async function api<T = unknown>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("Connessione assente. Controlla la rete e riprova.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as any)?.error ?? "Qualcosa è andato storto.", res.status, data);
  return data as T;
}

export interface CustomerDTO {
  id: number; firstName: string; lastName: string; dogName: string; dogs: string[]; phone: string;
  points: number; rewardsRedeemed: number; lastVisitAt: string | null; nextAppointmentAt: string | null;
  reminderOffsets?: number[]; nextService?: string; qrToken: string; createdAt: string; hasPush?: boolean;
}

export interface NotificationDTO {
  id: number; title: string; body: string; source: string; pushSent: number; readAt: string | null; createdAt: string;
}

export interface TransactionDTO {
  id: number; type: "add" | "remove" | "redeem"; delta: number; pointsAfter: number; note: string; createdAt: string;
}
