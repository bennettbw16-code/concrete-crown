// Locker Room: customize your baller (with coins), train them, browse the roster crew by crew, get free coins.
const $ = (id) => document.getElementById(id);
const PR = CCProfile, RO = CCRoster;
const preview = CCRender.createRenderer($("preview"), { W: 120, H: 48 });

// ---------- Tabs ----------
function openTab(name) {
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === name));
  for (const t of ["customize", "pass", "roster", "coins"]) $("tab-" + t).hidden = t !== name;
  try { history.replaceState(null, "", "#" + name); } catch {}
}
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => openTab(b.dataset.tab)));

// ---------- Left card: who you're playing as ----------
function statRows(stats) {
  return Object.entries(PR.STAT_NAMES).map(([k, n]) => `<div class="stat-row"><span>${n}</span><span class="bar"><span style="width:${stats[k]}%"></span></span><b>${stats[k]}</b></div>`).join("");
}
function renderCard() {
  const a = PR.active();
  $("lk-name").textContent = a.name;
  $("lk-sub").textContent = a.roster ? `Playing as · ${a.pos} · ${RO.CREWS.find((c) => a.id.startsWith(c.id + "-")).name}` : "Playing as · your own baller";
  $("lk-stats").innerHTML = statRows(a.stats);
}
(function loop() { preview.drawPreview(PR.active().look, ""); requestAnimationFrame(loop); })();

// ---------- Shop ----------
const CATS = [
  ["skin", "Skin tone"], ["hairStyle", "Hairstyle"], ["hair", "Hair color"], ["jersey", "Jersey"],
  ["shoes", "Shoes"], ["headband", "Headband"], ["extras", "Extras"],
];
const icon = (cat, it) => {
  if (cat === "jersey") return `<span class="sw jer" style="background:linear-gradient(180deg, ${it.jersey} 60%, ${it.shorts} 60%)"></span>`;
  if (cat === "hairStyle") return `<span class="sw" style="background:#2b2b2b">${{ short: "💇", fade: "✂️", bald: "🥚", afro: "🌳", twists: "🌀", bun: "🍙", braids: "🪢", locs: "〰️", mohawk: "🦔" }[it.id] || "💇"}</span>`;
  if (cat === "extras") return `<span class="sw" style="background:#2b2b2b">${{ sweatbands: "🎽", goggles: "🥽", chain: "📿" }[it.id]}</span>`;
  if (cat === "headband" && !it.color) return `<span class="sw" style="background:#2b2b2b">∅</span>`;
  return `<span class="sw" style="background:${it.color}"></span>`;
};
function renderShop() {
  const c = PR.data.custom;
  $("shop").innerHTML = "";
  for (const [cat, title] of CATS) {
    const h = document.createElement("h3"); h.className = "lk-h"; h.textContent = title; $("shop").appendChild(h);
    if (cat === "extras") { const p = document.createElement("p"); p.className = "lk-hint"; p.textContent = "Buy once, then tap to switch on or off. Wristbands match your headband."; $("shop").appendChild(p); }
    const grid = document.createElement("div"); grid.className = "items";
    for (const it of PR.SHOP[cat]) {
      const owned = PR.owns(cat, it.id);
      const on = cat === "extras" ? !!c.extras[it.id] : c[cat] === it.id;
      const b = document.createElement("button");
      b.className = "it" + (on ? " on" : "") + (owned ? "" : " locked");
      const deal = PR.deal && PR.deal.cat === cat && PR.deal.id === it.id;
      const priceTxt = it.price == null ? (it.source === "pass" ? "👑 Crown Pass" : "⭐ Starter Pack") : deal ? `<s>${it.price}</s> 🪙 ${PR.deal.price}` : `🪙 ${it.price}`;
      b.innerHTML = `${it.elite ? '<span class="it-badge">ELITE</span>' : it.price == null ? '<span class="it-badge excl">EXCLUSIVE</span>' : deal ? '<span class="it-badge deal">-40%</span>' : ""}${icon(cat, it)}<span class="nm"></span><span class="pr ${owned ? "own" : ""}">${on ? "✓ Wearing" : owned ? (it.price ? "Owned" : "Free") : priceTxt}</span>`;
      b.querySelector(".nm").textContent = it.name;
      b.addEventListener("click", () => tapItem(cat, it));
      grid.appendChild(b);
    }
    $("shop").appendChild(grid);
  }
  renderTrain();
}
async function tapItem(cat, it) { // the server checks the price and switches you to your own baller
  if (!PR.owns(cat, it.id)) {
    if (it.price == null) return openTab(it.source === "pass" ? "pass" : "coins");
    const price = PR.deal && PR.deal.cat === cat && PR.deal.id === it.id ? PR.deal.price : it.price;
    if (PR.coins < price) return notEnough(price);
    if (!confirm(`Buy "${it.name}" for ${price} coins?`)) return;
    if (await PR.buy(cat, it.id)) PR.toast(`Unlocked ${it.name}!`);
    return;
  }
  await PR.equip(cat, it.id);
}
function notEnough(price) { // short on coins: point to the fastest ways to get them
  const need = price - PR.coins;
  if (confirm(`You need ${need.toLocaleString()} more coins.\n\nOK: see coin packs${PR.flags.firstCoins ? "" : " (2× on your first one!)"}\nCancel: keep browsing (or watch ads for free coins in the Coins tab)`)) openTab("coins");
}

