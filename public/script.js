// ---------- Mobile nav ----------
const toggle = document.querySelector(".nav-toggle");
const links = document.querySelector(".nav-links");
toggle.addEventListener("click", () => {
  const open = links.classList.toggle("open");
  toggle.setAttribute("aria-expanded", open);
});
links.addEventListener("click", (e) => {
  if (e.target.tagName === "A") links.classList.remove("open");
});

// ---------- Ballers (edit this list to add your own characters) ----------
const ballers = [
  { name: "Jet",    role: "Point Guard", color: "#ff6b1a", stats: { Handles: 95, Speed: 90, Shooting: 70, Dunk: 55 } },
  { name: "Tower",  role: "Center",      color: "#3ddc84", stats: { Handles: 40, Speed: 50, Shooting: 45, Dunk: 98 } },
  { name: "Splash", role: "Shooter",     color: "#4fc3f7", stats: { Handles: 70, Speed: 72, Shooting: 97, Dunk: 40 } },
  { name: "Glide",  role: "Wing",        color: "#ffd23f", stats: { Handles: 78, Speed: 85, Shooting: 75, Dunk: 88 } },
];

const grid = document.getElementById("baller-grid");
grid.innerHTML = ballers.map((b) => `
  <article class="baller">
    <div class="avatar" style="background:${b.color}">${b.name[0]}</div>
    <h3>${b.name}</h3>
    <p class="role">${b.role}</p>
    ${Object.entries(b.stats).map(([k, v]) => `
      <div class="stat"><span>${k}</span><div class="bar"><span style="width:${v}%"></span></div></div>
    `).join("")}
  </article>
`).join("");

// ---------- Shootaround mini-game ----------
const needle = document.getElementById("needle");
const zone = document.getElementById("zone");
const resultEl = document.getElementById("result");
const scoreEl = document.getElementById("score");
const streakEl = document.getElementById("streak");
const bestEl = document.getElementById("best");
const shootBtn = document.getElementById("shoot-btn");

let pos = 0, dir = 1, speed = 0.9;     // needle position in %
let zoneStart = 40, zoneWidth = 20;    // green zone in %
let score = 0, streak = 0;
let best = 0;
try { best = Number(localStorage.getItem("cc-best")) || 0; } catch {}
bestEl.textContent = best;
let paused = false;

function placeZone() {
  // zone shrinks and needle speeds up as your streak grows
  zoneWidth = Math.max(6, 20 - streak * 1.5);
  speed = Math.min(2.6, 0.9 + streak * 0.12);
  zoneStart = Math.random() * (100 - zoneWidth);
  zone.style.left = zoneStart + "%";
  zone.style.width = zoneWidth + "%";
}

function tick() {
  if (!paused) {
    pos += dir * speed;
    if (pos >= 100) { pos = 100; dir = -1; }
    if (pos <= 0)   { pos = 0;   dir = 1; }
    needle.style.left = `calc(${pos}% - 3px)`;
  }
  requestAnimationFrame(tick);
}

function shoot() {
  if (paused) return;
  paused = true;
  const hit = pos >= zoneStart && pos <= zoneStart + zoneWidth;
  const center = zoneStart + zoneWidth / 2;
  const perfect = hit && Math.abs(pos - center) < zoneWidth * 0.15;

  if (hit) {
    streak++;
    score += perfect ? 3 : 2;
    resultEl.textContent = perfect ? "SWISH! +3 💦" : "BUCKET! +2";
    resultEl.className = "shot-result make";
  } else {
    streak = 0;
    resultEl.textContent = ["BRICK! 🧱", "AIRBALL!", "Off the rim…"][Math.floor(Math.random() * 3)];
    resultEl.className = "shot-result miss";
  }
  if (score > best) {
    best = score;
    try { localStorage.setItem("cc-best", best); } catch {}
  }
  if (!hit) score = 0;

  scoreEl.textContent = score;
  streakEl.textContent = streak;
  bestEl.textContent = best;

  setTimeout(() => { placeZone(); paused = false; }, 700);
}

shootBtn.addEventListener("click", shoot);
document.addEventListener("keydown", (e) => {
  const play = document.getElementById("play").getBoundingClientRect();
  const visible = play.top < window.innerHeight && play.bottom > 0;
  if (e.code === "Space" && visible && e.target.tagName !== "INPUT") {
    e.preventDefault();
    shoot();
  }
});

placeZone();
tick();

// ---------- Signup (front-end only; hook up to a real service later) ----------
document.getElementById("signup-form").addEventListener("submit", (e) => {
  e.preventDefault();
  e.target.reset();
  document.getElementById("signup-msg").textContent = "You're on the list. See you on the court! 🏀";
});

document.getElementById("year").textContent = new Date().getFullYear();
