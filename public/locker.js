// Locker Room: customize your baller (with coins), train them, browse the roster crew by crew, get free coins.
const $ = (id) => document.getElementById(id);
const PR = CCProfile, RO = CCRoster;
const preview = CCRender.createRenderer($("preview"), { W: 120, H: 48 });

// ---------- Tabs ----------
function openTab(name) {
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === name));
  for (const t of ["customize", "roster", "coins"]) $("tab-" + t).hidden = t !== name;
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
      b.innerHTML = `${icon(cat, it)}<span class="nm"></span><span class="pr ${owned ? "own" : ""}">${on ? "✓ Wearing" : owned ? (it.price ? "Owned" : "Free") : `🪙 ${it.price}`}</span>`;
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
    if (PR.coins < it.price) return notEnough(it.price);
    if (!confirm(`Buy "${it.name}" for ${it.price} coins?`)) return;
    if (await PR.buy(cat, it.id)) PR.toast(`Unlocked ${it.name}!`);
    return;
  }
  await PR.equip(cat, it.id);
}
function notEnough(price) {
  const need = price - PR.coins;
  if (confirm(`You need ${need} more coins. Watch a short ad for ${PR.AD_COINS} free coins?`)) PR.adFreeCoins();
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
  const money = new Intl.NumberFormat(undefined, { style: "currency", currency: info.currency.toUpperCase() });
  const per = Math.min(...info.packs.map((p) => p.price / p.coins));
  for (const p of info.packs) {
    const card = document.createElement("div");
    card.className = "pack" + (p.tag ? " tagged" : "");
    const icons = p.coins >= 7000 ? "🪙🪙🪙" : p.coins >= 1200 ? "🪙🪙" : "🪙";
    card.innerHTML = `${p.tag ? `<span class="pack-tag">${p.tag}</span>` : ""}<span class="pack-ic">${icons}</span>
      <b class="pack-coins">${p.coins.toLocaleString()}</b><span class="pack-name"></span>${p.bonus ? `<span class="pack-bonus">${p.bonus}</span>` : ""}`;
    card.querySelector(".pack-name").textContent = p.name;
    const b = document.createElement("button");
    b.className = "btn"; b.textContent = money.format(p.price / 100);
    b.addEventListener("click", async () => { b.disabled = true; b.textContent = "Opening checkout…"; await PR.buyPack(p.id); b.disabled = false; b.textContent = money.format(p.price / 100); });
    card.appendChild(b);
    $("packs").appendChild(card);
  }
  if (new URL(location.href).searchParams.has("paid") || new URL(location.href).searchParams.has("canceled")) { openTab("coins"); await PR.claimReturn(); }
})();
$("rc-restore").addEventListener("click", () => PR.restore());
$("acct-open").addEventListener("click", () => PR.openAccount());
function renderAcct() {
  const d = PR.data;
  $("acct-line").textContent = d.guest ? "You're playing as a guest. Save your account to buy coins and keep your progress on any device." : `Signed in as ${d.username}. Purchases go straight to your account and are safe on any device.`;
  $("acct-open").textContent = d.guest ? "Save my account" : "Account";
}

// ---------- Everything redraws when the profile changes ----------
function renderAll() {
  renderAcct();
  renderCard(); renderShop(); renderCoins();
  if (!$("tab-roster").hidden || !$("ballers").children.length) renderRoster();
  if (document.activeElement !== $("c-name")) $("c-name").value = PR.data.name;
  if (document.activeElement !== $("c-num")) $("c-num").value = PR.data.custom.num;
}
addEventListener("cc-profile", renderAll);
const startTab = (location.hash || "").slice(1);
crewIdx = Math.max(0, RO.CREWS.findIndex((c) => PR.data.active.startsWith(c.id + "-")));
renderAll();
openTab(["customize", "roster", "coins"].includes(startTab) ? startTab : "customize");
