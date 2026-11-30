import { headers } from "next/headers";

// Simple in-memory limiter. Fine for one server (SQLite means one server anyway).
const hits = new Map<string, number[]>();

/** true = over the limit: refuse. */
export function limited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
  return false;
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("fly-client-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}
