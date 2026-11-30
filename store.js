// Concrete Crown — coin store: real-money coin packs through Stripe Checkout.
//
// Setup: create a Stripe account, then set the environment variable STRIPE_SECRET_KEY on your server
// (use the "sk_test_…" key while testing, "sk_live_…" when you go live). Without it the store stays off.
// Optional: PUBLIC_URL (e.g. "https://concrete-crown.onrender.com") so Stripe sends players back to the right site.
//
// How it stays honest: prices live here on the server, Stripe confirms every payment, and each payment
// (PaymentIntent id) is credited once. Stripe's records double as the purchase history, so players can
// restore purchases on a new device with their recovery code — no separate database needed.

const STRIPE = process.env.STRIPE_API_BASE || "https://api.stripe.com"; // overridable for testing
const KEY = process.env.STRIPE_SECRET_KEY || "";
const CURRENCY = (process.env.STORE_CURRENCY || "usd").toLowerCase();

// price in cents. "bonus" is the extra shown on the pack.
const PACKS = [
  { id: "p500", coins: 500, price: 99, name: "Handful of coins" },
  { id: "p1200", coins: 1200, price: 199, name: "Pocket full", bonus: "+20% bonus" },
  { id: "p3200", coins: 3200, price: 499, name: "Duffel bag", bonus: "+28% bonus", tag: "Popular" },
  { id: "p7000", coins: 7000, price: 999, name: "Locker full", bonus: "+40% bonus" },
  { id: "p15000", coins: 15000, price: 1999, name: "Vault", bonus: "+50% bonus", tag: "Best value" },
];

const validPlayer = (p) => typeof p === "string" && /^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/.test(p);

function form(obj, prefix = "", out = []) { // Stripe wants form encoding with bracketed keys
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}[${k}]` : k;
    if (v && typeof v === "object") form(v, key, out);
    else if (v !== undefined) out.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
  }
  return out.join("&");
}
async function stripe(method, path, body) {
  const r = await fetch(STRIPE + path, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: body ? form(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data.error && data.error.message) || `Stripe error ${r.status}`);
  return data;
}

// one credit per payment: what the browser needs to add coins
const credit = (pi) => ({ id: pi.id, coins: parseInt(pi.metadata && pi.metadata.coins, 10) || 0, at: pi.created });
const refunded = (pi) => pi.latest_charge && typeof pi.latest_charge === "object" && pi.latest_charge.refunded;

// small per-IP rate limit for the store endpoints
const hits = new Map();
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 60000);
  h.push(now); hits.set(ip, h);
  return h.length > 30;
}

function readJson(req) {
  return new Promise((resolve) => {
    let s = "";
    req.on("data", (c) => { s += c; if (s.length > 2048) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(s || "{}")); } catch { resolve({}); } });
  });
}
function send(res, code, obj) { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); }
function origin(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const proto = (req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
  return `${proto}://${req.headers.host}`;
}

// Returns true if it handled the request.
async function handle(req, res, path) {
  if (!path.startsWith("/api/store")) return false;
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  if (limited(ip)) { send(res, 429, { error: "Too many requests — slow down a little." }); return true; }
  const url = new URL(req.url, "http://x");
  try {
    if (path === "/api/store/packs" && req.method === "GET") {
      send(res, 200, { enabled: !!KEY, test: KEY.startsWith("sk_test_"), currency: CURRENCY, packs: PACKS });
    } else if (!KEY) {
      send(res, 503, { error: "The coin store isn't set up yet." });
    } else if (path === "/api/store/checkout" && req.method === "POST") {
      const { pack, player } = await readJson(req);
      const p = PACKS.find((x) => x.id === pack);
      if (!p || !validPlayer(player)) return send(res, 400, { error: "Unknown pack." }), true;
      const meta = { player_id: player, coins: String(p.coins), pack: p.id };
      const s = await stripe("POST", "/v1/checkout/sessions", {
        mode: "payment",
        line_items: { 0: { quantity: 1, price_data: { currency: CURRENCY, unit_amount: p.price, product_data: { name: `${p.coins.toLocaleString("en-US")} Concrete Crown coins`, description: p.bonus ? `${p.name} · ${p.bonus}` : p.name } } } },
        client_reference_id: player,
        metadata: meta,
        payment_intent_data: { metadata: meta, description: `${p.coins} Concrete Crown coins` },
        success_url: `${origin(req)}/locker.html?paid={CHECKOUT_SESSION_ID}#coins`,
        cancel_url: `${origin(req)}/locker.html?canceled=1#coins`,
      });
      send(res, 200, { url: s.url });
    } else if (path === "/api/store/claim" && req.method === "GET") {
      // right after checkout: confirm this session was paid and belongs to this player
      const sid = url.searchParams.get("session") || "", player = url.searchParams.get("player") || "";
      if (!/^cs_[A-Za-z0-9_]+$/.test(sid) || !validPlayer(player)) return send(res, 400, { error: "Bad request." }), true;
      const s = await stripe("GET", `/v1/checkout/sessions/${sid}?expand[]=payment_intent.latest_charge`);
      const pi = s.payment_intent;
      if (s.payment_status !== "paid" || !pi || typeof pi !== "object" || s.metadata.player_id !== player || refunded(pi)) return send(res, 200, { credits: [] }), true;
      send(res, 200, { credits: [credit(pi)] });
    } else if (path === "/api/store/history" && req.method === "GET") {
      // restore: every successful, non-refunded purchase for this recovery code
      const player = url.searchParams.get("player") || "";
      if (!validPlayer(player)) return send(res, 400, { error: "That recovery code doesn't look right." }), true;
      const q = encodeURIComponent(`metadata['player_id']:'${player}' AND status:'succeeded'`);
      const r = await stripe("GET", `/v1/payment_intents/search?query=${q}&limit=100&expand[]=data.latest_charge`);
      send(res, 200, { credits: (r.data || []).filter((pi) => !refunded(pi)).map(credit) });
    } else send(res, 404, { error: "Not found." });
  } catch (e) {
    console.error("store:", e.message);
    send(res, 502, { error: "The payment service didn't answer. Try again in a moment." });
  }
  return true;
}

module.exports = { handle, PACKS };
