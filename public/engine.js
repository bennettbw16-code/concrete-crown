// Concrete Crown — shared game rules.
// Used by the online server (King of the Court) and in the browser (City Circuit, The Cage, 21).
// Works for 2 players (1v1) or more (every player for themselves, e.g. 21).
(function (root) {
  const CFG = {
    W: 500, H: 470,              // half court, top-down
    HOOP: { x: 250, y: 55 },
    ARC: 200,                    // shots beyond this distance are worth more
    PR: 14,                      // player radius
    WIN_SCORE: 7,
    METER_MS: 1300,              // time for the needle to go from bottom to top of the meter
    // meter zones, bottom to top: red | orange | GREEN | orange | red  (fractions of the meter)
    GREEN: [0.43, 0.57],         // green release window, centered
    ORANGE: 0.12,                // orange band on each side of the green
    PERFECT: 0.5,                // dead center = perfect release
    WIND_SHIFT: 0.11,            // Rooftop: a full-strength gust moves the green zone this far up/down the meter
    HOT_WIDEN: 1.6,              // Pier Park: when the crowd's behind you, your green zone is this much wider
  };
  const TICK_MS = 1000 / 30;
  const SPEED = 5, HANDLER_SPEED = 4.4;
  const CHECK = { x: 250, y: 345 }, DEF_START = { x: 250, y: 265 };
  const DEF_SPOTS = [{ x: 250, y: 265 }, { x: 165, y: 240 }, { x: 335, y: 240 }, { x: 250, y: 205 }];
  const FT_SPOT = { x: 250, y: 205 };
  const LANE_SPOTS = [{ x: 178, y: 118 }, { x: 322, y: 118 }, { x: 178, y: 168 }, { x: 322, y: 168 }];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // House rules. Defaults are the normal game; The Cage and 21 switch some of these.
  const DEFAULT_RULES = {
    clear: true,          // after a defensive rebound/steal you must take it back past the arc
    makeItTakeIt: false,  // after a make, the scorer keeps the ball (otherwise the next player checks it up)
    winBy: 1,             // must win by this many
    shotClockMs: 0,       // 0 = no shot clock
    shove: false,         // allow shoving (no refs)
    roughRim: false,      // harder misses, the odd lucky roll
    points: [1, 2],       // [inside the arc, outside the arc]
    exact: 0,             // 0 = first to winScore; otherwise you must hit exactly this score (21)
    bustTo: 11,           // go over `exact` and you drop back to this
    freeThrows: 0,        // after a made basket, shoot up to this many free throws (1 point each)
    wind: false,          // Rooftop: gusts shift the green zone and push shots and loose balls around
    edge: false,          // Rooftop: no fence — a loose ball that rolls off the roof is a turnover
    gameClockMs: 0,       // Pier Park: play until the clock (the sunset) runs out; highest score wins, tie = next bucket wins
    hype: false,          // Pier Park: 3 makes in a row (no misses) and the crowd gets behind you (wider green zone) until you miss
  };

  // opts: { names:[...], winScore, firstBall (index), countdownMs, mods:[{speed, steal, shove}], rules, now, emit(evt) }
  // emit receives { type: "msg", text, kind, to? } (to = player index for private messages) or { type: "over", winner }
  function createMatch(opts) {
    const n = opts.names.length;
    const fill = (f) => Array.from({ length: n }, f);
    const m = {
      n,
      names: opts.names,
      winScore: opts.winScore || CFG.WIN_SCORE,
      mods: opts.mods || fill(() => ({})),
      rules: { ...DEFAULT_RULES, ...(opts.rules || {}) },
      stunUntil: fill(() => 0),
      kb: fill(() => ({ x: 0, y: 0 })), // knockback from shoves
      shoveCd: fill(() => 0),
      clock: 0,
      emit: opts.emit || (() => {}),
      pos: fill(() => ({ ...CHECK })),
      inp: fill(() => ({})),
      score: fill(() => 0),
      ball: null,
      lastOwner: 0,
      mustClear: false,
      charging: fill(() => null),
      stealCd: fill(() => 0),
      phase: "countdown",
      phaseUntil: 0,
      winner: null,
      ft: null,
      wind: 0,              // -1 (strong headwind: release earlier) .. 1 (tailwind: hold longer)
      streak: fill(() => 0),
      hot: fill(() => false),
      gameClock: (opts.rules && opts.rules.gameClockMs) || 0,
      suddenDeath: false,
    };
    resetPossession(m, opts.firstBall ?? 1, opts.now ?? Date.now(), opts.countdownMs ?? 3000, "countdown");
    return m;
  }

  const others = (m, i) => [...Array(m.n).keys()].filter((j) => j !== i);
  const nearest = (m, i) => others(m, i).sort((a, b) => dist(m.pos[i], m.pos[a]) - dist(m.pos[i], m.pos[b]))[0];
  const nextPlayer = (m, i) => (i + 1) % m.n;

  // Rooftop: a new gust. Shown to players as a direction and a strength from 0 to 4.
  function newGust(m, announce = true) {
    if (!m.rules.wind) return;
    const old = m.wind;
    m.wind = Math.round((Math.random() * 2 - 1) * 4) / 4;
    if (announce && Math.abs(m.wind - old) >= 0.5) m.emit({ type: "msg", text: `🌬 Wind shifts: ${windLabel(m.wind)}`, kind: "info" });
  }
  const windLabel = (w) => (w === 0 ? "calm" : `${w < 0 ? "⬇ hold shorter" : "⬆ hold longer"} (${Math.abs(w * 4)})`);
  const windCenter = (m) => CFG.PERFECT + (m.rules.wind ? m.wind * CFG.WIND_SHIFT : 0);

  function resetPossession(m, offense, now, freezeMs = 900, phase = "check") {
    m.pos[offense] = { ...CHECK };
    let k = 0;
    for (const j of others(m, offense)) m.pos[j] = { ...(m.n === 2 ? DEF_START : DEF_SPOTS[k++ % DEF_SPOTS.length]) };
    m.ball = { state: "held", owner: offense, x: CHECK.x, y: CHECK.y };
    m.lastOwner = offense;
    m.mustClear = false;
    m.charging = m.charging.map(() => null);
    m.clock = m.rules.shotClockMs;
    m.ft = null;
    newGust(m, phase !== "countdown");
    m.phase = phase;
    m.phaseUntil = now + freezeMs;
  }

  // 21: after a make, the scorer steps to the line; everybody else lines up on the lane
  function startFreeThrow(m, s, now, made = 0) {
    m.phase = "ft";
    m.ft = { shooter: s, made };
    m.pos[s] = { ...FT_SPOT };
    let k = 0;
    for (const j of others(m, s)) m.pos[j] = { ...LANE_SPOTS[k++ % LANE_SPOTS.length] };
    m.ball = { state: "held", owner: s, x: FT_SPOT.x, y: FT_SPOT.y };
    m.charging = m.charging.map(() => null);
    m.mustClear = false;
    m.phaseUntil = now + 700; // a beat to set your feet
  }

  function finish(m, winner, reason) {
    if (m.phase === "over") return;
    m.phase = "over";
    m.winner = winner;
    m.emit({ type: "over", winner, reason });
  }

  // returns true if that ended the game
  function addPoints(m, s, pts) {
    m.score[s] += pts;
    const r = m.rules;
    if (m.suddenDeath) { finish(m, s, "wins it in sudden death"); return true; }
    if (r.gameClockMs) return false; // timed games are decided when the clock runs out
    if (r.exact) {
      if (m.score[s] === r.exact) { finish(m, s); return true; }
      if (m.score[s] > r.exact) {
        m.score[s] = r.bustTo;
        m.emit({ type: "msg", text: `💥 ${m.names[s]} busts! Over ${r.exact} — back to ${r.bustTo}.`, kind: "warn" });
      }
      return false;
    }
    const best = Math.max(...others(m, s).map((j) => m.score[j]));
    if (m.score[s] >= m.winScore && m.score[s] - best >= r.winBy) { finish(m, s); return true; }
    if (m.score[s] >= m.winScore) m.emit({ type: "msg", text: `Win by ${r.winBy}!`, kind: "warn" });
    return false;
  }

  // Pier Park crowd: streaks of makes
  function crowdMake(m, s) {
    if (!m.rules.hype) return;
    m.streak[s]++; // your own streak: only your misses end it
    if (m.streak[s] >= 3 && !m.hot[s]) { m.hot[s] = true; m.emit({ type: "msg", text: `🔥 The boardwalk is going wild for ${m.names[s]}! Bigger green zone.`, kind: "hype" }); }
  }
  function crowdMiss(m, s) {
    if (!m.rules.hype) return;
    if (m.hot[s]) m.emit({ type: "msg", text: `${m.names[s]} cools off.`, kind: "info" });
    m.streak[s] = 0; m.hot[s] = false;
  }

  const looseBall = (m, x, y, vx, vy) => { m.ball = { state: "loose", x, y, vx, vy, owner: null }; };
  const offTheRim = (m) => {
    const ang = Math.PI / 6 + Math.random() * (Math.PI * 2 / 3); // bounce out toward the court
    const sp = m.rules.roughRim || m.rules.edge ? 6 + Math.random() * 5 : 5 + Math.random() * 4; // rough rims (and rooftop rims) kick it farther
    looseBall(m, CFG.HOOP.x, CFG.HOOP.y + 12, Math.cos(ang) * sp, Math.sin(ang) * sp);
  };

  function setInput(m, i, inp) {
    m.inp[i] = { up: !!inp.up, down: !!inp.down, left: !!inp.left, right: !!inp.right };
  }

  const canShoot = (m, i, now) =>
    m.ball.state === "held" && m.ball.owner === i && m.charging[i] === null &&
    (m.phase === "live" || (m.phase === "ft" && now >= m.phaseUntil));

  function shootStart(m, i, now) {
    if (canShoot(m, i, now)) m.charging[i] = now;
  }

  // the meter's verdict on a release
  function releaseQuality(v, center = CFG.PERFECT, widen = 1) {
    const half = ((CFG.GREEN[1] - CFG.GREEN[0]) / 2) * widen, g0 = center - half, g1 = center + half;
    if (Math.abs(v - center) < 0.015 * widen) return { label: "PERFECT release", q: "perfect" };
    if (v >= g0 && v <= g1) return { label: "Good release", q: "green" };
    if (v >= g0 - CFG.ORANGE && v <= g1 + CFG.ORANGE) return { label: v < g0 ? "Early" : "Late", q: "orange" };
    return { label: v < g0 ? "Way early" : "Way late", q: "red" };
  }

  // holdMs: how long the player held shoot (as they saw it). Capped by what we measured, plus a little lag allowance.
  function shootRelease(m, i, holdMs, now) {
    const start = m.charging[i];
    if ((m.phase !== "live" && m.phase !== "ft") || start === null || m.ball.state !== "held" || m.ball.owner !== i) return;
    m.charging[i] = null;
    const hold = Math.max(0, Math.min(Number(holdMs) || 0, now - start + 150, CFG.METER_MS));
    const v = hold / CFG.METER_MS;
    const me = m.pos[i];
    const d = dist(me, CFG.HOOP);
    const { label, q } = releaseQuality(v, windCenter(m), (m.rules.hype && m.hot[i] ? CFG.HOT_WIDEN : 1) * (m.mods[i].shoot ?? 1)); // better shooters get a slightly wider green

    if (m.phase === "ft") { // free throw: just you and the meter
      const chance = { perfect: 0.98, green: 0.9, orange: 0.35, red: 0.08 }[q];
      m.ball = { state: "flight", shooter: i, make: Math.random() < chance, pts: 1, ft: true, fx: me.x, fy: me.y, x: me.x, y: me.y, t: 0, dur: 650, drift: m.rules.wind ? m.wind : 0 };
      m.emit({ type: "msg", to: i, text: label, kind: "info" });
      return;
    }
    if (m.mustClear) { m.emit({ type: "msg", to: i, text: "Take it back past the arc first!", kind: "warn" }); return; }

    const j = nearest(m, i), opp = m.pos[j];
    const pts = d > CFG.ARC ? m.rules.points[1] : m.rules.points[0];
    const defDist = dist(me, opp);
    const contested = defDist < 45 && dist(opp, CFG.HOOP) < d;

    let chance = d < 45 ? 0.92 : { perfect: 0.97, green: 0.9, orange: 0.3, red: 0.08 }[q];
    if (d > CFG.ARC) chance *= 0.85;
    if (d > CFG.ARC + 60) chance *= 0.6;
    if (contested) chance *= 0.55;
    if (m.rules.roughRim) chance *= 0.92;

    if (contested && defDist < 28 && Math.random() < 0.25) {
      looseBall(m, me.x, me.y, (me.x - opp.x) * 0.3, (me.y - opp.y) * 0.3);
      m.lastOwner = i;
      m.emit({ type: "msg", text: `🚫 BLOCKED by ${m.names[j]}!`, kind: "hype" });
      return;
    }

    let make = Math.random() < chance, rattle = false;
    if (!make && m.rules.roughRim && Math.random() < chance * 0.15) { make = true; rattle = true; } // a lucky roll on a rough rim
    m.ball = { state: "flight", shooter: i, make, rattle, pts, fx: me.x, fy: me.y, x: me.x, y: me.y, t: 0, dur: 450 + d * 1.6, drift: m.rules.wind ? m.wind : 0 };
    m.lastOwner = i;
    m.emit({ type: "msg", to: i, text: `${d < 45 ? "Layup" : label}${contested ? " (contested)" : ""}`, kind: "info" });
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
    const j = nearest(m, i), a = m.pos[i], b = m.pos[j], d = dist(a, b);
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
    if (m.phase !== "live" && m.phase !== "ft") return;
    if (m.rules.gameClockMs && !m.suddenDeath && m.phase === "live") {
      m.gameClock -= TICK_MS;
      if (m.gameClock <= 0 && m.ball.state !== "flight") { // a shot in the air gets to land
        m.gameClock = 0;
        const top = Math.max(...m.score), leaders = m.score.map((v, j) => (v === top ? j : -1)).filter((j) => j >= 0);
        if (leaders.length === 1) return finish(m, leaders[0], "wins at sundown");
        m.suddenDeath = true;
        m.emit({ type: "msg", text: "🌙 Tied at sundown — next bucket wins!", kind: "big" });
      }
    }

    if (m.phase === "live") {
      for (let i = 0; i < m.n; i++) {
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
      for (let i = 0; i < m.n; i++) for (let j = i + 1; j < m.n; j++) { // bodies can't overlap
        const a = m.pos[i], b = m.pos[j], d = dist(a, b), min = CFG.PR * 2;
        if (d < min && d > 0) {
          const push = (min - d) / 2, nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
          a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        }
      }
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
      if (m.phase === "live" && m.rules.shotClockMs && m.ball.state === "held") {
        m.clock -= TICK_MS;
        if (m.clock <= 0 && m.charging[m.ball.owner] === null) { // a shot already going up beats the buzzer
          const o = m.ball.owner;
          m.emit({ type: "msg", text: `⏱ Shot clock! ${m.names[o]} turns it over.`, kind: "warn" });
          resetPossession(m, nextPlayer(m, o), now);
        }
      }
    } else if (ball.state === "flight") {
      ball.t += TICK_MS / ball.dur;
      const t = Math.min(ball.t, 1);
      ball.x = ball.fx + (CFG.HOOP.x - ball.fx) * t + Math.sin(Math.PI * t) * (ball.drift || 0) * 28; // the wind bends it
      ball.y = ball.fy + (CFG.HOOP.y - ball.fy) * t;
      if (ball.t >= 1) {
        const s = ball.shooter;
        newGust(m, false); // the windsock shows it; only possession changes get announced
        if (ball.ft) { // free throw result
          if (ball.make) {
            m.emit({ type: "msg", text: `${m.names[s]} hits the free throw ${scoreLine(m, s, 1)}`, kind: "info" });
            if (addPoints(m, s, 1)) return;
            const made = m.ft.made + 1;
            if (made >= m.rules.freeThrows) {
              m.emit({ type: "msg", text: `${m.names[s]} goes ${made} for ${made} — ball back at the top`, kind: "hype" });
              resetPossession(m, s, now);
            } else startFreeThrow(m, s, now, made);
          } else {
            m.emit({ type: "msg", text: "Free throw off the rim — live ball!", kind: "warn" });
            m.phase = "live"; m.ft = null; m.lastOwner = s;
            offTheRim(m);
          }
          return;
        }
        if (ball.make) crowdMake(m, s); else crowdMiss(m, s);
        if (ball.make) {
          if (ball.rattle) m.emit({ type: "msg", text: "🎲 Rough rim — it rattles in!", kind: "hype" });
          const big = ball.pts === m.rules.points[1];
          if (!(m.rules.exact && m.rules.exact - m.score[s] < m.rules.points[0]))
            m.emit({ type: "msg", text: `${m.names[s]} scores ${ball.pts}! ${scoreLine(m, s, ball.pts)}`, kind: big ? "hype" : "info" });
          const need = m.rules.exact ? m.rules.exact - m.score[s] : Infinity;
          if (need < m.rules.points[0]) {
            // 21: you can't win with a bucket from here, only at the line — the bucket just earns the free throws
            m.emit({ type: "msg", text: `${m.names[s]} needs ${need} — bucket doesn't count, win it at the line!`, kind: "warn" });
          } else if (addPoints(m, s, ball.pts)) return;
          if (m.rules.freeThrows) startFreeThrow(m, s, now);
          else resetPossession(m, m.rules.makeItTakeIt ? s : nextPlayer(m, s), now); // make-it-take-it, or the next player checks it up
        } else {
          offTheRim(m);
          m.emit({ type: "msg", text: "Off the rim!", kind: "info" });
        }
      }
    } else if (ball.state === "loose") {
      if (m.rules.wind) ball.vx += m.wind * 0.3; // the wind carries it
      ball.x += ball.vx; ball.y += ball.vy;
      ball.vx *= 0.93; ball.vy *= 0.93;
      if (m.rules.edge && (ball.x < 8 || ball.x > CFG.W - 8 || ball.y > CFG.H - 8)) {
        // off the roof: whoever touched it last loses it
        const to = m.n === 2 ? 1 - m.lastOwner : nextPlayer(m, m.lastOwner);
        m.emit({ type: "msg", text: `🏙 Over the edge! ${m.names[m.lastOwner]} loses it — ${m.names[to]}'s ball.`, kind: "warn" });
        resetPossession(m, to, now);
        return;
      }
      if (ball.x < 8 || ball.x > CFG.W - 8) { ball.vx *= -1; ball.x = Math.max(8, Math.min(CFG.W - 8, ball.x)); }
      if (ball.y < 20 || ball.y > CFG.H - 8) { ball.vy *= -1; ball.y = Math.max(20, Math.min(CFG.H - 8, ball.y)); }
      const reach = [...Array(m.n).keys()].map((i) => ({ i, dd: dist(m.pos[i], ball) })).filter((o) => o.dd < CFG.PR + 10).sort((x, y) => x.dd - y.dd);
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

  // the "scores" line: 1v1 shows the score after the bucket; free-for-all shows the scorer's new total
  function scoreLine(m, s, pts) {
    if (m.n === 2) {
      const sc = m.score.slice(); sc[s] += pts;
      return `${sc[0]}–${sc[1]}`;
    }
    return `(${m.score[s] + pts})`;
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
      ft: m.ft ? { ...m.ft } : null,
      wind: m.rules.wind ? m.wind : null,
      hot: m.hot.slice(),
      gameClock: m.rules.gameClockMs ? Math.max(0, m.gameClock) : null,
      gameClockTotal: m.rules.gameClockMs || null,
      suddenDeath: m.suddenDeath,
    };
  }

  const api = { windCenter, CFG, TICK_MS, CHECK, FT_SPOT, dist, DEFAULT_RULES, createMatch, setInput, shootStart, shootRelease, steal, shove, step, snapshot, finish };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CCEngine = api;
})(typeof self !== "undefined" ? self : this);
