// Concrete Crown — your account, as seen from the browser. The server holds the real wallet (coins, items,
// unlocks, training, rewards); this file shows it, asks the server to change it, and keeps a copy for instant display.
// Every page shows a coin counter and an account button in the header.
(function (root) {
  const { SHOP, TRAIN, STAT_NAMES, REWARDS, PASS } = root.CCCatalog;
  const CACHE = "cc-cache";

  // ---------- Local copy of the server's view of you ----------
  const blank = () => ({
    guest: true, username: null, coins: 0, earnedToday: 0, dailyCap: REWARDS.dailyGameCap,
    profile: { name: "", custom: { skin: "s1", hairStyle: "short", hair: "black", jersey: "orange", shoes: "white", headband: "none", extras: {}, num: 23 }, owned: {}, train: { spd: 0, sht: 0, def: 0, dnk: 0 }, unlocked: {}, active: "custom", circuitBeaten: [] },
    daily: { streak: 0, last: "" }, ads: { left: REWARDS.adsPerDay, chestAt: 0 },
  });
  let V = blank(), online = false;
  try { const c = JSON.parse(localStorage.getItem(CACHE) || "null"); if (c && c.profile) V = { ...blank(), ...c }; } catch {}

  function accept(v) { // a fresh view from the server
    if (!v || !v.profile) return;
    const events = v.events || [];
    delete v.events;
    V = { ...blank(), ...v }; online = true;
    try { localStorage.setItem(CACHE, JSON.stringify(V)); } catch {}
    showEvents(events);
    render();
  }
  function showEvents(events) {
    for (const e of events) {
      if (e.type === "earn") toast(`+${e.amount} 🪙 · ${e.reason}`);
      else if (e.type === "xp") toast(`+${e.amount} 👑 Crown Pass XP${e.boosted ? " (2× boost)" : ""}`);
      else toast(e.text);
    }
  }
  async function api(path, body) {
    let r;
    try {
      r = await fetch(path, body === undefined ? { credentials: "same-origin" } : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CC": "1" }, body: JSON.stringify(body) });
    } catch { toast("Can't reach the server — check your connection."); throw new Error("offline"); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { if (d.error) toast(d.error); const e = new Error(d.error || "error"); e.status = r.status; e.data = d; throw e; }
    if (d.profile) accept(d);
    return d;
  }
  const refresh = () => api("/api/me").catch(() => null);
  const ready = refresh();

  // ---------- Who you are ----------
  const P = () => V.profile;
  const item = (cat, id) => SHOP[cat].find((x) => x.id === id) || SHOP[cat][0];
  const owns = (cat, id) => item(cat, id).price === 0 || !!P().owned[cat + ":" + id];
  function customLook(c = P().custom) {
    const j = item("jersey", c.jersey), hb = item("headband", c.headband).color;
    return {
      skin: item("skin", c.skin).color, hairStyle: c.hairStyle, hair: item("hair", c.hair).color, num: c.num ?? 23,
      jersey: j.jersey, shorts: j.shorts, text: j.text, shoes: item("shoes", c.shoes).color,
      headband: hb || undefined, sweatbands: c.extras.sweatbands ? hb || "#ffffff" : undefined,
      goggles: !!c.extras.goggles, chain: !!c.extras.chain,
    };
  }
  function customStats() { const s = {}; for (const k in STAT_NAMES) s[k] = TRAIN.base + TRAIN.step * (P().train[k] || 0); return s; }
  const onTrial = (id) => { const t = P().trial; return !!t && t.id === id && t.until > Date.now(); };
  const isUnlocked = (id) => { const b = root.CCRoster && root.CCRoster.byId(id); return !!b && (b.price === 0 || !!P().unlocked[id] || onTrial(id)); };
  function active() {
    const b = P().active !== "custom" && root.CCRoster && root.CCRoster.byId(P().active);
    if (b && isUnlocked(b.id)) return { id: b.id, name: b.name, look: b.look, stats: b.stats, roster: true, pos: b.pos };
    return { id: "custom", name: P().name || V.username || "You", look: customLook(), stats: customStats(), roster: false };
  }
  function mods(stats = active().stats) { // how stats change play in the solo modes (kept modest)
    const f = (v, lo, hi) => lo + ((v - 50) / 49) * (hi - lo);
    return { speed: f(stats.spd, 0.93, 1.06), shoot: f(stats.sht, 0.9, 1.15), steal: f(stats.def, 0.85, 1.2), dunk: f(stats.dnk, -40, 60) };
  }

  // ---------- Locker actions (the server checks prices and ownership) ----------
  const act = (body) => api("/api/profile", body).then(() => true, () => false);
  const buy = (cat, id) => act({ action: "buy", cat, id });
  const equip = (cat, id) => act({ action: "equip", cat, id });
  const train = (stat) => act({ action: "train", stat });
  const unlock = (id) => act({ action: "unlock", id });
  const setActive = (id) => act({ action: "active", id });
  // name and number update on screen right away; the server saves them in the background
  const setName = (name) => { V.profile.name = String(name || "").replace(/[^\w .\-']/g, "").trim().slice(0, 16); render(); return act({ action: "name", name }); };
  const setNum = (num) => { V.profile.custom.num = Math.max(0, Math.min(99, parseInt(num, 10) || 0)); render(); return act({ action: "num", num }); };

  // ---------- Games: the server decides the coins ----------
  // gameStart when a game begins, gameEnd with the result. Returns the coins earned.
  function gameStart(mode, info = {}) { return api("/api/game/start", { mode, info }).then((d) => d.ticket, () => null); }
  async function gameEnd(ticketP, result) {
    const ticket = await ticketP;
    try { sessionStorage.setItem("cc-played", String((+sessionStorage.getItem("cc-played") || 0) + 1)); } catch {}
    if (!ticket) return { prize: 0, ticket: null };
    try { const d = await api("/api/game/finish", { ticket, result }); return { prize: d.prize || 0, ticket }; } catch { return { prize: 0, ticket }; }
  }

  // ---------- Rewarded ads ----------
  async function watchAd(name) {
    if (!root.CCAds) return false;
    if (V.ads.left <= 0) { toast("You've watched the max ads for today — come back tomorrow!"); return false; }
    const r = await root.CCAds.showRewarded(name);
    if (r !== "viewed") { if (r === "unavailable") toast("No ad available right now — try again in a bit."); return false; }
    return true;
  }
  async function adBoost() { if (await watchAd("xp_boost")) await api("/api/ads/boost", {}).catch(() => {}); }
  async function adTrial(id) { if (await watchAd("baller_trial")) await api("/api/ads/trial", { id }).catch(() => {}); }
  const claimPass = (tier, track) => api("/api/pass/claim", { tier, track }).then(() => true, () => false);
  function pass() {
    const p = P().pass || { xp: 0, premium: false, claimed: { free: {}, premium: {} } };
    const tier = Math.min(PASS.tiers, Math.floor(p.xp / PASS.xpPerTier));
    let claimable = 0;
    for (let t = 1; t <= tier; t++) { if (!p.claimed.free[t]) claimable++; if (p.premium && !p.claimed.premium[t]) claimable++; }
    return { ...p, tier, into: p.xp % PASS.xpPerTier, claimable, boostUntil: P().boostUntil || 0 };
  }
  // A between-games ad before starting the next game: at most every 3 minutes, never for paying players.
  async function breakThen(fn) {
    let last = 0; try { last = +localStorage.getItem("cc-int") || 0; } catch {}
    let played = 0; try { played = +sessionStorage.getItem("cc-played") || 0; } catch {}
    if (played > 0 && !(P().flags || {}).noads && root.CCAds && Date.now() - last > 180000) { // never before your first game of a visit
      try { localStorage.setItem("cc-int", String(Date.now())); } catch {}
      await root.CCAds.interstitial();
    }
    fn();
  }
  async function adFreeCoins() { if (await watchAd("free_coins")) await api("/api/ads/coins", {}).catch(() => {}); }
  const chestReady = () => Date.now() >= (V.ads.chestAt || 0);
  async function adChest() {
    if (!chestReady()) return toast("The chest is still locked — check back later.");
    if (await watchAd("mystery_chest")) await api("/api/ads/chest", {}).catch(() => {});
  }
  // After a game: offer to double what you just earned.
  function offerDouble(container, game) {
    if (!container || !game || !game.prize || !game.ticket) return;
    container.querySelectorAll(".ad-double").forEach((b) => b.remove());
    const b = document.createElement("button");
    b.className = "btn ad-double";
    b.innerHTML = `▶ Watch an ad: double to <b>${game.prize * 2}</b> 🪙`;
    b.addEventListener("click", async () => {
      b.disabled = true;
      if (await watchAd("double_coins")) { try { await api("/api/game/double", { ticket: game.ticket }); b.remove(); return; } catch {} }
      b.disabled = false;
    });
    container.appendChild(b);
  }

  // ---------- Coin store ----------
  let storeInfo = null;
  async function store() {
    if (storeInfo) return storeInfo;
    try { const r = await fetch("/api/store/packs"); storeInfo = r.ok ? await r.json() : { enabled: false, packs: [] }; }
    catch { storeInfo = { enabled: false, packs: [] }; }
    return storeInfo;
  }
  async function buyPack(id) {
    if (V.guest) { toast("Save your account first so your coins are never lost."); openAccount("signup"); return; }
    try { const d = await api("/api/store/checkout", { pack: id }); if (d.url) location.href = d.url; }
    catch (e) { if (e.data && e.data.needAccount) openAccount("signup"); }
  }
  async function claimReturn() { // back from checkout: ?paid=<session id>
    const u = new URL(location.href), sid = u.searchParams.get("paid");
    if (u.searchParams.has("canceled")) toast("Checkout canceled — you weren't charged.");
    u.searchParams.delete("paid"); u.searchParams.delete("canceled");
    if (u.href !== location.href) history.replaceState(null, "", u.pathname + u.search + u.hash);
    if (!sid) return;
    try {
      const before = V.coins, d = await api("/api/store/claim", { session: sid });
      await refresh();
      const got = V.coins - before;
      toast(got > 0 ? `+${got.toLocaleString()} 🪙 · Purchase — thank you!` : d.credited ? "Unlocked — thank you! Enjoy." : d.paid ? "Thanks! It's already in your account." : "Payment is still processing — it'll appear shortly.");
    } catch {}
  }
  async function restore() {
    try { const d = await api("/api/store/restore", {}); await refresh(); toast(d.credited ? `+${d.credited} 🪙 · Found a missing purchase` : "All your purchases are already in your wallet."); } catch {}
  }

  // ---------- Header: coins + account ----------
  let pill = null, acctBtn = null;
  function render() {
    if (pill) { pill.querySelector("b").textContent = V.coins.toLocaleString(); pill.classList.toggle("has-rewards", pass().claimable > 0); }
    if (acctBtn) { acctBtn.textContent = V.guest ? "👤 Save progress" : `👤 ${V.username}`; acctBtn.classList.toggle("guest", V.guest); }
    root.dispatchEvent(new CustomEvent("cc-profile"));
  }
  function mountHeader() {
    const header = document.querySelector(".koc-top") || document.querySelector(".nav");
    if (!header || header.querySelector(".coin-pill")) return;
    pill = document.createElement("a");
    pill.href = "locker.html"; pill.className = "coin-pill"; pill.title = "Your coins — open the Locker Room";
    pill.innerHTML = "🪙 <b></b> <span>Locker</span>";
    acctBtn = document.createElement("button");
    acctBtn.type = "button"; acctBtn.className = "acct-btn";
    acctBtn.addEventListener("click", () => openAccount());
    const before = header.querySelector(".music-btn") || header.querySelector(".nav-toggle");
    header.insertBefore(pill, before); header.insertBefore(acctBtn, before);
    render();
  }
  let toastBox = null;
  function toast(text) {
    if (!text) return;
    if (!toastBox) { toastBox = document.createElement("div"); toastBox.className = "coin-toasts"; document.body.appendChild(toastBox); }
    const t = document.createElement("div"); t.className = "coin-toast"; t.textContent = text;
    toastBox.appendChild(t);
    if (pill && /🪙/.test(text)) { pill.classList.remove("bump"); void pill.offsetWidth; pill.classList.add("bump"); }
    setTimeout(() => t.remove(), 3400);
  }

  // ---------- Account panel: save progress / log in / log out / coin history ----------
  function openAccount(tab) {
    document.querySelector(".acct-modal")?.remove();
    const m = document.createElement("div");
    m.className = "acct-modal";
    m.innerHTML = `<div class="acct-box" role="dialog" aria-modal="true" aria-label="Account"><button class="acct-x" aria-label="Close">✕</button><div class="acct-body"></div></div>`;
    document.body.appendChild(m);
    const close = () => m.remove();
    m.addEventListener("click", (e) => { if (e.target === m) close(); });
    m.querySelector(".acct-x").onclick = close;
    const body = m.querySelector(".acct-body");
    const form = (mode) => {
      const signup = mode === "signup";
      body.innerHTML = `
        <h2>${signup ? "Save your progress" : "Log in"}</h2>
        <p class="acct-sub">${signup
          ? (V.guest ? `Pick a username and password to keep your ${V.coins.toLocaleString()} coins, items and ballers — and play on any device.` : "Create another account.")
          : (V.guest && (V.coins > 300 || Object.keys(V.profile.owned).length) ? "Heads up: logging in switches to that account. This guest progress isn't saved — save it first if you want to keep it." : "Welcome back.")}</p>
        <form class="acct-form">
          <label>Username <input name="u" autocomplete="username" maxlength="16" required pattern="[A-Za-z0-9_]{3,16}" title="3–16 letters, numbers or _"></label>
          <label>Password <input name="p" type="password" autocomplete="${signup ? "new-password" : "current-password"}" minlength="${signup ? 8 : 1}" required></label>
          ${signup ? '<label>Password again <input name="p2" type="password" autocomplete="new-password" required></label>' : ""}
          <p class="acct-err" aria-live="polite"></p>
          <button class="btn" type="submit">${signup ? "Save my account" : "Log in"}</button>
        </form>
        <p class="acct-switch">${signup ? 'Already have an account? <a href="#" data-go="login">Log in</a>' : 'New here? <a href="#" data-go="signup">Save your progress</a>'}</p>
        ${signup ? '<p class="acct-fine">There\'s no email, so write your password down — we can\'t reset it. Under 13? Ask a parent first.</p>' : ""}`;
      body.querySelector("[data-go]").onclick = (e) => { e.preventDefault(); form(e.target.dataset.go); };
      const f = body.querySelector("form"), err = body.querySelector(".acct-err");
      f.onsubmit = async (e) => {
        e.preventDefault();
        err.textContent = "";
        if (signup && f.p.value !== f.p2.value) { err.textContent = "Passwords don't match."; return; }
        const btn = f.querySelector("button"); btn.disabled = true;
        try {
          const r = await fetch(signup ? "/api/signup" : "/api/login", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CC": "1" }, body: JSON.stringify({ username: f.u.value, password: f.p.value }) });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) { err.textContent = d.error || "Something went wrong."; btn.disabled = false; return; }
          accept(d); close();
          toast(signup ? `Account saved — welcome, ${V.username}!` : `Logged in as ${V.username}`);
          setTimeout(() => location.reload(), 900); // the page picks up your account's baller
        } catch { err.textContent = "Can't reach the server."; btn.disabled = false; }
      };
      f.u.focus();
    };
    const me = async () => {
      body.innerHTML = `<h2>👤 ${V.username}</h2><p class="acct-sub">🪙 ${V.coins.toLocaleString()} coins · coins from games today: ${V.earnedToday.toLocaleString()} / ${V.dailyCap.toLocaleString()}</p>
        <h3>Recent coins</h3><ul class="acct-hist"><li>Loading…</li></ul>
        <button class="btn btn-ghost" data-out>Log out</button>`;
      body.querySelector("[data-out]").onclick = async () => {
        await fetch("/api/logout", { method: "POST", credentials: "same-origin", headers: { "X-CC": "1" } }).catch(() => {});
        try { localStorage.removeItem(CACHE); } catch {}
        location.reload();
      };
      try {
        const r = await fetch("/api/history", { credentials: "same-origin" }), d = await r.json();
        const ul = body.querySelector(".acct-hist"); ul.innerHTML = "";
        for (const h of d.history || []) { const li = document.createElement("li"); li.innerHTML = `<span></span><b class="${h.delta < 0 ? "neg" : ""}">${h.delta > 0 ? "+" : ""}${h.delta}</b>`; li.firstChild.textContent = h.reason; ul.appendChild(li); }
        if (!ul.children.length) ul.innerHTML = "<li>Nothing yet.</li>";
      } catch {}
    };
    if (!V.guest && !tab) me(); else form(tab || "signup");
  }

  root.CCProfile = {
    SHOP, TRAIN, STAT_NAMES, AD_COINS: REWARDS.adCoins, ready,
    get data() { return { ...V.profile, coins: V.coins, ads: V.ads, daily: V.daily, guest: V.guest, username: V.username }; },
    get coins() { return V.coins; }, get online() { return online; },
    active, mods, customLook, customStats, owns, item, buy, equip, train, unlock, isUnlocked, setActive, setName, setNum,
    gameStart, gameEnd, offerDouble, toast, adFreeCoins, adChest, chestReady, adsLeft: () => V.ads.left,
    adBoost, adTrial, onTrial, claimPass, pass, breakThen, PASS, get deal() { return V.deal; }, get dealEnds() { return V.dealEnds; },
    get flags() { return P().flags || {}; },
    store, buyPack, claimReturn, restore, refresh, openAccount, accept,
    serverCoins(msg) { if (typeof msg.coins === "number") { V.coins = msg.coins; render(); } showEvents(msg.events || []); refresh(); },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountHeader); else mountHeader();
})(self);