function renderTrain() {
  const box = $("train"); box.innerHTML = "";
  const t = PR.data.train;
  for (const [k, n] of Object.entries(PR.STAT_NAMES)) {
    const lvl = t[k] || 0, maxed = lvl >= PR.TRAIN.max, cost = PR.TRAIN.cost(lvl);
    const row = document.createElement("div"); row.className = "tr-row";
    row.innerHTML = `<b>${n} ${PR.TRAIN.base + PR.TRAIN.step * lvl}</b><span class="pips">${Array.from({ length: PR.TRAIN.max }, (_, i) => `<i class="${i < lvl ? "on" : ""}"></i>`).join("")}</span>`;
    const b = document.createElement("button");
    b.className = "btn btn-small"; b.textContent = maxed ? "Maxed" : `Train · 🪙 ${cost}`; b.disabled = maxed;
    b.addEventListener("click", async () => { if (PR.coins < cost) return notEnough(cost); if (await PR.train(k)) PR.toast(`${n} +${PR.TRAIN.step}!`); });
    row.appendChild(b); box.appendChild(row);
  }
}

$("c-name").addEventListener("change", (e) => PR.setName(e.target.value));
$("c-num").addEventListener("change", (e) => PR.setNum(e.target.value));
$("play-custom").addEventListener("click", () => { PR.setActive("custom"); PR.toast("Playing as your own baller"); });

