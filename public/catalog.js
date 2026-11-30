// Concrete Crown — the shop catalog, training costs and game rewards. Shared by the browser and the server
// (the server's copy is the one that counts: it checks every price and decides every reward).
(function (root) {
  const SKIN = ["#8d5524", "#c68642", "#e0ac69", "#f1c27d", "#5c3a1e", "#ffdbac"];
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
      { id: "gold", name: "Solid Gold", color: "#ffd23f", price: 1200, elite: true },
      { id: "aurora", name: "Aurora", color: "#7c4dff", price: null, source: "pass" },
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
      { id: "diamond", name: "Diamond", jersey: "#b9f2ff", shorts: "#4fc3f7", text: "#0b2533", price: 2500, elite: true },
      { id: "galaxy", name: "Galaxy", jersey: "#311b92", shorts: "#000000", text: "#e1bee7", price: 3000, elite: true },
      { id: "flame", name: "Flame", jersey: "#ff3d00", shorts: "#ffd23f", text: "#111", price: 3500, elite: true },
      { id: "founder", name: "Founder", jersey: "#0f0f0f", shorts: "#ffd23f", text: "#ffd23f", price: null, source: "starter" },
      { id: "streetlights", name: "Streetlights", jersey: "#ffb300", shorts: "#1a1a2e", text: "#1a1a2e", price: null, source: "pass" },
    ],
    shoes: [
      { id: "white", name: "White", color: "#f4f4f4", price: 0 }, { id: "black", name: "Black", color: "#111111", price: 0 },
      { id: "blue", name: "Blue", color: "#2979ff", price: 200 }, { id: "red", name: "Red", color: "#e53935", price: 200 },
      { id: "neon", name: "Volt", color: "#c6ff00", price: 300 }, { id: "pink", name: "Pink", color: "#ff4fd8", price: 300 },
      { id: "gold", name: "Gold", color: "#ffd23f", price: 500 },
      { id: "diamond", name: "Diamond", color: "#b9f2ff", price: 1500, elite: true },
      { id: "flame", name: "Flame", color: "#ff6d00", price: 2000, elite: true },
      { id: "neonpass", name: "Neon Pass", color: "#00e5ff", price: null, source: "pass" },
    ],
    headband: [
      { id: "none", name: "None", color: null, price: 0 }, { id: "white", name: "White", color: "#ffffff", price: 100 },
      { id: "black", name: "Black", color: "#111111", price: 100 }, { id: "red", name: "Red", color: "#e53935", price: 150 },
      { id: "blue", name: "Blue", color: "#2979ff", price: 150 }, { id: "gold", name: "Gold", color: "#ffd23f", price: 400 },
      { id: "founder", name: "Founder", color: "#ffd23f", price: null, source: "starter" },
      { id: "neonband", name: "Neon", color: "#ff4fd8", price: null, source: "pass" },
    ],
    extras: [ // toggles: own it, then switch it on/off
      { id: "sweatbands", name: "Wristbands", price: 150 }, { id: "goggles", name: "Goggles", price: 250 },
      { id: "chain", name: "Gold Chain", price: 800 },
    ],
  };
  const TRAIN = { max: 5, step: 3, base: 70, cost: (lvl) => 200 * (lvl + 1) }; // custom baller training: 70 → 85
  const STAT_NAMES = { spd: "Speed", sht: "Shooting", def: "Defense", dnk: "Dunking" };


  // coins for finishing a game (the server pays these; see accounts.js)
  const REWARDS = {
    circuit: { win: (stop) => 100 + 50 * stop, firstWinBonus: 200, loss: 20 },
    court: { win: { easy: 60, medium: 120, hard: 200 }, loss: 15 },           // The Cage, Rooftop 9, Pier Park
    twentyone: { win: { chill: 60, hooper: 120, legend: 220 }, fourPlayerBonus: 1.25, loss: (score) => 10 + 2 * Math.min(20, score) },
    dunk: { perPoint: 1, perfectBonus: 100, title: 150 },
    koc: { win: 40, perStreak: 10, loss: 10 },
    adCoins: 75, adsPerDay: 20, adCoinsPerDay: 10, boostsPerDay: 3, trialsPerDay: 5, boostMs: 30 * 60000, trialMs: 20 * 60000, chestCooldownMs: 4 * 3600 * 1000,
    dailyBonus: (streak) => 50 * Math.min(7, streak),
    dailyGameCap: 6000, // most coins anyone can earn from games in a day
  };
  // ---------- Crown Pass: climb 30 tiers by playing; premium track costs real money ----------
  const PASS = {
    season: "S1", name: "Season 1: Streetlights", ends: "2027-02-01", tiers: 30, xpPerTier: 300,
    xp: { win: 120, loss: 50, kocWin: 80, kocLoss: 30, ad: 25 },
    free: (t) => ({ coins: t % 10 === 0 ? 300 : 40 + 4 * t }),
    premium: (t) => ({ 5: { item: ["hair", "aurora"] }, 10: { item: ["shoes", "neonpass"] }, 15: { item: ["headband", "neonband"] },
                       20: { item: ["jersey", "streetlights"] }, 25: { coins: 2000 }, 30: { coins: 3000 } }[t] || { coins: 150 + 10 * t }),
  };
  const passTotals = () => { let free = 0, prem = 0; for (let t = 1; t <= PASS.tiers; t++) { free += PASS.free(t).coins || 0; prem += PASS.premium(t).coins || 0; } return { free, prem }; };

  // ---------- Deal of the day: one item 40% off, the same for everyone, changes at midnight UTC ----------
  function dealFor(day) {
    const pool = [];
    for (const cat of ["hairStyle", "hair", "jersey", "shoes", "headband", "extras"]) for (const it of SHOP[cat]) if (it.price > 0) pool.push([cat, it]);
    let h = 0; for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const [cat, it] = pool[h % pool.length];
    return { cat, id: it.id, name: it.name, was: it.price, price: Math.round((it.price * 0.6) / 10) * 10 };
  }

  const api = { SKIN, SHOP, TRAIN, STAT_NAMES, REWARDS, PASS, passTotals, dealFor };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CCCatalog = api;
})(typeof self !== "undefined" ? self : this);
