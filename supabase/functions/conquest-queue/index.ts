// Public game endpoint. Browser callers present this project's publishable
// key and a private, random queue ticket. Only this function can call the RPC.
const origin = "https://jeandegerson.github.io";
const keys = (name: string): Record<string, string> => {
  try { return JSON.parse(Deno.env.get(name) || "{}"); } catch { return {}; }
};
const publicKeys = keys("SUPABASE_PUBLISHABLE_KEYS");
const apiKey = publicKeys.default || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
const secret = keys("SUPABASE_SECRET_KEYS").default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const base = Deno.env.get("SUPABASE_URL");
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, apikey",
  "Access-Control-Max-Age": "900",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};
const token = /^[a-f0-9]{48}$/;
const offer = /^[a-f0-9]{64}$/;
const result = (state: string, status: number) => Response.json({ state }, { status, headers });

async function smallBody(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw Error("missing body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "", size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1024) { await reader.cancel(); throw Error("body too large"); }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally { reader.releaseLock(); }
}
Deno.serve(async (req: Request) => {
  const from = req.headers.get("origin");
  if (from && from !== origin) return result("forbidden", 403);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return result("invalid", 405);
  if (!apiKey || !secret || !base) return result("unavailable", 503);
  if (req.headers.get("apikey") !== apiKey) return result("unauthorized", 401);
  let data;
  try { data = await smallBody(req); } catch { return result("invalid", 400); }
  if (!data || typeof data.ticket !== "string" || !token.test(data.ticket) ||
      !["join", "poll", "ready", "leave"].includes(data.action)) return result("invalid", 400);
  const name = typeof data.name === "string" ? data.name.trim() : null;
  if (data.action === "join" && (!name || Array.from(name).length > 20 || /[\u0000-\u001f\u007f]/.test(name))) {
    return result("invalid", 400);
  }
  if (data.action === "ready" && (typeof data.offer !== "string" || !offer.test(data.offer))) return result("invalid", 400);
  try {
    const rpcHeaders: Record<string, string> = { "apikey": secret, "Content-Type": "application/json" };
    if (!secret.startsWith("sb_secret_")) rpcHeaders.Authorization = "Bearer " + secret;
    const response = await fetch(base + "/rest/v1/rpc/armed_conquest_queue_v1", {
      method: "POST",
      headers: rpcHeaders,
      body: JSON.stringify({ p_ticket: data.ticket, p_action: data.action,
        p_name: data.action === "join" ? name : null, p_offer: data.action === "ready" ? data.offer : null }),
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return result("unavailable", 503);
    return Response.json(await response.json(), { headers });
  } catch { return result("unavailable", 503); }
});