// ---------- Roster ----------
let crewIdx = 0;
const portraits = {};
const portraitCanvas = document.createElement("canvas");
const portraitR = CCRender.createRenderer(portraitCanvas, { W: 120, H: 48 });
function portrait(b) {
  if (!portraits[b.id]) { portraitR.drawPreview(b.look, ""); portraits[b.id] = portraitCanvas.toDataURL(); }
  return portraits[b.id];
}
function renderCrews() {
  const box = $("crews"); box.innerHTML = "";
  RO.CREWS.forEach((c, i) => {
    const b = document.createElement("button");
    b.className = "crew-chip"; b.setAttribute("aria-pressed", i === crewIdx);
    b.innerHTML = `<i style="background:${c.colors[0]};border-color:${c.colors[1]}"></i><span></span>`;
    b.querySelector("span").textContent = c.name;
    b.addEventListener("click", () => { crewIdx = i; renderRoster(); });
    box.appendChild(b);
  });
  const chip = box.children[crewIdx]; // scroll only the strip, never the page
  box.scrollLeft = chip.offsetLeft - box.offsetLeft - box.clientWidth / 2 + chip.clientWidth / 2;
}
function renderRoster() {
  renderCrews();
  const crew = RO.CREWS[crewIdx];
  $("crew-title").textContent = `${crew.name} · ${crew.hood}`;
  const box = $("ballers"); box.innerHTML = "";
  for (const b of RO.BALLERS.filter((x) => x.crew === crew.id)) {
    const unlocked = PR.isUnlocked(b.id), active = PR.data.active === b.id;
    const card = document.createElement("div");
    card.className = "bc" + (active ? " active" : "");
    card.innerHTML = `<span class="pos">${b.pos} · #${b.look.num}</span><span class="ovr">${b.ovr}<small>OVR</small></span>
      <img alt=""><h4></h4>${statRows(b.stats)}`;
    card.querySelector("img").src = portrait(b);
    card.querySelector("h4").textContent = b.name;
    const btn = document.createElement("button");
    btn.className = "btn" + (active ? " owned" : "");
    btn.textContent = active ? "✓ Playing as" : unlocked ? "Play as" : `Unlock · 🪙 ${b.price}`;
    btn.addEventListener("click", async () => {
      if (!unlocked) {
        if (PR.coins < b.price) return notEnough(b.price);
        if (!confirm(`Unlock ${b.name} for ${b.price} coins?`)) return;
        if (await PR.unlock(b.id)) PR.toast(`${b.name} joined your squad!`);
        return;
      }
      PR.setActive(b.id);
    });
    card.appendChild(btn);
    if (!unlocked || PR.onTrial(b.id)) {
      const tr = document.createElement("button");
      tr.className = "btn btn-ghost btn-small trial-btn";
      tr.textContent = PR.onTrial(b.id) ? "On trial — unlock to keep" : "▶ Try free for 20 min (ad)";
      tr.disabled = PR.onTrial(b.id);
      tr.addEventListener("click", () => PR.adTrial(b.id));
      card.appendChild(tr);
    }
    box.appendChild(card);
  }
}
$("crew-prev").addEventListener("click", () => { crewIdx = (crewIdx + RO.CREWS.length - 1) % RO.CREWS.length; renderRoster(); });
$("crew-next").addEventListener("click", () => { crewIdx = (crewIdx + 1) % RO.CREWS.length; renderRoster(); });

// ---------- Free coins ----------
function renderCoins() {
  $("ad-amount").textContent = PR.AD_COINS;
  const left = PR.adsLeft();
  $("ad-left").textContent = `${left} of 10 left today`;
  $("ad-coins").disabled = left <= 0;
  const ready = PR.chestReady();
  $("ad-chest").disabled = !ready || left <= 0;
  if (ready) $("chest-left").textContent = "Ready to open!";
  else { const ms = PR.data.ads.chestAt - Date.now(), h = Math.floor(ms / 3600000), m = Math.ceil((ms % 3600000) / 60000); $("chest-left").textContent = `Unlocks again in ${h}h ${m}m`; }
  const d = PR.data.daily;
  $("daily").textContent = `You're on a ${d.streak}-day streak. Tomorrow: ${50 * Math.min(7, d.streak + 1)} coins.`;
}
$("ad-coins").addEventListener("click", () => PR.adFreeCoins());
$("ad-chest").addEventListener("click", () => PR.adChest());
setInterval(renderCoins, 30000);

