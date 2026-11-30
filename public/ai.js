// Concrete Crown — CPU opponent for City Circuit.
// profile: {
//   reaction   ms between decisions (lower = sharper)
//   accuracy   spread of the shot release around dead center (lower = better shooter)
//   aggression chance to go for a steal each time they're in reach
//   gap        how tight they guard (px in front of the ball handler)
//   range      "inside" | "mid" | "deep" | "mixed": where they like to shoot from
//   patience   ms they'll wait for an open look before shooting anyway
//   shove      (Cage rules) chance to throw a shoulder when they're tight with the other player
// }
(function (root) {
  const E = root.CCEngine, { CFG, dist } = E;

  function gauss() { // standard normal
    let u = 0, v = 0;
    while (!u) u = Math.random();
    while (!v) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  const clampToCourt = (p) => ({ x: Math.max(30, Math.min(CFG.W - 30, p.x)), y: Math.max(40, Math.min(CFG.H - 30, p.y)) });

  function pickSpot(profile, force) {
    const range = force || (profile.range === "mixed" ? ["inside", "mid", "deep"][Math.floor(Math.random() * 3)] : profile.range);
    const r = { inside: [50, 120], mid: [130, 190], deep: [212, 245] }[range];
    const radius = r[0] + Math.random() * (r[1] - r[0]);
    const ang = Math.PI * (0.12 + Math.random() * 0.76); // somewhere in front of the hoop
    return clampToCourt({ x: CFG.HOOP.x + Math.cos(ang) * radius, y: CFG.HOOP.y + Math.sin(ang) * radius });
  }

  function createCPU(profile) {
    const st = { next: 0, target: null, patienceUntil: 0, hold: 0 };

    function steer(m, i, goal) {
      const me = m.pos[i], dz = 6;
      E.setInput(m, i, {
        left: goal.x < me.x - dz, right: goal.x > me.x + dz,
        up: goal.y < me.y - dz, down: goal.y > me.y + dz,
      });
    }

    return function think(m, i, now) {
      if (m.phase !== "live" && m.phase !== "ft") { E.setInput(m, i, {}); st.target = null; return; }
      const me = m.pos[i], b = m.ball;
      // the closest other player (in 1v1, simply the opponent)
      let oppIdx = -1;
      for (let j = 0; j < m.pos.length; j++) if (j !== i && (oppIdx < 0 || dist(me, m.pos[j]) < dist(me, m.pos[oppIdx]))) oppIdx = j;
      const opp = m.pos[oppIdx];

      // mid-shot: let go when the planned hold time is reached
      if (m.charging[i] !== null) {
        const held = now - m.charging[i];
        if (held >= st.hold) E.shootRelease(m, i, held, now);
        return;
      }
      // free throws (21): the shooter takes a breath and shoots; everyone else waits on the lane
      if (m.phase === "ft") {
        E.setInput(m, i, {});
        if (m.ft && m.ft.shooter === i && b.state === "held" && now >= m.phaseUntil + profile.reaction) {
          E.shootStart(m, i, now);
          st.hold = CFG.METER_MS * Math.max(0.05, Math.min(1, E.windCenter(m) + gauss() * profile.accuracy * 0.8));
        }
        return;
      }
      if (now < st.next) return;
      st.next = now + profile.reaction * (0.7 + Math.random() * 0.6);

      if (b.state === "held" && b.owner === i) {
        // ---- offense ----
        if (m.mustClear) {
          const dx = me.x - CFG.HOOP.x, dy = me.y - CFG.HOOP.y, L = Math.hypot(dx, dy) || 1;
          return steer(m, i, clampToCourt({ x: CFG.HOOP.x + (dx / L) * (CFG.ARC + 35), y: CFG.HOOP.y + (dy / L) * (CFG.ARC + 35) }));
        }
        // 21: count before you shoot — needing exactly 2 means no 3s; needing 1 means take the easiest bucket
        const need = m.rules.exact ? m.rules.exact - m.score[i] : Infinity;
        // Pier Park: late in a timed game, chase 2s when behind and run the shot clock down when ahead
        const late = m.rules.gameClockMs && m.gameClock < 20000;
        const diff = m.score[i] - Math.max(...m.score.filter((_, j) => j !== i));
        const force = need <= 2 ? "inside" : late && diff < -1 && !m.suddenDeath ? "deep" : null;
        if (st.target && force && dist(st.target, CFG.HOOP) > CFG.ARC - 20) st.target = null;
        if (!st.target) { st.target = pickSpot(profile, force); st.patienceUntil = now + profile.patience; }
        const dHoop = dist(me, CFG.HOOP);
        const open = dist(me, opp) > 48 || dist(opp, CFG.HOOP) > dHoop;
        const atSpot = dist(me, st.target) < 16;
        if (m.rules.shove && dist(me, opp) < 34 && Math.random() < (profile.shove || 0) * 0.6) E.shove(m, i, now); // make some space
        const clockLow = m.rules.shotClockMs && m.clock < 2200;
        const wouldBust = (need === 2 && dHoop > CFG.ARC) || (late && diff > 0 && m.rules.shotClockMs && m.clock > 3000 && dHoop > 42);
        if (!wouldBust && (dHoop < 42 || clockLow || (atSpot && (open || now > st.patienceUntil)))) {
          E.setInput(m, i, {});
          E.shootStart(m, i, now);
          // aim for dead center, with a miss spread that depends on the shooter
          st.hold = CFG.METER_MS * Math.max(0.05, Math.min(1, E.windCenter(m) + gauss() * profile.accuracy));
          st.target = null;
          return;
        }
        if (!open && Math.random() < 0.25) { st.target = pickSpot(profile, force); } // shake the defender
        return steer(m, i, st.target);
      }

      st.target = null;
      if (b.state === "held") {
        // ---- defense: stay between the ball and the hoop ----
        const h = m.pos[b.owner];
        if (m.charging[b.owner] !== null) return steer(m, i, h); // close out on the shooter
        // free-for-all: if someone else is already guarding the ball, help near the rim for the rebound
        const helper = m.pos.some((p, j) => j !== i && j !== b.owner && dist(p, h) < dist(me, h) - 10);
        if (helper) return steer(m, i, { x: CFG.HOOP.x + (h.x - CFG.HOOP.x) * 0.35, y: CFG.HOOP.y + 60 + (h.y - CFG.HOOP.y) * 0.2 });
        const dx = CFG.HOOP.x - h.x, dy = CFG.HOOP.y - h.y, L = Math.hypot(dx, dy) || 1;
        const gap = m.mustClear ? profile.gap + 25 : profile.gap; // sag off while they clear it
        steer(m, i, { x: h.x + (dx / L) * gap, y: h.y + (dy / L) * gap });
        if (dist(me, h) < CFG.PR * 2 + 10) {
          if (m.rules.shove && Math.random() < (profile.shove || 0)) E.shove(m, i, now);
          else if (Math.random() < profile.aggression) E.steal(m, i, now);
        }
      } else if (b.state === "loose") {
        steer(m, i, b);
      } else {
        // ball in the air: crash the boards
        steer(m, i, { x: CFG.HOOP.x + (me.x - CFG.HOOP.x) * 0.3, y: CFG.HOOP.y + 75 });
      }
    };
  }

  root.CCAI = { createCPU };
})(self);
