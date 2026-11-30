// City Circuit — single-player story mode vs CPU, court by court across the city.
const $ = (id) => document.getElementById(id);
const E = CCEngine;

// ---------- The circuit (edit these to change courts, opponents and difficulty) ----------
const STOPS = [
  {
    id: "maple", court: "Maple St. Park", area: "Home Block", winScore: 5,
    bg: "linear-gradient(120deg, #3ddc84, #1b5e3b)", glow: "rgba(61,220,132,.22)",
    theme: { floor: "#30362f", paint: "rgba(61,220,132,.16)", rim: "#ff6b1a" },
    cpu: {
      name: "Lil Dez", color: "#ffd23f", title: "Block Rookie",
      bio: "Lives two doors down. All talk, a little game. Everybody's first test.",
      quote: "My court, my rules. You sure you wanna do this?",
      winLine: "Told you. Come back when you got handles.",
      taunts: ["Too easy!", "Get that weak stuff outta here!", "Cash!"],
      look: { skin: "#c68642", hair: "#1a1a1a", num: 3, jersey: "#ffd23f", shorts: "#c9a21b", text: "#111" },
      profile: { speed: 0.85, accuracy: 0.13, aggression: 0.05, gap: 42, reaction: 280, range: "inside", patience: 2200 },
    },
  },
  {
    id: "cage", court: "The Cage", area: "Eastside", winScore: 7,
    bg: "linear-gradient(120deg, #607d8b, #263238)", glow: "rgba(144,164,174,.22)",
    theme: { cage: true, floor: "#2a2e33", paint: "rgba(229,57,53,.16)", lines: "rgba(220,230,240,.7)", rim: "#e53935" },
    cpu: {
      name: "Brick House", color: "#b0bec5", title: "Enforcer",
      bio: "Slow, huge and allergic to layups. Every possession is a fight inside the fence.",
      quote: "Nothing easy in the Cage. Nothing.",
      winLine: "Bounce off me one more time. I dare you.",
      taunts: ["Too strong!", "That's grown-man basketball.", "Inside. Every time."],
      look: { skin: "#5c3a1e", hair: "#1a1a1a", num: 50, jersey: "#455a64", shorts: "#263238", text: "#fff", headband: "#e53935" },
      profile: { speed: 0.86, accuracy: 0.12, aggression: 0.2, gap: 26, reaction: 240, range: "inside", patience: 1800 },
    },
  },
  {
    id: "pier", court: "Pier Park", area: "Harbor", winScore: 7,
    bg: "linear-gradient(120deg, #ffd23f, #ff6b1a 50%, #1e5a7a)", glow: "rgba(79,195,247,.22)",
    theme: { pier: true, floor: "#8a6446", paint: "rgba(79,195,247,.22)", lines: "rgba(255,245,230,.85)", rim: "#ffd23f" },
    cpu: {
      name: "Sunny", color: "#4fc3f7", title: "Sharpshooter",
      bio: "Never misses at sunset. Give an inch of space and it's already wet.",
      quote: "You gonna guard me, or just watch?",
      winLine: "Should've closed out. Shoulda, woulda.",
      taunts: ["Splash.", "Wet.", "Don't leave me open, then."],
      look: { skin: "#f1c27d", hair: "#d4a017", num: 30, jersey: "#4fc3f7", shorts: "#1d7fae", text: "#0b2533" },
      profile: { speed: 0.95, accuracy: 0.072, aggression: 0.09, gap: 36, reaction: 215, range: "deep", patience: 1500 },
    },
  },
  {
    id: "roof", court: "Rooftop 9", area: "Midtown", winScore: 9,
    bg: "linear-gradient(180deg, #ff9a5a, #b5468b 55%, #2a1f3d)", glow: "rgba(181,70,139,.25)",
    theme: { roof: true, floor: "#3a3340", paint: "rgba(181,70,139,.2)", lines: "rgba(255,235,220,.75)", rim: "#ff9a5a" },
    cpu: {
      name: "Ghost", color: "#f2f2f2", title: "Pickpocket",
      bio: "Fastest hands in the city. You won't see the steal — you'll just notice the ball's gone.",
      quote: "Hold it tight. Won't matter.",
      winLine: "Boo.",
      taunts: ["Too slow.", "Where'd it go?", "Blink and it's gone."],
      look: { skin: "#e0ac69", hair: "#2b2b2b", num: 0, jersey: "#f2f2f2", shorts: "#bdbdbd", text: "#111", shoes: "#111" },
      profile: { speed: 1.0, accuracy: 0.09, aggression: 0.15, gap: 26, reaction: 190, range: "mid", patience: 1500, steal: 1.15 },
    },
  },
  {
    id: "crown", court: "The Crown", area: "Downtown", winScore: 11, final: true,
    bg: "linear-gradient(120deg, #ffd23f, #8a6d00)", glow: "rgba(255,210,63,.28)",
    theme: { floor: "#1e1e1e", paint: "rgba(255,210,63,.2)", lines: "rgba(255,230,160,.8)", rim: "#ffd23f" },
    cpu: {
      name: "The Mayor", color: "#ffd23f", title: "King of the City",
      bio: "Hasn't lost downtown in six summers. To wear the crown, you have to take it.",
      quote: "Everybody wants the crown. Nobody wants the weight.",
      winLine: "Still the Mayor. Run it back when you're ready.",
      taunts: ["This is my city.", "Long live the king.", "You're not ready."],
      look: { skin: "#8d5524", hair: "#d9d9d9", num: 1, jersey: "#1a1a1a", shorts: "#111", text: "#ffd23f", headband: "#ffd23f", shoes: "#ffd23f" },
      profile: { speed: 0.98, accuracy: 0.06, aggression: 0.12, gap: 26, reaction: 180, range: "mixed", patience: 1400 },
    },
  },
];

