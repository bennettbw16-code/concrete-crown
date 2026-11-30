// 21 — every baller for themselves vs CPUs. 2s and 3s, free throws after a make,
// first to exactly 21, go over and you drop to 11.
const $ = (id) => document.getElementById(id);
const E = CCEngine;

const RULES = { points: [2, 3], exact: 21, bustTo: 11, freeThrows: 3, clear: true };
const THEME = { floor: "#2d2f2b", paint: "rgba(255,210,63,.16)", rim: "#ffd23f" };

// ---------- The regulars and the levels (edit to change opponents and difficulty) ----------
// style = how they play; level = how well
const ROSTER = [
  { name: "Lil Dez", color: "#ffd23f", look: { skin: "#c68642", hair: "#1a1a1a", num: 3, jersey: "#ffd23f", shorts: "#c9a21b", text: "#111" }, style: { range: "inside", gap: 40, patience: 2000 } },
  { name: "Sunny", color: "#4fc3f7", look: { skin: "#f1c27d", hair: "#d4a017", num: 30, jersey: "#4fc3f7", shorts: "#1d7fae", text: "#0b2533" }, style: { range: "deep", gap: 36, patience: 1500 } },
  { name: "Ghost", color: "#f2f2f2", look: { skin: "#e0ac69", hair: "#2b2b2b", num: 0, jersey: "#f2f2f2", shorts: "#bdbdbd", text: "#111", shoes: "#111" }, style: { range: "mid", gap: 26, patience: 1500, stealBias: 0.06 } },
  { name: "Chainlink", color: "#b0bec5", look: { skin: "#e0ac69", hair: "#3b2314", num: 4, jersey: "#90a4ae", shorts: "#546e7a", text: "#111" }, style: { range: "inside", gap: 32, patience: 1800 } },
  { name: "Big Mo", color: "#ff8a65", look: { skin: "#5c3a1e", hair: "#1a1a1a", num: 44, jersey: "#ff7043", shorts: "#bf360c", text: "#111", headband: "#fff" }, style: { range: "inside", gap: 24, patience: 1700 } },
  { name: "Nia", color: "#3ddc84", look: { skin: "#c68642", hair: "#3b2314", num: 5, jersey: "#3ddc84", shorts: "#1f9e58", text: "#0b2a18" }, style: { range: "mixed", gap: 30, patience: 1500 } },
];
const LEVELS = {
  chill:  { speed: 0.86, accuracy: 0.13, reaction: 270, aggression: 0.06 },
  hooper: { speed: 0.97, accuracy: 0.085, reaction: 205, aggression: 0.11 },
  legend: { speed: 1.0, accuracy: 0.07, reaction: 190, aggression: 0.13 },
};

// ---------- Setup ----------
let save = { games: {}, wins: {} };
try { save = { ...save, ...JSON.parse(localStorage.getItem("cc-21") || "{}") }; } catch {}
const persist = () => { try { localStorage.setItem("cc-21", JSON.stringify(save)); } catch {} };
// you: whoever you're playing as in the Locker Room
let myName = "", myLook = null, myColor = "#ff6b1a", myMods = {};
function loadMe() {
  const me = CCProfile.active(), m = CCProfile.mods(me.stats);
  myName = me.name; myLook = me.look; myMods = { speed: m.speed, shoot: m.shoot, steal: m.steal };
  myColor = ["#222222", "#111111", "#1a237e"].includes(myLook.jersey) ? "#ffd23f" : myLook.jersey;
}
loadMe();
let players = save.players || 3, level = save.level || "hooper";

function show(id) { for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id; window.scrollTo(0, 0); }

