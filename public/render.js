// Concrete Crown — court, player and ball drawing (shared by King of the Court and City Circuit).
(function (root) {
  const FIG = 1.3;   // player size
  const TOP = 72;    // room above the baseline so heads near the hoop aren't cut off
  const SCALE = 2;   // canvas is drawn at 2x for sharpness

  const TEAM = [
    { jersey: "#ff6b1a", shorts: "#c4510f", text: "#111" },
    { jersey: "#4fc3f7", shorts: "#2a8fc4", text: "#0b2533" },
  ];
  const SKIN = ["#8d5524", "#c68642", "#e0ac69", "#f1c27d", "#5c3a1e", "#ffdbac"];
  const HAIR = ["#1a1a1a", "#3b2314", "#6b4423", "#d4a017", "#2b2b2b"];
  // jersey choices for a player's own baller (City Circuit, Dunk Contest)
  const JERSEYS = [
    { jersey: "#ff6b1a", shorts: "#c4510f", text: "#111" },
    { jersey: "#e53935", shorts: "#a52422", text: "#fff" },
    { jersey: "#3ddc84", shorts: "#1f9e58", text: "#0b2a18" },
    { jersey: "#9c6bff", shorts: "#6a3fcf", text: "#fff" },
    { jersey: "#4fc3f7", shorts: "#1d7fae", text: "#0b2533" },
    { jersey: "#222222", shorts: "#111111", text: "#ffd23f" },
  ];
  const DEFAULT_THEME = { floor: "#2b2b2b", speckle: "rgba(255,255,255,.035)", lines: "rgba(255,255,255,.75)", paint: "rgba(255,107,26,.18)", rim: "#ff6b1a" };

  // a look generated from a numeric id, in the team colors for side i
  const lookFor = (id, i) => ({ skin: SKIN[(id * 5 + 1) % SKIN.length], hair: HAIR[(id * 3) % HAIR.length], num: (id * 7) % 40 + 1, ...TEAM[i % TEAM.length] });

  function createRenderer(canvas, CFG) {
    const ctx = canvas.getContext("2d");
    canvas.width = CFG.W * SCALE;
    canvas.height = (CFG.H + TOP) * SCALE;
    const anim = {};      // per player key: facing, walk cycle, how much they're moving
    let display = null;   // smoothed positions
    let displayKey = "";

    function limb(x1, y1, x2, y2, w, color) {
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }

    function ballAt(x, y, r, spin = 0) {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(spin);
      ctx.fillStyle = "#ff7a2a";
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#1a1a1a"; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
      ctx.beginPath(); ctx.arc(-r * 1.3, 0, r * 0.9, -0.8, 0.8); ctx.stroke();
      ctx.beginPath(); ctx.arc(r * 1.3, 0, r * 0.9, Math.PI - 0.8, Math.PI + 0.8); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "rgba(255,255,255,.3)";
      ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.35, 0, Math.PI * 2); ctx.fill();
    }

    function groundShadow(x, y, rx, ry, alpha = 0.4) {
      ctx.fillStyle = `rgba(0,0,0,${alpha})`;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }

    function drawCourt(th) {
      const { W, H, HOOP, ARC } = CFG;
      ctx.fillStyle = th.speckle;
      for (let i = 0; i < 400; i++) ctx.fillRect((i * 97) % W, (i * 57 + i * i) % H, 2, 2);
      ctx.strokeStyle = th.lines; ctx.lineWidth = 3;
      ctx.strokeRect(6, 6, W - 12, H - 12);
      ctx.fillStyle = th.paint;
      ctx.fillRect(190, 6, 120, 184); ctx.strokeRect(190, 6, 120, 184);
      ctx.beginPath(); ctx.arc(250, 190, 60, 0, Math.PI); ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.rect(6, 6, W - 12, H - 12); ctx.clip();
      ctx.beginPath(); ctx.arc(HOOP.x, HOOP.y, ARC, 0, Math.PI); ctx.stroke();
      ctx.restore();
      ctx.beginPath(); ctx.arc(250, H - 6, 60, Math.PI, 0); ctx.stroke();
      // the hoop's shadow on the court (the hoop itself is drawn in 3D with the players)
      ctx.fillStyle = "rgba(0,0,0,.18)";
      ctx.beginPath(); ctx.ellipse(HOOP.x + 8, HOOP.y + 4, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.09)";
      ctx.beginPath(); ctx.moveTo(214, 32); ctx.lineTo(286, 32); ctx.lineTo(292, 38); ctx.lineTo(220, 38); ctx.closePath(); ctx.fill();
    }

    // ---------- 3D hoop ----------
    // Seen from in front and a little above: the pole stands behind the baseline, the glass backboard stands
    // upright over the baseline, and the rim hangs RIM_Z px above its spot on the court.
    const RIM_Z = 46, BOARD_Y = 30;
    function drawHoop3D(th) {
      const { HOOP } = CFG, rimY = HOOP.y - RIM_Z, now = performance.now();
      const metal = "#5d6470", metalHi = "#8a93a0";
      // stanchion: padded base behind the baseline, pole, arm to the backboard
      ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(HOOP.x + 6, -6, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = th.cage ? "#3a3f46" : "#1d4f9c";
      ctx.beginPath(); ctx.roundRect(HOOP.x - 16, -20, 32, 16, 4); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(HOOP.x - 14, -18, 28, 3);
      ctx.fillStyle = metal; ctx.fillRect(HOOP.x - 4, -66, 8, 48);
      ctx.fillStyle = metalHi; ctx.fillRect(HOOP.x - 4, -66, 2, 48);
      ctx.strokeStyle = metal; ctx.lineWidth = 5; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(HOOP.x, -60); ctx.lineTo(HOOP.x, BOARD_Y - 62); ctx.stroke();
      // backboard: glass slab with a visible top edge and thickness
      const L = 212, R = 288, top = BOARD_Y - 74, bot = BOARD_Y - 30, depth = 5;
      ctx.fillStyle = "rgba(200,215,230,.55)"; // top edge
      ctx.beginPath(); ctx.moveTo(L, top); ctx.lineTo(R, top); ctx.lineTo(R - 3, top - depth); ctx.lineTo(L + 3, top - depth); ctx.closePath(); ctx.fill();
      const glass = ctx.createLinearGradient(L, top, R, bot);
      glass.addColorStop(0, "rgba(235,245,255,.62)"); glass.addColorStop(0.5, "rgba(210,225,240,.42)"); glass.addColorStop(1, "rgba(235,245,255,.6)");
      ctx.fillStyle = glass; ctx.fillRect(L, top, R - L, bot - top);
      ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 2.5; ctx.strokeRect(L, top, R - L, bot - top);
      ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1; // glare streak
      ctx.beginPath(); ctx.moveTo(L + 10, bot - 4); ctx.lineTo(L + 30, top + 4); ctx.stroke();
      ctx.strokeStyle = th.rim; ctx.lineWidth = 2; // shooter's square
      ctx.strokeRect(HOOP.x - 13, bot - 21, 26, 17);
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(L, bot, R - L, 2.5); // bottom edge padding
      // bracket from the board to the back of the rim
      ctx.fillStyle = metal; ctx.fillRect(HOOP.x - 4, bot - 2, 8, rimY - bot - 2);
      // rim: back half, net, front half
      const rx = 13, ry = 5;
      ctx.strokeStyle = th.rim; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(HOOP.x, rimY, rx, ry, 0, Math.PI, Math.PI * 2); ctx.stroke();
      const sway = Math.sin(now / 400) * 0.8, netH = 17;
      ctx.strokeStyle = th.cage ? "rgba(185,195,205,.95)" : "rgba(255,255,255,.88)"; ctx.lineWidth = th.cage ? 1.4 : 1;
      const rimPt = (k, n) => { const a = Math.PI * (k / n); return { x: HOOP.x - Math.cos(a) * rx, y: rimY + Math.sin(a) * ry }; };
      const botPt = (k, n) => { const a = Math.PI * (k / n); return { x: HOOP.x + sway - Math.cos(a) * 7.5, y: rimY + netH + Math.sin(a) * 3 }; };
      const n = 8;
      for (let k = 0; k <= n; k++) { // diamond mesh: each strand runs to the neighbouring strand's bottom
        const a = rimPt(k, n), b1 = botPt(Math.min(n, k + 1), n), b2 = botPt(Math.max(0, k - 1), n);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b1.x, b1.y); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
      }
      ctx.beginPath(); ctx.ellipse(HOOP.x + sway, rimY + netH, 7.5, 3, 0, 0, Math.PI); ctx.stroke();
      ctx.strokeStyle = th.rim; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.ellipse(HOOP.x, rimY, rx, ry, 0, 0, Math.PI); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 1; // shine on the front of the rim
      ctx.beginPath(); ctx.ellipse(HOOP.x, rimY - 0.5, rx - 1, ry - 1, 0, Math.PI * 0.2, Math.PI * 0.55); ctx.stroke();
    }

    // The Cage: chain-link fence around the court, its shadow on the asphalt, graffiti, cracks, crowd outside
    // ---------- Pier Park ----------
    const mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
    const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
    function drawPierSky(t, buzzing) { // t: 0 = golden hour, 1 = sun's gone
      const top = mix([255, 170, 90], [22, 26, 52], t), low = mix([255, 120, 80], [58, 34, 70], t);
      const g = ctx.createLinearGradient(0, 0, 0, TOP - 18);
      g.addColorStop(0, rgb(top)); g.addColorStop(1, rgb(low));
      ctx.fillStyle = g; ctx.fillRect(0, 0, CFG.W, TOP - 18);
      const sunY = TOP - 30 + t * 36; // sinks into the ocean
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, CFG.W, TOP - 18); ctx.clip();
      ctx.fillStyle = rgb(mix([255, 236, 170], [255, 120, 60], t)); ctx.beginPath(); ctx.arc(330, sunY, 15, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (t > 0.5) for (let k = 0; k < 18; k++) { ctx.fillStyle = `rgba(255,255,255,${(t - 0.5) * 1.4 * rnd(k + 3)})`; ctx.fillRect(rnd(k) * CFG.W, rnd(k + 20) * (TOP - 30), 1.5, 1.5); } // first stars
      const sea = ctx.createLinearGradient(0, TOP - 18, 0, TOP);
      sea.addColorStop(0, rgb(mix([40, 110, 150], [14, 28, 52], t))); sea.addColorStop(1, rgb(mix([18, 70, 105], [8, 16, 32], t)));
      ctx.fillStyle = sea; ctx.fillRect(0, TOP - 18, CFG.W, 18);
      ctx.fillStyle = `rgba(255,200,120,${0.5 * (1 - t)})`; // sun glitter on the water
      for (let k = 0; k < 8; k++) ctx.fillRect(318 + rnd(k) * 24 - 6, TOP - 16 + k * 2, 8 + rnd(k + 5) * 14, 1);
      const now = performance.now(); // seagulls
      ctx.strokeStyle = rgb(mix([60, 40, 40], [200, 200, 220], t)); ctx.lineWidth = 1.2;
      for (let k = 0; k < 3; k++) {
        const x = ((now / (40 + k * 12) + k * 170) % (CFG.W + 40)) - 20, y = 12 + k * 9 + Math.sin(now / 500 + k) * 3, f = Math.sin(now / 120 + k) * 2;
        ctx.beginPath(); ctx.moveTo(x - 5, y - f); ctx.quadraticCurveTo(x - 2, y - 3, x, y); ctx.quadraticCurveTo(x + 2, y - 3, x + 5, y - f); ctx.stroke();
      }
      // the boardwalk crowd at both ends of the pier
      for (let k = 0; k < 18; k++) {
        const side = k < 9 ? 0 : 1, j = k % 9, x = side ? CFG.W - 12 - j * 13 : 12 + j * 13;
        const bob = Math.abs(Math.sin(now / (buzzing ? 150 : 400) + k)) * (buzzing ? 5 : 1.5);
        ctx.fillStyle = ["#1b1620", "#251c2a", "#2c2230"][k % 3];
        ctx.beginPath(); ctx.ellipse(x, TOP - 6 - bob + 6, 7, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = SKIN[k % SKIN.length]; ctx.globalAlpha = 0.75 - t * 0.35;
        ctx.beginPath(); ctx.arc(x, TOP - 13 - bob + 6, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
    function drawPier(t) { // wooden planks + railing posts; the light fades with the sun
      const { W, H } = CFG;
      ctx.strokeStyle = "rgba(0,0,0,.22)"; ctx.lineWidth = 1;
      for (let y = 14; y < H; y += 14) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      for (let y = 0, r = 0; y < H; y += 14, r++) for (let x = (r % 3) * 47; x < W; x += 140) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 14); ctx.stroke(); }
      ctx.fillStyle = "#5b4232";
      for (let y = 20; y < H; y += 56) { ctx.fillRect(0, y, 5, 8); ctx.fillRect(W - 5, y, 5, 8); }
      ctx.fillStyle = `rgba(10,14,38,${0.5 * t})`; ctx.fillRect(0, 0, W, H); // dusk settles over the court
    }
    function drawPierLights(t) { // lamps on the pier switch on as the sun goes down
      if (t < 0.55) return;
      const on = Math.min(1, (t - 0.55) / 0.2);
      for (const [x, y] of [[16, 120], [CFG.W - 16, 120], [16, 360], [CFG.W - 16, 360]]) {
        const gl = ctx.createRadialGradient(x, y, 2, x, y, 120);
        gl.addColorStop(0, `rgba(255,214,140,${0.35 * on})`); gl.addColorStop(1, "rgba(255,214,140,0)");
        ctx.fillStyle = gl; ctx.fillRect(x - 120, y - 120, 240, 240);
        ctx.fillStyle = `rgba(255,236,190,${on})`; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
      }
    }

    // ---------- Rooftop 9 ----------
    const rnd = (n) => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };
    const towers = Array.from({ length: 16 }, (_, k) => ({ x: k * 33 - 8, w: 26 + rnd(k) * 18, h: 22 + rnd(k + 9) * 46 }));
    function drawSkyline() { // sunset sky and the city behind the far ledge (drawn in the strip above the court)
      const g = ctx.createLinearGradient(0, 0, 0, TOP);
      g.addColorStop(0, "#2a1f3d"); g.addColorStop(0.55, "#b5468b"); g.addColorStop(1, "#ff9a5a");
      ctx.fillStyle = g; ctx.fillRect(0, 0, CFG.W, TOP);
      ctx.fillStyle = "rgba(255,230,180,.9)"; ctx.beginPath(); ctx.arc(400, TOP - 6, 16, Math.PI, 0); ctx.fill(); // setting sun
      for (const [k, t] of towers.entries()) {
        ctx.fillStyle = "#1d1528"; ctx.fillRect(t.x, TOP - t.h, t.w, t.h);
        for (let wy = TOP - t.h + 5; wy < TOP - 4; wy += 7) for (let wx = t.x + 3; wx < t.x + t.w - 3; wx += 5)
          if (rnd(wx * 7 + wy + k) > 0.6) { ctx.fillStyle = "rgba(255,210,63,.6)"; ctx.fillRect(wx, wy, 2, 3); }
      }
      // water tower
      ctx.fillStyle = "#3a2a2a"; ctx.fillRect(36, TOP - 52, 30, 24);
      ctx.beginPath(); ctx.moveTo(32, TOP - 52); ctx.lineTo(51, TOP - 64); ctx.lineTo(70, TOP - 52); ctx.fill();
      ctx.strokeStyle = "#3a2a2a"; ctx.lineWidth = 2;
      for (const lx of [40, 62]) { ctx.beginPath(); ctx.moveTo(lx, TOP - 28); ctx.lineTo(lx, TOP); ctx.stroke(); }
    }
    function drawRoof() { // ledge around the court, roof tar patches, string lights over the baseline
      const { W, H } = CFG;
      ctx.fillStyle = "rgba(0,0,0,.18)";
      for (const [x, y, w, h] of [[40, 300, 60, 34], [380, 160, 52, 26], [300, 400, 70, 30]]) { ctx.beginPath(); ctx.ellipse(x, y, w / 2, h / 2, 0.3, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = "#8a8f98"; ctx.lineWidth = 5; ctx.strokeRect(1.5, -4, W - 3, H + 2.5); // concrete ledge
      ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 1; ctx.strokeRect(4.5, -1, W - 9, H - 3.5);
      ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 1; // string lights
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(W / 2, 22, W, -8); ctx.stroke();
      for (let k = 1; k < 16; k++) {
        const t = k / 16, x = W * t, y = (1 - t) * (1 - t) * -8 + 2 * (1 - t) * t * 22 + t * t * -8;
        const on = 0.65 + 0.35 * Math.sin(performance.now() / 400 + k * 1.7);
        ctx.fillStyle = `rgba(255,220,140,${on})`; ctx.beginPath(); ctx.arc(x, y + 3, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,220,140,${on * 0.18})`; ctx.beginPath(); ctx.arc(x, y + 3, 8, 0, Math.PI * 2); ctx.fill();
      }
    }
    const motes = Array.from({ length: 26 }, (_, k) => ({ x: rnd(k) * 500, y: rnd(k + 40) * 470, s: 0.6 + rnd(k + 80) }));
    let lastWindT = performance.now();
    function drawWind(w) { // drifting specks show the gust; windsock + readout in the corner
      const now = performance.now(), dt = Math.min(50, now - lastWindT); lastWindT = now;
      const vx = w * 0.12 * dt, vy = 0.015 * dt;
      ctx.fillStyle = "rgba(255,255,255,.35)";
      for (const m of motes) {
        m.x += vx * m.s + (w === 0 ? 0.01 * dt : 0); m.y += vy * m.s;
        if (m.x > CFG.W) m.x -= CFG.W; if (m.x < 0) m.x += CFG.W; if (m.y > CFG.H) m.y -= CFG.H;
        ctx.fillRect(m.x, m.y, 2 * m.s, 1);
      }
      const x = 26, y = 26, len = 8 + Math.abs(w) * 26, dir = w >= 0 ? 1 : -1, flap = Math.sin(now / 90) * 2;
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.beginPath(); ctx.roundRect(8, 8, 92, 40, 8); ctx.fill();
      ctx.strokeStyle = "#ccc"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + 16); ctx.lineTo(x, y - 8); ctx.stroke();
      ctx.fillStyle = "#ff6b1a";
      ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + dir * len, y - 4 + flap * Math.abs(w)); ctx.lineTo(x, y); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 9px Inter, sans-serif"; ctx.textAlign = "left";
      ctx.fillText("WIND " + (w === 0 ? "CALM" : Math.abs(w * 4)), 46, 24);
      ctx.fillStyle = w > 0 ? "#ffd23f" : w < 0 ? "#4fc3f7" : "#aaa";
      ctx.fillText(w > 0 ? "hold longer" : w < 0 ? "hold shorter" : "dead center", 46, 37);
    }

    function drawCage(th) {
      const { W, H } = CFG;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      ctx.strokeStyle = "rgba(0,0,0,.13)"; ctx.lineWidth = 1.3; // fence shadow
      for (let k = -H; k < W; k += 15) {
        ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + H, H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(k + H, 0); ctx.lineTo(k, H); ctx.stroke();
      }
      ctx.translate(250, 330); ctx.rotate(-0.12); // graffiti tag
      ctx.font = "84px 'Bebas Neue', Impact, sans-serif"; ctx.textAlign = "center";
      ctx.fillStyle = "rgba(229,57,53,.16)"; ctx.fillText("THE CAGE", 0, 0);
      ctx.strokeStyle = "rgba(255,255,255,.07)"; ctx.lineWidth = 2; ctx.strokeText("THE CAGE", 0, 0);
      ctx.restore();
      ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 1.5; // cracks
      for (const crack of [[[60, 300], [85, 322], [80, 350], [104, 371]], [[400, 120], [420, 135], [448, 131], [462, 160]], [[330, 430], [350, 410], [372, 418]]]) {
        ctx.beginPath(); crack.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      }
      // crowd pressed up against the fence, above the baseline
      for (let k = 0; k < 22; k++) {
        const x = 12 + k * 23 + (k % 2) * 6, y = -24 - (k % 3) * 11, bob = Math.sin(performance.now() / 260 + k) * 1.5;
        ctx.fillStyle = ["#121317", "#191a20", "#22232b"][k % 3];
        ctx.beginPath(); ctx.ellipse(x, y + 7 + bob, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = SKIN[k % SKIN.length]; ctx.globalAlpha = 0.55;
        ctx.beginPath(); ctx.arc(x, y + bob, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      }
      // the fence itself: mesh strips + posts + top rail
      const strip = (x, y, w, h) => {
        ctx.fillStyle = "rgba(150,160,175,.10)"; ctx.fillRect(x, y, w, h);
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        ctx.strokeStyle = "rgba(190,200,215,.45)"; ctx.lineWidth = 0.8;
        for (let k = -h; k < w + h; k += 5) { // diamond mesh
          ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + k + h, y + h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x + k + h, y); ctx.lineTo(x + k, y + h); ctx.stroke();
        }
        ctx.restore();
      };
      strip(0, -10, W, 7); strip(0, -3, 5, H + 3); strip(W - 5, -3, 5, H + 3); strip(0, H - 5, W, 5);
      ctx.fillStyle = "#6d7682";
      for (let x = 0; x <= W; x += 62.5) { ctx.fillRect(x - 3, -11, 6, 9); ctx.fillRect(x - 3, H - 6, 6, 6); }
      for (let y = 50; y < H; y += 70) { ctx.fillRect(-1, y - 3, 6, 6); ctx.fillRect(W - 5, y - 3, 6, 6); }
    }

    function updateAnim(key, p) {
      let a = anim[key];
      if (!a) a = anim[key] = { face: p.x < 250 ? 1 : -1, walk: 0, moving: 0, lx: p.x, ly: p.y, handDip: 0 };
      const dx = p.x - a.lx, dy = p.y - a.ly, sp = Math.hypot(dx, dy);
      if (Math.abs(dx) > 0.3) a.face = Math.sign(dx);
      a.walk += sp * 0.28;
      a.moving += ((sp > 0.4 ? 1 : 0) - a.moving) * 0.2;
      a.lx = p.x; a.ly = p.y;
      return a;
    }

    const scaleAtFeet = (p) => { ctx.save(); ctx.translate(p.x, p.y + 8); ctx.scale(FIG, FIG); ctx.translate(-p.x, -(p.y + 8)); };

    // pose: "idle" | "dribble" | "shoot" | "defend"
    function drawPlayer(p, lk, label, isMe, isKing, a, pose, jump, stunned, hot) {
      scaleAtFeet(p);
      const x = p.x, g = p.y + 8;          // g = where the feet touch the ground
      const c = pose === "defend" ? 3 : 0; // crouch
      const y = g - jump + c;
      const f = a.face;
      const sw = Math.sin(a.walk) * 5 * a.moving;

      if (isMe) {
        ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, g, 16, 6, 0, 0, Math.PI * 2); ctx.stroke();
      }
      groundShadow(x, g, 12 - jump * 0.3, 4.5 - jump * 0.1);
      if (hot) { // the crowd's behind them
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 140);
        const gl = ctx.createRadialGradient(x, g - 20, 2, x, g - 20, 30);
        gl.addColorStop(0, `rgba(255,140,40,${0.35 + 0.2 * pulse})`); gl.addColorStop(1, "rgba(255,140,40,0)");
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, g - 20, 30, 0, Math.PI * 2); ctx.fill();
      }

      // legs + sneakers
      const spread = pose === "defend" ? 4 : 0;
      const footL = { x: x - 4 - spread + sw, y: g - jump - 1 }, footR = { x: x + 4 + spread - sw, y: g - jump - 1 };
      limb(x - 4, y - 17, footL.x, footL.y - 2, 5, lk.skin);
      limb(x + 4, y - 17, footR.x, footR.y - 2, 5, lk.skin);
      ctx.fillStyle = lk.shoes || "#f4f4f4";
      for (const ft of [footL, footR]) { ctx.beginPath(); ctx.ellipse(ft.x + f * 1.5, ft.y, 4.2, 2.4, 0, 0, Math.PI * 2); ctx.fill(); }

      // shorts + jersey
      ctx.fillStyle = lk.shorts;
      ctx.beginPath(); ctx.roundRect(x - 9.5, y - 22, 19, 10, 2); ctx.fill();
      ctx.fillStyle = lk.jersey;
      ctx.beginPath(); ctx.roundRect(x - 9, y - 39, 18, 19, 4); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(x - 9, y - 23, 18, 2);
      ctx.fillStyle = lk.text; ctx.font = "bold 9px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(lk.num, x, y - 29);
      ctx.textBaseline = "alphabetic";

      // arms
      const sh = y - 35;
      let hands;
      if (pose === "shoot") hands = [{ x: x + f - 4, y: y - 57 }, { x: x + f + 4, y: y - 57 }];
      else if (pose === "defend") hands = [{ x: x - 17, y: y - 44 }, { x: x + 17, y: y - 44 }];
      else if (pose === "dribble") {
        const off = { x: x - f * 11 - sw * 0.5, y: y - 21 };
        const drib = { x: x + f * 15, y: y - 20 + a.handDip };
        hands = f > 0 ? [off, drib] : [drib, off];
      } else hands = [{ x: x - 11 - sw * 0.6, y: y - 20 }, { x: x + 11 + sw * 0.6, y: y - 20 }];
      limb(x - 8, sh, hands[0].x, hands[0].y, 4, lk.skin);
      limb(x + 8, sh, hands[1].x, hands[1].y, 4, lk.skin);
      ctx.fillStyle = lk.jersey;
      ctx.beginPath(); ctx.arc(x - 8, sh + 1, 3.5, 0, Math.PI * 2); ctx.arc(x + 8, sh + 1, 3.5, 0, Math.PI * 2); ctx.fill();
      if (lk.sweatbands) { ctx.fillStyle = lk.sweatbands; for (const h of hands) { ctx.beginPath(); ctx.arc(h.x, h.y, 2.4, 0, Math.PI * 2); ctx.fill(); } }
      if (lk.chain) { ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(x, y - 39, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); ctx.fillStyle = "#ffd23f"; ctx.fillRect(x - 1.2, y - 35.2, 2.4, 2.4); }

      // head, hair, headband
      const hy = y - 46;
      drawHair(lk, x, hy, f, "back");
      ctx.fillStyle = lk.skin;
      ctx.beginPath(); ctx.arc(x, hy, 7, 0, Math.PI * 2); ctx.fill();
      drawHair(lk, x, hy, f, "front");
      if (lk.headband) { ctx.fillStyle = lk.headband; ctx.fillRect(x - 7, hy - 3.5, 14, 2.5); }
      if (lk.goggles) { ctx.fillStyle = "rgba(30,30,40,.85)"; ctx.fillRect(x - 6.5, hy - 1.2, 13, 3); ctx.fillStyle = "rgba(120,200,255,.6)"; ctx.fillRect(x + f * 2 - 1.5, hy - 0.6, 3, 1.6); }
      else { ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(x + f * 3.2, hy + 0.5, 1.1, 0, Math.PI * 2); ctx.fill(); }
      if (isKing) { ctx.font = "13px sans-serif"; ctx.fillText("👑", x, hy - 9); }

      if (stunned) { // dazed after a shove
        const t = performance.now() / 120;
        ctx.font = "8px sans-serif";
        for (let k = 0; k < 3; k++) ctx.fillText("⭐", x + Math.cos(t + k * 2.1) * 10, hy - 8 + Math.sin(t + k * 2.1) * 3);
      }
      const lift = (isKing ? 12 : 0) + (pose === "shoot" ? 18 : 0); // keep the name clear of the crown and a raised ball
      ctx.font = "bold 12px Inter, sans-serif"; ctx.fillStyle = "#fff";
      ctx.fillText((hot ? "🔥 " : "") + label, x, hy - 12 - lift);
      ctx.restore();
    }

    // hairstyles: drawn partly behind the head ("back") and partly on top ("front")
    function drawHair(lk, x, hy, f, layer) {
      const st = lk.hairStyle || "short", c = lk.hair;
      ctx.fillStyle = c; ctx.strokeStyle = c;
      if (layer === "back") {
        if (st === "afro") { ctx.beginPath(); ctx.arc(x, hy - 2, 10.5, 0, Math.PI * 2); ctx.fill(); }
        else if (st === "locs" || st === "braids") {
          ctx.lineWidth = st === "locs" ? 2.2 : 1.6; ctx.lineCap = "round";
          for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(x + k * 2.2, hy - 4); ctx.lineTo(x + k * 2.6, hy + (st === "locs" ? 9 : 7) - Math.abs(k) * 0.4); ctx.stroke(); }
        } else if (st === "twists") { for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(x - 6 + k * 2, hy - 5.5 - (k % 2), 2.2, 0, Math.PI * 2); ctx.fill(); } }
        return;
      }
      if (st === "bald") { ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.beginPath(); ctx.arc(x - 2, hy - 3, 2.2, 0, Math.PI * 2); ctx.fill(); return; }
      if (st === "fade") { ctx.beginPath(); ctx.arc(x, hy - 0.5, 7.2, Math.PI * 1.15, Math.PI * 1.85); ctx.fill(); return; }
      if (st === "mohawk") { ctx.beginPath(); ctx.moveTo(x - 1.8, hy - 6); ctx.lineTo(x, hy - 12); ctx.lineTo(x + 1.8, hy - 6); ctx.fill(); ctx.fillRect(x - 1.5, hy - 7.5, 3, 3); return; }
      if (st === "afro" || st === "twists") { ctx.beginPath(); ctx.arc(x, hy - 1, 7.4, Math.PI * 1.0, Math.PI * 2.0); ctx.fill(); return; }
      if (st === "bun") { ctx.beginPath(); ctx.arc(x, hy - 0.5, 7.3, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); ctx.beginPath(); ctx.arc(x, hy - 9, 3.4, 0, Math.PI * 2); ctx.fill(); return; }
      ctx.beginPath(); ctx.arc(x, hy - 0.5, 7.3, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); // short / locs / braids top
    }

    function drawHeldBall(p, a, pose, jump, now) {
      scaleAtFeet(p);
      const g = p.y + 8, c = pose === "defend" ? 3 : 0, y = g - jump + c, f = a.face;
      if (pose === "shoot") ballAt(p.x + f, y - 63, 6.5);
      else {
        // dribble: hand -> floor -> hand, faster on the move
        const period = a.moving > 0.5 ? 330 : 480;
        const h = Math.abs(Math.cos(((now % period) / period) * Math.PI)); // 1 at hand, 0 at floor
        const bx = p.x + f * 15, handY = y - 14, floorY = g - 5;
        const by = floorY - h * (floorY - handY);
        a.handDip = (1 - h) * 3;
        groundShadow(bx, g, 4 + h * 2, 1.8, 0.35 - h * 0.15);
        ballAt(bx, by, 6, (now / 120) * f);
      }
      ctx.restore();
    }

    function drawLooseOrFlying(b, now) {
      if (b.state === "flight") {
        const t = Math.min(b.t, 1);
        const z = (1 - t) * 55 + t * RIM_Z + Math.sin(Math.PI * t) * 62; // leaves the hands high, arcs, drops into the raised rim
        groundShadow(b.x, b.y + 4, 6, 2.5, 0.3);
        ballAt(b.x, b.y - z, 6.5 + Math.sin(Math.PI * t) * 3, now / 90);
      } else {
        groundShadow(b.x, b.y + 4, 7, 2.5);
        const fall = Math.max(0, RIM_Z - Math.hypot(b.x - CFG.HOOP.x, b.y - CFG.HOOP.y) * 0.9); // still coming down off the rim
        ballAt(b.x, b.y - 2 - fall, 6, (b.x + b.y) / 6);
      }
    }

    function drawMeter(p, chargeStart, wind = 0, widen = 1) {
      // vertical meter, bottom to top: red | orange | green | orange | red
      const v = Math.min((performance.now() - chargeStart) / CFG.METER_MS, 1);
      const H = 76, Wd = 12, x = p.x + 26, top = p.y - 86;
      const yAt = (fr) => top + H * (1 - fr);
      const off = (wind || 0) * (CFG.WIND_SHIFT || 0); // Rooftop wind moves the zones
      const half = ((CFG.GREEN[1] - CFG.GREEN[0]) / 2) * widen, c = CFG.PERFECT + off; // the crowd can widen it (Pier Park)
      const g0 = c - half, g1 = c + half, o = CFG.ORANGE;
      ctx.fillStyle = "#111";
      ctx.beginPath(); ctx.roundRect(x - 3, top - 3, Wd + 6, H + 6, 4); ctx.fill();
      const band = (from, to, color) => {
        from = Math.max(0, from); to = Math.min(1, to); if (to <= from) return;
        ctx.fillStyle = color; ctx.fillRect(x, yAt(to), Wd, yAt(from) - yAt(to));
      };
      band(0, g0 - o, "#e53935");
      band(g0 - o, g0, "#ff9800");
      band(g0, g1, "#3ddc84");
      band(g1, g1 + o, "#ff9800");
      band(g1 + o, 1, "#e53935");
      ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(x, yAt(CFG.PERFECT + off) - 0.5, Wd, 1);
      ctx.fillStyle = "#fff"; ctx.strokeStyle = "#111"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.rect(x - 4, yAt(v) - 2, Wd + 8, 4); ctx.fill(); ctx.stroke();
    }

    // state: engine snapshot. opts: { keys:[k0,k1] (stable ids for animation), names, looks, meIdx, kingIdx, chargeStart, theme }
    function draw(state, opts = {}) {
      const now = performance.now();
      const th = { ...DEFAULT_THEME, ...(opts.theme || {}) };
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.fillStyle = th.floor; ctx.fillRect(0, 0, CFG.W, CFG.H + TOP);
      if (th.cage) { ctx.fillStyle = th.outside || "#17181c"; ctx.fillRect(0, 0, CFG.W, TOP - 10); }
      if (th.roof) drawSkyline();
      if (th.pier) drawPierSky(opts.sunset || 0, state && state.hot && state.hot.some(Boolean));
      ctx.translate(0, TOP);
      drawCourt(th);
      if (th.cage) drawCage(th);
      if (th.roof) drawRoof();
      if (th.pier) drawPier(opts.sunset || 0);
      if (!state) { drawHoop3D(th); display = null; return; }

      const n = state.pos.length;
      const keys = opts.keys || [...Array(n).keys()];
      if (!display || displayKey !== keys.join()) {
        display = { pos: state.pos.map((p) => ({ ...p })), ball: { ...state.ball } };
        displayKey = keys.join();
      }
      for (let i = 0; i < n; i++) {
        display.pos[i].x += (state.pos[i].x - display.pos[i].x) * 0.5;
        display.pos[i].y += (state.pos[i].y - display.pos[i].y) * 0.5;
      }
      const b = state.ball;
      if (b.state !== display.ball.state) { display.ball.x = b.x; display.ball.y = b.y; }
      display.ball.x += (b.x - display.ball.x) * 0.6;
      display.ball.y += (b.y - display.ball.y) * 0.6;
      display.ball.state = b.state; display.ball.t = b.t;

      const mi = opts.meIdx ?? -1;
      const charging = (i) => state.charging[i] || (i === mi && opts.chargeStart != null);
      const people = state.pos.map((_, i) => {
        const a = updateAnim(keys[i], display.pos[i]);
        let pose = "idle", jump = 0;
        if (b.state === "held" && b.owner === i) pose = charging(i) ? "shoot" : "dribble";
        else if (b.state === "flight" && b.shooter === i && b.t < 0.4) {
          pose = "shoot"; jump = Math.sin(Math.min(b.t / 0.35, 1) * Math.PI) * 12; // jump shot
        } else if (b.state === "held" && b.owner !== i && b.owner != null && state.phase !== "ft" &&
                   Math.hypot(display.pos[i].x - display.pos[b.owner].x, display.pos[i].y - display.pos[b.owner].y) < 70) pose = "defend";
        return { i, a, pose, jump };
      });
      people.sort((p, q) => display.pos[p.i].y - display.pos[q.i].y); // lower on screen = in front
      let hoopDrawn = false;
      for (const { i, a, pose, jump } of people) {
        if (!hoopDrawn && display.pos[i].y > CFG.HOOP.y) { drawHoop3D(th); hoopDrawn = true; } // players under the rim stand behind it
        const lk = (opts.looks && opts.looks[i]) || lookFor(i + 1, i);
        const label = (opts.names ? opts.names[i] : "") + (i === mi ? " (you)" : "");
        drawPlayer(display.pos[i], lk, label, i === mi, opts.kingIdx === i, a, pose, jump, state.stunned && state.stunned[i], state.hot && state.hot[i]);
        if (b.state === "held" && b.owner === i) drawHeldBall(display.pos[i], a, pose, jump, now);
      }
      if (!hoopDrawn) drawHoop3D(th);
      if (b.state !== "held") drawLooseOrFlying(display.ball, now);
      if (state.wind != null && th.roof) drawWind(state.wind);
      if (th.pier) drawPierLights(opts.sunset || 0);
      const widen = (state.hot && mi !== -1 && state.hot[mi] ? CFG.HOT_WIDEN || 1 : 1) * (opts.shoot || 1);
      if (opts.chargeStart != null && mi !== -1) drawMeter(display.pos[mi], opts.chargeStart, state.wind, widen);
    }

    // a single dribbling player, big, for character previews (create the renderer with a small CFG like {W:120,H:48})
    const previewAnim = { face: 1, walk: 0, moving: 0, handDip: 0 };
    function drawPreview(look, label = "") {
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.clearRect(0, 0, CFG.W, CFG.H + TOP);
      const p = { x: CFG.W / 2 - 6, y: CFG.H + TOP - 24 };
      drawPlayer(p, look, label, false, false, previewAnim, "dribble", 0);
      drawHeldBall(p, previewAnim, "dribble", 0, performance.now());
    }

    return { draw, drawPreview };
  }

  root.CCRender = { createRenderer, lookFor, TEAM, SKIN, HAIR, JERSEYS };
})(self);
