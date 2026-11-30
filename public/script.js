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

// ---------- Ballers: scroll through the crews (the roster lives in roster.js) ----------
(function ballers() {
  const chips = document.getElementById("home-crews"), grid = document.getElementById("baller-grid");
  if (!chips || !window.CCRoster) return;
  const cv = document.createElement("canvas"), r = CCRender.createRenderer(cv, { W: 120, H: 48 });
  const pic = (b) => { r.drawPreview(b.look, ""); return cv.toDataURL(); };
  let idx = 0;
  function show(i) {
    idx = (i + CCRoster.CREWS.length) % CCRoster.CREWS.length;
    [...chips.children].forEach((c, k) => c.setAttribute("aria-pressed", k === idx));
    const chip = chips.children[idx]; // scroll only the strip, never the page
    chips.scrollTo({ left: chip.offsetLeft - chips.offsetLeft - chips.clientWidth / 2 + chip.clientWidth / 2, behavior: "smooth" });
    const crew = CCRoster.CREWS[idx];
    document.getElementById("crew-name").textContent = `${crew.name} · ${crew.hood}`;
    grid.innerHTML = "";
    for (const b of CCRoster.BALLERS.filter((x) => x.crew === crew.id)) {
      const a = document.createElement("a");
      a.className = "baller"; a.href = "locker.html#roster";
      a.innerHTML = `<span class="b-ovr">${b.ovr}</span><img alt=""><h3></h3><p class="role">${b.pos} · #${b.look.num}</p>
        ${[["Speed", b.stats.spd], ["Shooting", b.stats.sht], ["Defense", b.stats.def], ["Dunk", b.stats.dnk]].map(([k, v]) => `<div class="stat"><span>${k}</span><div class="bar"><span style="width:${v}%"></span></div></div>`).join("")}
        <p class="b-price">${b.price ? `🪙 ${b.price} to unlock` : "Free to play"}</p>`;
      a.querySelector("img").src = pic(b);
      a.querySelector("h3").textContent = b.name;
      grid.appendChild(a);
    }
  }
  CCRoster.CREWS.forEach((c, i) => {
    const b = document.createElement("button");
    b.className = "crew-chip";
    b.innerHTML = `<i style="background:${c.colors[0]};border-color:${c.colors[1]}"></i><span></span>`;
    b.querySelector("span").textContent = c.name;
    b.addEventListener("click", () => show(i));
    chips.appendChild(b);
  });
  document.getElementById("crew-prev").addEventListener("click", () => show(idx - 1));
  document.getElementById("crew-next").addEventListener("click", () => show(idx + 1));
  show(0);
})();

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
