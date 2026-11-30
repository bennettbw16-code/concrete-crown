// Concrete Crown — player accounts and the server-side wallet.
//
// Every visitor gets a guest account (cookie session) so they can play right away; creating a username
// and password saves it so they can log in anywhere. The server owns coins, items, unlocks, training,
// the daily bonus, ad rewards and game rewards: the browser can only ask, never set.
const crypto = require("crypto");
const { run, tx } = require("./db.js");
const { SHOP, TRAIN, STAT_NAMES, REWARDS, PASS, dealFor } = require("./public/catalog.js");
const ROSTER = require("./public/roster.js");

const COOKIE = "cc_sid";
const SESSION_DAYS = 180;
const MIN_GAME_MS = { circuit: 30000, court: 30000, twentyone: 40000, dunk: 45000 };
const TICKET_TTL = 3 * 3600 * 1000;
const AD_MIN_GAP_MS = 14000; // an ad takes at least this long

const now = () => Date.now();
const today = () => new Date().toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const rid = (n = 18) => crypto.randomBytes(n).toString("base64url");
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

class UserError extends Error { constructor(msg, code = 400) { super(msg); this.code = code; } }

// ---------- Passwords ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("base64")}$${h.toString("base64")}`;
}
function checkPassword(pw, stored) {
  if (!stored) return false;
  const [, s, h] = stored.split("$");
  const want = Buffer.from(h, "base64"), got = crypto.scryptSync(pw, Buffer.from(s, "base64"), want.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(want, got);
}

// ---------- Profiles ----------
const freshProfile = () => ({
  name: "", custom: { skin: "s1", hairStyle: "short", hair: "black", jersey: "orange", shoes: "white", headband: "none", extras: {}, num: 23 },
  owned: {}, train: { spd: 0, sht: 0, def: 0, dnk: 0 }, unlocked: {}, active: "custom", circuitBeaten: [],
  flags: {}, // starter, noads, firstCoins (2x used)
  pass: { season: PASS.season, xp: 0, premium: false, claimed: { free: {}, premium: {} } },
  boostUntil: 0, trial: null, adk: { day: "", coins: 0, boost: 0, trial: 0 },
});
// accounts made before a feature existed get its defaults; a new season resets the pass
function normalize(p) {
  const f = freshProfile();
  for (const k of Object.keys(f)) if (p[k] === undefined) p[k] = f[k];
  if (p.pass.season !== PASS.season) p.pass = f.pass;
  if (p.adk.day !== today()) p.adk = { day: today(), coins: 0, boost: 0, trial: 0 };
  if (p.trial && p.trial.until < now()) p.trial = null;
  return p;
}
const canBuy = (p, kind) => { normalize(p); return kind === "starter" ? !p.flags.starter : kind === "noads" ? !p.flags.noads : kind === "pass" ? !p.pass.premium : true; };
const tierOf = (xp) => Math.min(PASS.tiers, Math.floor(xp / PASS.xpPerTier));
function grant(p, reward, a, label) { // a pass/offer reward: coins and/or an item
  if (reward.coins) addCoins(a, reward.coins, label);
  if (reward.item) { const [cat, id] = reward.item; p.owned[cat + ":" + id] = true; a._events.push({ type: "info", text: `🎁 ${label}: "${item(cat, id).name}" is yours! Equip it in the Locker Room.` }); }
}
// Crown Pass XP (doubled during an ad boost)
function addXp(a, xp, why) {
  const p = a.profile, before = tierOf(p.pass.xp);
  const got = Math.round(xp * (p.boostUntil > now() ? 2 : 1));
  p.pass.xp += got;
  const after = tierOf(p.pass.xp);
  a._events.push({ type: "xp", amount: got, boosted: p.boostUntil > now() });
  if (after > before) a._events.push({ type: "info", text: `👑 Crown Pass tier ${after}! Claim your reward in the Locker Room.` });
}
const item = (cat, id) => SHOP[cat] && SHOP[cat].find((x) => x.id === id);
const owns = (p, cat, id) => { const it = item(cat, id); return !!it && (it.price === 0 || !!p.owned[cat + ":" + id]); };
const cleanName = (n) => String(n || "").replace(/[^\w .\-']/g, "").trim().slice(0, 16);

function view(a, events = []) {
  const adsLeft = a.ads_day === today() ? REWARDS.adsPerDay - a.ads_count : REWARDS.adsPerDay;
  return {
    id: a.id, username: a.username || null, guest: !a.username, coins: a.coins, profile: a.profile,
    daily: { streak: a.daily_streak, last: a.daily_last },
    ads: { left: adsLeft, chestAt: a.chest_at },
    earnedToday: a.earned_day === today() ? a.earned_today : 0, dailyCap: REWARDS.dailyGameCap,
    deal: dealFor(today()), dealEnds: new Date(today() + "T23:59:59.999Z").getTime(),
    events,
  };
}

// Load an account row (locked) and let fn change it; saves everything and logs coin changes.
async function mutate(id, fn) {
  return tx(async (q) => {
    const { rows } = await q("SELECT * FROM accounts WHERE id = ? FOR UPDATE", [id]);
    if (!rows[0]) throw new UserError("Account not found.", 404);
    const a = { ...rows[0], profile: normalize(JSON.parse(rows[0].profile)), _ledger: [], _events: [] };
    const out = await fn(a, q);
    await q(`UPDATE accounts SET coins = ?, profile = ?, daily_last = ?, daily_streak = ?, ads_day = ?, ads_count = ?, ads_last_at = ?, chest_at = ?, earned_day = ?, earned_today = ?, username = ?, username_lower = ?, pass_hash = ? WHERE id = ?`,
      [a.coins, JSON.stringify(a.profile), a.daily_last, a.daily_streak, a.ads_day, a.ads_count, a.ads_last_at, a.chest_at, a.earned_day, a.earned_today, a.username, a.username_lower, a.pass_hash, id]);
    for (const l of a._ledger) await q("INSERT INTO ledger (account_id, delta, balance, reason, created) VALUES (?, ?, ?, ?, ?)", [id, l.delta, l.balance, l.reason, now()]);
    return { a, out };
  });
}
function addCoins(a, delta, reason, toast = true) {
  if (!delta) return 0;
  if (a.coins + delta < 0) throw new UserError("Not enough coins.", 402);
  a.coins += delta;
  a._ledger.push({ delta, balance: a.coins, reason });
  if (toast && delta > 0) a._events.push({ type: "earn", amount: delta, reason });
  return delta;
}
// game coins count toward a daily cap
function addGameCoins(a, amount, reason) {
  if (a.earned_day !== today()) { a.earned_day = today(); a.earned_today = 0; }
  const room = Math.max(0, REWARDS.dailyGameCap - a.earned_today);
  const got = Math.min(room, Math.max(0, Math.round(amount)));
  a.earned_today += got;
  if (got < amount) a._events.push({ type: "info", text: got ? "You've hit today's coin limit from games — more tomorrow!" : "Daily coin limit from games reached — more tomorrow!" });
  return addCoins(a, got, reason);
}

// ---------- Sessions ----------
function readCookie(req) {
  const m = (req.headers.cookie || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}
function setCookie(req, res, token) {
  const secure = (req.headers["x-forwarded-proto"] || "").startsWith("https") || process.env.NODE_ENV === "production";
  const v = token ? `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? "; Secure" : ""}` : `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
  res.setHeader("Set-Cookie", v);
}
async function newSession(req, res, accountId) {
  const token = rid(32);
  await run("INSERT INTO sessions (token_hash, account_id, created, last_seen) VALUES (?, ?, ?, ?)", [sha(token), accountId, now(), now()]);
  setCookie(req, res, token);
}
// The account behind this request's cookie, or null.
async function accountIdFor(req) {
  const t = readCookie(req);
  if (!t) return null;
  const { rows } = await run("SELECT account_id, last_seen FROM sessions WHERE token_hash = ?", [sha(t)]);
  if (!rows[0]) return null;
  if (now() - rows[0].last_seen > 3600000) await run("UPDATE sessions SET last_seen = ? WHERE token_hash = ?", [now(), sha(t)]);
  return rows[0].account_id;
}
async function createGuest(req, res) {
  const id = "a_" + rid(12);
  await run("INSERT INTO accounts (id, created, coins, profile) VALUES (?, ?, ?, ?)", [id, now(), 0, JSON.stringify(freshProfile())]);
  await mutate(id, (a) => addCoins(a, 250, "Welcome bonus"));
  await newSession(req, res, id);
  return id;
}
async function requireAccount(req, res, create = true) {
  const id = await accountIdFor(req);
  if (id) return id;
  if (!create) throw new UserError("Please sign in.", 401);
  return createGuest(req, res);
}

// ---------- Daily bonus ----------
function daily(a) {
  const d = today();
  if (a.daily_last === d) return;
  a.daily_streak = a.daily_last === yesterday() ? Math.min(7, a.daily_streak + 1) : 1;
  a.daily_last = d;
  addCoins(a, REWARDS.dailyBonus(a.daily_streak), `Daily bonus · day ${a.daily_streak}${a.daily_streak < 7 ? " (come back tomorrow for more)" : " (max!)"}`);
}

// ---------- Locker actions ----------
function profileAction(a, body) {
  const p = a.profile, act = body.action;
  if (act === "buy") {
    const it = item(body.cat, body.id);
    if (!it) throw new UserError("Unknown item.");
    if (!owns(p, body.cat, body.id)) {
      if (it.price == null) throw new UserError(it.source === "pass" ? "That's a Crown Pass reward." : "That comes with the Starter Pack.");
      const deal = dealFor(today()), onDeal = deal.cat === body.cat && deal.id === body.id;
      addCoins(a, -(onDeal ? deal.price : it.price), `Bought ${it.name}${onDeal ? " (deal of the day)" : ""}`, false);
      p.owned[body.cat + ":" + body.id] = true;
    }
    if (body.equip !== false) profileAction(a, { action: "equip", cat: body.cat, id: body.id });
  } else if (act === "equip") {
    if (!owns(p, body.cat, body.id)) throw new UserError("You don't own that yet.");
    if (body.cat === "extras") p.custom.extras[body.id] = !p.custom.extras[body.id];
    else p.custom[body.cat] = body.id;
    p.active = "custom";
  } else if (act === "train") {
    if (!STAT_NAMES[body.stat]) throw new UserError("Unknown stat.");
    const lvl = p.train[body.stat] || 0;
    if (lvl >= TRAIN.max) throw new UserError("Already maxed.");
    addCoins(a, -TRAIN.cost(lvl), `Training ${STAT_NAMES[body.stat]}`, false);
    p.train[body.stat] = lvl + 1;
  } else if (act === "unlock") {
    const b = ROSTER.byId(body.id);
    if (!b) throw new UserError("Unknown baller.");
    if (b.price && !p.unlocked[b.id]) { addCoins(a, -b.price, `Unlocked ${b.name}`, false); p.unlocked[b.id] = true; }
    p.active = b.id;
  } else if (act === "active") {
    const b = body.id === "custom" ? null : ROSTER.byId(body.id);
    const onTrial = p.trial && p.trial.id === body.id && p.trial.until > now();
    if (body.id !== "custom" && (!b || (b.price && !p.unlocked[b.id] && !onTrial))) throw new UserError("Unlock that baller first.");
    p.active = body.id;
  } else if (act === "name") {
    p.name = cleanName(body.name);
  } else if (act === "num") {
    p.custom.num = Math.max(0, Math.min(99, parseInt(body.num, 10) || 0));
  } else throw new UserError("Unknown action.");
}

// ---------- Games: start → finish (server decides the reward) → optional ad double ----------
const LEVELS = { easy: 1, medium: 1, hard: 1 }, LEVELS21 = { chill: 1, hooper: 1, legend: 1 };
function cleanInfo(mode, info = {}) {
  if (mode === "circuit") { const stop = parseInt(info.stop, 10); if (!(stop >= 0 && stop <= 4)) throw new UserError("Bad game."); return { stop, stopId: String(info.stopId || "").slice(0, 20) }; }
  if (mode === "court") { if (!LEVELS[info.level] || !["cage", "roof", "pier"].includes(info.court)) throw new UserError("Bad game."); return { level: info.level, court: info.court }; }
  if (mode === "twentyone") { if (!LEVELS21[info.level] || ![3, 4].includes(+info.players)) throw new UserError("Bad game."); return { level: info.level, players: +info.players }; }
  if (mode === "dunk") return {};
  throw new UserError("Unknown game.");
}
function prizeFor(mode, info, result, a) {
  const R = REWARDS, won = !!result.won;
  if (mode === "circuit") {
    if (!won) return [R.circuit.loss, "Good run"];
    const first = !a.profile.circuitBeaten.includes(info.stopId);
    if (first) a.profile.circuitBeaten.push(info.stopId);
    return [R.circuit.win(info.stop) + (first ? R.circuit.firstWinBonus : 0), first ? "Court conquered (first time bonus!)" : "Win"];
  }
  if (mode === "court") return won ? [R.court.win[info.level], "Win"] : [R.court.loss, "Good run"];
  if (mode === "twentyone") {
    if (!won) return [R.twentyone.loss(Math.max(0, parseInt(result.score, 10) || 0)), "Good run"];
    return [Math.round(R.twentyone.win[info.level] * (info.players === 4 ? R.twentyone.fourPlayerBonus : 1)), "Hit 21"];
  }
  if (mode === "dunk") {
    const scores = (Array.isArray(result.scores) ? result.scores : []).slice(0, 3).map((s) => Math.max(0, Math.min(30, parseInt(s, 10) || 0)));
    const perfect = scores.some((s) => s === 30);
    return [scores.reduce((x, y) => x + y, 0) * R.dunk.perPoint + (perfect ? R.dunk.perfectBonus : 0) + (won ? R.dunk.title : 0), won ? "Dunk Contest champion" : "Dunk Contest"];
  }
  return [0, ""];
}

// ---------- Ads (the browser reports a finished rewarded ad; the server limits how often) ----------
function useAd(a, kind) {
  if (a.ads_day !== today()) { a.ads_day = today(); a.ads_count = 0; }
  if (a.ads_count >= REWARDS.adsPerDay) throw new UserError("You've watched the max ads for today — come back tomorrow!", 429);
  if (now() - a.ads_last_at < AD_MIN_GAP_MS) throw new UserError("Hang on a second before the next ad.", 429);
  const k = a.profile.adk, cap = { coins: REWARDS.adCoinsPerDay, boost: REWARDS.boostsPerDay, trial: REWARDS.trialsPerDay }[kind];
  if (cap && k[kind] >= cap) throw new UserError("That one's maxed out for today — try the other rewards!", 429);
  if (cap) k[kind]++;
  a.ads_count++; a.ads_last_at = now();
  addXp(a, PASS.xp.ad, "ad");
}
function chest(a) {
  if (now() < a.chest_at) throw new UserError("The chest is still locked — check back later.", 429);
  useAd(a, "chest");
  a.chest_at = now() + REWARDS.chestCooldownMs;
  const locked = [];
  for (const cat of ["hairStyle", "hair", "jersey", "shoes", "headband", "extras"]) for (const it of SHOP[cat]) if (it.price > 0 && !a.profile.owned[cat + ":" + it.id]) locked.push([cat, it]);
  if (crypto.randomInt(100) < 30 && locked.length) {
    const [cat, it] = locked[crypto.randomInt(locked.length)];
    a.profile.owned[cat + ":" + it.id] = true;
    a._events.push({ type: "info", text: `🎁 Chest: you got "${it.name}"! Equip it in the Locker Room.` });
  } else addCoins(a, [100, 150, 200, 250, 300, 500][Math.floor((crypto.randomInt(1000) / 1000) ** 1.6 * 6)], "Mystery chest");
}

// ---------- Purchases (called by store.js) ----------
// Applies a paid pack once: coins (2x on the first coin pack), or a one-time offer.
async function creditPayment(paymentId, accountId, pack) {
  return tx(async (q) => {
    const exists = await q("SELECT id FROM payments WHERE id = ?", [paymentId]);
    if (exists.rows[0]) return 0; // already credited
    const { rows } = await q("SELECT * FROM accounts WHERE id = ? FOR UPDATE", [accountId]);
    if (!rows[0]) throw new UserError("Account not found.", 404);
    const a = { ...rows[0], profile: normalize(JSON.parse(rows[0].profile)), _ledger: [], _events: [] }, p = a.profile;
    let coins = pack.coins || 0;
    if (pack.kind === "coins" && !p.flags.firstCoins) { coins *= 2; p.flags.firstCoins = true; } // first coin pack: double
    if (pack.kind === "starter") { p.flags.starter = true; p.flags.noads = true; p.owned["jersey:founder"] = true; p.owned["headband:founder"] = true; }
    if (pack.kind === "noads") p.flags.noads = true;
    if (pack.kind === "pass") p.pass.premium = true;
    if (coins) addCoins(a, coins, `Purchase ${pack.name}`, false);
    await q("INSERT INTO payments (id, account_id, coins, created, kind) VALUES (?, ?, ?, ?, ?)", [paymentId, accountId, coins, now(), pack.kind]);
    await q("UPDATE accounts SET coins = ?, profile = ? WHERE id = ?", [a.coins, JSON.stringify(p), accountId]);
    for (const l of a._ledger) await q("INSERT INTO ledger (account_id, delta, balance, reason, created) VALUES (?, ?, ?, ?, ?)", [accountId, l.delta, l.balance, l.reason, now()]);
    return coins || 1;
  });
}

// A refunded purchase takes its coins back (never below zero).
async function reversePayment(paymentId) {
  return tx(async (q) => {
    const { rows } = await q("SELECT * FROM payments WHERE id = ? FOR UPDATE", [paymentId]);
    const p = rows[0];
    if (!p || p.reversed) return 0;
    await q("UPDATE payments SET reversed = 1 WHERE id = ?", [paymentId]);
    const acc = (await q("SELECT coins, profile FROM accounts WHERE id = ? FOR UPDATE", [p.account_id])).rows[0];
    if (!acc) return 0;
    const prof = normalize(JSON.parse(acc.profile)); // a refunded offer is taken back too
    if (p.kind === "starter") { prof.flags.starter = false; prof.flags.noads = false; delete prof.owned["jersey:founder"]; delete prof.owned["headband:founder"]; if (prof.custom.jersey === "founder") prof.custom.jersey = "orange"; if (prof.custom.headband === "founder") prof.custom.headband = "none"; }
    if (p.kind === "noads") prof.flags.noads = false;
    if (p.kind === "pass") prof.pass.premium = false;
    const take = Math.min(acc.coins, p.coins), bal = acc.coins - take;
    await q("UPDATE accounts SET coins = ?, profile = ? WHERE id = ?", [bal, JSON.stringify(prof), p.account_id]);
    await q("INSERT INTO ledger (account_id, delta, balance, reason, created) VALUES (?, ?, ?, ?, ?)", [p.account_id, -take, bal, `Refund ${paymentId}`, now()]);
    return take;
  });
}

// ---------- Online King of the Court (called by server.js when a game ends) ----------
async function awardKoc(accountId, won, streak) {
  if (!accountId) return null;
  try {
    const { a } = await mutate(accountId, (a) => { addGameCoins(a, won ? REWARDS.koc.win + REWARDS.koc.perStreak * Math.max(0, streak - 1) : REWARDS.koc.loss, won ? (streak > 1 ? `Win · ${streak} in a row` : "Win") : "Good run"); addXp(a, won ? PASS.xp.kocWin : PASS.xp.kocLoss, "online"); });
    return { coins: a.coins, events: a._events };
  } catch { return null; }
}
// the look and name a player shows online, built from their saved profile
async function lookFor(accountId) {
  if (!accountId) return null;
  const { rows } = await run("SELECT profile, username FROM accounts WHERE id = ?", [accountId]);
  if (!rows[0]) return null;
  const p = normalize(JSON.parse(rows[0].profile));
  const b = p.active !== "custom" && ROSTER.byId(p.active);
  if (b && (!b.price || p.unlocked[b.id] || (p.trial && p.trial.id === b.id))) return { name: b.name, look: b.look };
  const c = p.custom, pick = (cat, id) => item(cat, id) || SHOP[cat][0], j = pick("jersey", c.jersey), hb = pick("headband", c.headband).color;
  return {
    name: p.name || rows[0].username || "",
    look: { skin: pick("skin", c.skin).color, hairStyle: c.hairStyle, hair: pick("hair", c.hair).color, num: c.num ?? 23, jersey: j.jersey, shorts: j.shorts, text: j.text,
      shoes: pick("shoes", c.shoes).color, headband: hb || undefined, sweatbands: c.extras.sweatbands ? hb || "#ffffff" : undefined, goggles: !!c.extras.goggles, chain: !!c.extras.chain },
  };
}

// ---------- HTTP ----------
const hits = new Map();
function limited(key, max, windowMs = 60000) {
  const t = now(), h = (hits.get(key) || []).filter((x) => t - x < windowMs);
  h.push(t); hits.set(key, h);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || t - v[v.length - 1] > windowMs) hits.delete(k);
  return h.length > max;
}
function readJson(req) {
  return new Promise((resolve) => {
    let s = "";
    req.on("data", (c) => { s += c; if (s.length > 4096) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(s || "{}")); } catch { resolve({}); } });
  });
}
const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); };

async function handle(req, res, path) {
  if (!path.startsWith("/api/") || path.startsWith("/api/store")) return false;
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  try {
    if (req.method === "POST" && req.headers["x-cc"] !== "1") throw new UserError("Bad request.", 403); // blocks cross-site form posts
    if (limited("api:" + ip, 240)) throw new UserError("Too many requests — slow down a little.", 429);

    if (path === "/api/me" && req.method === "GET") {
      const id = await requireAccount(req, res);
      const { a } = await mutate(id, (a) => daily(a));
      return send(res, 200, view(a, a._events)), true;
    }
    if ((path === "/api/signup" || path === "/api/login") && req.method === "POST") {
      if (limited("auth:" + ip, 10)) throw new UserError("Too many tries — wait a minute.", 429);
      const { username, password } = await readJson(req);
      const u = String(username || "").trim(), pw = String(password || "");
      if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) throw new UserError("Usernames are 3–16 letters, numbers or _.");
      if (path === "/api/signup") {
        if (pw.length < 8) throw new UserError("Use at least 8 characters for your password.");
        const { rows } = await run("SELECT id FROM accounts WHERE username_lower = ?", [u.toLowerCase()]);
        if (rows[0]) throw new UserError("That username is taken.");
        const cur = await accountIdFor(req);
        const curRow = cur && (await run("SELECT username FROM accounts WHERE id = ?", [cur])).rows[0];
        // a guest becomes a saved account (keeps their progress); a signed-in player gets a brand-new account
        const id = curRow && !curRow.username ? cur : await createGuest(req, res);
        const hash = hashPassword(pw);
        try {
          await mutate(id, (a) => { a.username = u; a.username_lower = u.toLowerCase(); a.pass_hash = hash; if (!a.profile.name) a.profile.name = u; });
        } catch (e) { if (/unique|constraint/i.test(e.message)) throw new UserError("That username is taken."); throw e; }
        await run("DELETE FROM sessions WHERE account_id = ?", [id]); // fresh session after saving the account
        await newSession(req, res, id);
      } else {
        const { rows } = await run("SELECT id, pass_hash FROM accounts WHERE username_lower = ?", [u.toLowerCase()]);
        if (!rows[0] || !checkPassword(pw, rows[0].pass_hash)) throw new UserError("Wrong username or password.", 401);
        await newSession(req, res, rows[0].id);
      }
      const id = (await run("SELECT id FROM accounts WHERE username_lower = ?", [u.toLowerCase()])).rows[0].id;
      const { a } = await mutate(id, (a) => daily(a));
      return send(res, 200, view(a, a._events)), true;
    }
    if (path === "/api/logout" && req.method === "POST") {
      const t = readCookie(req);
      if (t) await run("DELETE FROM sessions WHERE token_hash = ?", [sha(t)]);
      setCookie(req, res, null);
      return send(res, 200, { ok: true }), true;
    }

    // everything below needs an account (a guest one is fine)
    const id = await requireAccount(req, res, false);
    const body = req.method === "POST" ? await readJson(req) : {};

    if (path === "/api/profile" && req.method === "POST") {
      const { a } = await mutate(id, (a) => profileAction(a, body));
      return send(res, 200, view(a, a._events)), true;
    }
    if (path === "/api/game/start" && req.method === "POST") {
      if (limited("game:" + id, 30)) throw new UserError("Too many games at once.", 429);
      const info = cleanInfo(body.mode, body.info);
      const ticket = "g_" + rid(12);
      await run("INSERT INTO tickets (id, account_id, mode, info, started) VALUES (?, ?, ?, ?, ?)", [ticket, id, body.mode, JSON.stringify(info), now()]);
      return send(res, 200, { ticket }), true;
    }
    if (path === "/api/game/finish" && req.method === "POST") {
      const { rows } = await run("SELECT * FROM tickets WHERE id = ? AND account_id = ?", [String(body.ticket || ""), id]);
      const t = rows[0];
      if (!t) throw new UserError("Unknown game.", 404);
      if (t.finished) throw new UserError("Already paid out.", 409);
      const age = now() - t.started;
      const { a, out } = await mutate(id, async (a, q) => {
        const claim = await q("UPDATE tickets SET finished = ? WHERE id = ? AND finished IS NULL", [now(), t.id]);
        if (!claim.changes) throw new UserError("Already paid out.", 409);
        if (age > TICKET_TTL) return 0;
        if (age < MIN_GAME_MS[t.mode]) { a._events.push({ type: "info", text: "That game was too short to earn coins." }); return 0; }
        const [prize, reason] = prizeFor(t.mode, JSON.parse(t.info), body.result || {}, a);
        const got = addGameCoins(a, prize, reason);
        addXp(a, body.result && body.result.won ? PASS.xp.win : PASS.xp.loss, "game");
        await q("UPDATE tickets SET prize = ? WHERE id = ?", [got, t.id]);
        return got;
      });
      return send(res, 200, { ...view(a, a._events), prize: out }), true;
    }
    if (path === "/api/game/double" && req.method === "POST") {
      const { a, out } = await mutate(id, async (a, q) => {
        const { rows } = await q("SELECT * FROM tickets WHERE id = ? AND account_id = ?", [String(body.ticket || ""), id]);
        const t = rows[0];
        if (!t || !t.finished || !t.prize) throw new UserError("Nothing to double.");
        if (t.doubled) throw new UserError("Already doubled.", 409);
        if (now() - t.finished > 15 * 60000) throw new UserError("Too late to double that one.");
        useAd(a, "double");
        await q("UPDATE tickets SET doubled = 1 WHERE id = ?", [t.id]);
        return addGameCoins(a, t.prize, "Doubled!");
      });
      return send(res, 200, { ...view(a, a._events), prize: out }), true;
    }
    if (path === "/api/ads/coins" && req.method === "POST") {
      const { a } = await mutate(id, (a) => { useAd(a, "coins"); addCoins(a, REWARDS.adCoins, "Thanks for watching!"); });
      return send(res, 200, view(a, a._events)), true;
    }
    if (path === "/api/ads/boost" && req.method === "POST") { // 30 minutes of double Crown Pass XP
      const { a } = await mutate(id, (a) => { useAd(a, "boost"); a.profile.boostUntil = Math.max(now(), a.profile.boostUntil) + REWARDS.boostMs; a._events.push({ type: "info", text: "⚡ 2× Crown Pass XP for 30 minutes!" }); });
      return send(res, 200, view(a, a._events)), true;
    }
    if (path === "/api/ads/trial" && req.method === "POST") { // play a locked baller for 20 minutes
      const { a } = await mutate(id, (a) => {
        const b = ROSTER.byId(String(body.id || ""));
        if (!b || !b.price || a.profile.unlocked[b.id]) throw new UserError("Pick a locked baller to try.");
        useAd(a, "trial");
        a.profile.trial = { id: b.id, until: now() + REWARDS.trialMs };
        a.profile.active = b.id;
        a._events.push({ type: "info", text: `${b.name} is yours for the next 20 minutes. Like them? Unlock them in the Roster.` });
      });
      return send(res, 200, view(a, a._events)), true;
    }
    if (path === "/api/pass/claim" && req.method === "POST") {
      const { a } = await mutate(id, (a) => {
        const p = a.profile, t = parseInt(body.tier, 10), track = body.track === "premium" ? "premium" : "free";
        if (!(t >= 1 && t <= PASS.tiers)) throw new UserError("Unknown tier.");
        if (tierOf(p.pass.xp) < t) throw new UserError("Keep playing to reach that tier.");
        if (track === "premium" && !p.pass.premium) throw new UserError("That's on the premium track.");
        if (p.pass.claimed[track][t]) throw new UserError("Already claimed.");
        p.pass.claimed[track][t] = true;
        grant(p, PASS[track](t), a, `Crown Pass tier ${t}`);
      });
      return send(res, 200, view(a, a._events)), true;
    }
    if (path === "/api/ads/chest" && req.method === "POST") {
      const { a } = await mutate(id, (a) => chest(a));
      return send(res, 200, view(a, a._events)), true;
    }
    if (path === "/api/history" && req.method === "GET") {
      const { rows } = await run("SELECT delta, balance, reason, created FROM ledger WHERE account_id = ? ORDER BY created DESC LIMIT 30", [id]);
      return send(res, 200, { history: rows }), true;
    }
    throw new UserError("Not found.", 404);
  } catch (e) {
    if (e instanceof UserError) send(res, e.code, { error: e.message });
    else { console.error("api:", e); send(res, 500, { error: "Something went wrong — try again." }); }
  }
  return true;
}

module.exports = { handle, accountIdFor, creditPayment, reversePayment, awardKoc, lookFor, canBuy, UserError, run };