// ---------- Coin store ----------
(async function storeSetup() {
  const info = await PR.store();
  if (!info.enabled) return; // store not switched on: only the free ways to earn show
  $("store").hidden = false;
  $("store-test").hidden = !info.test;
  storeData = info;
  const fmt = new Intl.NumberFormat(undefined, { style: "currency", currency: info.currency.toUpperCase() });
  money = (cents) => fmt.format(cents / 100);
  const per = Math.min(...info.packs.map((p) => p.price / p.coins));
  for (const p of info.packs) {
    const card = document.createElement("div");
    card.className = "pack" + (p.tag ? " tagged" : "");
    const icons = p.coins >= 7000 ? "🪙🪙🪙" : p.coins >= 1200 ? "🪙🪙" : "🪙";
    card.innerHTML = `${p.tag ? `<span class="pack-tag">${p.tag}</span>` : ""}<span class="first2x">2× FIRST BUY</span><span class="pack-ic">${icons}</span>
      <b class="pack-coins">${p.coins.toLocaleString()}</b><span class="pack-name"></span>${p.bonus ? `<span class="pack-bonus">${p.bonus}</span>` : ""}`;
    card.querySelector(".pack-name").textContent = p.name;
    const b = document.createElement("button");
    b.className = "btn"; b.textContent = money(p.price);
    b.addEventListener("click", async () => { b.disabled = true; b.textContent = "Opening checkout…"; await PR.buyPack(p.id); b.disabled = false; b.textContent = money(p.price); });
    card.appendChild(b);
    $("packs").appendChild(card);
  }
  renderOffers(); renderPass();
  if (new URL(location.href).searchParams.has("paid") || new URL(location.href).searchParams.has("canceled")) { openTab("coins"); await PR.claimReturn(); }
})();
$("rc-restore").addEventListener("click", () => PR.restore());
$("acct-open").addEventListener("click", () => PR.openAccount());
function renderAcct() {
  const d = PR.data;
  $("acct-line").textContent = d.guest ? "You're playing as a guest. Save your account to buy coins and keep your progress on any device." : `Signed in as ${d.username}. Purchases go straight to your account and are safe on any device.`;
  $("acct-open").textContent = d.guest ? "Save my account" : "Account";
}

// ---------- Deal of the day (a real countdown to midnight UTC) ----------
function renderDeal() {
  const d = PR.deal;
  if (!d) { $("deal").hidden = true; return; }
  const it = PR.item(d.cat, d.id), owned = PR.owns(d.cat, d.id);
  const ms = Math.max(0, (PR.dealEnds || 0) - Date.now()), hh = Math.floor(ms / 3600000), mm = Math.floor((ms % 3600000) / 60000);
  $("deal").hidden = false;
  $("deal").innerHTML = `<span class="deal-tag">DEAL OF THE DAY</span><span class="deal-ic">${icon(d.cat, it)}</span>
    <div class="deal-info"><b></b><span><s>🪙 ${d.was}</s> → <strong>🪙 ${d.price}</strong> · ends in ${hh}h ${mm}m</span></div>`;
  $("deal").querySelector("b").textContent = it.name;
  const btn = document.createElement("button");
  btn.className = "btn btn-small"; btn.textContent = owned ? "Owned ✓" : "Grab it"; btn.disabled = owned;
  btn.addEventListener("click", () => tapItem(d.cat, it));
  $("deal").appendChild(btn);
}
setInterval(renderDeal, 60000);

