import "server-only";

// Kleiner Schlüssel-Wert-Speicher über die REST-Schnittstelle von Upstash Redis
// (in Vercel unter Storage → „Upstash for Redis“ mit einem Klick anlegbar).
const URL_ = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL ?? "";
const TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? "";

export const kvConfigured = () => Boolean(URL_ && TOKEN);

async function cmd(args: (string | number)[]): Promise<unknown> {
  const res = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const j = (await res.json()) as { result?: unknown; error?: string };
  if (!res.ok || j.error) throw new Error(j.error ?? `Speicher antwortet mit ${res.status}`);
  return j.result;
}

export async function kvGet<T>(key: string): Promise<T | null> {
  const r = await cmd(["GET", key]);
  return typeof r === "string" ? (JSON.parse(r) as T) : null;
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  await cmd(["SET", key, JSON.stringify(value)]);
}
