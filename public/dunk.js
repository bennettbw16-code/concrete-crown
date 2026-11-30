// Dunk Contest — side-view dunk game: run, jump, tricks, slam; three judges score Flight, Flair and Finish.
const $ = (id) => document.getElementById(id);
const canvas = $("stage"), ctx = canvas.getContext("2d");
const W = 900, H = 500, SCALE = 2;
canvas.width = W * SCALE; canvas.height = H * SCALE;

// ---------- World (1 ft ≈ 20 px) ----------
const FLOOR = 420;
const RIM = { x: 700, y: 220, r: 17 };       // 10 ft rim
const RIM_H = FLOOR - RIM.y;                 // rim height above the floor
const REACH = 162;                           // feet → fingertips with the arm straight up
const HAND_DX = 14;                          // hand sits a little in front of the body
const ARRIVE_X = RIM.x - 6 - HAND_DX;        // body x when the ball is over the rim
const FT_X = RIM.x - 300;                    // free-throw line (15 ft)
const START_X = 60;
const G = 1400, MAXV = 340, ACC = 520, DEC = 800, STEP = 1 / 120;

const TRICKS = {
  spin:     { name: "360",              dur: 0.40, pts: 3 },
  windmill: { name: "windmill",         dur: 0.30, pts: 2 },
  legs:     { name: "between-the-legs", dur: 0.42, pts: 3 },
  tomahawk: { name: "tomahawk",         dur: 0.18, pts: 1 },
};
const TRICK_KEYS = { ArrowLeft: "spin", KeyA: "spin", ArrowDown: "windmill", KeyS: "windmill", ArrowUp: "legs", KeyW: "legs", KeyE: "tomahawk" };
const PROPS = {
  none: { label: "No prop", desc: "Just you and the rim." },
  one:  { label: "Over a teammate", desc: "Clear a crouching teammate. +1 flight.", x0: 520, x1: 556, h: 56, bonus: 1, people: 1 },
  two:  { label: "Over two teammates", desc: "Two of them, side by side. +2 flight — and a long way down.", x0: 492, x1: 568, h: 56, bonus: 2, people: 2 },
};

// ---------- Competitors ----------
// you: whoever you're playing as in the Locker Room. Your dunking stat adds lift.
const you = { id: "you", name: "You", look: null, dunkBonus: 0 };
function loadMe() { const me = CCProfile.active(); you.name = me.name; you.look = me.look; you.dunkBonus = CCProfile.mods(me.stats).dunk; }
loadMe();
const CPUS = [
  {
    id: "lou", name: "Lift-Off Lou",
    look: { skin: "#8d5524", hair: "#1a1a1a", num: 9, jersey: "#ffd23f", shorts: "#c9a21b", text: "#111", headband: "#fff" },
    // pure hops: takes off from way out, keeps tricks simple
    profile: { dist: [235, 312], tricks: ["tomahawk", "windmill"], maxTricks: 1, timing: 0.06, propChance: 0.3, risk: 0.1 },
  },
  {
    id: "twist", name: "Twist",
    look: { skin: "#f1c27d", hair: "#6b4423", num: 13, jersey: "#9c6bff", shorts: "#6a3fcf", text: "#fff" },
    // trick artist: stays close, spins a lot
    profile: { dist: [150, 235], tricks: ["spin", "legs", "windmill", "tomahawk"], maxTricks: 2, timing: 0.075, propChance: 0.15, risk: 0.3 },
  },
  {
    id: "nia", name: "Big Air Nia",
    look: { skin: "#c68642", hair: "#3b2314", num: 5, jersey: "#3ddc84", shorts: "#1f9e58", text: "#0b2a18", shoes: "#ff6b1a" },
    // the favorite: does a bit of everything
    profile: { dist: [205, 300], tricks: ["spin", "windmill", "legs", "tomahawk"], maxTricks: 2, timing: 0.045, propChance: 0.35, risk: 0.15 },
  },
];

// ---------- One dunk attempt ----------
function newAttempt(prop) {
  return {
    phase: "run", x: START_X, y: 0, vx: 0, vy: 0, fallV: 0, tAir: 0, tArr: Infinity, takeoffX: null, apex: 0,
    queue: [], cur: null, done: [], prop, runPhase: 0, hangT: 0, endT: 0, result: null, finishErr: 0,
    ball: { state: "hand", x: 0, y: 0, vx: 0, vy: 0, t: 0 }, shake: 0, msg: "", crash: false,
  };
}

const handPoint = (d) => ({ x: d.x + HAND_DX, y: FLOOR - d.y - REACH - 6 });

function fail(d, reason, crash = false) {
  d.phase = "fall"; d.fallV = Math.min(d.vy - G * d.tAir, 0); d.crash = crash;
  d.result = { made: false, reason };
  const h = handPoint(d);
  const nearRim = Math.abs(h.x - RIM.x) < 50 && Math.abs(h.y - RIM.y) < 60;
  d.ball = { state: "loose", x: h.x, y: h.y, vx: nearRim ? -160 : d.vx * 0.6, vy: nearRim ? -320 : -60, t: 0 };
  if (nearRim) d.shake = 0.4;
}

