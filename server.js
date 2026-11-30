// Concrete Crown — King of the Court game server
// Serves the website from /public and runs live 1v1 "winner stays on" matches over WebSockets.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");
const store = require("./store.js");
const accounts = require("./accounts.js");
const db = require("./db.js");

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
  if (urlPath.startsWith("/api/store")) { store.handle(req, res, urlPath); return; } // coin store (Stripe)
  if (urlPath.startsWith("/api/")) { accounts.handle(req, res, urlPath); return; } // accounts + wallet
  if (urlPath === "/") urlPath = "/index.html";
  const file = path.normalize(path.join(PUBLIC, urlPath));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

// ---------- Game rules (shared with the browser) ----------
const E = require("./public/engine.js");
const { CFG } = E;

// ---------- Players / lobby ----------
const clients = new Map(); // id -> { ws, name, streak, best, joined }
let nextId = 1;
let queue = [];            // ids waiting in line
let king = null;           // id of current king
let game = null;           // { ids: [idA, idB], m: engine match }
const hallOfFame = [];     // [{name, streak}] best crown streaks this session

const send = (ws, msg) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const broadcast = (msg) => { const s = JSON.stringify(msg); for (const c of clients.values()) if (c.ws.readyState === 1) c.ws.send(s); };
const nameOf = (id) => clients.get(id)?.name ?? "???";
// players send their Locker Room look; only accept plain colors and known styles
const HEX = /^#[0-9a-fA-F]{6}$/;
const HAIR_STYLES = ["short", "fade", "bald", "afro", "twists", "bun", "braids", "locs", "mohawk"];
function cleanLook(l) {
  if (!l || typeof l !== "object") return null;
  const col = (v, d) => (typeof v === "string" && HEX.test(v) ? v : d);
  return {
    skin: col(l.skin, "#c68642"), hair: col(l.hair, "#1a1a1a"), hairStyle: HAIR_STYLES.includes(l.hairStyle) ? l.hairStyle : "short",
    jersey: col(l.jersey, "#ff6b1a"), shorts: col(l.shorts, "#c4510f"), text: col(l.text, "#111111"), shoes: col(l.shoes, "#f4f4f4"),
    headband: col(l.headband, undefined), sweatbands: col(l.sweatbands, undefined),
    goggles: !!l.goggles, chain: !!l.chain, num: Math.max(0, Math.min(99, parseInt(l.num, 10) || 0)),
  };
}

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

const event = (text, kind = "info") => broadcast({ t: "event", text, kind });

// ---------- Matches ----------
function newGame(aId, bId) {
  const g = { ids: [aId, bId] };
  g.m = E.createMatch({
    names: [nameOf(aId), nameOf(bId)],
    firstBall: 1, // challenger gets the ball first
    now: Date.now(),
    emit: (e) => {
      if (e.type === "msg") {
        if (e.to !== undefined) send(clients.get(g.ids[e.to])?.ws, { t: "event", text: e.text, kind: e.kind });
        else event(e.text, e.kind);
      } else if (e.type === "over") onGameOver(g, e.winner, e.reason);
    },
  });
  game = g;
  event(`${nameOf(aId)} vs ${nameOf(bId)} — first to ${g.m.winScore}!`, "big");
  sendLobby();
}

function onGameOver(g, winnerIdx, reason) {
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
  for (const [pid, won] of [[wId, true], [lId, false]]) {
    const cl = clients.get(pid);
    if (cl && cl.account) accounts.awardKoc(cl.account, won, won ? cl.streak : 0).then((r) => { if (r) send(cl.ws, { t: "coins", ...r }); });
  }
  event(`👑 ${nameOf(wId)} ${reason || "wins"}! ${w ? `${w.streak} in a row.` : ""}`, "big");
  sendLobby();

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
  else if (!king && queue.length >= 2) { const a = queue.shift(); newGame(a, queue.shift()); }
}

function broadcastState() {
  if (!game) return;
  broadcast({
    t: "state",
    ids: game.ids,
    names: game.ids.map(nameOf),
    looks: game.ids.map((id) => clients.get(id)?.look || null),
    kingIdx: game.ids.indexOf(king),
    ...E.snapshot(game.m, Date.now()),
  });
}

setInterval(() => { if (game) E.step(game.m, Date.now()); broadcastState(); }, E.TICK_MS);

// ---------- Connections ----------
const wss = new WebSocketServer({ server, maxPayload: 1024 });

wss.on("connection", async (ws, req) => {
  const id = nextId++;
  clients.set(id, { ws, name: "Guest", streak: 0, best: 0, joined: false, account: null });
  accounts.accountIdFor(req).then((a) => { const c = clients.get(id); if (c) c.account = a; }).catch(() => {});
  send(ws, { t: "welcome", id, cfg: CFG });
  sendLobby();

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const c = clients.get(id);
    if (!c || !msg || typeof msg.t !== "string") return;

    if (msg.t === "join") {
      c.name = String(msg.name || "").replace(/[^\w .\-']/g, "").trim().slice(0, 16) || `Baller${id}`;
      c.look = cleanLook(msg.look);
      if (c.account) accounts.lookFor(c.account).then((me) => { if (me) { c.look = cleanLook(me.look); if (me.name && !msg.name) c.name = me.name.slice(0, 16); } }).catch(() => {}); // your saved look beats whatever the browser sent
      c.joined = true;
      if (!queue.includes(id) && !(game && game.ids.includes(id)) && king !== id) queue.push(id);
      tryStartGame();
      sendLobby();
      return;
    }
    if (!game) return;
    const i = game.ids.indexOf(id);
    if (i === -1) return; // spectators can't control anything
    const now = Date.now();
    if (msg.t === "input") E.setInput(game.m, i, msg);
    else if (msg.t === "shoot_start") E.shootStart(game.m, i, now);
    else if (msg.t === "shoot_release") E.shootRelease(game.m, i, msg.hold, now);
    else if (msg.t === "steal") E.steal(game.m, i, now);
  });

  ws.on("close", () => {
    const name = nameOf(id);
    clients.delete(id);
    queue = queue.filter((q) => q !== id);
    if (game && game.m.phase !== "over" && game.ids.includes(id)) {
      event(`${name} left the court.`, "warn");
      E.finish(game.m, 1 - game.ids.indexOf(id), "wins by forfeit");
    } else if (king === id) {
      king = null;
      tryStartGame();
    }
    sendLobby();
  });
});

db.migrate().then(() => {
  server.listen(PORT, () => console.log(`Concrete Crown running at http://localhost:${PORT} (database: ${db.kind})`));
}).catch((e) => { console.error("Database setup failed:", e.message); process.exit(1); });