const JERSEYS = CCRender.JERSEYS;

// ---------- Save data (this browser only) ----------
const SAVE_KEY = "cc-circuit";
let save = { name: "", skin: 1, jersey: 0, beaten: [] };
try { save = { ...save, ...JSON.parse(localStorage.getItem(SAVE_KEY) || "{}") }; } catch {}
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} };
// you: whoever you're playing as in the Locker Room. (The create screen below previews free picks for a new baller.)
const PRF = CCProfile;
const me = () => PRF.active();
const meName = () => me().name;
const playerLook = () => me().look;
const myMods = () => { const m = PRF.mods(me().stats); return { speed: m.speed, shoot: m.shoot, steal: m.steal }; };
const draftLook = () => PRF.customLook({ ...PRF.data.custom, skin: "s" + save.skin, jersey: PRF.SHOP.jersey[save.jersey].id });
const unlockedUpTo = () => { let n = 0; while (n < STOPS.length && save.beaten.includes(STOPS[n].id)) n++; return n; }; // index of next stop to beat
const champion = () => unlockedUpTo() >= STOPS.length;

// ---------- Screens ----------
function show(id) {
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id;
  window.scrollTo(0, 0);
}

// ---------- Create your baller ----------
const preview = CCRender.createRenderer($("preview"), { W: 120, H: 48 });
let previewOn = false;
function previewLoop() { if (!previewOn) return; preview.drawPreview(draftLook(), $("c-name").value || "You"); requestAnimationFrame(previewLoop); }

function swatches(el, colors, key) {
  el.innerHTML = "";
  colors.forEach((c, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "swatch"; b.style.background = c;
    b.setAttribute("aria-label", `${key} option ${i + 1}`);
    b.setAttribute("aria-pressed", save[key] === i);
    b.addEventListener("click", () => { save[key] = i; swatches(el, colors, key); });
    el.appendChild(b);
  });
}