// c = this step's controls: { run, jump, slam, tricks: [] }
function stepAttempt(d, c) {
  const P = PROPS[d.prop];
  if (d.phase === "run") {
    if (c.jump) { // take off from exactly where you pressed
      d.phase = "air"; d.tAir = 0; d.takeoffX = d.x;
      d.vy = 360 + d.vx + (performer === you ? you.dunkBonus : 0); // the faster you run, the higher you go (and better dunkers get more lift)
      d.tArr = d.vx > 20 ? (ARRIVE_X - d.x) / d.vx : Infinity;
      d.msg = "";
    } else {
      d.vx = c.run ? Math.min(MAXV, d.vx + ACC * STEP) : Math.max(0, d.vx - DEC * STEP);
      d.x += d.vx * STEP; d.runPhase += d.vx * STEP * 0.075;
      const wall = P.x0 ? P.x0 - 14 : RIM.x - 70;
      if (d.x > wall) { d.x = wall; d.vx = 0; d.msg = P.x0 ? "Jump before your teammate!" : "Too close — back it up next time"; }
    }
  } else if (d.phase === "air") {
    d.tAir += STEP; d.x += d.vx * STEP;
    d.y = d.vy * d.tAir - (G * d.tAir * d.tAir) / 2;
    d.apex = Math.max(d.apex, d.y);
    for (const id of c.tricks) if (d.queue.length + d.done.length + (d.cur ? 1 : 0) < 3) d.queue.push(id);
    if (d.cur) { d.cur.t += STEP; if (d.cur.t >= TRICKS[d.cur.id].dur) { d.done.push(d.cur.id); d.cur = null; } }
    if (!d.cur && d.queue.length) d.cur = { id: d.queue.shift(), t: 0 };

    if (P.x0 && d.x + 10 > P.x0 && d.x - 10 < P.x1 && d.y < P.h) return fail(d, "Wiped out on your teammate!", true);

    if (c.slam && d.tArr !== Infinity) {
      const err = d.tAir - d.tArr;
      if (err >= -0.3) {
        if (d.y + REACH < RIM_H + 8) return fail(d, "Couldn't get up to the rim");
        if (Math.abs(err) > 0.22) return fail(d, err < 0 ? "Went for it too early" : "Went for it too late");
        if (d.cur && d.cur.t < TRICKS[d.cur.id].dur * 0.8) return fail(d, `Botched the ${TRICKS[d.cur.id].name}`);
        if (d.cur) { d.done.push(d.cur.id); d.cur = null; }
        d.queue = [];
        d.finishErr = err; d.phase = "hang"; d.hangT = 0; d.x = ARRIVE_X;
        d.y = FLOOR - REACH - RIM.y + 2; // hanging on the rim
        d.shake = 1;
        d.ball = { state: "rim", x: RIM.x, y: RIM.y - 12, vx: 0, vy: 0, t: 0 };
        d.result = { made: true };
        excitement = 1;
        return;
      }
    }
    if (d.tAir > d.tArr + 0.25) return fail(d, "Flew right past the rim");
    if (d.y <= 0 && d.tAir > 0.05) { d.y = 0; return fail(d, "Came up short"); }
  } else if (d.phase === "hang") {
    d.hangT += STEP;
    if (d.hangT > 0.45) { d.phase = "fall"; d.fallV = 0; d.vx = 0; }
  } else if (d.phase === "fall") {
    if (d.y > 0) { d.fallV -= G * STEP; d.y = Math.max(0, d.y + d.fallV * STEP); d.x += d.vx * STEP * 0.5; }
    else { d.vx *= 0.9; d.x += d.vx * STEP; d.endT += STEP; }
    if (d.endT > 1.1) d.phase = "done";
  }

  // ball
  const b = d.ball;
  if (b.state === "rim") {
    b.t += STEP; b.y = RIM.y - 12 + Math.min(b.t / 0.22, 1) * 55;
    if (b.t > 0.22) { b.state = "loose"; b.vx = -50; b.vy = 120; }
  } else if (b.state === "loose") {
    b.vy += G * 0.9 * STEP; b.x += b.vx * STEP; b.y += b.vy * STEP;
    if (b.y > FLOOR - 10) { b.y = FLOOR - 10; b.vy *= -0.62; b.vx *= 0.85; }
    if (b.x > 722) { b.x = 722; b.vx = -Math.abs(b.vx); }
  }
  d.shake = Math.max(0, d.shake - STEP * 2.5);
}

// ---------- Judging ----------
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const card = (v) => Math.max(1, Math.min(10, Math.round(v)));

function judge(d, history) {
  const P = PROPS[d.prop];
  const dist = d.takeoffX == null ? 0 : RIM.x - d.takeoffX;
  const sig = `${d.done.join("+")}|${d.prop}`;
  const repeat = d.done.length > 0 && history.includes(sig);
  let flight = 2 + 5 * clamp01((dist - 120) / 180) + 2 * clamp01((d.apex - 60) / 110) + (P.bonus || 0) + (dist >= 300 ? 1 : 0);
  let flair = 2 + d.done.reduce((s, id) => s + TRICKS[id].pts, 0) + 2 * Math.max(0, new Set(d.done).size - 1) - (repeat ? 2 : 0); // combos of different tricks earn extra
  let cards;
  if (d.result.made) {
    const finish = 10 - Math.max(0, Math.abs(d.finishErr) * 1000 - 30) / 25;
    cards = [card(flight), card(flair), card(finish)];
  } else cards = [Math.min(card(flight), 3), Math.min(card(flair), 3), 1];
  const total = cards[0] + cards[1] + cards[2];

  let name;
  if (!d.result.made) name = `Miss — ${d.result.reason}`;
  else {
    const parts = [];
    if (dist >= 300) parts.push("Free-throw line");
    if (d.done.length) parts.push(d.done.map((id) => TRICKS[id].name).join(" "));
    else parts.push(dist >= 300 ? "slam" : "Power slam");
    if (P.people) parts.push(P.people === 1 ? "over a teammate" : "over two teammates");
    name = parts.join(" ");
    name = name[0].toUpperCase() + name.slice(1);
    if (repeat) name += " (seen it)";
  }
  return { cards, total, name, sig };
}

// ---------- CPU dunkers ----------
function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

