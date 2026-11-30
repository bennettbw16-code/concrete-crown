// King of the Court — browser client
const $ = (id) => document.getElementById(id);
const canvas = $("court");
let renderer = null;

let ws, myId = null, CFG = null;
let state = null;          // latest state from server
let lobby = null;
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

$("name-input").value = CCProfile.active().name === "You" ? "" : CCProfile.active().name;
const joinMsg = (name) => ({ t: "join", name, look: CCProfile.active().look }); // your Locker Room look (online is looks only, no stats)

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
  if (name && !CCProfile.active().roster) CCProfile.setName(name);
  ws.send(JSON.stringify(joinMsg(name)));
  joined = true;
  $("name-input").blur(); // hand the keyboard to the game
  setLoad(100, "Finding players…");
  $("name-form").hidden = true;
  setTimeout(() => $("loading").classList.add("hide"), 700);
});

// ---------- Messages ----------
let lastPaid = "";
function handle(m) {
  if (m.t === "welcome") {
    myId = m.id; CFG = m.cfg;
    renderer = renderer || CCRender.createRenderer(canvas, CFG);
    $("win-score").textContent = CFG.WIN_SCORE;
    setLoad(85, "Pick your name");
    if (joined) { ws.send(JSON.stringify(joinMsg($("name-input").value))); $("loading").classList.add("hide"); }
    else { $("name-form").hidden = false; $("name-input").focus(); }
  } else if (m.t === "state") {
    state = m;
    // coins once per finished game you played in
    if (m.phase === "over" && m.ids.includes(myId)) {
      const key = m.ids.join("-") + ":" + m.score.join("-");
      if (key !== lastPaid) {
        lastPaid = key;
        const won = m.ids[m.winner] === myId;
        const streak = won && lobby && lobby.king ? Math.max(1, lobby.king.streak) : 0;
        const prize = won ? 40 + 10 * (streak - 1) : 10;
        CCProfile.earn(prize, won ? (streak > 1 ? `Win · ${streak} in a row` : "Win") : "Good run");
      }
    }
  } else if (m.t === "lobby") {
    lobby = m; renderLobby();
    if (!m.gameOn) state = null;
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
const wsSend = (msg) => ws?.readyState === 1 && ws.send(JSON.stringify(msg));
const controls = CCControls.attach({
  canShoot: () => myIdx() !== -1,
  onInput: (keys) => wsSend({ t: "input", ...keys }),
  onShootStart: () => wsSend({ t: "shoot_start" }),
  onShootRelease: (hold) => wsSend({ t: "shoot_release", hold }),
  onSteal: () => wsSend({ t: "steal" }),
});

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
  if (renderer) {
    const mi = myIdx();
    renderer.draw(state, {
      keys: state ? state.ids : [0, 1],
      names: state?.names,
      looks: state ? state.ids.map((id, i) => (state.looks && state.looks[i]) || CCRender.lookFor(id, i)) : null,
      meIdx: mi,
      kingIdx: state?.kingIdx,
      chargeStart: mi !== -1 ? controls.chargeStart : null,
    });
    if (state) {
      $("name0").textContent = state.names[0]; $("name1").textContent = state.names[1];
      $("score0").textContent = state.score[0]; $("score1").textContent = state.score[1];
    }
    centerMsg();
  }
  requestAnimationFrame(frame);
}

connect();
frame();
