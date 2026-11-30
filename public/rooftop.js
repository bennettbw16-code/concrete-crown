// Rooftop 9 — 1v1 vs CPU nine stories up: wind shifts the shot meter and carries loose balls,
// and a ball that rolls off the roof is a turnover. First to 11.
const $ = (id) => document.getElementById(id);
const E = CCEngine;

const RULES = { wind: true, edge: true };
const WIN_SCORE = 11;
const THEME = { roof: true, floor: "#3a3340", paint: "rgba(181,70,139,.2)", lines: "rgba(255,235,220,.75)", rim: "#ff9a5a" };

// ---------- The regulars (edit to change opponents and difficulty) ----------
const OPPONENTS = [
  {
    id: "skylark", name: "Skylark", level: "easy", color: "#ffd23f",
    bio: "Comes up here to watch the sunset. Plays a little. Mostly watches the sunset.",
    quote: "Long way down, huh? Don't look.",
    winLine: "The wind was on my side. Probably.",
    taunts: ["Breezy.", "Wind-assisted!", "Up here it's my game."],
    look: { skin: "#ffdbac", hair: "#6b4423", num: 7, jersey: "#ffd23f", shorts: "#c9a21b", text: "#111" },
    profile: { speed: 0.9, accuracy: 0.1, aggression: 0.07, gap: 36, reaction: 250, range: "inside", patience: 1900 },
  },
  {
    id: "ghost", name: "Ghost", level: "medium", color: "#f2f2f2",
    bio: "Fastest hands in the city. You won't see the steal — you'll just notice the ball's gone.",
    quote: "Hold it tight. Won't matter.",
    winLine: "Boo.",
    taunts: ["Too slow.", "Where'd it go?", "Blink and it's gone."],
    look: { skin: "#e0ac69", hair: "#2b2b2b", num: 0, jersey: "#f2f2f2", shorts: "#bdbdbd", text: "#111", shoes: "#111" },
    profile: { speed: 0.94, accuracy: 0.105, aggression: 0.12, gap: 28, reaction: 212, range: "mid", patience: 1600 },
  },
  {
    id: "altitude", name: "Altitude", level: "hard", color: "#ff9a5a",
    bio: "Learned to shoot in a crosswind nine floors up. Reads a gust like you read a scoreboard.",
    quote: "Up here, the wind picks sides. It picked me.",
    winLine: "Mind the ledge on your way down.",
    taunts: ["Right through the gust.", "Air traffic control.", "Altitude sickness?"],
    look: { skin: "#8d5524", hair: "#1a1a1a", num: 9, jersey: "#ff9a5a", shorts: "#b5468b", text: "#2a1f3d", headband: "#2a1f3d" },
    profile: { speed: 0.95, accuracy: 0.085, aggression: 0.12, gap: 27, reaction: 195, range: "deep", patience: 1500 },
  },
];

// ---------- Save data (this browser only) ----------
let save = { record: {} };
try { save = { ...save, ...JSON.parse(localStorage.getItem("cc-roof") || "{}") }; } catch {}
const persist = () => { try { localStorage.setItem("cc-roof", JSON.stringify(save)); } catch {} };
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
  gameTicket = CCProfile.gameStart("court", { court: "roof", level: o.level });
  match = E.createMatch({
    names: [myName, o.name], winScore: WIN_SCORE, firstBall: 0, now: Date.now(), rules: RULES,
    mods: [myMods, { speed: o.profile.speed, steal: o.profile.steal ?? 1 }],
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
    ? `${score} on the roof. Your record against ${o.name}: ${r.w}–${r.l}.`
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
});

function frame() {
  if (!$("game").hidden && renderer) {
    const o = OPPONENTS[current];
    const snap = match ? E.snapshot(match, Date.now()) : null;
    renderer.draw(snap, {
      keys: ["you", "roof-" + o.id], names: [myName, o.name], looks: [myLook, o.look],
      meIdx: 0, shoot: myMods.shoot, kingIdx: -1, chargeStart: controls.chargeStart, theme: THEME,
    });
    if (snap) {
      $("name0").textContent = myName; $("name1").textContent = o.name;
      $("score0").textContent = snap.score[0]; $("score1").textContent = snap.score[1];
      const el = $("center-msg");
      if (snap.phase === "countdown") { const n = Math.ceil(snap.phaseLeft / 1000); el.textContent = n > 0 ? n : "Ball up!"; }
      else el.textContent = "";
    }
  }
  requestAnimationFrame(frame);
}

openLobby();
frame();
