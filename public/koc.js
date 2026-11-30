// King of the Court — browser client
const $ = (id) => document.getElementById(id);
const canvas = $("court"), ctx = canvas.getContext("2d");

let ws, myId = null, CFG = null;
let state = null;          // latest state from server
let display = null;        // smoothed positions for drawing
let lobby = null;
let chargeStart = null;    // local time we started holding shoot
let joined = false;

// ---------- Loading screen ----------
const tips = [
  "Tip: release the shot when the meter hits the green — dead center is a guaranteed swish… almost.",
  "Tip: shots from outside the arc are worth 2.",
  "Tip: stand between the shooter and the hoop to contest their shot.",
  "Tip: grab a defensive rebound? Take it back past the arc before you shoot.",
  "Tip: winners stay on. Hold the court as long as you can.",
];
let tipIdx = 0;
const showTip = () => { $("loader-tip").textContent = tips[tipIdx++ % tips.length]; };
showTip();
const tipTimer = setInterval(showTip, 3500);
const setLoad = (pct, text) => { $("loader-fill").style.width = pct + "%"; if (text) $("loader-status").textContent = text; };

try { $("name-input").value = localStorage.getItem("cc-name") || ""; } catch {}

function connect() {
  if (location.protocol === "file:") {
    setLoad(100, "Server not running");
    $("loader-tip").textContent = "Multiplayer needs the game server. Run `npm start` in the project folder, then open http://localhost:3000/koc.html";
    clearInterval(tipTimer);
    return;
  }
  setLoad(25, "Connecting to the court…");
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`);
  ws.onopen = () => setLoad(60, "Connected. Lacing up…");
  ws.onmessage = (e) => handle(JSON.parse(e.data));
  ws.onclose = () => {
    setLoad(100, "Lost connection — reconnecting…");
    $("loading").classList.remove("hide");
    setTimeout(connect, 2000);
  };
}

$("name-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("name-input").value.trim();
  try { localStorage.setItem("cc-name", name); } catch {}
  ws.send(JSON.stringify({ t: "join", name }));
  joined = true;
  $("name-input").blur(); // hand the keyboard to the game
  setLoad(100, "Finding players…");
  $("name-form").hidden = true;
  setTimeout(() => $("loading").classList.add("hide"), 700);
});

// ---------- Messages ----------
function handle(m) {
  if (m.t === "welcome") {
    myId = m.id; CFG = m.cfg;
    $("win-score").textContent = CFG.WIN_SCORE;
    setLoad(85, "Pick your name");
    if (joined) { ws.send(JSON.stringify({ t: "join", name: $("name-input").value })); $("loading").classList.add("hide"); }
    else { $("name-form").hidden = false; $("name-input").focus(); }
  } else if (m.t === "state") {
    state = m;
    if (!display || display.ids.join() !== m.ids.join()) display = { ids: m.ids, pos: m.pos.map((p) => ({ ...p })), ball: { ...m.ball } };
  } else if (m.t === "lobby") {
    lobby = m; renderLobby();
    if (!m.gameOn) { state = null; display = null; }
  } else if (m.t === "event") {
    const div = document.createElement("div");
    div.textContent = m.text; div.className = m.kind;
    $("feed").appendChild(div);
    setTimeout(() => div.remove(), 4000);
    while ($("feed").children.length > 4) $("feed").firstChild.remove();
  }
}

function renderLobby() {
  $("online").textContent = `● ${lobby.online} online`;
  $("king").textContent = lobby.king ? `${lobby.king.name} — ${lobby.king.streak} win${lobby.king.streak === 1 ? "" : "s"} in a row` : "No king yet";
  const q = $("queue"); q.innerHTML = "";
  lobby.queue.forEach((n, i) => {
    const li = document.createElement("li"); li.textContent = n;
    if (i + 1 === lobby.yourSpot) li.className = "me";
    q.appendChild(li);
  });
  const h = $("hof"); h.innerHTML = "";
  lobby.hallOfFame.forEach((e) => { const li = document.createElement("li"); li.textContent = `${e.name} — ${e.streak}`; h.appendChild(li); });
  $("you-status").textContent = !joined ? ""
    : lobby.onCourt ? "You're on the court!"
    : lobby.youAreKing ? "You're the king — waiting for a challenger"
    : lobby.yourSpot === 1 ? "You're up next!"
    : lobby.yourSpot ? `You're #${lobby.yourSpot} in line` : "";
}

