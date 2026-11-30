// The Cage — 1v1 vs CPU under Cage rules: no refs (shoving), make-it-take-it, no take-backs,
// 12-second shot clock, rough rims, first to 9 win by 2.
const $ = (id) => document.getElementById(id);
const E = CCEngine;

const RULES = { clear: false, makeItTakeIt: true, winBy: 2, shotClockMs: 12000, shove: true, roughRim: true };
const WIN_SCORE = 9;
const THEME = { cage: true, floor: "#2a2e33", paint: "rgba(229,57,53,.16)", lines: "rgba(220,230,240,.7)", rim: "#e53935" };

// ---------- The regulars (edit to change opponents and difficulty) ----------
const OPPONENTS = [
  {
    id: "chain", name: "Chainlink", level: "easy", color: "#b0bec5",
    bio: "Grew up hanging off this fence. Talks a big game; leaves the door open.",
    quote: "Ain't no refs in here. You know that, right?",
    winLine: "Welcome to the Cage. Next.",
    taunts: ["In your face!", "Cage rules, baby.", "Get off my court."],
    look: { skin: "#e0ac69", hair: "#3b2314", num: 4, jersey: "#90a4ae", shorts: "#546e7a", text: "#111" },
    profile: { speed: 0.88, accuracy: 0.12, aggression: 0.08, gap: 38, reaction: 270, range: "inside", patience: 2000, shove: 0.12 },
  },
  {
    id: "brick", name: "Brick House", level: "medium", color: "#b0bec5",
    bio: "Slow, huge, and allergic to layups. Every possession is a fight.",
    quote: "Nothing easy in the Cage. Nothing.",
    winLine: "Bounce off me one more time. I dare you.",
    taunts: ["Too strong!", "That's grown-man basketball.", "Felt that, didn't you?"],
    look: { skin: "#5c3a1e", hair: "#1a1a1a", num: 50, jersey: "#455a64", shorts: "#263238", text: "#fff", headband: "#e53935" },
    profile: { speed: 0.88, accuracy: 0.1, aggression: 0.15, gap: 24, reaction: 230, range: "inside", patience: 1800, shove: 0.35 },
    shoveMod: 1.25,
  },
  {
    id: "warden", name: "The Warden", level: "hard", color: "#e57373",
    bio: "Runs the Cage. Decides who plays, who watches, and who goes home.",
    quote: "You're in my house now.",
    winLine: "Visiting hours are over.",
    taunts: ["Lock it up.", "That's a life sentence.", "Nobody escapes the Cage."],
    look: { skin: "#8d5524", hair: "#2b2b2b", num: 0, jersey: "#b71c1c", shorts: "#7f0000", text: "#fff", headband: "#111", shoes: "#111" },
    profile: { speed: 0.98, accuracy: 0.08, aggression: 0.14, gap: 25, reaction: 195, range: "mixed", patience: 1500, shove: 0.26, steal: 1.05 },
    shoveMod: 1.15,
  },
];

// ---------- Save data (this browser only) ----------
let save = { record: {} };
try { save = { ...save, ...JSON.parse(localStorage.getItem("cc-cage") || "{}") }; } catch {}
const persist = () => { try { localStorage.setItem("cc-cage", JSON.stringify(save)); } catch {} };
// you: whoever you're playing as in the Locker Room (your own baller or a roster baller)
let myName = "", myLook = null, myMods = {};
function loadMe() {
  const me = CCProfile.active(), m = CCProfile.mods(me.stats);
  myName = me.name; myLook = me.look; myMods = { speed: m.speed, shoot: m.shoot, steal: m.steal };
}
loadMe();

function show(id) { for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id; window.scrollTo(0, 0); }

// ---------- Lobby ----------
function openLobby() {
  $("name").value = CCProfile.data.name;
  const list = $("opps"); list.innerHTML = "";
  OPPONENTS.forEach((o, i) => {
    const r = save.record[o.id] || { w: 0, l: 0 };
    const li = document.createElement("li");
    li.className = "stop open";
    li.innerHTML = `<span class="stop-dot">${i + 1}</span>
      <div class="stop-info"><h3></h3><p class="stop-opp"></p><p class="record"></p></div>`;
    li.querySelector("h3").textContent = o.name;
    const lvl = document.createElement("span"); lvl.className = `level ${o.level}`; lvl.textContent = o.level;
    li.querySelector("h3").appendChild(lvl);
    li.querySelector(".stop-opp").textContent = o.bio;
    li.querySelector(".record").textContent = r.w + r.l ? `Your record: ${r.w}–${r.l}` : "Never played";
    const b = document.createElement("button");
    b.className = "btn btn-small"; b.textContent = "Step in";
    b.addEventListener("click", () => startMatch(i));
    li.appendChild(b);
    list.appendChild(li);
  });
  show("lobby");
}

// ---------- The game ----------
let gameTicket = null;
let renderer = null, match = null, cpu = null, loop = null, current = 0, lastScore = [0, 0], token = 0;