function openSetup() {
  $("name").value = CCProfile.data.name;
  renderSetup();
  show("setup");
}
function renderSetup() { // refresh the toggles without touching what's typed in the name box
  document.querySelectorAll("[data-players]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.players === players));
  document.querySelectorAll("[data-level]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.level === level));
  const g = save.games[level] || 0, w = save.wins[level] || 0;
  $("stats").textContent = g ? `${level[0].toUpperCase() + level.slice(1)}: you've won ${w} of ${g}` : "";
}
document.querySelectorAll("[data-players]").forEach((b) => b.addEventListener("click", () => { players = +b.dataset.players; renderSetup(); }));
document.querySelectorAll("[data-level]").forEach((b) => b.addEventListener("click", () => { level = b.dataset.level; renderSetup(); }));
$("start").addEventListener("click", () => startGame());

// ---------- The game ----------
let gameTicket = null;
let renderer = null, match = null, cpus = [], lineup = [], loop = null, token = 0;

function feed(text, kind = "info") {
  const div = document.createElement("div");
  div.textContent = text; div.className = kind;
  $("feed").appendChild(div);
  setTimeout(() => div.remove(), 4000);
  while ($("feed").children.length > 4) $("feed").firstChild.remove();
}

function startGame() {
  stopGame();
  const n = $("name").value.replace(/[^\w .\-']/g, "").trim().slice(0, 16);
  if (n && n !== CCProfile.data.name) CCProfile.setName(n);
  loadMe();
  save.players = players; save.level = level; persist();

  const pool = ROSTER.map((r) => [Math.random(), r]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, players - 1);
  lineup = [{ name: myName, look: myLook, color: myColor, me: true }, ...pool];
  const L = LEVELS[level];
  cpus = pool.map((r) => CCAI.createCPU({ ...L, ...r.style, aggression: L.aggression + (r.style.stealBias || 0) }));

  renderer = renderer || CCRender.createRenderer($("court"), E.CFG);
  $("result").hidden = true; $("feed").innerHTML = "";
  const my = ++token;
  gameTicket = CCProfile.gameStart("twentyone", { level, players });
  match = E.createMatch({
    names: lineup.map((p) => p.name), firstBall: 0, now: Date.now(), rules: RULES,
    mods: lineup.map((p) => (p.me ? myMods : { speed: L.speed })),
    emit: (e) => {
      if (e.type === "msg" && (e.to === undefined || e.to === 0)) feed(e.text, e.kind);
      if (e.type === "over") setTimeout(() => { if (my === token) showResult(e.winner); }, 1000);
    },
  });
  buildBoard();
  loop = setInterval(tick, E.TICK_MS);
  show("game");
}

function stopGame() { clearInterval(loop); loop = null; match = null; token++; controls.cancel(); }

function tick() {
  if (!match) return;
  const now = Date.now();
  cpus.forEach((think, k) => think(match, k + 1, now));
  E.step(match, now);
}

function buildBoard() {
  const b = $("board"); b.innerHTML = "";
  lineup.forEach((p, i) => {
    const row = document.createElement("div");
    row.className = "p21"; row.id = "p21-" + i;
    row.innerHTML = '<span class="nm"></span><span class="bar"><i></i><span></span></span><span class="sc">0</span>';
    row.querySelector(".nm").textContent = p.name + (p.me ? " (you)" : "");
    row.querySelector(".nm").style.color = p.color;
    row.querySelector(".bar span").style.background = p.color;
    b.appendChild(row);
  });
}

function updateBoard(snap) {
  lineup.forEach((p, i) => {
    const row = $("p21-" + i), sc = snap.score[i];
    row.querySelector(".sc").textContent = sc;
    row.querySelector(".bar span").style.width = (sc / 21) * 100 + "%";
    row.classList.toggle("hot", sc >= 18);
    row.classList.toggle("has-ball", snap.ball.state === "held" && snap.ball.owner === i);
    const nm = row.querySelector(".nm");
    let need = nm.querySelector(".need");
    const left = 21 - sc;
    const txt = sc >= 18 && snap.phase !== "over" ? (left === 1 ? "needs 1 · FT only" : `needs ${left}`) : "";
    if (txt && !need) { need = document.createElement("span"); need.className = "need"; nm.appendChild(need); }
    if (need) need.textContent = txt;
  });
}

function showResult(winner) {
  if (!match) return;
  const won = winner === 0;
  save.games[level] = (save.games[level] || 0) + 1;
  if (won) save.wins[level] = (save.wins[level] || 0) + 1;
  persist();
  $("result").className = "result" + (won ? " win" : "");
  $("result-title").textContent = won ? "21! You win." : `${lineup[winner].name} hits 21`;
  const st = $("standings"); st.innerHTML = "";
  lineup.map((p, i) => ({ p, s: match.score[i], i })).sort((a, b) => (a.i === winner ? -1 : b.i === winner ? 1 : b.s - a.s))
    .forEach(({ p, s }) => { const li = document.createElement("li"); li.innerHTML = "<span></span><span></span>"; li.children[0].textContent = p.name + (p.me ? " (you)" : ""); li.children[1].textContent = s; st.appendChild(li); });
  CCProfile.gameEnd(gameTicket, { won, score: match.score[0] }).then((g) => CCProfile.offerDouble(document.querySelector("#result .result-actions"), g)); // the server decides the coins
  $("result").hidden = false;
}

$("again").addEventListener("click", () => CCProfile.breakThen(() => startGame()));
$("change").addEventListener("click", () => { stopGame(); openSetup(); });
$("quit").addEventListener("click", () => { stopGame(); openSetup(); });

const controls = CCControls.attach({
  canShoot: () => !!match && (match.phase === "live" || match.phase === "ft") && match.ball.state === "held" && match.ball.owner === 0,
  onInput: (keys) => match && E.setInput(match, 0, keys),
  onShootStart: () => match && E.shootStart(match, 0, Date.now()),
  onShootRelease: (hold) => match && E.shootRelease(match, 0, hold, Date.now()),
  onSteal: () => match && E.steal(match, 0, Date.now()),
});

function centerMsg(snap) {
  const el = $("center-msg");
  if (snap.phase === "countdown") { const n = Math.ceil(snap.phaseLeft / 1000); el.textContent = n > 0 ? n : "Ball up!"; return; }
  if (snap.phase === "ft" && snap.ft && snap.ball.state === "held") {
    const who = snap.ft.shooter === 0 ? "Your free throw" : `${lineup[snap.ft.shooter].name} at the line`;
    el.innerHTML = `<span class="ft-msg"></span>`;
    el.firstChild.textContent = `${who} · ${snap.ft.made + 1} of 3${snap.ft.shooter === 0 ? " — hold Space, release in the green" : ""}`;
    return;
  }
  if (snap.phase === "live" && snap.mustClear && snap.ball.state === "held" && snap.ball.owner === 0) { el.innerHTML = '<span class="ft-msg">↩ Take it back past the arc</span>'; return; }
  el.textContent = "";
}

function frame() {
  if (!$("game").hidden && renderer && match) {
    const snap = E.snapshot(match, Date.now());
    const lead = Math.max(...snap.score);
    renderer.draw(snap, {
      keys: lineup.map((p) => "21-" + p.name),
      names: lineup.map((p) => p.name),
      looks: lineup.map((p) => p.look),
      meIdx: 0, shoot: myMods.shoot,
      kingIdx: lead > 0 && snap.score.filter((s) => s === lead).length === 1 ? snap.score.indexOf(lead) : -1, // crown on the leader
      chargeStart: controls.chargeStart,
      theme: THEME,
    });
    updateBoard(snap);
    centerMsg(snap);
  }
  requestAnimationFrame(frame);
}

openSetup();
frame();