function cpuPlan(profile) {
  const prop = Math.random() < profile.propChance ? (Math.random() < 0.55 ? "one" : "two") : "none";
  let takeoffX = RIM.x - (profile.dist[0] + Math.random() * (profile.dist[1] - profile.dist[0]));
  if (PROPS[prop].x0) takeoffX = Math.min(takeoffX, PROPS[prop].x0 - 48);
  const tArr = (ARRIVE_X - takeoffX) / MAXV;
  let budget = tArr - 0.08 + (Math.random() < profile.risk ? 0.12 : -0.04); // risky dunkers sometimes bite off too much
  const tricks = [];
  for (const id of shuffle(profile.tricks)) {
    if (tricks.length >= profile.maxTricks) break;
    if (TRICKS[id].dur <= budget) { tricks.push(id); budget -= TRICKS[id].dur; }
  }
  return { prop, takeoffX, tricks, slamErr: gauss() * profile.timing, sent: false, slammed: false };
}

function cpuControls(plan, d) {
  const c = { run: false, jump: false, slam: false, tricks: [] };
  if (d.phase === "run") { if (d.x < plan.takeoffX) c.run = true; else c.jump = true; }
  else if (d.phase === "air") {
    if (!plan.sent && d.tAir > 0.04) { c.tricks = plan.tricks; plan.sent = true; }
    if (!plan.slammed && d.tAir >= d.tArr + plan.slamErr) { c.slam = true; plan.slammed = true; }
  }
  return c;
}

// ---------- Player controls ----------
const keys = { run: false };
let pending = { jump: false, tricks: [] };
const press = () => {
  if (!attempt || performer !== you) return;
  if (attempt.phase === "run") pending.jump = true; else if (attempt.phase === "air") pending.slam = true;
};
const trick = (id) => { if (attempt && performer === you && attempt.phase === "air") pending.tricks.push(id); };
function playerControls() {
  const c = { run: keys.run, jump: !!pending.jump, slam: !!pending.slam, tricks: pending.tricks };
  pending = { jump: false, slam: false, tricks: [] };
  return c;
}
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if (e.code === "ArrowRight" || e.code === "KeyD") { e.preventDefault(); keys.run = true; }
  else if (e.code === "Space") { e.preventDefault(); if (!e.repeat) press(); }
  else if (TRICK_KEYS[e.code]) { e.preventDefault(); if (!e.repeat) trick(TRICK_KEYS[e.code]); }
  else if (e.code === "Enter" && !$("picker").hidden) { e.preventDefault(); $("go").click(); }
});
document.addEventListener("keyup", (e) => { if (e.code === "ArrowRight" || e.code === "KeyD") keys.run = false; });
window.addEventListener("blur", () => { keys.run = false; });
const runBtn = $("t-run");
runBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); keys.run = true; runBtn.classList.add("on"); });
["pointerup", "pointerleave", "pointercancel"].forEach((ev) => runBtn.addEventListener(ev, () => { keys.run = false; runBtn.classList.remove("on"); }));
$("t-jump").addEventListener("pointerdown", (e) => { e.preventDefault(); press(); });
document.querySelectorAll("[data-trick]").forEach((b) => b.addEventListener("pointerdown", (e) => { e.preventDefault(); trick(b.dataset.trick); }));

// ---------- Contest flow ----------
let save = { best: 0, bestName: "", titles: 0 };
try { save = { ...save, ...JSON.parse(localStorage.getItem("cc-dunk") || "{}") }; } catch {}
const persist = () => { try { localStorage.setItem("cc-dunk", JSON.stringify(save)); } catch {} };

let contest = null, attempt = null, performer = null, plan = null, acc = 0, last = performance.now(), excitement = 0;
let lastResult = null, autoNext = null;

function overlay(id) {
  for (const o of ["intro", "picker", "judges", "final"]) $(o).hidden = o !== id;
  document.querySelector(".stage-box").classList.toggle("has-panel", !!id);
}

function showIntro() {
  $("d-name").value = you.name === "You" ? "" : you.name;
  $("best").textContent = save.best ? `Your best dunk: ${save.best}/30 — ${save.bestName}${save.titles ? ` · Titles won: ${save.titles}` : ""}` : "";
  overlay("intro"); $("banner").hidden = true;
  renderBoard();
}

