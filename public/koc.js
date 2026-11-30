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
const COLORS = ["#ff6b1a", "#4fc3f7"];

function drawCourt() {
  const { W, H, HOOP, ARC } = CFG;
  ctx.fillStyle = "#2b2b2b"; ctx.fillRect(0, 0, W, H);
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

function drawPlayer(p, i, s) {
  const { PR } = CFG;
  ctx.fillStyle = "rgba(0,0,0,.4)";
  ctx.beginPath(); ctx.ellipse(p.x, p.y + PR - 2, PR, PR / 2.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = COLORS[i];
  ctx.beginPath(); ctx.arc(p.x, p.y, PR, 0, Math.PI * 2); ctx.fill();
  if (s.ids[i] === myId) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke(); }
  ctx.font = "bold 13px Inter, sans-serif"; ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  const label = (s.kingIdx === i ? "👑 " : "") + s.names[i] + (s.ids[i] === myId ? " (you)" : "");
  ctx.fillText(label, p.x, p.y - PR - 8);
}

function drawBall(b) {
  let z = 0;
  if (b.state === "flight") z = Math.sin(Math.PI * Math.min(b.t, 1)) * 60;
  ctx.fillStyle = "rgba(0,0,0,.45)";
  ctx.beginPath(); ctx.ellipse(b.x, b.y + 4, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
  const r = 7 + z / 15;
  ctx.fillStyle = "#ff7a2a"; ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(b.x, b.y - z, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.x - r, b.y - z); ctx.lineTo(b.x + r, b.y - z); ctx.stroke();
}

function drawMeter(p) {
  const v = Math.min((performance.now() - chargeStart) / CFG.METER_MS, 1.2);
  const w = 60, h = 10, x = p.x + 24, y = p.y - 30;
  ctx.fillStyle = "#111"; ctx.fillRect(x - 2, y - 2, h + 4, w + 4);
  ctx.fillStyle = "#3ddc84";
  const g0 = CFG.GREEN[0] / 1.2, g1 = CFG.GREEN[1] / 1.2;
  ctx.fillRect(x, y + w * (1 - g1), h, w * (g1 - g0));
  ctx.fillStyle = v > CFG.GREEN[1] ? "#ff5a5a" : "#fff";
  ctx.fillRect(x, y + w * (1 - v / 1.2) - 2, h, 4);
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
    drawCourt();
    if (state && display) {
      for (let i = 0; i < 2; i++) {
        display.pos[i].x += (state.pos[i].x - display.pos[i].x) * 0.5;
        display.pos[i].y += (state.pos[i].y - display.pos[i].y) * 0.5;
      }
      const b = state.ball;
      display.ball.x += (b.x - display.ball.x) * 0.6;
      display.ball.y += (b.y - display.ball.y) * 0.6;
      display.ball.state = b.state; display.ball.t = b.t;
      for (let i = 0; i < 2; i++) drawPlayer(display.pos[i], i, state);
      drawBall(display.ball);
      const mi = myIdx();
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
