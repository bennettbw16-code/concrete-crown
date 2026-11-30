// Concrete Crown — King of the Court game server
// Serves the website from /public and runs live 1v1 "winner stays on" matches over WebSockets.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, "public");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon",
};

// ---------- Static file server ----------
const server = http.createServer((req, res) => {
  let urlPath;
  try { urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname); }
  catch { res.writeHead(400); return res.end(); }
  if (urlPath === "/") urlPath = "/index.html";
  const file = path.normalize(path.join(PUBLIC, urlPath));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

// ---------- Game constants (sent to clients too) ----------
const CFG = {
  W: 500, H: 470,              // half court, top-down
  HOOP: { x: 250, y: 55 },
  ARC: 200,                    // shots beyond this distance are worth 2
  PR: 14,                      // player radius
  WIN_SCORE: 7,
  METER_MS: 1300,              // time for the needle to go from bottom to top of the meter
  // meter zones, bottom to top: red | orange | GREEN | orange | red  (fractions of the meter)
  GREEN: [0.43, 0.57],         // green release window, centered
  ORANGE: 0.12,                // orange band on each side of the green
  PERFECT: 0.5,                // dead center = perfect release
};
const TICK_MS = 1000 / 30;
const SPEED = 5, HANDLER_SPEED = 4.4;
const CHECK = { x: 250, y: 345 }, DEF_START = { x: 250, y: 265 };

// ---------- Players / lobby ----------
const clients = new Map(); // id -> { ws, name, streak, best, joined }
let nextId = 1;
let queue = [];            // ids waiting in line
let king = null;           // id of current king
let game = null;
const hallOfFame = [];     // [{name, streak}] best crown streaks this session

const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const broadcast = (msg) => { const s = JSON.stringify(msg); for (const c of clients.values()) if (c.ws.readyState === 1) c.ws.send(s); };
const nameOf = (id) => clients.get(id)?.name ?? "???";
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function sendLobby() {
  for (const [id, c] of clients) {
    send(c.ws, {
      t: "lobby",
      online: [...clients.values()].filter((x) => x.joined).length,
      king: king ? { name: nameOf(king), streak: clients.get(king)?.streak ?? 0 } : null,
      queue: queue.map(nameOf),
      yourSpot: queue.indexOf(id) + 1, // 0 = not in line
      onCourt: !!game && game.ids.includes(id),
      youAreKing: king === id,
      gameOn: !!game,
      hallOfFame: hallOfFame.slice(0, 5),
    });
  }
}

function event(text, kind = "info") { broadcast({ t: "event", text, kind }); }

// ---------- Game logic ----------
function newGame(aId, bId) {
  game = {
    ids: [aId, bId],
    pos: [{ ...CHECK }, { ...DEF_START }],
    inp: [{}, {}],
    score: [0, 0],
    ball: { state: "held", owner: 1, x: 0, y: 0, vx: 0, vy: 0 },
    lastOwner: 1,
    mustClear: false,
    charging: [null, null],
    stealCd: [0, 0],
    phase: "countdown",
    phaseUntil: Date.now() + 3000,
    winner: null,
  };
  resetPossession(1, 3000, "countdown"); // challenger gets the ball first
  event(`${nameOf(aId)} vs ${nameOf(bId)} — first to ${CFG.WIN_SCORE}!`, "big");
  sendLobby();
}

function resetPossession(offense, freezeMs = 900, phase = "check") {
  const g = game, def = 1 - offense;
  g.pos[offense] = { ...CHECK };
  g.pos[def] = { ...DEF_START };
  g.ball = { state: "held", owner: offense, x: CHECK.x, y: CHECK.y, vx: 0, vy: 0 };
  g.lastOwner = offense;
  g.mustClear = false;
  g.charging = [null, null];
  g.phase = phase;
  g.phaseUntil = Date.now() + freezeMs;
}

function endGame(winnerIdx, reason) {
  const g = game;
  g.phase = "over";
  g.winner = winnerIdx;
  const wId = g.ids[winnerIdx], lId = g.ids[1 - winnerIdx];
  const w = clients.get(wId), l = clients.get(lId);
  if (w) {
    w.streak++;
    w.best = Math.max(w.best, w.streak);
    const entry = hallOfFame.find((h) => h.name === w.name);
    if (entry) entry.streak = Math.max(entry.streak, w.streak);
    else hallOfFame.push({ name: w.name, streak: w.streak });
    hallOfFame.sort((a, b) => b.streak - a.streak);
  }
  if (l) l.streak = 0;
  king = w ? wId : null;
  event(`👑 ${nameOf(wId)} ${reason || "wins"}! ${w ? `${w.streak} in a row.` : ""}`, "big");
  sendLobby();
  broadcastState();

  setTimeout(() => {
    if (clients.has(lId) && !queue.includes(lId)) queue.push(lId); // loser to the back of the line
    game = null;
    tryStartGame();
    sendLobby();
  }, 4000);
}

function tryStartGame() {
  if (game) return;
  if (king && !clients.has(king)) king = null;
  if (king && queue.length >= 1) newGame(king, queue.shift());
  else if (!king && queue.length >= 2) {
    const a = queue.shift(); newGame(a, queue.shift());
  }
}

function release(i, holdMs) {
  const g = game;
  const start = g.charging[i];
  if (start === null || g.ball.state !== "held" || g.ball.owner !== i) return;
  g.charging[i] = null;
  if (g.mustClear) { send(clients.get(g.ids[i])?.ws, { t: "event", text: "Take it back past the arc first!", kind: "warn" }); return; }

  // trust the client's hold time (it matches what the player saw) but never more than the server measured + lag allowance
  const serverHold = Date.now() - start;
  const hold = Math.max(0, Math.min(Number(holdMs) || 0, serverHold + 150, CFG.METER_MS));
  const v = hold / CFG.METER_MS;
  const me = g.pos[i], opp = g.pos[1 - i];
  const d = dist(me, CFG.HOOP);
  const pts = d > CFG.ARC ? 2 : 1;
  const defDist = dist(me, opp);
  const contested = defDist < 45 && dist(opp, CFG.HOOP) < d;

  let chance, label;
  if (d < 45) { chance = 0.85; label = "Layup"; }
  else if (Math.abs(v - CFG.PERFECT) < 0.015) { chance = 0.93; label = "PERFECT release"; }
  else if (v >= CFG.GREEN[0] && v <= CFG.GREEN[1]) { chance = 0.72; label = "Good release"; }
  else if (v >= CFG.GREEN[0] - CFG.ORANGE && v <= CFG.GREEN[1] + CFG.ORANGE) { chance = 0.3; label = v < CFG.GREEN[0] ? "Early" : "Late"; }
  else { chance = 0.08; label = v < CFG.GREEN[0] ? "Way early" : "Way late"; }
  if (d > CFG.ARC) chance *= 0.85;
  if (d > CFG.ARC + 60) chance *= 0.6;
  if (contested) chance *= 0.55;

  // blocked!
  if (contested && defDist < 28 && Math.random() < 0.25) {
    looseBall(me.x, me.y, (me.x - opp.x) * 0.3, (me.y - opp.y) * 0.3);
    g.lastOwner = i;
    event(`🚫 BLOCKED by ${nameOf(g.ids[1 - i])}!`, "hype");
    return;
  }

  const make = Math.random() < chance;
  g.ball = {
    state: "flight", shooter: i, make, pts,
    fx: me.x, fy: me.y, x: me.x, y: me.y, t: 0, dur: 450 + d * 1.6,
  };
  g.lastOwner = i;
  send(clients.get(g.ids[i])?.ws, { t: "event", text: `${label}${contested ? " (contested)" : ""}`, kind: "info" });
}

function looseBall(x, y, vx, vy) {
  game.ball = { state: "loose", x, y, vx, vy, owner: null };
}

function step() {
  const g = game;
  if (!g) return;
  const now = Date.now();
  if (g.phase === "countdown" || g.phase === "check") {
    if (now >= g.phaseUntil) g.phase = "live"; else return;
  }
  if (g.phase !== "live") return;

  // movement
  for (const i of [0, 1]) {
    const inp = g.inp[i], p = g.pos[i];
    if (g.charging[i] !== null) continue; // planted while shooting
    let dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    let dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    if (dx || dy) {
      const len = Math.hypot(dx, dy);
      const sp = g.ball.state === "held" && g.ball.owner === i ? HANDLER_SPEED : SPEED;
      p.x += (dx / len) * sp; p.y += (dy / len) * sp;
    }
    p.x = Math.max(CFG.PR, Math.min(CFG.W - CFG.PR, p.x));
    p.y = Math.max(CFG.PR + 10, Math.min(CFG.H - CFG.PR, p.y));
  }
  // bodies can't overlap
  const [a, b] = g.pos, d = dist(a, b), min = CFG.PR * 2;
  if (d < min && d > 0) {
    const push = (min - d) / 2, nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
  }

  const ball = g.ball;
  if (ball.state === "held") {
    const p = g.pos[ball.owner];
    ball.x = p.x + 10; ball.y = p.y + 6;
    if (g.mustClear && dist(p, CFG.HOOP) > CFG.ARC) {
      g.mustClear = false;
      send(clients.get(g.ids[ball.owner])?.ws, { t: "event", text: "Cleared ✔", kind: "info" });
    }
    const c = g.charging[ball.owner];
    if (c !== null && now - c > CFG.METER_MS) release(ball.owner, CFG.METER_MS); // needle hit the top
  } else if (ball.state === "flight") {
    ball.t += TICK_MS / ball.dur;
    const t = Math.min(ball.t, 1);
    ball.x = ball.fx + (CFG.HOOP.x - ball.fx) * t;
    ball.y = ball.fy + (CFG.HOOP.y - ball.fy) * t;
    if (ball.t >= 1) {
      const s = ball.shooter;
      if (ball.make) {
        g.score[s] += ball.pts;
        event(`${nameOf(g.ids[s])} scores ${ball.pts}! ${g.score[0]}–${g.score[1]}`, ball.pts === 2 ? "hype" : "info");
        if (g.score[s] >= CFG.WIN_SCORE) return endGame(s);
        resetPossession(1 - s); // loser's ball: other player checks it up
      } else {
        const ang = (Math.PI / 6) + Math.random() * (Math.PI * 2 / 3); // bounce out toward the court
        const sp = 5 + Math.random() * 4;
        looseBall(CFG.HOOP.x, CFG.HOOP.y + 12, Math.cos(ang) * sp, Math.sin(ang) * sp);
        event("Off the rim!", "info");
      }
    }
  } else if (ball.state === "loose") {
    ball.x += ball.vx; ball.y += ball.vy;
    ball.vx *= 0.93; ball.vy *= 0.93;
    if (ball.x < 8 || ball.x > CFG.W - 8) { ball.vx *= -1; ball.x = Math.max(8, Math.min(CFG.W - 8, ball.x)); }
    if (ball.y < 20 || ball.y > CFG.H - 8) { ball.vy *= -1; ball.y = Math.max(20, Math.min(CFG.H - 8, ball.y)); }
    // closest player within reach grabs it
    const reach = [0, 1].map((i) => dist(g.pos[i], ball)).map((dd, i) => ({ i, dd })).filter((o) => o.dd < CFG.PR + 10).sort((x, y) => x.dd - y.dd);
    if (reach.length) {
      const i = reach[0].i;
      g.mustClear = i !== g.lastOwner; // defensive rebound → take it back
      g.ball = { state: "held", owner: i, x: ball.x, y: ball.y };
      g.lastOwner = i;
      if (g.mustClear) send(clients.get(g.ids[i])?.ws, { t: "event", text: "Rebound! Take it back past the arc.", kind: "warn" });
    }
  }
}

function tryStealOrBlock(i) {
  const g = game, now = Date.now();
  if (!g || g.phase !== "live" || g.stealCd[i] > now) return;
  const ball = g.ball;
  if (ball.state !== "held" || ball.owner === i) return;
  g.stealCd[i] = now + 900;
  const owner = ball.owner;
  if (dist(g.pos[i], g.pos[owner]) > CFG.PR * 2 + 12) return;
  if (g.charging[owner] !== null) return; // can't strip a shooter — contest the shot instead
  if (Math.random() < 0.38) {
    g.ball = { state: "held", owner: i, x: g.pos[i].x, y: g.pos[i].y };
    g.lastOwner = i;
    g.mustClear = true;
    event(`🔒 ${nameOf(g.ids[i])} picks ${nameOf(g.ids[owner])}'s pocket!`, "hype");
  }
}

function broadcastState() {
  const g = game;
  if (!g) return;
  broadcast({
    t: "state",
    ids: g.ids,
    names: g.ids.map(nameOf),
    kingIdx: g.ids.indexOf(king),
    score: g.score,
    pos: g.pos.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
    ball: { state: g.ball.state, owner: g.ball.owner, shooter: g.ball.shooter, x: Math.round(g.ball.x), y: Math.round(g.ball.y), t: g.ball.t ?? 0 },
    charging: g.charging.map((c) => c !== null),
    mustClear: g.mustClear,
    phase: g.phase,
    phaseLeft: Math.max(0, g.phaseUntil - Date.now()),
    winner: g.winner,
  });
}

setInterval(() => { step(); broadcastState(); }, TICK_MS);

// ---------- Connections ----------
const wss = new WebSocketServer({ server, maxPayload: 1024 });

wss.on("connection", (ws) => {
  const id = nextId++;
  clients.set(id, { ws, name: "Guest", streak: 0, best: 0, joined: false });
  send(ws, { t: "welcome", id, cfg: CFG });
  sendLobby();

  ws.on("message", (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    const c = clients.get(id);
    if (!c || !m || typeof m.t !== "string") return;

    if (m.t === "join") {
      c.name = String(m.name || "").replace(/[^\w .\-']/g, "").trim().slice(0, 16) || `Baller${id}`;
      c.joined = true;
      if (!queue.includes(id) && !(game && game.ids.includes(id)) && king !== id) queue.push(id);
      tryStartGame();
      sendLobby();
      return;
    }
    if (!game) return;
    const i = game.ids.indexOf(id);
    if (i === -1) return; // spectators can't control anything

    if (m.t === "input") {
      game.inp[i] = { up: !!m.up, down: !!m.down, left: !!m.left, right: !!m.right };
    } else if (m.t === "shoot_start") {
      if (game.phase === "live" && game.ball.state === "held" && game.ball.owner === i && game.charging[i] === null) {
        game.charging[i] = Date.now();
      }
    } else if (m.t === "shoot_release") {
      if (game.phase === "live") release(i, m.hold);
    } else if (m.t === "steal") {
      tryStealOrBlock(i);
    }
  });

  ws.on("close", () => {
    const name = nameOf(id);
    clients.delete(id);
    queue = queue.filter((q) => q !== id);
    if (game && game.phase !== "over" && game.ids.includes(id)) {
      const other = 1 - game.ids.indexOf(id);
      event(`${name} left the court.`, "warn");
      endGame(other, "wins by forfeit");
    } else if (king === id) {
      king = null;
      tryStartGame();
    }
    sendLobby();
  });
});

server.listen(PORT, () => console.log(`Concrete Crown running at http://localhost:${PORT}`));