function startContest(practice) {
  const n = $("d-name").value.replace(/[^\w .\-']/g, "").trim().slice(0, 16);
  if (n && n !== CCProfile.data.name) CCProfile.setName(n);
  loadMe();
  const people = practice ? [you] : [...CPUS, you]; // you dunk last each round
  contest = { practice, people, rounds: practice ? Infinity : 3, round: 1, turn: 0, scores: {}, history: {} };
  for (const p of people) { contest.scores[p.id] = []; contest.history[p.id] = []; }
  nextTurn();
}

let chosenProp = "none";
function renderProps() {
  const box = $("props"); box.innerHTML = "";
  for (const [id, p] of Object.entries(PROPS)) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "prop"; b.setAttribute("aria-pressed", id === chosenProp);
    b.innerHTML = "<b></b><span></span>";
    b.querySelector("b").textContent = p.label; b.querySelector("span").textContent = p.desc;
    b.addEventListener("click", () => { chosenProp = id; renderProps(); });
    box.appendChild(b);
  }
}

function nextTurn() {
  clearTimeout(autoNext);
  const p = contest.people[contest.turn];
  performer = p; attempt = null; renderBoard();
  if (p === you) {
    $("pick-round").textContent = contest.practice ? "Practice" : `Round ${contest.round} of 3`;
    $("end-practice").hidden = !contest.practice;
    renderProps(); overlay("picker"); $("banner").hidden = true;
  } else {
    overlay(null);
    plan = cpuPlan(p.profile);
    attempt = newAttempt(plan.prop);
    $("banner-text").textContent = `Round ${contest.round} · Now dunking: ${p.name}`;
    $("skip").hidden = false; $("banner").hidden = false;
  }
}

$("go").addEventListener("click", () => {
  overlay(null);
  attempt = newAttempt(chosenProp);
  pending = { jump: false, slam: false, tricks: [] };
  $("banner-text").textContent = contest.practice ? "Practice · your dunk" : `Round ${contest.round} · Your dunk`;
  $("skip").hidden = true; $("banner").hidden = false;
});
$("skip").addEventListener("click", () => {
  if (!attempt || performer === you) return;
  while (attempt.phase !== "done") stepAttempt(attempt, cpuControls(plan, attempt));
});

function finishAttempt() {
  const p = performer, d = attempt;
  const r = judge(d, contest.history[p.id]);
  contest.history[p.id].push(r.sig);
  contest.scores[p.id].push(r.total);
  if (p === you && r.total > save.best) { save.best = r.total; save.bestName = r.name; persist(); }
  if (p === you && !contest.practice) { // coins: your dunk score, plus a bonus for a perfect 30
    const c = r.total + (r.total === 30 ? 100 : 0);
    contest.coins = (contest.coins || 0) + CCProfile.earn(c, r.total === 30 ? "PERFECT 30!" : "Dunk score");
  }
  lastResult = r;
  showJudges(r, p);
  renderBoard();
}

function showJudges(r, p) {
  $("banner").hidden = true;
  $("dunk-name").textContent = `${p.name}: ${r.name}`;
  $("jtotal").textContent = ""; $("reaction").textContent = "";
  overlay("judges");
  const cards = [...document.querySelectorAll(".jcard")];
  cards.forEach((c) => c.classList.remove("show", "ten"));
  r.cards.forEach((v, i) => setTimeout(() => {
    $("j" + i).textContent = v; cards[i].classList.toggle("ten", v === 10); cards[i].classList.add("show");
  }, 350 + i * 380));
  setTimeout(() => {
    $("jtotal").textContent = r.total === 30 ? "PERFECT 30!" : `${r.total} / 30`;
    $("reaction").textContent = r.total >= 28 ? "The crowd is losing its mind." : r.total >= 23 ? "Big reaction from the crowd!" : r.total >= 16 ? "Solid. The crowd nods along." : r.total >= 10 ? "Polite applause." : "Ooooh… the crowd winces.";
    excitement = Math.max(excitement, Math.max(0, (r.total - 12) / 18));
    $("next").focus();
    if (p !== you) autoNext = setTimeout(advance, 3200);
  }, 350 + 3 * 380);
}

function advance() {
  clearTimeout(autoNext);
  attempt = null;
  contest.turn++;
  if (contest.turn >= contest.people.length) { contest.turn = 0; contest.round++; }
  if (contest.round > contest.rounds) return showFinal();
  nextTurn();
}
$("next").addEventListener("click", advance);
$("end-practice").addEventListener("click", () => { contest = null; showIntro(); });

const totalOf = (id) => contest.scores[id].reduce((a, b) => a + b, 0);
function showFinal() {
  const ranked = [...contest.people].sort((a, b) => totalOf(b.id) - totalOf(a.id) || Math.max(...contest.scores[b.id]) - Math.max(...contest.scores[a.id]));
  const winner = ranked[0];
  if (winner === you) { save.titles++; persist(); contest.coins = (contest.coins || 0) + CCProfile.earn(150, "Dunk Contest champion"); }
  $("final-title").textContent = winner === you ? "🏆 You win the Dunk Contest!" : `${winner.name} wins`;
  const place = ranked.indexOf(you) + 1;
  $("final-text").textContent = winner === you
    ? `${totalOf(you.id)} points over three rounds. Nobody in the city is flying higher.`
    : `${winner.name} took it with ${totalOf(winner.id)}. You finished ${["", "1st", "2nd", "3rd", "4th"][place]} with ${totalOf(you.id)}.`;
  overlay("final"); $("banner").hidden = true;
  CCProfile.offerDouble(document.querySelector("#final .btn-row"), contest.coins || 0);
  performer = winner; excitement = 1;
}
$("again").addEventListener("click", () => startContest(false));
$("start-contest").addEventListener("click", () => startContest(false));
$("start-practice").addEventListener("click", () => startContest(true));

function renderBoard() {
  const t = $("board");
  if (!contest || contest.practice) {
    $("board-title").textContent = contest?.practice ? "Practice" : "Scoreboard";
    const s = contest?.practice ? contest.scores.you : [];
    t.innerHTML = s.length ? "<tr><th>Dunk</th><th>Score</th></tr>" : '<tr><td style="color:var(--muted)">No dunks yet.</td></tr>';
    s.slice(-8).forEach((v, i) => { const tr = t.insertRow(); tr.insertCell().textContent = `#${s.length - Math.min(8, s.length) + i + 1}`; tr.insertCell().textContent = v; });
    return;
  }
  $("board-title").textContent = `Scoreboard · Round ${Math.min(contest.round, 3)}/3`;
  t.innerHTML = "<tr><th>Dunker</th><th>R1</th><th>R2</th><th>R3</th><th>Total</th></tr>";
  const lead = Math.max(...contest.people.map((p) => totalOf(p.id)));
  for (const p of contest.people) {
    const tr = t.insertRow();
    if (p === performer && contest.round <= 3) tr.className = "up";
    if (p === you) tr.classList.add("me");
    tr.insertCell().textContent = p.name;
    for (let r = 0; r < 3; r++) tr.insertCell().textContent = contest.scores[p.id][r] ?? "–";
    const tot = tr.insertCell(); tot.className = "tot"; tot.textContent = totalOf(p.id) + (lead > 0 && totalOf(p.id) === lead ? " 👑" : "");
  }
}

// ---------- Drawing ----------
function limb(x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}
function ballAt(x, y, r, spin = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(spin);
  ctx.fillStyle = "#ff7a2a"; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
  ctx.beginPath(); ctx.arc(-r * 1.3, 0, r * 0.9, -0.8, 0.8); ctx.stroke();
  ctx.beginPath(); ctx.arc(r * 1.3, 0, r * 0.9, Math.PI - 0.8, Math.PI + 0.8); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.35, 0, Math.PI * 2); ctx.fill();
}

