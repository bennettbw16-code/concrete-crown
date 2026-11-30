// Pier Park — 1v1 vs CPU by the water: play until sundown (most points wins, tie = next bucket),
// 3 makes in a row gets the boardwalk crowd behind you (wider green zone), 15-second shot clock.
const $ = (id) => document.getElementById(id);
const E = CCEngine;

const GAME_MS = 180000; // about 3 minutes of live ball until sundown
const RULES = { gameClockMs: GAME_MS, hype: true, shotClockMs: 15000 };
const WIN_SCORE = 99; // not used: the sunset decides it
const THEME = { pier: true, floor: "#8a6446", paint: "rgba(79,195,247,.22)", lines: "rgba(255,245,230,.85)", rim: "#ff6b1a" };

// ---------- The regulars (edit to change opponents and difficulty) ----------
const OPPONENTS = [
  {
    id: "tide", name: "Low Tide", level: "easy", color: "#80deea",
    bio: "Works the snack stand. Plays on their break. Usually still holding a lemonade.",
    quote: "Five minutes till my break's over. Let's go.",
    winLine: "Back to the snack stand. Undefeated.",
    taunts: ["Easy breezy.", "Splash!", "Sun's in your eyes, huh?"],
    look: { skin: "#f1c27d", hair: "#d4a017", num: 12, jersey: "#80deea", shorts: "#00838f", text: "#0b2533" },
    profile: { speed: 0.9, accuracy: 0.105, aggression: 0.07, gap: 36, reaction: 250, range: "inside", patience: 1900 },
  },
  {
    id: "sunny", name: "Sunny", level: "medium", color: "#4fc3f7",
    bio: "Never misses at sunset. Give an inch of space and it's already wet.",
    quote: "You gonna guard me, or just watch?",
    winLine: "Should've closed out. Shoulda, woulda.",
    taunts: ["Splash.", "Wet.", "Don't leave me open, then."],
    look: { skin: "#f1c27d", hair: "#d4a017", num: 30, jersey: "#4fc3f7", shorts: "#1d7fae", text: "#0b2533" },
    profile: { speed: 0.93, accuracy: 0.09, aggression: 0.09, gap: 34, reaction: 220, range: "deep", patience: 1500 },
  },
  {
    id: "riptide", name: "Riptide", level: "hard", color: "#ffb74d",
    bio: "Owns the pier every summer. Drags you out to the deep end and leaves you there.",
    quote: "The boardwalk came to watch me. Not you.",
    winLine: "Sun's down. So are you.",
    taunts: ["Pulled under.", "The crowd loves me.", "Golden hour, baby."],
    look: { skin: "#8d5524", hair: "#1a1a1a", num: 8, jersey: "#ffb74d", shorts: "#e65100", text: "#111", headband: "#4fc3f7" },
    profile: { speed: 0.97, accuracy: 0.075, aggression: 0.12, gap: 27, reaction: 190, range: "mixed", patience: 1400 },
  },
];

// ---------- Save data (this browser only) ----------
let save = { record: {} };
try { save = { ...save, ...JSON.parse(localStorage.getItem("cc-pier") || "{}") }; } catch {}
const persist = () => { try { localStorage.setItem("cc-pier", JSON.stringify(save)); } catch {} };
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
  gameTicket = CCProfile.gameStart("court", { court: "pier", level: o.level });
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
    ? `${score} at sundown. Your record against ${o.name}: ${r.w}–${r.l}.`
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
      keys: ["you", "pier-" + o.id], names: [myName, o.name], looks: [myLook, o.look],
      meIdx: 0, shoot: myMods.shoot, kingIdx: -1, chargeStart: controls.chargeStart, theme: THEME,
      sunset: snap ? 1 - snap.gameClock / GAME_MS : 0,
    });
    if (snap) {
      $("name0").textContent = myName; $("name1").textContent = o.name;
      $("score0").textContent = snap.score[0]; $("score1").textContent = snap.score[1];
      const secs = Math.ceil(snap.gameClock / 1000);
      $("sun-label").textContent = snap.suddenDeath ? "SUNDOWN" : "SUNSET IN";
      $("sun").textContent = snap.suddenDeath ? "NEXT BUCKET" : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
      $("sun").classList.toggle("low", !snap.suddenDeath && secs <= 15);
      const el = $("center-msg");
      if (snap.phase === "countdown") { const n = Math.ceil(snap.phaseLeft / 1000); el.textContent = n > 0 ? n : "Ball up!"; }
      else el.textContent = "";
    }
  }
  requestAnimationFrame(frame);
}

openLobby();
frame();
