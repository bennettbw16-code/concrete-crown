// Concrete Crown — shared 1v1 game rules.
// Used by the online server (King of the Court) and in the browser (City Circuit vs CPU).
(function (root) {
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
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // House rules. Defaults are the normal game; The Cage turns most of these on.
  const DEFAULT_RULES = {
    clear: true,          // after a defensive rebound/steal you must take it back past the arc
    makeItTakeIt: false,  // after a make, the scorer keeps the ball (otherwise the other player checks it up)
    winBy: 1,             // must win by this many
    shotClockMs: 0,       // 0 = no shot clock
    shove: false,         // allow shoving (no refs)
    roughRim: false,      // harder misses, the odd lucky roll
  };

  // opts: { names:[a,b], winScore, firstBall (index), countdownMs, mods:[{speed, steal, shove}], rules, now, emit(evt) }
  // emit receives { type: "msg", text, kind, to? } (to = player index for private messages) or { type: "over", winner }
  function createMatch(opts) {
    const m = {
      names: opts.names,
      winScore: opts.winScore || CFG.WIN_SCORE,
      mods: opts.mods || [{}, {}],
      rules: { ...DEFAULT_RULES, ...(opts.rules || {}) },
      stunUntil: [0, 0],
      kb: [{ x: 0, y: 0 }, { x: 0, y: 0 }], // knockback from shoves
      shoveCd: [0, 0],
      clock: 0,
      emit: opts.emit || (() => {}),
      pos: [{ ...CHECK }, { ...DEF_START }],
      inp: [{}, {}],
      score: [0, 0],
      ball: null,
      lastOwner: 0,
      mustClear: false,
      charging: [null, null],
      stealCd: [0, 0],
      phase: "countdown",
      phaseUntil: 0,
      winner: null,
    };
    resetPossession(m, opts.firstBall ?? 1, opts.now ?? Date.now(), opts.countdownMs ?? 3000, "countdown");
    return m;
  }

  function resetPossession(m, offense, now, freezeMs = 900, phase = "check") {
    m.pos[offense] = { ...CHECK };
    m.pos[1 - offense] = { ...DEF_START };
    m.ball = { state: "held", owner: offense, x: CHECK.x, y: CHECK.y };
    m.lastOwner = offense;
    m.mustClear = false;
    m.charging = [null, null];
    m.clock = m.rules.shotClockMs;
    m.phase = phase;
    m.phaseUntil = now + freezeMs;
  }

  function finish(m, winner, reason) {
    if (m.phase === "over") return;
    m.phase = "over";
    m.winner = winner;
    m.emit({ type: "over", winner, reason });
  }

  const looseBall = (m, x, y, vx, vy) => { m.ball = { state: "loose", x, y, vx, vy, owner: null }; };

  function setInput(m, i, inp) {
    m.inp[i] = { up: !!inp.up, down: !!inp.down, left: !!inp.left, right: !!inp.right };
  }

  function shootStart(m, i, now) {
    if (m.phase === "live" && m.ball.state === "held" && m.ball.owner === i && m.charging[i] === null) m.charging[i] = now;
  }

  // holdMs: how long the player held shoot (as they saw it). Capped by what we measured, plus a little lag allowance.
  function shootRelease(m, i, holdMs, now) {
    const start = m.charging[i];
    if (m.phase !== "live" || start === null || m.ball.state !== "held" || m.ball.owner !== i) return;
    m.charging[i] = null;
    if (m.mustClear) { m.emit({ type: "msg", to: i, text: "Take it back past the arc first!", kind: "warn" }); return; }

    const hold = Math.max(0, Math.min(Number(holdMs) || 0, now - start + 150, CFG.METER_MS));
    const v = hold / CFG.METER_MS;
    const me = m.pos[i], opp = m.pos[1 - i];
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
    if (m.rules.roughRim) chance *= 0.92;

    if (contested && defDist < 28 && Math.random() < 0.25) {
      looseBall(m, me.x, me.y, (me.x - opp.x) * 0.3, (me.y - opp.y) * 0.3);
      m.lastOwner = i;
      m.emit({ type: "msg", text: `🚫 BLOCKED by ${m.names[1 - i]}!`, kind: "hype" });
      return;
    }

    let make = Math.random() < chance, rattle = false;
    if (!make && m.rules.roughRim && Math.random() < chance * 0.15) { make = true; rattle = true; } // a lucky roll on a rough rim
    m.ball = { state: "flight", shooter: i, make, rattle, pts, fx: me.x, fy: me.y, x: me.x, y: me.y, t: 0, dur: 450 + d * 1.6 };
    m.lastOwner = i;
    m.emit({ type: "msg", to: i, text: `${label}${contested ? " (contested)" : ""}`, kind: "info" });
  }

  function steal(m, i, now) {
    if (m.phase !== "live" || m.stealCd[i] > now) return;
    const ball = m.ball;
    if (ball.state !== "held" || ball.owner === i) return;
    m.stealCd[i] = now + 900;
    const owner = ball.owner;
    if (dist(m.pos[i], m.pos[owner]) > CFG.PR * 2 + 12) return;
    if (m.charging[owner] !== null) return; // can't strip a shooter — contest the shot instead
    if (Math.random() < 0.38 * (m.mods[i].steal ?? 1)) {
      m.ball = { state: "held", owner: i, x: m.pos[i].x, y: m.pos[i].y };
      m.lastOwner = i;
      m.mustClear = m.rules.clear;
      m.clock = m.rules.shotClockMs;
      m.emit({ type: "msg", text: `🔒 ${m.names[i]} picks ${m.names[owner]}'s pocket!`, kind: "hype" });
    }
  }

  // No refs: shove whoever is next to you. Shove the ball handler and the ball might pop loose;
  // shove your defender while you have the ball to make space. Whoever gets shoved is dazed briefly.
  function shove(m, i, now) {
    if (!m.rules.shove || m.phase !== "live" || m.shoveCd[i] > now || now < m.stunUntil[i]) return;
    m.shoveCd[i] = now + 1200;
    const j = 1 - i, a = m.pos[i], b = m.pos[j], d = dist(a, b);
    if (d > CFG.PR * 2 + 14) return; // whiffed
    const nx = (b.x - a.x) / (d || 1), ny = (b.y - a.y) / (d || 1);
    m.kb[j] = { x: nx * 9, y: ny * 9 };
    m.stunUntil[j] = now + 380;
    const ball = m.ball;
    if (ball.state === "held" && ball.owner === j) {
      const shooting = m.charging[j] !== null;
      if (Math.random() < (shooting ? 0.45 : 0.22) * (m.mods[i].shove ?? 1)) {
        m.charging[j] = null;
        looseBall(m, b.x, b.y, nx * 7, ny * 7);
        m.lastOwner = j;
        m.emit({ type: "msg", text: `💥 ${m.names[i]} knocks it loose from ${m.names[j]}!`, kind: "hype" });
      } else m.emit({ type: "msg", text: `💥 ${m.names[i]} bodies up ${m.names[j]}`, kind: "info" });
    } else if (ball.state === "held" && ball.owner === i) {
      m.emit({ type: "msg", text: `💥 ${m.names[i]} shoves ${m.names[j]} off`, kind: "info" });
    }
  }

  function step(m, now) {
    if (m.phase === "countdown" || m.phase === "check") {
      if (now >= m.phaseUntil) m.phase = "live"; else return;
    }
    if (m.phase !== "live") return;

    for (const i of [0, 1]) {
      const inp = m.inp[i], p = m.pos[i], kb = m.kb[i];
      if (kb.x || kb.y) { // being shoved
        p.x += kb.x; p.y += kb.y; kb.x *= 0.75; kb.y *= 0.75;
        if (Math.abs(kb.x) + Math.abs(kb.y) < 0.2) { kb.x = 0; kb.y = 0; }
        p.x = Math.max(CFG.PR, Math.min(CFG.W - CFG.PR, p.x));
        p.y = Math.max(CFG.PR + 10, Math.min(CFG.H - CFG.PR, p.y));
      }
      if (now < m.stunUntil[i]) continue;   // dazed
      if (m.charging[i] !== null) continue; // planted while shooting
      const dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        const sp = (m.ball.state === "held" && m.ball.owner === i ? HANDLER_SPEED : SPEED) * (m.mods[i].speed ?? 1);
        p.x += (dx / len) * sp; p.y += (dy / len) * sp;
      }
      p.x = Math.max(CFG.PR, Math.min(CFG.W - CFG.PR, p.x));
      p.y = Math.max(CFG.PR + 10, Math.min(CFG.H - CFG.PR, p.y));
    }
    const [a, b] = m.pos, d = dist(a, b), min = CFG.PR * 2;
    if (d < min && d > 0) { // bodies can't overlap
      const push = (min - d) / 2, nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    }

    const ball = m.ball;
    if (ball.state === "held") {
      const p = m.pos[ball.owner];
      ball.x = p.x + 10; ball.y = p.y + 6;
      if (m.mustClear && dist(p, CFG.HOOP) > CFG.ARC) {
        m.mustClear = false;
        m.emit({ type: "msg", to: ball.owner, text: "Cleared ✔", kind: "info" });
      }
      const c = m.charging[ball.owner];
      if (c !== null && now - c > CFG.METER_MS) shootRelease(m, ball.owner, CFG.METER_MS, now); // needle hit the top
      if (m.rules.shotClockMs && m.ball.state === "held") {
        m.clock -= TICK_MS;
        if (m.clock <= 0 && m.charging[m.ball.owner] === null) { // a shot already going up beats the buzzer
          const o = m.ball.owner;
          m.emit({ type: "msg", text: `⏱ Shot clock! ${m.names[o]} turns it over.`, kind: "warn" });
          resetPossession(m, 1 - o, now);
        }
      }
    } else if (ball.state === "flight") {
      ball.t += TICK_MS / ball.dur;
      const t = Math.min(ball.t, 1);
      ball.x = ball.fx + (CFG.HOOP.x - ball.fx) * t;
      ball.y = ball.fy + (CFG.HOOP.y - ball.fy) * t;
      if (ball.t >= 1) {
        const s = ball.shooter;
        if (ball.make) {
          m.score[s] += ball.pts;
          if (ball.rattle) m.emit({ type: "msg", text: "🎲 Rough rim — it rattles in!", kind: "hype" });
          m.emit({ type: "msg", text: `${m.names[s]} scores ${ball.pts}! ${m.score[0]}–${m.score[1]}`, kind: ball.pts === 2 ? "hype" : "info" });
          if (m.score[s] >= m.winScore && m.score[s] - m.score[1 - s] >= m.rules.winBy) return finish(m, s);
          if (m.score[s] >= m.winScore) m.emit({ type: "msg", text: `Win by ${m.rules.winBy}!`, kind: "warn" });
          resetPossession(m, m.rules.makeItTakeIt ? s : 1 - s, now); // make-it-take-it, or the other player checks it up
        } else {
          const ang = Math.PI / 6 + Math.random() * (Math.PI * 2 / 3); // bounce out toward the court
          const sp = m.rules.roughRim ? 6 + Math.random() * 5 : 5 + Math.random() * 4; // rough rims kick it farther
          looseBall(m, CFG.HOOP.x, CFG.HOOP.y + 12, Math.cos(ang) * sp, Math.sin(ang) * sp);
          m.emit({ type: "msg", text: "Off the rim!", kind: "info" });
        }
      }
    } else if (ball.state === "loose") {
      ball.x += ball.vx; ball.y += ball.vy;
      ball.vx *= 0.93; ball.vy *= 0.93;
      if (ball.x < 8 || ball.x > CFG.W - 8) { ball.vx *= -1; ball.x = Math.max(8, Math.min(CFG.W - 8, ball.x)); }
      if (ball.y < 20 || ball.y > CFG.H - 8) { ball.vy *= -1; ball.y = Math.max(20, Math.min(CFG.H - 8, ball.y)); }
      const reach = [0, 1].map((i) => ({ i, dd: dist(m.pos[i], ball) })).filter((o) => o.dd < CFG.PR + 10).sort((x, y) => x.dd - y.dd);
      if (reach.length) {
        const i = reach[0].i;
        m.mustClear = m.rules.clear && i !== m.lastOwner; // defensive rebound → take it back
        m.ball = { state: "held", owner: i, x: ball.x, y: ball.y };
        m.lastOwner = i;
        m.clock = m.rules.shotClockMs;
        if (m.mustClear) m.emit({ type: "msg", to: i, text: "Rebound! Take it back past the arc.", kind: "warn" });
      }
    }
  }

  // plain data for drawing (and for sending over the network)
  function snapshot(m, now) {
    return {
      score: m.score.slice(),
      pos: m.pos.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
      ball: { state: m.ball.state, owner: m.ball.owner, shooter: m.ball.shooter, x: Math.round(m.ball.x), y: Math.round(m.ball.y), t: m.ball.t ?? 0 },
      charging: m.charging.map((c) => c !== null),
      mustClear: m.mustClear,
      phase: m.phase,
      phaseLeft: Math.max(0, m.phaseUntil - now),
      winner: m.winner,
      winScore: m.winScore,
      stunned: m.stunUntil.map((u) => now < u),
      clock: m.rules.shotClockMs ? Math.max(0, m.clock) : null,
    };
  }

  const api = { CFG, TICK_MS, CHECK, dist, DEFAULT_RULES, createMatch, setInput, shootStart, shootRelease, steal, shove, step, snapshot, finish };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CCEngine = api;
})(typeof self !== "undefined" ? self : this);