// seeded random so the skyline doesn't flicker
const rand = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const SKYLINE = Array.from({ length: 22 }, (_, i) => ({ x: i * 44 - 10, w: 34 + rand(i) * 26, h: 70 + rand(i + 50) * 150 }));

function drawBackground(now) {
  const sky = ctx.createLinearGradient(0, 0, 0, FLOOR);
  sky.addColorStop(0, "#070a16"); sky.addColorStop(0.7, "#22183a"); sky.addColorStop(1, "#3a2340");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, FLOOR);
  ctx.fillStyle = "#f4f1e8"; ctx.beginPath(); ctx.arc(120, 70, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#22183a"; ctx.beginPath(); ctx.arc(130, 64, 20, 0, Math.PI * 2); ctx.fill();
  for (const [i, b] of SKYLINE.entries()) {
    ctx.fillStyle = "#120f1f"; ctx.fillRect(b.x, FLOOR - 60 - b.h, b.w, b.h + 60);
    for (let wy = FLOOR - 50 - b.h; wy < FLOOR - 70; wy += 14) for (let wx = b.x + 5; wx < b.x + b.w - 6; wx += 9) {
      if (rand(wx * 3 + wy + i) > 0.62) { ctx.fillStyle = rand(wx + wy) > 0.5 ? "rgba(255,210,63,.55)" : "rgba(255,240,200,.35)"; ctx.fillRect(wx, wy, 4, 6); }
    }
  }
  // chain-link fence
  ctx.strokeStyle = "rgba(180,190,210,.12)"; ctx.lineWidth = 1;
  for (let x = -200; x < W + 200; x += 16) {
    ctx.beginPath(); ctx.moveTo(x, 270); ctx.lineTo(x + 150, FLOOR); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 150, 270); ctx.lineTo(x, FLOOR); ctx.stroke();
  }
  ctx.fillStyle = "rgba(180,190,210,.25)"; ctx.fillRect(0, 268, W, 3);
  // spotlight on the hoop
  const spot = ctx.createRadialGradient(RIM.x - 40, FLOOR, 10, RIM.x - 40, FLOOR, 360);
  spot.addColorStop(0, "rgba(255,230,170,.16)"); spot.addColorStop(1, "rgba(255,230,170,0)");
  ctx.fillStyle = spot; ctx.fillRect(0, 0, W, H);
  // floor
  ctx.fillStyle = "#2b2b2e"; ctx.fillRect(0, FLOOR, W, H - FLOOR);
  ctx.fillStyle = "rgba(255,107,26,.25)";
  ctx.beginPath(); ctx.moveTo(FT_X, FLOOR); ctx.lineTo(790, FLOOR); ctx.lineTo(820, FLOOR + 34); ctx.lineTo(FT_X - 20, FLOOR + 34); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(FT_X, FLOOR + 1); ctx.lineTo(FT_X - 20, FLOOR + 34); ctx.stroke();
  ctx.font = "bold 10px Inter, sans-serif"; ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.textAlign = "right";
  ctx.fillText("FREE-THROW LINE ▸", FT_X - 8, FLOOR + 14);
}

