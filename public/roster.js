// Concrete Crown — the roster: 16 original streetball crews from around the city, 6 ballers each.
// Everyone here is fictional. Stats run 50–99: spd (speed), sht (shooting), def (defense/steals), dnk (dunking).
// Prices are in coins; a price of 0 means the baller is free to play.
(function (root) {
  const CREWS = [
    { id: "maple", name: "Maple St. Lions", hood: "Home Block", colors: ["#ff6b1a", "#c4510f", "#111"] },
    { id: "chains", name: "Eastside Chains", hood: "Eastside", colors: ["#90a4ae", "#455a64", "#111"] },
    { id: "tides", name: "Harbor Tides", hood: "Harbor", colors: ["#26c6da", "#00838f", "#0b2533"] },
    { id: "skyline", name: "Midtown Skyline", hood: "Midtown", colors: ["#b5468b", "#6a1b5a", "#fff"] },
    { id: "crowns", name: "Downtown Crowns", hood: "Downtown", colors: ["#ffd23f", "#b8860b", "#111"] },
    { id: "blizzard", name: "Northside Blizzard", hood: "Northside", colors: ["#e3f2fd", "#90caf9", "#0d2b4a"] },
    { id: "scorch", name: "Southside Scorch", hood: "Southside", colors: ["#e53935", "#ffb300", "#fff"] },
    { id: "strays", name: "Westend Strays", hood: "Westend", colors: ["#424242", "#9e9e9e", "#fff"] },
    { id: "gulls", name: "Boardwalk Gulls", hood: "Boardwalk", colors: ["#81d4fa", "#d7b98e", "#0b2533"] },
    { id: "regals", name: "Uptown Regals", hood: "Uptown", colors: ["#3949ab", "#1a237e", "#ffd23f"] },
    { id: "rapids", name: "Riverside Rapids", hood: "Riverside", colors: ["#43a047", "#1b5e20", "#fff"] },
    { id: "ironyard", name: "Iron Yard", hood: "Rail Yards", colors: ["#a1543a", "#5d4037", "#fff"] },
    { id: "neon", name: "Neon District", hood: "Arcade Row", colors: ["#ff4fd8", "#00e5ff", "#111"] },
    { id: "bricks", name: "Old Mill Bricks", hood: "Old Mill", colors: ["#b23a2e", "#f3e5c0", "#fff"] },
    { id: "falcons", name: "Hilltop Pumas", hood: "Hilltop", colors: ["#2e7d32", "#ff9800", "#fff"] },
    { id: "sharks", name: "Bayside Sharks", hood: "Bayside", colors: ["#1e3a5f", "#78909c", "#fff"] },
  ];

  const NICKS = [
    "Smoke", "Tank", "Blaze", "Dime", "Handles", "Slim", "Rocket", "Moose", "Nitro", "Juice", "Bullet", "Bounce",
    "Wheels", "Sweets", "Hops", "Skyy", "Lefty", "Boom", "Rook", "Biscuit", "Turbo", "Lockdown", "Velvet", "Static",
    "Breeze", "Comet", "Domino", "Echo", "Fuse", "Gravy", "Hammer", "Inkwell", "Jinx", "Kilo", "Lasso", "Mojo",
    "Nacho", "Orbit", "Pepper", "Quake", "Riff", "Sprocket", "Taffy", "Vapor", "Whip", "Yoyo", "Zigzag", "Ace",
    "Cinder", "Drizzle", "Ember", "Frost", "Gizmo", "Halo", "Indigo", "Jolt", "Lucky", "Marble", "Nova", "Onyx",
    "Pogo", "Quill", "Rascal", "Slick", "Umbra", "Volt", "Wink", "Yeti", "Atlas", "Bolt", "Cash", "Deuce",
    "Euro", "Fable", "Gully", "Hustle", "Ivy", "Junebug", "Pip", "Ripple", "Sauce", "Tempo", "Vibes", "Waffles",
    "Zoom", "Pretzel", "Cookie", "Flint", "Scooter", "Sparky", "Bandit", "Clutch", "Dynamo", "Fizz", "Glitch", "Shades",
  ];
  const POS = ["PG", "SG", "SF", "PF", "C", "G"];
  // position leanings: [spd, sht, def, dnk]
  const LEAN = { PG: [12, 6, 2, -8], SG: [6, 12, 0, -4], SF: [2, 4, 4, 4], PF: [-4, -2, 8, 10], C: [-10, -8, 10, 14], G: [8, 8, 0, -6] };
  const SKIN = ["#8d5524", "#c68642", "#e0ac69", "#f1c27d", "#5c3a1e", "#ffdbac"];
  const HAIRS = ["short", "fade", "bald", "afro", "locs", "braids", "mohawk", "bun", "twists"];
  const HAIR_COL = ["#1a1a1a", "#3b2314", "#6b4423", "#d4a017", "#2b2b2b", "#e8e0d0"];

  let seed = 20262027;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const clamp = (v) => Math.max(50, Math.min(99, Math.round(v)));

  const BALLERS = [];
  CREWS.forEach((crew, c) => {
    for (let k = 0; k < 6; k++) {
      const pos = POS[k];
      const tier = k === 0 ? 14 : k === 1 ? 9 : k === 4 ? 6 : 3; // each crew has a star, a co-star, and role players
      const base = 66 + tier + (c % 4) * 2;
      const l = LEAN[pos];
      const stats = { spd: clamp(base + l[0] + rnd() * 10 - 5), sht: clamp(base + l[1] + rnd() * 10 - 5), def: clamp(base + l[2] + rnd() * 10 - 5), dnk: clamp(base + l[3] + rnd() * 10 - 5) };
      const ovr = Math.round((stats.spd + stats.sht + stats.def + stats.dnk) / 4);
      const price = ovr <= 74 ? 0 : ovr >= 88 ? 2500 : Math.round(((ovr - 72) * 90) / 50) * 50;
      const [j, s, t] = crew.colors;
      BALLERS.push({
        id: `${crew.id}-${k}`, crew: crew.id, name: NICKS[c * 6 + k], pos, stats, ovr, price,
        look: {
          skin: pick(SKIN), hairStyle: pick(HAIRS), hair: pick(HAIR_COL), num: Math.floor(rnd() * 99) + 1,
          jersey: j, shorts: s, text: t, shoes: rnd() > 0.6 ? s : "#f4f4f4",
          headband: rnd() > 0.75 ? s : undefined, sweatbands: rnd() > 0.6 ? j : undefined,
          goggles: rnd() > 0.92, chain: rnd() > 0.85,
        },
      });
    }
  });

  const api = { CREWS, BALLERS, byId: (id) => BALLERS.find((b) => b.id === id) };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CCRoster = api;
})(typeof self !== "undefined" ? self : this);