const myIdx = () => (state ? state.ids.indexOf(myId) : -1);

// ---------- Input ----------
const keys = { up: false, down: false, left: false, right: false };
const KEYMAP = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
const sendInput = () => ws?.readyState === 1 && ws.send(JSON.stringify({ t: "input", ...keys }));

function shootDown() {
  if (chargeStart !== null || myIdx() === -1) return;
  chargeStart = performance.now();
  ws.send(JSON.stringify({ t: "shoot_start" }));
}
function shootUp() {
  if (chargeStart === null) return;
  ws.send(JSON.stringify({ t: "shoot_release", hold: performance.now() - chargeStart }));
  chargeStart = null;
}
const steal = () => ws?.readyState === 1 && ws.send(JSON.stringify({ t: "steal" }));

document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if (KEYMAP[e.code]) { e.preventDefault(); if (!keys[KEYMAP[e.code]]) { keys[KEYMAP[e.code]] = true; sendInput(); } }
  else if (e.code === "Space") { e.preventDefault(); if (!e.repeat) shootDown(); }
  else if (e.code === "KeyE") steal();
});
document.addEventListener("keyup", (e) => {
  if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = false; sendInput(); }
  else if (e.code === "Space") shootUp();
});
window.addEventListener("blur", () => { for (const k in keys) keys[k] = false; sendInput(); shootUp(); });

// touch controls
document.querySelectorAll(".dpad button").forEach((b) => {
  const set = (v) => (e) => { e.preventDefault(); keys[b.dataset.dir] = v; b.classList.toggle("on", v); sendInput(); };
  b.addEventListener("pointerdown", set(true));
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, set(false)));
});
$("t-shoot").addEventListener("pointerdown", (e) => { e.preventDefault(); shootDown(); });
["pointerup", "pointerleave", "pointercancel"].forEach((ev) => $("t-shoot").addEventListener(ev, shootUp));
$("t-steal").addEventListener("pointerdown", (e) => { e.preventDefault(); steal(); });

// ---------- Drawing ----------

function drawCourt() {
  const { W, H, HOOP, ARC } = CFG;
  // asphalt speckle (deterministic)
  ctx.fillStyle = "rgba(255,255,255,.035)";
  for (let i = 0; i < 400; i++) ctx.fillRect((i * 97) % W, (i * 57 + i * i) % H, 2, 2);

  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, W - 12, H - 12);
  // paint
  ctx.fillStyle = "rgba(255,107,26,.18)";
  ctx.fillRect(190, 6, 120, 184); ctx.strokeRect(190, 6, 120, 184);
  // free-throw circle
  ctx.beginPath(); ctx.arc(250, 190, 60, 0, Math.PI); ctx.stroke();
  // 2-point arc
  ctx.save(); ctx.beginPath(); ctx.rect(6, 6, W - 12, H - 12); ctx.clip();
  ctx.beginPath(); ctx.arc(HOOP.x, HOOP.y, ARC, 0, Math.PI); ctx.stroke();
  ctx.restore();
  // center line arc at bottom
  ctx.beginPath(); ctx.arc(250, H - 6, 60, Math.PI, 0); ctx.stroke();
  // backboard + rim
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(215, 30); ctx.lineTo(285, 30); ctx.stroke();
  ctx.strokeStyle = "#ff6b1a"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(HOOP.x, HOOP.y, 11, 0, Math.PI * 2); ctx.stroke();
}

// ---------- Players & ball ----------
const FIG = 1.3; // player size
const TOP = 72; // extra room above the baseline so heads near the hoop aren't cut off
const TEAM = [
  { jersey: "#ff6b1a", shorts: "#c4510f", text: "#111" },
  { jersey: "#4fc3f7", shorts: "#2a8fc4", text: "#0b2533" },
];
const SKIN = ["#8d5524", "#c68642", "#e0ac69", "#f1c27d", "#5c3a1e", "#ffdbac"];
const HAIR = ["#1a1a1a", "#3b2314", "#6b4423", "#d4a017", "#2b2b2b"];
const look = (id) => ({ skin: SKIN[(id * 5 + 1) % SKIN.length], hair: HAIR[(id * 3) % HAIR.length], num: (id * 7) % 40 + 1 });
const anim = {}; // per player id: facing, walk cycle, how much they're moving