function drawHoop(d) {
  // ---- stanchion: padded base, rounded pole, truss arm ----
  const pole = ctx.createLinearGradient(780, 0, 798, 0);
  pole.addColorStop(0, "#3a3f47"); pole.addColorStop(0.35, "#8a93a0"); pole.addColorStop(1, "#2c3036");
  ctx.fillStyle = pole; ctx.fillRect(780, 150, 18, FLOOR - 150);
  const pad = ctx.createLinearGradient(772, 0, 806, 0);
  pad.addColorStop(0, "#123e7a"); pad.addColorStop(0.4, "#2a7be0"); pad.addColorStop(1, "#0f3266");
  ctx.fillStyle = pad; ctx.beginPath(); ctx.roundRect(772, FLOOR - 78, 34, 80, 6); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(789, FLOOR + 3, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
  limb(736, 168, 789, 158, 7, "#4a4f58"); limb(736, 214, 789, 196, 6, "#4a4f58"); limb(740, 212, 786, 160, 3, "#5d6470");
  // ---- backboard: a glass slab angled toward you ----
  const face = [[706, 148], [730, 138], [730, 242], [706, 248]];
  ctx.fillStyle = "rgba(180,195,210,.75)"; ctx.fillRect(730, 138, 7, 104); // edge
  const glass = ctx.createLinearGradient(706, 140, 730, 248);
  glass.addColorStop(0, "rgba(235,245,255,.7)"); glass.addColorStop(0.5, "rgba(200,220,240,.45)"); glass.addColorStop(1, "rgba(235,245,255,.65)");
  ctx.fillStyle = glass; ctx.beginPath(); face.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(710, 232); ctx.lineTo(724, 152); ctx.stroke(); // glare
  ctx.strokeStyle = "#ff6b1a"; ctx.lineWidth = 2.5; // shooter's square, in perspective
  ctx.beginPath(); ctx.moveTo(711, 195); ctx.lineTo(725, 190); ctx.lineTo(725, 214); ctx.lineTo(711, 218); ctx.closePath(); ctx.stroke();
  // bracket to the rim
  ctx.fillStyle = "#5d6470"; ctx.beginPath(); ctx.moveTo(712, RIM.y - 6); ctx.lineTo(726, RIM.y - 8); ctx.lineTo(726, RIM.y + 6); ctx.lineTo(712, RIM.y + 3); ctx.closePath(); ctx.fill();
  // ---- rim (back half) ----
  const rx = RIM.r, ry = 5.5;
  ctx.strokeStyle = "#d4520f"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(RIM.x, RIM.y, rx, ry, 0, Math.PI, Math.PI * 2); ctx.stroke();
  // ---- net: diamond mesh that stretches on a slam ----
  const pull = d && (d.phase === "hang" || d.ball.state === "rim") ? 16 : d && d.shake > 0 ? d.shake * 12 : 0;
  const nl = 44 + pull, sway = d ? Math.sin(performance.now() / 70) * (d.shake * 4) : 0;
  const ringPt = (k, n, cx, y, rxx, ryy) => { const a = (Math.PI * 2 * k) / n; return { x: cx + Math.cos(a) * rxx, y: y + Math.sin(a) * ryy }; };
  const n = 12, rows = 4;
  for (let r = 0; r < rows; r++) {
    const t0 = r / rows, t1 = (r + 1) / rows;
    const y0 = RIM.y + nl * t0, y1 = RIM.y + nl * t1, w0 = rx - (rx - 9) * t0, w1 = rx - (rx - 9) * t1, s0 = sway * t0, s1 = sway * t1;
    for (let k = 0; k < n; k++) {
      const a = ringPt(k, n, RIM.x + s0, y0, w0, ry * (1 - t0 * 0.5)), b1 = ringPt(k + 0.5, n, RIM.x + s1, y1, w1, ry * (1 - t1 * 0.5)), b2 = ringPt(k - 0.5, n, RIM.x + s1, y1, w1, ry * (1 - t1 * 0.5));
      const front = Math.sin((Math.PI * 2 * k) / n) > 0;
      ctx.strokeStyle = front ? "rgba(255,255,255,.9)" : "rgba(220,225,235,.45)"; ctx.lineWidth = front ? 1.3 : 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b1.x, b1.y); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
    }
  }
  // ---- rim (front half) + shine ----
  ctx.strokeStyle = "#ff6b1a"; ctx.lineWidth = 4.2;
  ctx.beginPath(); ctx.ellipse(RIM.x, RIM.y, rx, ry, 0, 0, Math.PI); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.ellipse(RIM.x, RIM.y - 0.5, rx - 1.5, ry - 1.5, 0, Math.PI * 0.15, Math.PI * 0.5); ctx.stroke();
}

