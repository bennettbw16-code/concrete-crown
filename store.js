// Concrete Crown — coin store: real-money coin packs through Stripe Checkout, paid into the player's
// server-side wallet (see accounts.js). Buying needs a saved account (username + password).
//
// Setup: set STRIPE_SECRET_KEY on your server (sk_test_… while testing, sk_live_… when live), and
// PUBLIC_URL (e.g. "https://concrete-crown.onrender.com"). Recommended: add a webhook in the Stripe
// dashboard pointing at  <PUBLIC_URL>/api/store/webhook  for the events checkout.session.completed and
// charge.refunded, and set STRIPE_WEBHOOK_SECRET (whsec_…) — then coins arrive even if a player closes
// the tab right after paying, and refunds take the coins back.
const crypto = require("crypto");
const accounts = require("./accounts.js");

const STRIPE = process.env.STRIPE_API_BASE || "https://api.stripe.com"; // overridable for testing
const KEY = process.env.STRIPE_SECRET_KEY || "";
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "";
const CURRENCY = (process.env.STORE_CURRENCY || "usd").toLowerCase();

// price in cents. kind: "coins" (repeatable), or one-time offers: "starter", "noads", "pass" (once per season)
const SPECIALS = [
  { id: "starter", kind: "starter", coins: 2500, price: 199, name: "Starter Pack", desc: "2,500 coins + exclusive Founder jersey & headband + no between-game ads", oneTime: true },
  { id: "pass", kind: "pass", coins: 0, price: 499, name: "Crown Pass Premium", desc: "Unlock the premium track this season: 12,000+ coins and 4 exclusive items", oneTime: true },
  { id: "noads", kind: "noads", coins: 0, price: 299, name: "No Ads", desc: "No more ads between games. Rewarded ads stay, so you can still earn free coins", oneTime: true },
];
const PACKS = [
  { id: "p500", coins: 500, price: 99, name: "Handful of coins" },
  { id: "p1200", coins: 1200, price: 199, name: "Pocket full", bonus: "+20% bonus" },
  { id: "p3200", coins: 3200, price: 499, name: "Duffel bag", bonus: "+28% bonus", tag: "Popular" },
  { id: "p7000", coins: 7000, price: 999, name: "Locker full", bonus: "+40% bonus" },
  { id: "p15000", coins: 15000, price: 1999, name: "Vault", bonus: "+50% bonus", tag: "Best value" },
].map((p) => ({ kind: "coins", ...p }));
const ALL = [...SPECIALS, ...PACKS];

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
const refunded = (pi) => pi.latest_charge && typeof pi.latest_charge === "object" && pi.latest_charge.refunded;
async function creditPI(pi) { // pays a succeeded PaymentIntent into its account, once
  const acct = pi.metadata && pi.metadata.account_id, pack = ALL.find((p) => p.id === (pi.metadata && pi.metadata.pack));
  if (!acct || !pack || pi.status !== "succeeded" || refunded(pi)) return 0;
  return accounts.creditPayment(pi.id, acct, pack);
}