function feed(text, kind = "info") {
  const div = document.createElement("div");
  div.textContent = text; div.className = kind;
  $("feed").appendChild(div);
  setTimeout(() => div.remove(), 4000);
  while ($("feed").children.length > 4) $("feed").firstChild.remove();
}

function startMatch(i) {
  stopMatch();
  const n = $("name").value.replace(/[^\w .\-']/g, "").trim().slice(0, 16);
  if (n && n !== CCProfile.data.name) CCProfile.setName(n);
  loadMe();
  current = i;
  const o = OPPONENTS[i];
  renderer = renderer || CCRender.createRenderer($("court"), E.CFG);
  $("result").hidden = true; $("feed").innerHTML = "";
  $("name0").style.color = myLook.jersey === "#222222" ? "#ffd23f" : myLook.jersey;
  $("name1").style.color = o.color;
  const my = ++token;
  gameTicket = CCProfile.gameStart("court", { court: "cage", level: o.level });
  match = E.createMatch({
    names: [myName, o.name], winScore: WIN_SCORE, firstBall: 0, now: Date.now(), rules: RULES,
    mods: [myMods, { speed: o.profile.speed, steal: o.profile.steal ?? 1, shove: o.shoveMod ?? 1 }],
    emit: (e) => {
      if (e.type === "msg" && (e.to === undefined || e.to === 0)) feed(e.text, e.kind);
      if (e.type === "over") setTimeout(() => { if (my === token) showResult(e.winner); }, 900);
    },
  });
  cpu = CCAI.createCPU(o.profile);
  lastScore = [0, 0];
  loop = setInterval(tick, E.TICK_MS);
  show("game");
  feed(`${o.name}: "${o.quote}"`, "warn");
}

function stopMatch() { clearInterval(loop); loop = null; match = null; token++; controls.cancel(); }

function tick() {
  if (!match) return;
  const now = Date.now();
  cpu(match, 1, now);
  E.step(match, now);
  if (match.score[1] > lastScore[1] && match.phase !== "over" && Math.random() < 0.45) {
    const t = OPPONENTS[current].taunts;
    feed(`${OPPONENTS[current].name}: "${t[Math.floor(Math.random() * t.length)]}"`, "warn");
  }
  lastScore = match.score.slice();
}

function showResult(winner) {
  if (!match) return;
  const o = OPPONENTS[current], won = winner === 0;
  const r = (save.record[o.id] = save.record[o.id] || { w: 0, l: 0 });
  won ? r.w++ : r.l++; persist();
  const score = `${match.score[0]}–${match.score[1]}`;
  $("result").className = "result" + (won ? " win" : "");
  $("result-title").textContent = won ? `You beat ${o.name}` : `${o.name} wins`;
  $("result-text").textContent = won
    ? `${score} in the Cage. Your record against ${o.name}: ${r.w}–${r.l}.`
    : `${score}. "${o.winLine}" Your record: ${r.w}–${r.l}.`;
  CCProfile.gameEnd(gameTicket, { won }).then((g) => { // the server decides the coins
    if (g.prize) $("result-text").textContent += ` +${g.prize} coins.`;
    CCProfile.offerDouble(document.querySelector("#result .result-actions"), g);
  });
  $("result").hidden = false;
}

$("rematch").addEventListener("click", () => CCProfile.breakThen(() => startMatch(current)));
$("to-lobby").addEventListener("click", () => { stopMatch(); openLobby(); });
$("quit").addEventListener("click", () => { stopMatch(); openLobby(); });

const controls = CCControls.attach({
  canShoot: () => !!match && match.phase === "live" && match.ball.state === "held" && match.ball.owner === 0,
  onInput: (keys) => match && E.setInput(match, 0, keys),
  onShootStart: () => match && E.shootStart(match, 0, Date.now()),
  onShootRelease: (hold) => match && E.shootRelease(match, 0, hold, Date.now()),
  onSteal: () => match && E.steal(match, 0, Date.now()),
  onShove: () => match && E.shove(match, 0, Date.now()),
});

function frame() {
  if (!$("game").hidden && renderer) {
    const o = OPPONENTS[current];
    const snap = match ? E.snapshot(match, Date.now()) : null;
    renderer.draw(snap, {
      keys: ["you", "cage-" + o.id], names: [myName, o.name], looks: [myLook, o.look],
      meIdx: 0, shoot: myMods.shoot, kingIdx: o.id === "warden" ? 1 : -1, chargeStart: controls.chargeStart, theme: THEME,
    });
    if (snap) {
      $("name0").textContent = myName; $("name1").textContent = o.name;
      $("score0").textContent = snap.score[0]; $("score1").textContent = snap.score[1];
      const secs = Math.ceil(snap.clock / 1000);
      $("clock").textContent = snap.phase === "live" || snap.phase === "check" ? secs : "12";
      $("clock").classList.toggle("low", snap.phase === "live" && secs <= 4);
      const el = $("center-msg");
      if (snap.phase === "countdown") { const n = Math.ceil(snap.phaseLeft / 1000); el.textContent = n > 0 ? n : "Ball up!"; }
      else el.textContent = "";
    }
  }
  requestAnimationFrame(frame);
}

openLobby();
frame();