function drawTeammate(cx, look) {
  // crouched, head tucked
  const f = FLOOR;
  ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(cx, f + 2, 22, 5, 0, 0, Math.PI * 2); ctx.fill();
  limb(cx + 8, f - 26, cx - 4, f - 4, 7, look.skin);
  limb(cx - 4, f - 4, cx + 20, f - 3, 7, look.skin);
  ctx.fillStyle = look.shoes || "#f4f4f4"; ctx.beginPath(); ctx.ellipse(cx + 22, f - 3, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
  limb(cx + 10, f - 30, cx - 14, f - 44, 20, look.jersey);
  limb(cx + 12, f - 30, cx + 6, f - 24, 18, look.shorts);
  limb(cx - 14, f - 42, cx - 20, f - 4, 6, look.skin);
  ctx.fillStyle = look.skin; ctx.beginPath(); ctx.arc(cx - 26, f - 42, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = look.hair; ctx.beginPath(); ctx.arc(cx - 27, f - 44, 10.3, Math.PI * 0.6, Math.PI * 1.6); ctx.fill();
}

// side-view player, facing right, feet at (x, fy)
function drawDunkHair(look, hx, hy) {
  const st = look.hairStyle || "short";
  ctx.fillStyle = look.hair; ctx.strokeStyle = look.hair;
  if (st === "bald") return;
  if (st === "afro") { ctx.beginPath(); ctx.arc(hx - 2, hy - 3, 15, Math.PI, Math.PI * 2); ctx.fill(); return; }
  if (st === "mohawk") { ctx.beginPath(); ctx.moveTo(hx - 9, hy - 7); ctx.lineTo(hx - 2, hy - 22); ctx.lineTo(hx + 5, hy - 9); ctx.fill(); return; }
  if (st === "fade") { ctx.beginPath(); ctx.arc(hx - 1, hy - 1, 11.2, Math.PI * 1.1, Math.PI * 1.95); ctx.fill(); return; }
  ctx.beginPath(); ctx.arc(hx - 1, hy - 1, 11.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  if (st === "bun") { ctx.beginPath(); ctx.arc(hx - 6, hy - 13, 5, 0, Math.PI * 2); ctx.fill(); }
  if (st === "twists") for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(hx - 9 + k * 4, hy - 10 - (k % 2) * 2, 3.2, 0, Math.PI * 2); ctx.fill(); }
  if (st === "locs" || st === "braids") { ctx.lineWidth = st === "locs" ? 3 : 2; ctx.lineCap = "round"; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(hx - 9 + k * 2, hy - 4); ctx.lineTo(hx - 13 + k * 2.5, hy + 12); ctx.stroke(); } }
}

function drawDunker(d, look, label, now) {
  const fx = d.x, fy = FLOOR - d.y;
  const air = d.phase === "air", hang = d.phase === "hang";
  const cur = d.cur, p = cur ? cur.t / TRICKS[cur.id].dur : 0;
  const landed = d.phase === "fall" && d.y <= 0;

  // shadow
  const sh = Math.max(0.15, 1 - d.y / 260);
  ctx.fillStyle = `rgba(0,0,0,${0.4 * sh})`;
  ctx.beginPath(); ctx.ellipse(fx, FLOOR + 3, 22 * sh, 5 * sh, 0, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  if (d.crash && d.phase === "fall") { ctx.translate(fx, fy - 40); ctx.rotate(Math.min(1.4, d.endT * 4 + 0.6)); ctx.translate(-fx, -(fy - 40)); }
  if (cur && cur.id === "spin") { ctx.translate(fx, 0); ctx.scale(Math.cos(p * Math.PI * 2), 1); ctx.translate(-fx, 0); }

  const hipX = fx, hipY = fy - 62;
  const lean = d.phase === "run" ? Math.min(0.25, d.vx / 1300) : hang ? -0.1 : 0.05;
  const shX = hipX + lean * 42, shY = fy - 104;

  // legs
  function leg(a, b) { // a: thigh angle (forward +), b: knee bend
    const kx = hipX + Math.sin(a) * 31, ky = hipY + Math.cos(a) * 31;
    const ax = kx + Math.sin(a - b) * 31, ay = ky + Math.cos(a - b) * 31;
    limb(hipX, hipY, kx, ky, 8, look.skin); limb(kx, ky, ax, ay, 7, look.skin);
    ctx.fillStyle = look.shoes || "#f4f4f4";
    ctx.beginPath(); ctx.ellipse(ax + 4, ay + 1, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
  }
  let legs;
  if (d.phase === "run") { const ph = d.runPhase; legs = [[Math.sin(ph) * 0.8, Math.cos(ph) < 0 ? -Math.cos(ph) * 1.3 : 0.15], [Math.sin(ph + Math.PI) * 0.8, Math.cos(ph + Math.PI) < 0 ? -Math.cos(ph + Math.PI) * 1.3 : 0.15]]; }
  else if (air) legs = [[0.95, 1.7], [0.35, 1.1]];
  else if (hang) { const s = Math.sin(now / 160) * 0.12; legs = [[0.15 + s, 0.25], [-0.05 + s, 0.35]]; }
  else if (landed) legs = [[0.25, 0.5], [-0.15, 0.4]];
  else legs = [[0.5, 0.9], [0.1, 0.6]];

  // arms: angle 0 = straight down, π/2 = forward, π = straight up, 3π/2 = back
  const ARM = 56;
  let ballArm = 1.25, offArm = 0.5, ballPos = null;
  if (d.phase === "run") { ballArm = 1.2 + Math.sin(d.runPhase * 2) * 0.1; offArm = -Math.sin(d.runPhase) * 0.7; }
  if (air) { ballArm = 2.6; offArm = 2.2; }
  if (air && cur) {
    if (cur.id === "windmill") { ballArm = Math.PI + p * Math.PI * 2; offArm = 1.4; }
    else if (cur.id === "tomahawk") { ballArm = Math.PI + Math.sin(p * Math.PI) * 1.1; offArm = 2.0; }
    else if (cur.id === "legs") {
      ballArm = 0.55; offArm = -0.4;
      ballPos = { x: hipX + Math.cos(p * Math.PI) * 22, y: hipY + 12 + Math.sin(p * Math.PI) * 14 };
    }
  }
  if (hang) { ballArm = Math.PI - 0.12; offArm = Math.PI - 0.35; }
  if (d.phase === "fall") { ballArm = landed ? 0.6 : 2.4; offArm = landed ? 0.3 : 2.0; }
  const hand = (ang) => ({ x: shX + Math.sin(ang) * ARM, y: shY + Math.cos(ang) * ARM });

  // back side first
  const offH = hand(offArm);
  limb(shX, shY, offH.x, offH.y, 6, look.skin);
  leg(...legs[1]);
  // torso + shorts
  limb(hipX, hipY + 4, hipX, hipY - 10, 22, look.shorts);
  limb(hipX + lean * 4, hipY - 8, shX, shY + 4, 22, look.jersey);
  ctx.fillStyle = look.text; ctx.font = "bold 13px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(look.num, (hipX + shX) / 2, hipY - 22); ctx.textBaseline = "alphabetic";
  leg(...legs[0]);
  // head
  const hx = shX + 3, hy = fy - 120;
  ctx.fillStyle = look.skin; ctx.beginPath(); ctx.arc(hx, hy, 11, 0, Math.PI * 2); ctx.fill();
  drawDunkHair(look, hx, hy);
  if (look.headband) { ctx.fillStyle = look.headband; ctx.fillRect(hx - 11, hy - 5, 22, 4); }
  ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(hx + 6, hy + 1, 1.6, 0, Math.PI * 2); ctx.fill();
  // ball arm (front)
  const bh = hang ? { x: RIM.x - 6, y: RIM.y - 2 } : hand(ballArm);
  limb(shX, shY, bh.x, bh.y, 7, look.skin);
  if (d.ball.state === "hand") {
    const bp = ballPos || { x: bh.x + Math.sin(ballArm) * 8, y: bh.y + Math.cos(ballArm) * 8 };
    ballAt(bp.x, bp.y, 10, now / 150);
  }
  ctx.restore();

  // name tag
  if (label) {
    ctx.font = "bold 13px Inter, sans-serif"; ctx.fillStyle = "#fff"; ctx.textAlign = "center";
    ctx.fillText(label, fx, fy - 145 - (air ? 0 : 0));
  }
}

function drawCrowd(now) {
  for (let i = 0; i < 34; i++) {
    const x = i * 27 - 6 + (i % 2) * 8;
    const bob = Math.abs(Math.sin(now / (180 + (i % 5) * 30) + i)) * (2 + excitement * 16);
    const y = H - 16 - bob - (i % 3) * 5;
    ctx.fillStyle = ["#0f0f14", "#16161d", "#1c1b24"][i % 3];
    ctx.beginPath(); ctx.ellipse(x, y + 26, 19, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 4, 11, 0, Math.PI * 2); ctx.fill();
    if (excitement > 0.5 && i % 4 === 0) { limb(x - 10, y + 8, x - 16, y - 22 - bob * 0.3, 6, ctx.fillStyle); limb(x + 10, y + 8, x + 16, y - 22 - bob * 0.3, 6, ctx.fillStyle); }
  }
  // camera flashes
  if (excitement > 0.3) for (let k = 0; k < 3; k++) if (Math.random() < excitement * 0.25) {
    const x = Math.random() * W, y = H - 40 + Math.random() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 18); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(x - 18, y - 18, 36, 36);
  }
}

function drawHud(d) {
  if (!d) return;
  // speed meter
  if (d.phase === "run" || d.phase === "air") {
    ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(16, 16, 160, 34);
    ctx.fillStyle = "#aaa"; ctx.font = "bold 10px Inter, sans-serif"; ctx.textAlign = "left"; ctx.fillText("SPEED", 24, 30);
    ctx.fillStyle = "#333"; ctx.fillRect(24, 35, 144, 8);
    const v = d.vx / MAXV; ctx.fillStyle = v > 0.95 ? "#3ddc84" : "#ff6b1a"; ctx.fillRect(24, 35, 144 * v, 8);
  }
  // tricks
  const list = [...d.done.map((id) => TRICKS[id].name + " ✓"), ...(d.cur ? [TRICKS[d.cur.id].name + "…"] : []), ...d.queue.map((id) => TRICKS[id].name)];
  if (list.length) {
    ctx.font = "bold 13px Inter, sans-serif"; ctx.textAlign = "left";
    list.forEach((t, i) => { ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(16, 60 + i * 24, ctx.measureText(t).width + 16, 20); ctx.fillStyle = "#ffd23f"; ctx.fillText(t, 24, 75 + i * 24); });
  }
  // slam ring
  if (d.phase === "air" && d.tArr !== Infinity) {
    const left = d.tArr - d.tAir;
    if (left < 0.6 && left > -0.25) {
      const r = 18 + Math.max(0, left) * 95;
      const good = Math.abs(left) < 0.09;
      ctx.strokeStyle = good ? "#3ddc84" : "rgba(255,255,255,.9)"; ctx.lineWidth = good ? 5 : 3;
      ctx.beginPath(); ctx.arc(RIM.x, RIM.y - 8, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "rgba(61,220,132,.6)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(RIM.x, RIM.y - 8, 18, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // prompts (for the player)
  let prompt = d.msg;
  if (performer === you && !prompt) {
    if (d.phase === "run") prompt = d.vx < 5 ? "Hold → to run, Space to jump" : "Space to jump";
    else if (d.phase === "air") prompt = d.tArr === Infinity ? "" : "← 360 · ↓ windmill · ↑ legs · E tomahawk — Space when the ring closes";
  }
  if (d.result && !d.result.made) prompt = d.result.reason;
  else if (d.result && d.result.made && d.phase !== "done") prompt = "SLAM!";
  if (prompt) {
    ctx.font = d.result?.made ? "44px 'Bebas Neue', Impact, sans-serif" : "bold 15px Inter, sans-serif";
    ctx.textAlign = "center";
    const w = ctx.measureText(prompt).width + 28, y = d.result?.made ? 150 : 140; // below the banner
    ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(W / 2 - w / 2, y - (d.result?.made ? 40 : 20), w, d.result?.made ? 52 : 30);
    ctx.fillStyle = d.result ? (d.result.made ? "#ffd23f" : "#ff8a65") : "#fff";
    ctx.fillText(prompt, W / 2, y);
  }
}

function draw(now) {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  const shake = attempt ? attempt.shake : 0;
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 10, (Math.random() - 0.5) * shake * 10);
  drawBackground(now);
  const d = attempt;
  const look = performer ? performer.look : you.look;
  const P = d ? PROPS[d.prop] : null;
  if (P && P.people) {
    const mate = { ...look, skin: CCRender.SKIN[(CCRender.SKIN.indexOf(look.skin) + 2) % 6], hair: "#2b2b2b" };
    if (P.people === 1) drawTeammate((P.x0 + P.x1) / 2 + 8, mate);
    else { drawTeammate(P.x0 + 22, mate); drawTeammate(P.x1 - 16, { ...mate, skin: CCRender.SKIN[(CCRender.SKIN.indexOf(look.skin) + 4) % 6] }); }
  }
  drawHoop(d);
  if (d) {
    drawDunker(d, look, performer.name, now);
    if (d.ball.state !== "hand") ballAt(d.ball.x, d.ball.y, 10, now / 120);
    // rim goes in front of the ball/hands while hanging
    if (d.phase === "hang" || d.ball.state === "rim") { ctx.strokeStyle = "#ff6b1a"; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.ellipse(RIM.x, RIM.y, RIM.r, 5.5, 0, 0, Math.PI); ctx.stroke(); }
  } else if (performer) {
    // waiting at the start line
    drawDunker(newAttempt("none"), look, performer.name, now);
  }
  drawCrowd(now);
  drawHud(d);
}

// ---------- Main loop ----------
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (attempt && attempt.phase !== "done") {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      stepAttempt(attempt, performer === you ? playerControls() : cpuControls(plan, attempt));
      if (attempt.phase === "done") break;
    }
  } else acc = 0;
  if (attempt && attempt.phase === "done" && !attempt.scored) { attempt.scored = true; finishAttempt(); } // also catches skipped dunks
  excitement = Math.max(0, excitement - dt * 0.35);
  draw(now);
  requestAnimationFrame(frame);
}

showIntro();
requestAnimationFrame(frame);