const hits = new Map();
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 60000);
  h.push(now); hits.set(ip, h);
  return h.length > 30;
}
function readBody(req, max = 2048) {
  return new Promise((resolve) => {
    let s = "";
    req.on("data", (c) => { s += c; if (s.length > max) req.destroy(); });
    req.on("end", () => resolve(s));
  });
}
const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); };
function origin(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const proto = (req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
  return `${proto}://${req.headers.host}`;
}
// Stripe signs webhooks: header "t=…,v1=…", HMAC-SHA256 of "t.payload"
function verifySignature(payload, header) {
  if (!WEBHOOK_SECRET || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=")));
  const t = parseInt(parts.t, 10);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const want = crypto.createHmac("sha256", WEBHOOK_SECRET).update(`${t}.${payload}`).digest("hex");
  const sigs = header.split(",").filter((kv) => kv.startsWith("v1=")).map((kv) => kv.slice(3));
  return sigs.some((s) => s.length === want.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(want)));
}

async function handle(req, res, path) {
  if (!path.startsWith("/api/store")) return false;
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  try {
    if (path === "/api/store/webhook" && req.method === "POST") {
      const raw = await readBody(req, 1 << 20);
      if (!verifySignature(raw, req.headers["stripe-signature"])) return send(res, 400, { error: "Bad signature." }), true;
      const ev = JSON.parse(raw);
      if (ev.type === "checkout.session.completed" && ev.data.object.payment_status === "paid") {
        const pi = await stripe("GET", `/v1/payment_intents/${ev.data.object.payment_intent}?expand[]=latest_charge`);
        await creditPI(pi);
      } else if (ev.type === "charge.refunded" && ev.data.object.refunded) {
        await accounts.reversePayment(ev.data.object.payment_intent);
      }
      return send(res, 200, { received: true }), true;
    }
    if (limited(ip)) return send(res, 429, { error: "Too many requests — slow down a little." }), true;
    if (req.method === "POST" && req.headers["x-cc"] !== "1") return send(res, 403, { error: "Bad request." }), true;

    if (path === "/api/store/packs" && req.method === "GET") {
      return send(res, 200, { enabled: !!KEY, test: KEY.startsWith("sk_test_"), currency: CURRENCY, packs: PACKS, specials: SPECIALS }), true;
    }
    if (!KEY) return send(res, 503, { error: "The coin store isn't set up yet." }), true;
    const acct = await accounts.accountIdFor(req);
    if (!acct) return send(res, 401, { error: "Please sign in." }), true;

    if (path === "/api/store/checkout" && req.method === "POST") {
      let body = {}; try { body = JSON.parse(await readBody(req)); } catch {}
      const p = ALL.find((x) => x.id === body.pack);
      if (!p) return send(res, 400, { error: "Unknown pack." }), true;
      const { rows } = await accounts.run("SELECT username, profile FROM accounts WHERE id = ?", [acct]);
      if (!rows[0] || !rows[0].username) return send(res, 403, { error: "Save your account (username + password) before buying, so your coins are never lost.", needAccount: true }), true;
      if (p.oneTime && !accounts.canBuy(JSON.parse(rows[0].profile), p.kind)) return send(res, 409, { error: "You already have that." }), true;
      const meta = { account_id: acct, coins: String(p.coins), pack: p.id };
      const s = await stripe("POST", "/v1/checkout/sessions", {
        mode: "payment",
        line_items: { 0: { quantity: 1, price_data: { currency: CURRENCY, unit_amount: p.price, product_data: p.kind === "coins"
          ? { name: `${p.coins.toLocaleString("en-US")} Concrete Crown coins`, description: p.bonus ? `${p.name} · ${p.bonus}` : p.name }
          : { name: `Concrete Crown · ${p.name}`, description: p.desc } } } },
        client_reference_id: acct,
        metadata: meta,
        payment_intent_data: { metadata: meta, description: `${p.kind === "coins" ? p.coins + " coins" : p.name} for ${rows[0].username}` },
        success_url: `${origin(req)}/locker.html?paid={CHECKOUT_SESSION_ID}#coins`,
        cancel_url: `${origin(req)}/locker.html?canceled=1#coins`,
      });
      return send(res, 200, { url: s.url }), true;
    }
    if (path === "/api/store/claim" && req.method === "POST") {
      // back from checkout: make sure the payment is in the wallet (the webhook may have done it already)
      let body = {}; try { body = JSON.parse(await readBody(req)); } catch {}
      const sid = String(body.session || "");
      if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return send(res, 400, { error: "Bad request." }), true;
      const s = await stripe("GET", `/v1/checkout/sessions/${sid}?expand[]=payment_intent.latest_charge`);
      if (!s.metadata || s.metadata.account_id !== acct) return send(res, 403, { error: "That payment belongs to another account." }), true;
      const pi = s.payment_intent;
      const got = s.payment_status === "paid" && pi && typeof pi === "object" ? await creditPI(pi) : 0;
      return send(res, 200, { credited: got, paid: s.payment_status === "paid" }), true;
    }
    if (path === "/api/store/restore" && req.method === "POST") {
      // safety net: find any paid purchase for this account that never reached the wallet
      const q = encodeURIComponent(`metadata['account_id']:'${acct}' AND status:'succeeded'`);
      const r = await stripe("GET", `/v1/payment_intents/search?query=${q}&limit=100&expand[]=data.latest_charge`);
      let total = 0;
      for (const pi of r.data || []) total += await creditPI(pi);
      return send(res, 200, { credited: total }), true;
    }
    return send(res, 404, { error: "Not found." }), true;
  } catch (e) {
    console.error("store:", e.message);
    send(res, 502, { error: "The payment service didn't answer. Try again in a moment." });
  }
  return true;
}

module.exports = { handle, PACKS, SPECIALS };