function openCreate() {
  $("c-name").value = PRF.data.name || save.name || "";
  swatches($("c-skin"), CCRender.SKIN, "skin");
  swatches($("c-jersey"), JERSEYS.map((j) => j.jersey), "jersey");
  show("create");
  previewOn = true; previewLoop();
}
$("create-form").addEventListener("submit", (e) => {
  e.preventDefault();
  save.name = $("c-name").value.replace(/[^\w .\-']/g, "").trim().slice(0, 16) || "Rookie";
  PRF.setName(save.name);
  PRF.equip("skin", "s" + save.skin);
  PRF.equip("jersey", PRF.SHOP.jersey[save.jersey].id);
  PRF.setActive("custom");
  persist();
  previewOn = false;
  openMap();
});

// ---------- City map ----------
function openMap() {
  const next = unlockedUpTo();
  $("map-sub").textContent = champion()
    ? `👑 ${meName()}, King of the City. Every court has been conquered.`
    : `${meName()} · ${next} of ${STOPS.length} courts conquered. Next up: ${STOPS[next].court}.`;
  const route = $("route"); route.innerHTML = "";
  STOPS.forEach((s, i) => {
    const beaten = save.beaten.includes(s.id), open = i <= next;
    const li = document.createElement("li");
    li.className = `stop ${beaten ? "beaten" : open ? "open" : "locked"}`;
    li.style.setProperty("--stop-bg", s.bg);
    li.innerHTML = `
      <span class="stop-dot">${beaten ? "✓" : i + 1}</span>
      <div class="stop-info">
        <span class="stop-area"></span>
        <h3></h3>
        <p class="stop-opp"></p>
      </div>`;
    li.querySelector(".stop-area").textContent = `${s.area}${s.final ? " · Final" : ""}`;
    li.querySelector("h3").textContent = s.court;
    li.querySelector(".stop-opp").innerHTML = open
      ? `vs <b></b> · first to ${s.winScore}`
      : "Beat the previous court to unlock";
    if (open) li.querySelector(".stop-opp b").textContent = s.cpu.name;
    if (open) {
      const b = document.createElement("button");
      b.className = beaten ? "btn btn-ghost btn-small" : "btn btn-small";
      b.textContent = beaten ? "Replay" : "Play";
      b.addEventListener("click", () => openVersus(i));
      li.appendChild(b);
    }
    route.appendChild(li);
  });
  show("map");
}
$("edit-baller").addEventListener("click", () => { location.href = "locker.html"; });
$("reset").addEventListener("click", () => {
  if (!confirm("Reset your City Circuit progress? Your baller stays, every court locks again.")) return;
  save.beaten = []; persist(); openMap();
});

// ---------- Versus / loading ----------
let current = -1;
function openVersus(i) {
  current = i;
  const s = STOPS[i];
  document.querySelector(".versus").style.setProperty("--vs-glow", s.glow);
  $("vs-court").textContent = `${s.court} · ${s.area}`;
  $("vs-you").textContent = meName();
  $("vs-opp").textContent = s.cpu.name;
  $("vs-opp").style.color = s.cpu.color;
  $("vs-title").textContent = s.cpu.title;
  $("vs-bio").textContent = s.cpu.bio;
  $("vs-quote").textContent = s.cpu.quote;
  $("vs-rules").textContent = `First to ${s.winScore} · inside the arc 1, outside 2 · you get the ball first`;
  $("vs-actions").hidden = true;
  $("vs-loading").hidden = false;
  show("versus");
  const steps = [[15, `Heading to ${s.area}…`], [45, "Lacing up…"], [75, `${s.cpu.name} is warming up…`], [100, "Ready"]];
  steps.forEach(([pct, text], k) => setTimeout(() => {
    if (current !== i) return;
    $("vs-fill").style.width = pct + "%"; $("vs-status").textContent = text;
    if (pct === 100) setTimeout(() => { $("vs-loading").hidden = true; $("vs-actions").hidden = false; $("vs-play").focus(); }, 300);
  }, k * 450));
}
$("vs-back").addEventListener("click", openMap);
$("vs-play").addEventListener("click", () => startMatch(current));

// ---------- The game ----------
let renderer = null, match = null, cpu = null, loop = null, lastScore = [0, 0], matchToken = 0;

function feed(text, kind = "info") {
  const div = document.createElement("div");
  div.textContent = text; div.className = kind;
  $("feed").appendChild(div);
  setTimeout(() => div.remove(), 4000);
  while ($("feed").children.length > 4) $("feed").firstChild.remove();
}

function startMatch(i) {
  const s = STOPS[i];
  stopMatch();
  current = i;
  renderer = renderer || CCRender.createRenderer($("court"), E.CFG);
  $("result").hidden = true;
  $("feed").innerHTML = "";
  $("hud-court").textContent = s.court;
  $("win-score").textContent = s.winScore;
  $("name0").style.color = ["#222222", "#111111", "#1a237e"].includes(playerLook().jersey) ? "#ffd23f" : playerLook().jersey;
  $("name1").style.color = s.cpu.color;
  const token = ++matchToken;
  match = E.createMatch({
    names: [meName(), s.cpu.name],
    winScore: s.winScore,
    firstBall: 0,
    now: Date.now(),
    mods: [myMods(), { speed: s.cpu.profile.speed, steal: s.cpu.profile.steal ?? 1 }],
    emit: (e) => {
      if (e.type === "msg" && (e.to === undefined || e.to === 0)) feed(e.text, e.kind);
      if (e.type === "over") setTimeout(() => { if (token === matchToken) showResult(e.winner); }, 900);
    },
  });
  cpu = CCAI.createCPU(s.cpu.profile);
  lastScore = [0, 0];
  loop = setInterval(tick, E.TICK_MS);
  show("game");
  feed(`${s.cpu.name}: "${s.cpu.quote}"`, "warn");
}

function stopMatch() {
  clearInterval(loop); loop = null; match = null; matchToken++;
  controls.cancel();
}

function tick() {
  if (!match) return;
  const now = Date.now();
  cpu(match, 1, now);
  E.step(match, now);
  // a little trash talk when the CPU scores
  if (match.score[1] > lastScore[1] && match.phase !== "over" && Math.random() < 0.5) {
    const t = STOPS[current].cpu.taunts;
    feed(`${STOPS[current].cpu.name}: "${t[Math.floor(Math.random() * t.length)]}"`, "warn");
  }
  lastScore = match.score.slice();
}

function showResult(winner) {
  if (!match) return;
  const s = STOPS[current];
  const won = winner === 0;
  const r = $("result"), actions = $("result-actions");
  r.className = "result" + (won ? " win" : "") + (won && s.final ? " final" : "");
  actions.innerHTML = "";
  const button = (label, cls, fn) => { const b = document.createElement("button"); b.className = cls; b.textContent = label; b.addEventListener("click", fn); actions.appendChild(b); };
  const score = `${match.score[0]}–${match.score[1]}`;
  if (won) {
    const firstTime = !save.beaten.includes(s.id);
    if (firstTime) { save.beaten.push(s.id); persist(); }
    var prize = 100 + 50 * current + (firstTime ? 200 : 0);
    PRF.earn(prize, firstTime ? `Beat ${s.cpu.name} (first time bonus!)` : `Beat ${s.cpu.name}`);
    if (s.final) {
      $("result-title").textContent = "👑 King of the City";
      $("result-text").textContent = `You beat ${s.cpu.name} ${score} and took the crown. Every court in the city knows your name now.`;
      button("Back to the map", "btn", () => { stopMatch(); openMap(); });
    } else {
      const next = STOPS[current + 1];
      $("result-title").textContent = `You beat ${s.cpu.name}!`;
      $("result-text").textContent = `${score} at ${s.court}.${firstTime ? ` ${next.court} in ${next.area} is now unlocked.` : ""}`;
      button(`Next: ${next.court} ▶`, "btn", () => { stopMatch(); openVersus(current + 1); });
      button("Map", "btn btn-ghost", () => { stopMatch(); openMap(); });
    }
  } else {
    $("result-title").textContent = `${s.cpu.name} wins`;
    $("result-text").textContent = `${score}. "${s.cpu.winLine}"`;
    button("Rematch", "btn", () => startMatch(current));
    button("Map", "btn btn-ghost", () => { stopMatch(); openMap(); });
  }
  if (!won) { var prize = 20; PRF.earn(prize, "Good run"); }
  PRF.offerDouble(actions, prize);
  r.hidden = false;
}

$("quit").addEventListener("click", () => { stopMatch(); openMap(); });

const controls = CCControls.attach({
  canShoot: () => !!match && match.phase === "live" && match.ball.state === "held" && match.ball.owner === 0,
  onInput: (keys) => match && E.setInput(match, 0, keys),
  onShootStart: () => match && E.shootStart(match, 0, Date.now()),
  onShootRelease: (hold) => match && E.shootRelease(match, 0, hold, Date.now()),
  onSteal: () => match && E.steal(match, 0, Date.now()),
});

function centerMsg(snap) {
  const el = $("center-msg");
  if (!snap) { el.textContent = ""; return; }
  if (snap.phase === "countdown") { const n = Math.ceil(snap.phaseLeft / 1000); el.textContent = n > 0 ? n : "Ball up!"; }
  else if (snap.phase === "live" && snap.mustClear && snap.ball.state === "held" && snap.ball.owner === 0) el.innerHTML = '<span style="font-size:.5em;opacity:.8">↩ Take it back past the arc</span>';
  else el.textContent = "";
}

function frame() {
  if (!$("game").hidden && renderer) {
    const s = STOPS[current];
    const snap = match ? E.snapshot(match, Date.now()) : null;
    renderer.draw(snap, {
      keys: ["you", s.id],
      names: [meName(), s.cpu.name],
      looks: [playerLook(), s.cpu.look],
      meIdx: 0, shoot: myMods().shoot,
      kingIdx: s.final ? 1 : champion() ? 0 : -1,
      chargeStart: controls.chargeStart,
      theme: s.theme,
    });
    if (snap) {
      $("name0").textContent = meName(); $("name1").textContent = s.cpu.name;
      $("score0").textContent = snap.score[0]; $("score1").textContent = snap.score[1];
    }
    centerMsg(snap);
  }
  requestAnimationFrame(frame);
}

// ---------- Start ----------
if (save.name || PRF.data.name || PRF.data.active !== "custom") openMap(); else openCreate();
frame();
