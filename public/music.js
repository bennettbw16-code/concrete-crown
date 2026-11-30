// Concrete Crown — original background music, synthesized live in the browser (no audio files).
// Each page calls CCMusic.init("<track>"). A ♪ button in the header turns music on/off (remembered).
// Browsers only allow sound after you interact with the page, so music starts on your first click or key press.
(function (root) {
  // ---------- Tracks ----------
  // drums: 16 steps per bar ("x" hit, "X" accent, "r" hi-hat roll, "." rest); one string = every bar, or one per bar.
  // chords: notes (MIDI numbers) per bar; chordRhythm: where in the bar they're struck.
  // bass / lead: per bar, a list of [step, midi note, length in steps].
  const TRACKS = {
    home: { // lo-fi boom bap
      bpm: 84, swing: 0.18, cutoff: 2600, crackle: true, vol: 1.3,
      drums: { kick: "x.....x...x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x." },
      chords: [[50, 53, 57, 60, 64], [55, 59, 64, 65, 69], [48, 52, 55, 59, 62], [45, 48, 52, 55, 59]],
      chordInst: "rhodes", chordRhythm: "x.........x.....",
      bassInst: "pluck",
      bass: [[[0, 38, 6], [7, 38, 2], [10, 45, 4]], [[0, 43, 6], [8, 43, 3], [11, 41, 3]], [[0, 36, 6], [7, 36, 2], [10, 43, 4]], [[0, 33, 6], [8, 40, 2], [12, 45, 3]]],
      leadInst: "bell",
      lead: [[[4, 69, 2], [6, 72, 2], [10, 74, 4]], [[2, 71, 2], [4, 69, 4]], [[0, 67, 4], [8, 64, 4]], [[4, 69, 6]]],
    },
    koc: { // trap, half-time
      bpm: 140, swing: 0, cutoff: 9000, vol: 0.34,
      drums: { kick: "x.......x.x.....", snare: "........x.......", hat: ["x.x.x.x.x.x.x.x.", "x.x.x.x.x.x.xrx.", "x.x.x.x.x.x.x.x.", "x.xrx.x.x.x.rrr."], ohat: "......x.......x." },
      chords: [[53, 56, 60], [49, 53, 56], [51, 55, 58], [48, 52, 55]],
      chordInst: "pad", chordRhythm: "x...............",
      bassInst: "808",
      bass: [[[0, 29, 6], [8, 29, 2], [10, 32, 5]], [[0, 25, 6], [8, 25, 2], [11, 25, 4]], [[0, 27, 6], [8, 27, 2], [10, 30, 5]], [[0, 24, 6], [8, 24, 2], [12, 31, 3]]],
      leadInst: "bell",
      lead: [[[0, 77, 2], [3, 72, 2], [6, 68, 2], [10, 72, 2], [12, 75, 3]], [[0, 73, 2], [3, 68, 2], [6, 65, 2], [10, 68, 4]], [[0, 75, 2], [3, 70, 2], [6, 67, 2], [10, 70, 2], [12, 74, 3]], [[0, 72, 3], [4, 76, 3], [8, 79, 6]]],
    },
    circuit: { // jazzy boom bap
      bpm: 92, swing: 0.12, cutoff: 5000, vol: 0.9,
      drums: { kick: "x......x.xx.....", snare: "....x.......x...", hat: "x.xxx.x.x.xxx.x.", rim: "..............x." },
      chords: [[48, 51, 55, 58, 62], [53, 56, 60, 63, 67], [56, 60, 63, 67], [55, 59, 62, 65]],
      chordInst: "piano", chordRhythm: "x.....x...x.....",
      bassInst: "synth",
      bass: [[[0, 36, 3], [4, 36, 2], [7, 39, 2], [10, 43, 3]], [[0, 41, 3], [4, 41, 2], [7, 44, 2], [10, 48, 3]], [[0, 44, 3], [4, 44, 2], [7, 43, 2], [10, 41, 3]], [[0, 43, 4], [6, 43, 2], [8, 47, 2], [12, 43, 3]]],
      leadInst: "brass",
      lead: [[[0, 67, 2], [2, 70, 2], [4, 72, 4]], [], [[0, 72, 2], [2, 70, 2], [4, 67, 4]], [[8, 71, 2], [10, 74, 4]]],
    },
    cage: { // dark and gritty
      bpm: 95, swing: 0.05, cutoff: 4200, vol: 0.75,
      drums: { kick: "x..x..x...x..x..", snare: "....x.......x...", hat: "xxxxxxxxxxxxxxxx", clank: ["..x.......x.x...", "..x.......x.....", "..x.......x.x...", "..x...x...x.x.x."] },
      chords: [[52, 55, 59], [48, 52, 55], [52, 55, 59], [47, 51, 54]],
      chordInst: "darkpad", chordRhythm: "x...............",
      bassInst: "dist",
      bass: [[[0, 28, 3], [3, 28, 3], [6, 31, 2], [8, 28, 3], [11, 34, 2], [13, 33, 3]], [[0, 28, 3], [3, 28, 3], [6, 31, 2], [8, 28, 3], [11, 31, 2], [13, 30, 3]], [[0, 28, 3], [3, 28, 3], [6, 31, 2], [8, 28, 3], [11, 34, 2], [13, 33, 3]], [[0, 35, 3], [3, 35, 3], [6, 34, 2], [8, 33, 3], [11, 31, 2], [13, 30, 3]]],
      leadInst: "bell",
      lead: [[[0, 76, 6]], [[8, 75, 8]], [[0, 76, 6]], [[8, 78, 4], [12, 75, 4]]],
    },
    rooftop: { // sunset chill
      bpm: 80, swing: 0.2, cutoff: 3200, crackle: true, vol: 1.7,
      drums: { kick: "x.........x.....", rim: "....x.......x...", hat: "..x...x...x...x." },
      chords: [[53, 57, 60, 64, 67], [52, 55, 59, 62], [50, 53, 57, 60, 64], [48, 52, 55, 59, 62]],
      chordInst: "pad", chordRhythm: "x...............",
      bassInst: "pluck",
      bass: [[[0, 41, 8], [10, 41, 4]], [[0, 40, 8], [10, 40, 4]], [[0, 38, 8], [10, 38, 4]], [[0, 36, 8], [10, 43, 4]]],
      leadInst: "pluck",
      lead: [
        [[0, 65, 2], [2, 69, 2], [4, 72, 2], [6, 76, 2], [8, 72, 2], [10, 69, 2], [12, 72, 2], [14, 74, 2]],
        [[0, 64, 2], [2, 67, 2], [4, 71, 2], [6, 74, 2], [8, 71, 2], [10, 67, 2], [12, 71, 2], [14, 72, 2]],
        [[0, 62, 2], [2, 65, 2], [4, 69, 2], [6, 72, 2], [8, 69, 2], [10, 65, 2], [12, 69, 2], [14, 71, 2]],
        [[0, 60, 2], [2, 64, 2], [4, 67, 2], [6, 71, 2], [8, 74, 2], [10, 71, 2], [12, 67, 2], [14, 64, 2]],
      ],
    },
    pier: { // summer sunset groove: offbeat keys, steel-drum-ish bells, shaker
      bpm: 96, swing: 0.14, cutoff: 6000, vol: 1.1,
      drums: { kick: "x.......x.....x.", rim: "....x.......x...", hat: "xxxxxxxxxxxxxxxx" },
      chords: [[48, 52, 55, 59], [45, 48, 52, 55], [53, 57, 60, 64], [55, 59, 62, 65]],
      chordInst: "piano", chordRhythm: "..x...x...x...x.",
      bassInst: "pluck",
      bass: [[[0, 36, 3], [4, 43, 2], [6, 36, 2], [10, 40, 2], [12, 43, 3]], [[0, 33, 3], [4, 40, 2], [6, 33, 2], [10, 36, 2], [12, 40, 3]], [[0, 41, 3], [4, 48, 2], [6, 41, 2], [10, 45, 2], [12, 48, 3]], [[0, 43, 3], [4, 50, 2], [6, 43, 2], [10, 47, 2], [12, 38, 3]]],
      leadInst: "bell",
      lead: [[[0, 76, 2], [3, 79, 2], [6, 76, 2], [8, 72, 4]], [[2, 72, 2], [4, 76, 2], [6, 74, 6]], [[0, 77, 2], [3, 81, 2], [6, 77, 2], [8, 76, 4]], [[0, 74, 2], [3, 71, 2], [6, 74, 2], [8, 79, 6]]],
    },
    twentyone: { // funky
      bpm: 102, swing: 0.1, cutoff: 7000, vol: 0.85,
      drums: { kick: "x..x..x.x.....x.", clap: "....x.......x...", hat: "xxxxxxxxxxxxxxxx", ohat: "......x.......x." },
      chords: [[52, 55, 59, 62], [57, 61, 64, 67], [52, 55, 59, 62], [57, 61, 64, 67]],
      chordInst: "organ", chordRhythm: "..x...x...x...x.",
      bassInst: "funk",
      bass: [
        [[0, 40, 2], [3, 40, 1], [4, 52, 1], [6, 40, 2], [8, 43, 1], [10, 45, 2], [12, 47, 2], [14, 52, 1]],
        [[0, 45, 2], [3, 45, 1], [4, 57, 1], [6, 45, 2], [8, 48, 1], [10, 50, 2], [12, 52, 2], [14, 45, 1]],
        [[0, 40, 2], [3, 40, 1], [4, 52, 1], [6, 40, 2], [8, 43, 1], [10, 45, 2], [12, 43, 2], [14, 42, 1]],
        [[0, 45, 2], [3, 45, 1], [4, 57, 1], [6, 45, 2], [8, 52, 1], [10, 50, 2], [12, 48, 2], [14, 47, 1]],
      ],
      leadInst: "brass",
      lead: [[], [[0, 76, 1], [2, 79, 1], [4, 76, 2]], [], [[8, 74, 1], [10, 76, 1], [12, 79, 3]]],
    },
    dunk: { // hype
      bpm: 112, swing: 0, cutoff: 9000, vol: 1.0,
      drums: { kick: "x...x...x...x...", clap: "....x.......x...", hat: ".x.x.x.x.x.x.x.x", snare: ["................", "................", "................", "........x.x.xxxx"] },
      chords: [[58, 62, 65], [56, 60, 63], [55, 58, 62], [53, 57, 60]],
      chordInst: "brass", chordRhythm: "x..x..x.........",
      bassInst: "synth",
      bass: [34, 32, 31, 29].map((r) => [0, 2, 4, 6, 8, 10, 12, 14].map((s) => [s, s % 4 ? r + 12 : r, 1])),
      leadInst: "brass",
      lead: [[], [], [], [[0, 70, 2], [2, 70, 2], [4, 72, 2], [6, 74, 4], [12, 77, 4]]],
    },
  };

  // ---------- Audio engine ----------
  let A = null, out = null, noiseBuf = null;
  const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function makeNoise(ac) {
    const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function g(v, t) { const n = A.createGain(); n.gain.setValueAtTime(v, t); return n; }
  function decay(node, t, peak, len, attack = 0.002) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.linearRampToValueAtTime(peak, t + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, t + attack + len);
  }
  function osc(type, f, t, end) { const o = A.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(end + 0.05); return o; }
  function noise(t, end) { const s = A.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(t, Math.random() * 0.5); s.stop(end + 0.05); return s; }
  function filt(type, f, q = 0.7) { const n = A.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
  const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; };
  let drive = null;
  function distCurve() {
    if (drive) return drive;
    drive = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; drive[i] = Math.tanh(x * 3.5); }
    return drive;
  }

  const INST = {
    kick(t, v) {
      const o = osc("sine", 150, t, t + 0.4), a = A.createGain();
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      decay(a, t, 0.95 * v, 0.38); chain(o, a, out);
    },
    snare(t, v) {
      const n = noise(t, t + 0.25), a = A.createGain(); decay(a, t, 0.45 * v, 0.18);
      chain(n, filt("bandpass", 1800, 0.8), a, out);
      const o = osc("triangle", 190, t, t + 0.15), b = A.createGain();
      o.frequency.exponentialRampToValueAtTime(140, t + 0.1); decay(b, t, 0.3 * v, 0.1); chain(o, b, out);
    },
    clap(t, v) {
      const n = noise(t, t + 0.35), a = A.createGain();
      a.gain.setValueAtTime(0.0001, t);
      for (const d of [0, 0.011, 0.022]) { a.gain.linearRampToValueAtTime(0.5 * v, t + d + 0.001); a.gain.exponentialRampToValueAtTime(0.05, t + d + 0.01); }
      a.gain.linearRampToValueAtTime(0.45 * v, t + 0.034); a.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      chain(n, filt("bandpass", 1300, 1.2), a, out);
    },
    hat(t, v, open) {
      const n = noise(t, t + 0.3), a = A.createGain(); decay(a, t, 0.16 * v, open ? 0.22 : 0.04);
      chain(n, filt("highpass", 7500), a, out);
    },
    rim(t, v) {
      const o = osc("square", 1650, t, t + 0.06), a = A.createGain(); decay(a, t, 0.12 * v, 0.04);
      chain(o, filt("bandpass", 1700, 3), a, out);
    },
    clank(t, v) { // metallic hit for the Cage
      const a = A.createGain(); decay(a, t, 0.08 * v, 0.18);
      const f = filt("bandpass", 2600, 6); chain(f, a, out);
      for (const r of [1, 1.47, 2.09]) osc("square", 540 * r, t, t + 0.2).connect(f);
    },
    bass(type, t, m, dur, v) {
      const end = t + dur, a = A.createGain();
      if (type === "808") {
        const o = osc("sine", freq(m) * 1.5, t, end + 0.15); o.frequency.exponentialRampToValueAtTime(freq(m), t + 0.04);
        a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.85 * v, t + 0.005);
        a.gain.setValueAtTime(0.75 * v, end); a.gain.exponentialRampToValueAtTime(0.0001, end + 0.15);
        const sh = A.createWaveShaper(); sh.curve = distCurve();
        chain(o, sh, a, out);
      } else if (type === "pluck") {
        const o = osc("triangle", freq(m), t, end + 0.2), lp = filt("lowpass", 900);
        decay(a, t, 0.55 * v, Math.max(0.25, dur)); chain(o, lp, a, out);
      } else { // synth / funk / dist: saw through a filter that snaps shut
        const o = osc("sawtooth", freq(m), t, end + 0.1), lp = filt("lowpass", type === "funk" ? 2600 : 1800, type === "funk" ? 6 : 2);
        lp.frequency.setValueAtTime(type === "funk" ? 2600 : 1800, t);
        lp.frequency.exponentialRampToValueAtTime(type === "dist" ? 500 : 260, t + Math.min(0.18, dur));
        a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime((type === "dist" ? 0.3 : 0.4) * v, t + 0.006);
        a.gain.setValueAtTime((type === "dist" ? 0.25 : 0.3) * v, end); a.gain.exponentialRampToValueAtTime(0.0001, end + 0.08);
        if (type === "dist") { const sh = A.createWaveShaper(); sh.curve = distCurve(); chain(o, sh, lp, a, out); }
        else chain(o, lp, a, out);
      }
    },
    chord(type, t, notes, dur, v) {
      const end = t + dur;
      for (const m of notes) {
        const a = A.createGain(), f = freq(m);
        if (type === "rhodes") {
          const o1 = osc("sine", f, t, end + 0.5), o2 = osc("sine", f * 2, t, end + 0.5), b = g(0.18, t);
          a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.09 * v, t + 0.01);
          a.gain.exponentialRampToValueAtTime(0.04 * v, t + 0.6); a.gain.setValueAtTime(0.04 * v, end); a.gain.exponentialRampToValueAtTime(0.0001, end + 0.45);
          o1.connect(a); chain(o2, b, a); a.connect(out);
        } else if (type === "piano") {
          const o1 = osc("triangle", f, t, end + 0.4), o2 = osc("sine", f * 2, t, end + 0.4), b = g(0.25, t);
          decay(a, t, 0.08 * v, Math.min(1.2, dur + 0.3)); o1.connect(a); chain(o2, b, a); a.connect(out);
        } else if (type === "pad" || type === "darkpad") {
          const lp = filt("lowpass", type === "darkpad" ? 700 : 1400);
          for (const det of [-6, 6]) { const o = osc("sawtooth", f, t, end + 0.8); o.detune.value = det; o.connect(lp); }
          a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.035 * v, t + 0.4);
          a.gain.setValueAtTime(0.035 * v, end); a.gain.linearRampToValueAtTime(0.0001, end + 0.7);
          chain(lp, a, out);
        } else if (type === "organ") {
          for (const [r, lv] of [[1, 1], [2, 0.5], [3, 0.3]]) { const o = osc("sine", f * r, t, t + 0.25), b = g(lv, t); chain(o, b, a); }
          decay(a, t, 0.07 * v, 0.16, 0.004); a.connect(out);
        } else if (type === "brass") {
          const o = osc("sawtooth", f, t, end + 0.1), lp = filt("lowpass", 600, 1.5);
          lp.frequency.setValueAtTime(600, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.04); lp.frequency.exponentialRampToValueAtTime(1100, t + 0.2);
          a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.07 * v, t + 0.02);
          a.gain.setValueAtTime(0.06 * v, Math.max(t + 0.02, end - 0.02)); a.gain.exponentialRampToValueAtTime(0.0001, end + 0.08);
          chain(o, lp, a, out);
        }
      }
    },
    lead(type, t, m, dur, v) {
      const f = freq(m), a = A.createGain();
      if (type === "bell") {
        const o1 = osc("sine", f, t, t + 1.4), o2 = osc("sine", f * 2.76, t, t + 0.5), b = g(0.35, t);
        decay(a, t, 0.08 * v, 1.2); o1.connect(a); chain(o2, b, a); a.connect(out);
      } else if (type === "pluck") {
        const o = osc("sawtooth", f, t, t + 0.6), lp = filt("lowpass", 3000);
        lp.frequency.setValueAtTime(3000, t); lp.frequency.exponentialRampToValueAtTime(400, t + 0.25);
        decay(a, t, 0.06 * v, 0.45); chain(o, lp, a, out);
      } else INST.chord("brass", t, [m], dur, v * 0.9);
    },
    crackle(t) {
      if (Math.random() > 0.35) return;
      const n = noise(t, t + 0.02), a = A.createGain(); decay(a, t, 0.02 + Math.random() * 0.04, 0.008);
      chain(n, filt("highpass", 2500), a, out);
    },
  };

  // ---------- Sequencer ----------
  const at = (pat, bar) => (Array.isArray(pat) ? pat[bar % pat.length] : pat);
  function scheduleStep(tr, bar, s, t, spb) {
    for (const [name, pat] of Object.entries(tr.drums)) {
      const c = at(pat, bar)[s];
      if (!c || c === ".") continue;
      const v = c === "X" ? 1.15 : 1;
      if (name === "hat" && c === "r") { for (let k = 0; k < 3; k++) INST.hat(t + (k * spb) / 3, 0.8, false); continue; }
      if (name === "hat") INST.hat(t, v * (s % 4 === 0 ? 1 : 0.7), false);
      else if (name === "ohat") INST.hat(t, v, true);
      else INST[name](t, v);
    }
    const chordPat = tr.chordRhythm;
    if (chordPat[s] === "x") {
      let len = 1; while (s + len < 16 && chordPat[s + len] !== "x") len++;
      INST.chord(tr.chordInst, t, tr.chords[bar % tr.chords.length], len * spb * 0.95, 1);
    }
    for (const [st, m, len] of tr.bass[bar % tr.bass.length]) if (st === s) INST.bass(tr.bassInst, t, m, len * spb * 0.92, 1);
    for (const [st, m, len] of (tr.lead[bar % tr.lead.length] || [])) if (st === s) INST.lead(tr.leadInst, t, m, len * spb, 1);
    if (tr.crackle) INST.crackle(t + Math.random() * spb);
  }

  let current = null, timer = null, nextTime = 0, stepIdx = 0, bus = null, master = null;
  const stepLen = (tr) => 60 / tr.bpm / 4;
  const stepTime = (tr, i, base) => base + (i % 2 ? tr.swing * stepLen(tr) : 0);

  function startLoop(name) {
    const tr = TRACKS[name];
    if (!tr) return;
    stopLoop(0.6);
    current = name;
    bus = A.createGain(); bus.gain.setValueAtTime(0.0001, A.currentTime); bus.gain.exponentialRampToValueAtTime(tr.vol, A.currentTime + 0.8);
    const lp = filt("lowpass", tr.cutoff); chain(bus, lp, master);
    out = bus;
    nextTime = A.currentTime + 0.08; stepIdx = 0;
    timer = setInterval(() => {
      const spb = stepLen(tr);
      while (nextTime < A.currentTime + 0.15) {
        const bar = Math.floor(stepIdx / 16), s = stepIdx % 16;
        scheduleStep(tr, bar, s, stepTime(tr, s, nextTime), spb);
        nextTime += spb; stepIdx++;
      }
    }, 30);
  }
  function stopLoop(fade = 0.3) {
    clearInterval(timer); timer = null;
    if (bus) { const b = bus; b.gain.cancelScheduledValues(A.currentTime); b.gain.setValueAtTime(b.gain.value || 0.0001, A.currentTime); b.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + fade); setTimeout(() => b.disconnect(), fade * 1000 + 200); }
    bus = null; current = null;
  }

  function ensureContext() {
    if (A) return true;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    A = new AC();
    noiseBuf = makeNoise(A);
    const comp = A.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    master = A.createGain(); master.gain.value = 0.32;
    chain(master, comp, A.destination);
    document.addEventListener("visibilitychange", () => { if (!A) return; document.hidden ? A.suspend() : on && A.resume(); });
    return true;
  }

  // ---------- Page hookup ----------
  let on = true, want = "home", btn = null;
  try { on = localStorage.getItem("cc-music") !== "off"; } catch {}

  function label() { if (btn) { btn.textContent = on ? "♪ Music on" : "♪ Music off"; btn.setAttribute("aria-pressed", on); } }
  function play() {
    if (!on || !ensureContext()) return;
    A.resume();
    if (current !== want) startLoop(want);
  }
  function toggle() {
    on = !on;
    try { localStorage.setItem("cc-music", on ? "on" : "off"); } catch {}
    label();
    if (on) play(); else if (A) stopLoop(0.4);
  }

  function init(name) {
    want = name;
    btn = document.createElement("button");
    btn.type = "button"; btn.className = "music-btn";
    btn.addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
    label();
    const header = document.querySelector(".koc-top") || document.querySelector(".nav");
    if (header) {
      const navLinks = header.querySelector(".nav-links");
      if (navLinks) header.insertBefore(btn, header.querySelector(".nav-toggle")); else header.appendChild(btn);
    }
    const unlock = () => { play(); if (A && A.state === "running") ["pointerdown", "keydown", "touchend"].forEach((ev) => document.removeEventListener(ev, unlock, true)); };
    ["pointerdown", "keydown", "touchend"].forEach((ev) => document.addEventListener(ev, unlock, true));
  }

  // switch tracks without reloading (e.g. a page with several areas)
  function setTrack(name) { want = name; if (on && A) play(); }

  // For testing: render a few seconds of a track offline and report its loudness.
  async function analyze(name, seconds = 6) {
    const tr = TRACKS[name], OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    const prevA = A, prevOut = out;
    A = new OAC(2, 44100 * seconds, 44100);
    noiseBuf = makeNoise(A);
    const comp = A.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    const m = A.createGain(); m.gain.value = 0.32; chain(m, comp, A.destination);
    const b = A.createGain(); b.gain.value = tr.vol; chain(b, filt("lowpass", tr.cutoff), m); out = b;
    const spb = stepLen(tr);
    for (let i = 0, t = 0.05; t < seconds - 0.5; i++, t += spb) scheduleStep(tr, Math.floor(i / 16), i % 16, stepTime(tr, i % 16, t), spb);
    const buf = await A.startRendering();
    A = prevA; out = prevOut; if (A) noiseBuf = makeNoise(A);
    const d = buf.getChannelData(0); let peak = 0, sum = 0;
    for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > peak) peak = x; sum += x * x; }
    return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(3), samples: Array.from(d.filter((_, i) => i % 2 === 0)) }; // 22 kHz copy for previews
  }

  root.CCMusic = { init, setTrack, toggle, analyze, TRACKS };
})(self);
