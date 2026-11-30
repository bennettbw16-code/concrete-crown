// Concrete Crown — your profile: coins, owned items, your custom baller, unlocked roster ballers, and who you play as.
// Saved in this browser (localStorage). Every page shows a coin counter in the header.
(function (root) {
  const KEY = "cc-profile";
  const SKIN = ["#8d5524", "#c68642", "#e0ac69", "#f1c27d", "#5c3a1e", "#ffdbac"];

  // ---------- The shop ----------
  // price 0 = free. Each item has an id unique within its category.
  const SHOP = {
    skin: SKIN.map((c, i) => ({ id: "s" + i, name: "Tone " + (i + 1), color: c, price: 0 })),
    hairStyle: [
      { id: "short", name: "Short", price: 0 }, { id: "fade", name: "Fade", price: 0 }, { id: "bald", name: "Clean", price: 0 },
      { id: "afro", name: "Afro", price: 300 }, { id: "twists", name: "Twists", price: 350 }, { id: "bun", name: "Top Bun", price: 300 },
      { id: "braids", name: "Braids", price: 400 }, { id: "locs", name: "Locs", price: 450 }, { id: "mohawk", name: "Mohawk", price: 500 },
    ],
    hair: [
      { id: "black", name: "Black", color: "#1a1a1a", price: 0 }, { id: "brown", name: "Brown", color: "#3b2314", price: 0 },
      { id: "chestnut", name: "Chestnut", color: "#6b4423", price: 0 }, { id: "blonde", name: "Blonde", color: "#d4a017", price: 0 },
      { id: "red", name: "Red", color: "#b23a2e", price: 150 }, { id: "platinum", name: "Platinum", color: "#e8e0d0", price: 250 },
      { id: "blue", name: "Electric Blue", color: "#2979ff", price: 300 }, { id: "pink", name: "Hot Pink", color: "#ff4fd8", price: 300 },
      { id: "green", name: "Slime Green", color: "#64dd17", price: 300 },
    ],
    jersey: [
      { id: "orange", name: "Orange", jersey: "#ff6b1a", shorts: "#c4510f", text: "#111", price: 0 },
      { id: "red", name: "Red", jersey: "#e53935", shorts: "#a52422", text: "#fff", price: 0 },
      { id: "green", name: "Green", jersey: "#3ddc84", shorts: "#1f9e58", text: "#0b2a18", price: 0 },
      { id: "purple", name: "Purple", jersey: "#9c6bff", shorts: "#6a3fcf", text: "#fff", price: 0 },
      { id: "sky", name: "Sky", jersey: "#4fc3f7", shorts: "#1d7fae", text: "#0b2533", price: 0 },
      { id: "black", name: "Black", jersey: "#222222", shorts: "#111111", text: "#ffd23f", price: 0 },
      { id: "midnight", name: "Midnight", jersey: "#1a237e", shorts: "#0d1440", text: "#ffd23f", price: 400 },
      { id: "forest", name: "Forest", jersey: "#2e7d32", shorts: "#1b5e20", text: "#fff", price: 400 },
      { id: "neon", name: "Neon", jersey: "#ff4fd8", shorts: "#9c27b0", text: "#fff", price: 500 },
      { id: "ice", name: "Ice", jersey: "#e0f7fa", shorts: "#80deea", text: "#0b2533", price: 500 },
      { id: "chrome", name: "Chrome", jersey: "#cfd8dc", shorts: "#90a4ae", text: "#111", price: 600 },
      { id: "gold", name: "Gold Rush", jersey: "#ffd23f", shorts: "#b8860b", text: "#111", price: 600 },
      { id: "lava", name: "Lava", jersey: "#ff3d00", shorts: "#bf360c", text: "#ffd23f", price: 700 },
      { id: "royal", name: "Royal", jersey: "#5e35b1", shorts: "#311b92", text: "#ffd23f", price: 700 },
    ],
    shoes: [
      { id: "white", name: "White", color: "#f4f4f4", price: 0 }, { id: "black", name: "Black", color: "#111111", price: 0 },
      { id: "blue", name: "Blue", color: "#2979ff", price: 200 }, { id: "red", name: "Red", color: "#e53935", price: 200 },
      { id: "neon", name: "Volt", color: "#c6ff00", price: 300 }, { id: "pink", name: "Pink", color: "#ff4fd8", price: 300 },
      { id: "gold", name: "Gold", color: "#ffd23f", price: 500 },
    ],
    headband: [
      { id: "none", name: "None", color: null, price: 0 }, { id: "white", name: "White", color: "#ffffff", price: 100 },
      { id: "black", name: "Black", color: "#111111", price: 100 }, { id: "red", name: "Red", color: "#e53935", price: 150 },
      { id: "blue", name: "Blue", color: "#2979ff", price: 150 }, { id: "gold", name: "Gold", color: "#ffd23f", price: 400 },
    ],
    extras: [ // toggles: own it, then switch it on/off
      { id: "sweatbands", name: "Wristbands", price: 150 }, { id: "goggles", name: "Goggles", price: 250 },
      { id: "chain", name: "Gold Chain", price: 800 },
    ],
  };
  const TRAIN = { max: 5, step: 3, base: 70, cost: (lvl) => 200 * (lvl + 1) }; // custom baller training: 70 → 85
  const STAT_NAMES = { spd: "Speed", sht: "Shooting", def: "Defense", dnk: "Dunking" };

  // ---------- Save ----------
  const fresh = () => ({
    coins: 250, // welcome bonus
    name: "",
    custom: { skin: "s1", hairStyle: "short", hair: "black", jersey: "orange", shoes: "white", headband: "none", extras: {}, num: 23 },
    owned: {}, // "category:id" → true
    train: { spd: 0, sht: 0, def: 0, dnk: 0 },
    unlocked: {}, // roster baller id → true
    active: "custom",
    daily: { last: "", streak: 0 },
    ads: { day: "", count: 0, chestAt: 0 },
    purchase: { player: "", credited: {} }, // coin-store recovery code + payments already turned into coins
  });
  let P = fresh();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved) P = { ...fresh(), ...saved, custom: { ...fresh().custom, ...(saved.custom || {}) } };
    else { // carry over a name/look from City Circuit if they already made one
      const c = JSON.parse(localStorage.getItem("cc-circuit") || "{}");
      if (c.name) P.name = c.name;
      if (Number.isInteger(c.skin)) P.custom.skin = "s" + c.skin;
      if (Number.isInteger(c.jersey)) P.custom.jersey = SHOP.jersey[c.jersey]?.id || "orange";
    }
  } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch {} render(); };
  if (!P.purchase || !P.purchase.player) { // recovery code: 4 groups of 4, e.g. K7QM-2XPA-9RTE-WB4C
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", r = new Uint32Array(16);
    (root.crypto || {}).getRandomValues ? root.crypto.getRandomValues(r) : r.forEach((_, i) => (r[i] = Math.random() * 1e9));
    const c = [...r].map((x) => A[x % A.length]).join("");
    P.purchase = { player: `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}-${c.slice(12)}`, credited: (P.purchase && P.purchase.credited) || {} };
    try { localStorage.setItem(KEY, JSON.stringify(P)); } catch {}
  }

  // ---------- Who you are ----------
  const item = (cat, id) => SHOP[cat].find((x) => x.id === id) || SHOP[cat][0];
  const owns = (cat, id) => item(cat, id).price === 0 || !!P.owned[cat + ":" + id];
  function customLook(c = P.custom) {
    const j = item("jersey", c.jersey);
    return {
      skin: item("skin", c.skin).color, hairStyle: c.hairStyle, hair: item("hair", c.hair).color, num: c.num ?? 23,
      jersey: j.jersey, shorts: j.shorts, text: j.text, shoes: item("shoes", c.shoes).color,
      headband: item("headband", c.headband).color || undefined,
      sweatbands: c.extras.sweatbands ? (item("headband", c.headband).color || "#ffffff") : undefined,
      goggles: !!c.extras.goggles, chain: !!c.extras.chain,
    };
  }
  function customStats() { const s = {}; for (const k in STAT_NAMES) s[k] = TRAIN.base + TRAIN.step * (P.train[k] || 0); return s; }

  // the baller you're playing as: { name, look, stats, id, roster }
  function active() {
    const b = P.active !== "custom" && root.CCRoster && root.CCRoster.byId(P.active);
    if (b && (b.price === 0 || P.unlocked[b.id])) return { id: b.id, name: b.name, look: b.look, stats: b.stats, roster: true, pos: b.pos };
    return { id: "custom", name: P.name || "You", look: customLook(), stats: customStats(), roster: false };
  }
  // how stats change play in the solo modes (kept modest)
  function mods(stats = active().stats) {
    const f = (v, lo, hi) => lo + ((v - 50) / 49) * (hi - lo);
    return { speed: f(stats.spd, 0.93, 1.06), shoot: f(stats.sht, 0.9, 1.15), steal: f(stats.def, 0.85, 1.2), dunk: f(stats.dnk, -40, 60) };
  }

  // ---------- Coins ----------
  function earn(amount, reason = "") {
    amount = Math.max(0, Math.round(amount));
    if (!amount) return 0;
    P.coins += amount; save();
    toast(`+${amount} 🪙${reason ? " · " + reason : ""}`);
    return amount;
  }
  function spend(amount) { if (P.coins < amount) return false; P.coins -= amount; save(); return true; }

  // ---------- Header coin counter + toasts ----------
  let pill = null;
  function render() {
    if (pill) pill.querySelector("b").textContent = P.coins.toLocaleString();
    root.dispatchEvent(new CustomEvent("cc-profile"));
  }
  function mountHeader() {
    const header = document.querySelector(".koc-top") || document.querySelector(".nav");
    if (!header || header.querySelector(".coin-pill")) return;
    pill = document.createElement("a");
    pill.href = "locker.html"; pill.className = "coin-pill"; pill.title = "Your coins — open the Locker Room";
    pill.innerHTML = "🪙 <b></b> <span>Locker</span>";
    const music = header.querySelector(".music-btn");
    if (music) header.insertBefore(pill, music);
    else if (header.querySelector(".nav-toggle")) header.insertBefore(pill, header.querySelector(".nav-toggle"));
    else header.appendChild(pill);
    render();
  }
  let toastBox = null;
  function toast(text) {
    if (!toastBox) { toastBox = document.createElement("div"); toastBox.className = "coin-toasts"; document.body.appendChild(toastBox); }
    const t = document.createElement("div"); t.className = "coin-toast"; t.textContent = text;
    toastBox.appendChild(t);
    if (pill) { pill.classList.remove("bump"); void pill.offsetWidth; pill.classList.add("bump"); }
    setTimeout(() => t.remove(), 3200);
  }

  // ---------- Daily bonus: come back every day, it grows for 7 days ----------
  const today = () => new Date().toISOString().slice(0, 10);
  function daily() {
    const d = today();
    if (P.daily.last === d) return;
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    P.daily.streak = P.daily.last === yesterday ? Math.min(7, P.daily.streak + 1) : 1;
    P.daily.last = d;
    earn(50 * P.daily.streak, `Daily bonus · day ${P.daily.streak}${P.daily.streak < 7 ? " (come back tomorrow for more)" : " (max!)"}`);
  }

  // ---------- Rewarded ads ----------
  const AD_DAILY_CAP = 10, AD_COINS = 75, CHEST_COOLDOWN = 4 * 3600 * 1000;
  function adsLeft() { if (P.ads.day !== today()) { P.ads.day = today(); P.ads.count = 0; } return AD_DAILY_CAP - P.ads.count; }
  async function watchAd(name) {
    if (!root.CCAds) return false;
    if (adsLeft() <= 0) { toast("You've watched the max ads for today — come back tomorrow!"); return false; }
    const r = await root.CCAds.showRewarded(name);
    if (r !== "viewed") { if (r === "unavailable") toast("No ad available right now — try again in a bit."); return false; }
    adsLeft(); P.ads.count++; save();
    return true;
  }
  async function adFreeCoins() { if (await watchAd("free_coins")) earn(AD_COINS, "Thanks for watching!"); }
  const chestReady = () => Date.now() >= (P.ads.chestAt || 0);
  async function adChest() {
    if (!chestReady()) return toast("The chest is still locked — check back later.");
    if (!(await watchAd("mystery_chest"))) return;
    P.ads.chestAt = Date.now() + CHEST_COOLDOWN;
    // 70%: a coin haul. 30%: a random cosmetic you don't own yet (or coins if you own everything).
    const locked = [];
    for (const cat of ["hairStyle", "hair", "jersey", "shoes", "headband", "extras"]) for (const it of SHOP[cat]) if (it.price > 0 && !P.owned[cat + ":" + it.id]) locked.push([cat, it]);
    if (Math.random() < 0.3 && locked.length) {
      const [cat, it] = locked[Math.floor(Math.random() * locked.length)];
      P.owned[cat + ":" + it.id] = true; save();
      toast(`🎁 Chest: you got "${it.name}" (${cat === "hairStyle" ? "hairstyle" : cat})! Equip it in the Locker Room.`);
    } else earn([100, 150, 200, 250, 300, 500][Math.floor(Math.random() ** 1.6 * 6)], "Mystery chest");
  }
  // After a game: offer to double what you just earned. Adds a button to `container`.
  function offerDouble(container, amount, label = "coins") {
    if (!container || !amount) return;
    container.querySelectorAll(".ad-double").forEach((b) => b.remove());
    const b = document.createElement("button");
    b.className = "btn ad-double";
    b.innerHTML = `▶ Watch an ad: double to <b>${amount * 2}</b> 🪙`;
    b.addEventListener("click", async () => {
      b.disabled = true;
      if (await watchAd("double_" + label)) { earn(amount, "Doubled!"); b.remove(); } else b.disabled = false;
    });
    container.appendChild(b);
  }

  // ---------- Coin store (real money, via Stripe on the server) ----------
  let storeInfo = null;
  async function store() {
    if (storeInfo) return storeInfo;
    try { const r = await fetch("/api/store/packs"); storeInfo = r.ok ? await r.json() : { enabled: false, packs: [] }; }
    catch { storeInfo = { enabled: false, packs: [] }; }
    return storeInfo;
  }
  async function buyPack(id) {
    const r = await fetch("/api/store/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pack: id, player: P.purchase.player }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.url) { toast(d.error || "Couldn't open checkout. Try again."); return; }
    location.href = d.url; // Stripe's secure checkout page
  }
  function applyCredits(list, quiet) {
    let total = 0;
    for (const c of list || []) if (c && c.id && !P.purchase.credited[c.id]) { P.purchase.credited[c.id] = true; total += c.coins; }
    if (total) earn(total, "Purchase — thank you!");
    else if (!quiet) toast("No new purchases to restore.");
    return total;
  }
  async function claimReturn() { // back from checkout: ?paid=<session id>
    const u = new URL(location.href), sid = u.searchParams.get("paid");
    if (u.searchParams.has("canceled")) toast("Checkout canceled — you weren't charged.");
    u.searchParams.delete("paid"); u.searchParams.delete("canceled");
    if (u.href !== location.href) history.replaceState(null, "", u.pathname + u.search + u.hash);
    if (!sid) return;
    try {
      const r = await fetch(`/api/store/claim?session=${encodeURIComponent(sid)}&player=${encodeURIComponent(P.purchase.player)}`);
      const d = await r.json();
      if (!applyCredits(d.credits, true)) toast("Payment is still processing — your coins will appear shortly. Use Restore purchases if they don't.");
    } catch { toast("Couldn't confirm your payment yet — use Restore purchases in a minute."); }
  }
  async function restore(code) {
    code = String(code || P.purchase.player).trim().toUpperCase();
    if (!/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/.test(code)) { toast("That recovery code doesn't look right."); return; }
    try {
      const r = await fetch(`/api/store/history?player=${encodeURIComponent(code)}`);
      const d = await r.json();
      if (!r.ok) { toast(d.error || "Couldn't restore right now."); return; }
      if (code !== P.purchase.player) { P.purchase.player = code; save(); } // future purchases go to this code too
      applyCredits(d.credits, false);
    } catch { toast("Couldn't reach the store — try again."); }
  }

  // ---------- Buying things ----------
  function buy(cat, id) {
    const it = item(cat, id);
    if (owns(cat, id)) return true;
    if (!spend(it.price)) return false;
    P.owned[cat + ":" + id] = true; save();
    return true;
  }
  function equip(cat, id) {
    if (!owns(cat, id)) return false;
    if (cat === "extras") P.custom.extras[id] = !P.custom.extras[id];
    else P.custom[cat] = id;
    save(); return true;
  }
  function train(stat) {
    const lvl = P.train[stat] || 0;
    if (lvl >= TRAIN.max || !spend(TRAIN.cost(lvl))) return false;
    P.train[stat] = lvl + 1; save(); return true;
  }
  function unlock(id) {
    const b = root.CCRoster.byId(id);
    if (!b || b.price === 0 || P.unlocked[id]) return true;
    if (!spend(b.price)) return false;
    P.unlocked[id] = true; save(); return true;
  }
  const isUnlocked = (id) => { const b = root.CCRoster && root.CCRoster.byId(id); return !!b && (b.price === 0 || !!P.unlocked[id]); };
  function setActive(id) { if (id === "custom" || isUnlocked(id)) { P.active = id; save(); return true; } return false; }
  function setName(n) { P.name = String(n || "").replace(/[^\w .\-']/g, "").trim().slice(0, 16); save(); }
  function setNum(n) { P.custom.num = Math.max(0, Math.min(99, parseInt(n, 10) || 0)); save(); }

  root.CCProfile = {
    SHOP, TRAIN, STAT_NAMES, get data() { return P; }, get coins() { return P.coins; },
    active, mods, customLook, customStats, owns, item, buy, equip, train, unlock, isUnlocked, setActive, setName, setNum,
    earn, spend, toast, adFreeCoins, adChest, chestReady, adsLeft, offerDouble, AD_COINS,
    store, buyPack, claimReturn, restore, get recoveryCode() { return P.purchase.player; },
  };

  const start = () => { mountHeader(); daily(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(self);