// ---------- Crown Pass ----------
let storeData = null;
const rewardText = (r) => r.coins ? `🪙 ${r.coins.toLocaleString()}` : `🎁 ${PR.item(r.item[0], r.item[1]).name}`;
function renderPass() {
  const P = PR.PASS, s = PR.pass();
  $("pass-season").textContent = `${P.name} · ends ${new Date(P.ends + "T00:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
  const totals = CCCatalog.passTotals();
  $("pass-sub").textContent = s.premium ? "Premium unlocked — you get both rewards on every tier." : `Free track: ${totals.free.toLocaleString()} coins. Premium: another ${totals.prem.toLocaleString()} coins + 4 exclusive items.`;
  $("pass-tier").textContent = s.tier >= P.tiers ? "MAX TIER" : `Tier ${s.tier} · ${s.into}/${P.xpPerTier} XP to tier ${s.tier + 1}`;
  $("pass-fill").style.width = (s.tier >= P.tiers ? 100 : (s.into / P.xpPerTier) * 100) + "%";
  $("pass-dot").hidden = !s.claimable;
  const pkg = storeData && storeData.enabled && storeData.specials.find((x) => x.kind === "pass");
  $("pass-buy").hidden = s.premium || !pkg;
  if (pkg) $("pass-buy").textContent = `👑 Get Premium · ${money(pkg.price)}`;
  const boosting = s.boostUntil > Date.now();
  $("boost-left").textContent = boosting ? `⚡ 2× XP active for ${Math.ceil((s.boostUntil - Date.now()) / 60000)} more min` : "";
  const box = $("tiers"); box.innerHTML = "";
  for (let t = 1; t <= P.tiers; t++) {
    const reached = s.tier >= t, row = document.createElement("div");
    row.className = "tier" + (reached ? " reached" : "") + (t === s.tier + 1 ? " next" : "");
    row.innerHTML = `<span class="tier-n">${t}</span>`;
    for (const track of ["free", "premium"]) {
      const r = P[track](t), claimed = s.claimed[track][t], cell = document.createElement("div");
      cell.className = `rw ${track}` + (r.item ? " item" : "");
      cell.innerHTML = `<span class="rw-label">${track === "free" ? "Free" : "👑 Premium"}</span><span class="rw-what">${rewardText(r)}</span>`;
      const locked = track === "premium" && !s.premium;
      const b = document.createElement("button");
      b.className = "btn btn-small"; b.disabled = !reached || claimed || locked;
      b.textContent = claimed ? "✓ Claimed" : locked ? "🔒" : reached ? "Claim" : "—";
      b.addEventListener("click", async () => { b.disabled = true; await PR.claimPass(t, track); });
      cell.appendChild(b); row.appendChild(cell);
    }
    box.appendChild(row);
  }
}
$("pass-boost").addEventListener("click", () => PR.adBoost());
$("pass-buy").addEventListener("click", () => PR.buyPack("pass"));
setInterval(() => { if (!$("tab-pass").hidden) renderPass(); }, 30000);

// ---------- Special offers in the Coins tab ----------
let money = (cents) => "$" + (cents / 100).toFixed(2);
function renderOffers() {
  if (!storeData || !storeData.enabled) return;
  const f = PR.flags, s = PR.pass(), box = $("offers"); box.innerHTML = "";
  const owned = { starter: f.starter, noads: f.noads || f.starter, pass: s.premium };
  for (const o of storeData.specials) {
    if (owned[o.kind]) continue;
    const card = document.createElement("div");
    card.className = "offer " + o.kind;
    card.innerHTML = `<span class="offer-tag">${o.kind === "starter" ? "ONE TIME ONLY · BEST DEAL" : o.kind === "pass" ? "THIS SEASON" : "ONE TIME"}</span><h4></h4><p></p>`;
    card.querySelector("h4").textContent = (o.kind === "starter" ? "⭐ " : o.kind === "pass" ? "👑 " : "🚫 ") + o.name;
    card.querySelector("p").textContent = o.desc;
    const b = document.createElement("button");
    b.className = "btn"; b.textContent = money(o.price);
    b.addEventListener("click", () => PR.buyPack(o.id));
    card.appendChild(b); box.appendChild(card);
  }
  document.querySelectorAll(".pack .first2x").forEach((e) => (e.hidden = !!f.firstCoins));
}

// ---------- Everything redraws when the profile changes ----------
function renderAll() {
  renderAcct(); renderDeal(); renderPass(); renderOffers();
  renderCard(); renderShop(); renderCoins();
  if (!$("tab-roster").hidden || !$("ballers").children.length) renderRoster();
  if (document.activeElement !== $("c-name")) $("c-name").value = PR.data.name;
  if (document.activeElement !== $("c-num")) $("c-num").value = PR.data.custom.num;
}
addEventListener("cc-profile", renderAll);
const startTab = (location.hash || "").slice(1);
crewIdx = Math.max(0, RO.CREWS.findIndex((c) => PR.data.active.startsWith(c.id + "-")));
renderAll();
openTab(["customize", "pass", "roster", "coins"].includes(startTab) ? startTab : "customize");