function updateAnim(id, p) {
  let a = anim[id];
  if (!a) a = anim[id] = { face: p.x < 250 ? 1 : -1, walk: 0, moving: 0, lx: p.x, ly: p.y };
  const dx = p.x - a.lx, dy = p.y - a.ly, sp = Math.hypot(dx, dy);
  if (Math.abs(dx) > 0.3) a.face = Math.sign(dx);
  a.walk += sp * 0.28;
  a.moving += ((sp > 0.4 ? 1 : 0) - a.moving) * 0.2;
  a.lx = p.x; a.ly = p.y;
  return a;
}

function limb(x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function ballAt(x, y, r, spin = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(spin);
  ctx.fillStyle = "#ff7a2a";
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
  ctx.beginPath(); ctx.arc(-r * 1.3, 0, r * 0.9, -0.8, 0.8); ctx.stroke();
  ctx.beginPath(); ctx.arc(r * 1.3, 0, r * 0.9, Math.PI - 0.8, Math.PI + 0.8); ctx.stroke();
  ctx.restore();
  // highlight
  ctx.fillStyle = "rgba(255,255,255,.3)";
  ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.35, 0, Math.PI * 2); ctx.fill();
}

function groundShadow(x, y, rx, ry, alpha = 0.4) {
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

// pose: "idle" | "dribble" | "shoot" | "defend"
function drawPlayer(p, i, s, a, pose, jump, now) {
  ctx.save(); ctx.translate(p.x, p.y + 8); ctx.scale(FIG, FIG); ctx.translate(-p.x, -(p.y + 8));
  const t = TEAM[i], lk = look(s.ids[i]);
  const x = p.x, g = p.y + 8;          // g = where the feet touch the ground
  const c = pose === "defend" ? 3 : 0; // crouch
  const y = g - jump + c;              // body baseline
  const f = a.face;
  const sw = Math.sin(a.walk) * 5 * a.moving;

  // ground: "you" ring + shadow
  if (s.ids[i] === myId) {
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, g, 16, 6, 0, 0, Math.PI * 2); ctx.stroke();
  }
  groundShadow(x, g, 12 - jump * 0.3, 4.5 - jump * 0.1);

  // legs + sneakers
  const spread = pose === "defend" ? 4 : 0;
  const footL = { x: x - 4 - spread + sw, y: g - jump - 1 }, footR = { x: x + 4 + spread - sw, y: g - jump - 1 };
  limb(x - 4, y - 17, footL.x, footL.y - 2, 5, lk.skin);
  limb(x + 4, y - 17, footR.x, footR.y - 2, 5, lk.skin);
  ctx.fillStyle = "#f4f4f4";
  for (const ft of [footL, footR]) { ctx.beginPath(); ctx.ellipse(ft.x + f * 1.5, ft.y, 4.2, 2.4, 0, 0, Math.PI * 2); ctx.fill(); }

  // shorts + jersey
  ctx.fillStyle = t.shorts;
  ctx.beginPath(); ctx.roundRect(x - 9.5, y - 22, 19, 10, 2); ctx.fill();
  ctx.fillStyle = t.jersey;
  ctx.beginPath(); ctx.roundRect(x - 9, y - 39, 18, 19, 4); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(x - 9, y - 23, 18, 2); // waistband
  ctx.fillStyle = t.text; ctx.font = "bold 9px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(lk.num, x, y - 29);
  ctx.textBaseline = "alphabetic";

  // arms
  const sh = y - 35; // shoulder height
  let hands;
  if (pose === "shoot") hands = [{ x: x + f * 1 - 4, y: y - 57 }, { x: x + f * 1 + 4, y: y - 57 }];
  else if (pose === "defend") hands = [{ x: x - 17, y: y - 44 }, { x: x + 17, y: y - 44 }];
  else if (pose === "dribble") {
    const off = { x: x - f * 11 - sw * 0.5, y: y - 21 };
    const drib = { x: x + f * 15, y: y - 20 + a.handDip };
    hands = f > 0 ? [off, drib] : [drib, off];
  } else hands = [{ x: x - 11 - sw * 0.6, y: y - 20 }, { x: x + 11 + sw * 0.6, y: y - 20 }];
  limb(x - 8, sh, hands[0].x, hands[0].y, 4, lk.skin);
  limb(x + 8, sh, hands[1].x, hands[1].y, 4, lk.skin);
  // sleeves over the shoulders
  ctx.fillStyle = t.jersey;
  ctx.beginPath(); ctx.arc(x - 8, sh + 1, 3.5, 0, Math.PI * 2); ctx.arc(x + 8, sh + 1, 3.5, 0, Math.PI * 2); ctx.fill();

  // head + hair
  const hy = y - 46;
  ctx.fillStyle = lk.skin;
  ctx.beginPath(); ctx.arc(x, hy, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = lk.hair;
  ctx.beginPath(); ctx.arc(x, hy - 0.5, 7.3, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = "#111"; // eye on the side they face
  ctx.beginPath(); ctx.arc(x + f * 3.2, hy + 0.5, 1.1, 0, Math.PI * 2); ctx.fill();
  if (s.kingIdx === i) { ctx.font = "13px sans-serif"; ctx.fillText("👑", x, hy - 9); }

  // name tag
  ctx.font = "bold 12px Inter, sans-serif"; ctx.fillStyle = "#fff";
  const lift = (s.kingIdx === i ? 12 : 0) + (pose === "shoot" ? 18 : 0); // keep the name clear of the crown and a raised ball
  ctx.fillText(s.names[i] + (s.ids[i] === myId ? " (you)" : ""), x, hy - 12 - lift);
  ctx.restore();
}

function drawHeldBall(p, a, pose, jump, now) {
  ctx.save(); ctx.translate(p.x, p.y + 8); ctx.scale(FIG, FIG); ctx.translate(-p.x, -(p.y + 8));
  const g = p.y + 8, c = pose === "defend" ? 3 : 0, y = g - jump + c, f = a.face;
  if (pose === "shoot") { ballAt(p.x + f * 1, y - 63, 6.5); ctx.restore(); return; }
  // dribble: ball goes hand -> floor -> hand, faster when on the move
  const period = a.moving > 0.5 ? 330 : 480;
  const h = Math.abs(Math.cos(((now % period) / period) * Math.PI)); // 1 at hand, 0 at floor
  const bx = p.x + f * 15, handY = y - 14, floorY = g - 5;
  const by = floorY - h * (floorY - handY);
  a.handDip = (1 - h) * 3;
  groundShadow(bx, g, 4 + h * 2, 1.8, 0.35 - h * 0.15);
  ballAt(bx, by, 6, now / 120 * f);
  ctx.restore();
}

function drawLooseOrFlying(b, now) {
  if (b.state === "flight") {
    const t = Math.min(b.t, 1);
    const z = (1 - t) * 55 + Math.sin(Math.PI * t) * 70; // leaves the hands up high, arcs, drops into the rim
    groundShadow(b.x, b.y + 4, 6, 2.5, 0.3);
    ballAt(b.x, b.y - z, 6.5 + Math.sin(Math.PI * t) * 3, now / 90);
  } else { // loose: rolling on the ground
    groundShadow(b.x, b.y + 4, 7, 2.5);
    ballAt(b.x, b.y - 2, 6, (b.x + b.y) / 6);
  }
}

function drawMeter(p) {
  // vertical meter, bottom to top: red | orange | green | orange | red
  const v = Math.min((performance.now() - chargeStart) / CFG.METER_MS, 1);
  const H = 76, Wd = 12, x = p.x + 26, top = p.y - 86;
  const yAt = (f) => top + H * (1 - f); // meter fraction -> screen y
  const [g0, g1] = CFG.GREEN, o = CFG.ORANGE;
  ctx.fillStyle = "#111";
  ctx.beginPath(); ctx.roundRect(x - 3, top - 3, Wd + 6, H + 6, 4); ctx.fill();
  const band = (from, to, color) => { ctx.fillStyle = color; ctx.fillRect(x, yAt(to), Wd, yAt(from) - yAt(to)); };
  band(0, g0 - o, "#e53935");        // red (way early)
  band(g0 - o, g0, "#ff9800");       // orange (early)
  band(g0, g1, "#3ddc84");           // green
  band(g1, g1 + o, "#ff9800");       // orange (late)
  band(g1 + o, 1, "#e53935");        // red (way late)
  // perfect line
  ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(x, yAt(CFG.PERFECT) - 0.5, Wd, 1);
  // needle
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#111"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.rect(x - 4, yAt(v) - 2, Wd + 8, 4); ctx.fill(); ctx.stroke();
}

function centerMsg() {
  const el = $("center-msg");
  if (!state) {
    const msg = lobby?.youAreKing ? "Waiting for a challenger…" : "Waiting for players…";
    el.innerHTML = joined ? `${msg}<small>Share this page with a friend — you need 2 to play.</small>` : "";
    return;
  }
  const s = state;
  if (s.phase === "countdown") {
    const n = Math.ceil(s.phaseLeft / 1000);
    el.innerHTML = myIdx() !== -1 ? (n > 0 ? n : "Ball up!") : `${escapeHtml(s.names[0])} vs ${escapeHtml(s.names[1])}<small>Watching — you're in line</small>`;
  } else if (s.phase === "over") {
    const mine = s.ids[s.winner] === myId;
    el.innerHTML = `${mine ? "You hold the crown! 👑" : `${escapeHtml(s.names[s.winner])} wins`}<small>${myIdx() !== -1 && !mine ? "Back of the line — run it back!" : "Next challenger coming up…"}</small>`;
  } else {
    const i = myIdx();
    el.innerHTML = i !== -1 && s.mustClear && s.ball.state === "held" && s.ball.owner === i ? '<span style="font-size:.5em;opacity:.8">↩ Take it back past the arc</span>' : "";
  }
}
const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function frame() {
  if (CFG) {
    const now = performance.now();
    ctx.setTransform(2, 0, 0, 2, 0, 0); // canvas is drawn at 2x for sharpness
    ctx.fillStyle = "#2b2b2b"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(0, TOP);
    drawCourt();
    if (state && display) {
      for (let i = 0; i < 2; i++) {
        display.pos[i].x += (state.pos[i].x - display.pos[i].x) * 0.5;
        display.pos[i].y += (state.pos[i].y - display.pos[i].y) * 0.5;
      }
      const b = state.ball;
      display.ball.x += (b.x - display.ball.x) * 0.6;
      display.ball.y += (b.y - display.ball.y) * 0.6;
      if (b.state !== display.ball.state) { display.ball.x = b.x; display.ball.y = b.y; }
      display.ball.state = b.state; display.ball.t = b.t;

      const mi = myIdx();
      const poses = [0, 1].map((i) => {
        const a = updateAnim(state.ids[i], display.pos[i]);
        a.handDip ??= 0;
        const charging = state.charging[i] || (i === mi && chargeStart !== null);
        let pose = "idle", jump = 0;
        if (b.state === "held" && b.owner === i) pose = charging ? "shoot" : "dribble";
        else if (b.state === "flight" && b.shooter === i && b.t < 0.4) {
          pose = "shoot"; jump = Math.sin(Math.min(b.t / 0.35, 1) * Math.PI) * 12; // jump shot
        } else if (b.state === "held" && b.owner === 1 - i &&
                   Math.hypot(display.pos[i].x - display.pos[1 - i].x, display.pos[i].y - display.pos[1 - i].y) < 70) pose = "defend";
        return { i, a, pose, jump };
      });
      // whoever is lower on screen is closer to the camera, so draw them last
      poses.sort((p, q) => display.pos[p.i].y - display.pos[q.i].y);
      for (const { i, a, pose, jump } of poses) {
        drawPlayer(display.pos[i], i, state, a, pose, jump, now);
        if (b.state === "held" && b.owner === i) drawHeldBall(display.pos[i], a, pose, jump, now);
      }
      if (b.state !== "held") drawLooseOrFlying(display.ball, now);
      if (chargeStart !== null && mi !== -1) drawMeter(display.pos[mi]);
      $("name0").textContent = state.names[0]; $("name1").textContent = state.names[1];
      $("score0").textContent = state.score[0]; $("score1").textContent = state.score[1];
    }
    centerMsg();
  }
  requestAnimationFrame(frame);
}

connect();
frame();
