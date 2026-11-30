// Concrete Crown — original background music, synthesized live in the browser (no audio files).
// Each page calls CCMusic.init("<track>"). A ♪ button in the header turns music on/off (remembered).
// Browsers only allow sound after you interact with the page, so music starts on your first click or key press.
//
// Every track is a full arrangement that loops: intro → build (riser + snare roll) → drop → breakdown → …
// Track format (all note numbers are MIDI; 60 = middle C; steps are 16th notes, 16 per bar):
//   sections: [{ bars, on: [parts playing], drums: {overrides}, riser, crash, gap, chordRhythm }]
//   drums:    { kick, snare, clap, hat, ohat, perc } — a 16-char string or one per bar.
//             "x" hit, "X" accent, "g" ghost, "r" 3-hit roll, "R" 4-hit roll, "." rest
//   chords:   { inst, prog: [notes per bar], rhythm }
//   bass / lead / lead2: { inst, bars: [[ [step, note, lengthInSteps, slideToNote?], … ] per bar] }
//   vox:      per bar, [[step, "hey" | "ay" | "yeah" | "go"]]
(function (root) {
  const TRACKS = {
    // ---------------- Homepage: hip-hop anthem ----------------
    home: {
      bpm: 95, swing: 0.08, vol: 0.68, pump: false,
      drums: {
        kick: ["x.....x...x..x..", "x.....x...x.....", "x.....x...x..x..", "x...x.x...x..x.."],
        snare: "....X.......X...", clap: "....x.......x...",
        hat: ["x.x.x.x.x.x.x.x.", "x.x.x.x.x.x.xrx.", "x.x.x.x.x.x.x.x.", "x.x.x.xrx.x.xRx."],
        ohat: "...............x",
      },
      chords: { inst: "saw", prog: [[53, 56, 60], [49, 53, 56], [48, 51, 56], [51, 55, 58]], rhythm: "x..x..x...x....." },
      bass: { inst: "808", bars: [
        [[0, 29, 5], [6, 29, 2], [10, 41, 2, 29], [12, 29, 4]],
        [[0, 25, 5], [6, 25, 2], [10, 37, 2, 25], [12, 25, 4]],
        [[0, 32, 5], [6, 32, 2], [10, 44, 2, 32], [12, 32, 4]],
        [[0, 27, 5], [6, 27, 2], [10, 39, 2, 27], [12, 31, 4]],
      ] },
      lead: { inst: "brass", bars: [
        [[0, 72, 2], [2, 72, 1], [3, 75, 2], [6, 72, 2], [8, 70, 2], [10, 68, 2], [12, 70, 4]],
        [[0, 68, 3], [4, 65, 2], [6, 68, 2], [8, 70, 6]],
        [[0, 72, 2], [2, 72, 1], [3, 75, 2], [6, 72, 2], [8, 70, 2], [10, 68, 2], [12, 70, 4]],
        [[0, 77, 2], [2, 75, 2], [4, 72, 2], [6, 70, 2], [8, 68, 8]],
      ] },
      lead2: { inst: "bell", bars: [[[0, 84, 2], [4, 80, 2], [8, 84, 2], [12, 87, 2]], [[0, 85, 2], [4, 80, 2], [8, 85, 2], [12, 89, 2]], [[0, 84, 2], [4, 80, 2], [8, 84, 2], [12, 87, 2]], [[0, 82, 2], [4, 79, 2], [8, 82, 2], [12, 87, 2]]] },
      vox: [[], [[12, "hey"]], [], [[8, "hey"], [12, "hey"]]],
      sections: [
        { bars: 2, on: ["chords", "hat", "lead2", "bass", "vox"], chordRhythm: "x.......x......." },
        { bars: 2, on: ["chords", "snare", "hat"], riser: true, gap: true, drums: { snare: ["x...x...x...x...", "x.x.x.x.xxxxxxxx"] } },
        { bars: 8, on: ["kick", "snare", "clap", "hat", "ohat", "bass", "chords", "lead", "vox"], crash: true },
        { bars: 8, on: ["kick", "snare", "hat", "bass", "chords", "lead2"] },
        { bars: 2, on: ["chords", "snare", "hat"], riser: true, gap: true, drums: { snare: ["x...x...x...x...", "x.x.x.x.xxxxxxxx"] } },
        { bars: 8, on: ["kick", "snare", "clap", "hat", "ohat", "bass", "chords", "lead", "lead2", "vox"], crash: true },
      ],
    },

    // ---------------- King of the Court: dark drill/trap ----------------
    koc: {
      bpm: 144, swing: 0, vol: 0.62,
      drums: {
        kick: ["x......x..x.....", "x.........x..x..", "x......x..x.....", "x.......x.x....."],
        snare: ["........X.......", "........X.....x.", "........X.......", "........X...x.x."],
        hat: ["x..x..x.x..x..x.", "x..x..x.x..x.rx.", "x..x..x.x..x..x.", "x..x..x.xrrrx.R."],
      },
      chords: { inst: "pad", prog: [[48, 51, 55], [44, 48, 51], [46, 50, 53], [43, 47, 50]], rhythm: "x..............." },
      bass: { inst: "808", drive: 0.6, bars: [
        [[0, 36, 6], [7, 36, 2], [10, 39, 3, 36], [13, 43, 3]],
        [[0, 32, 6], [7, 32, 2], [10, 36, 3, 32], [13, 39, 3]],
        [[0, 34, 6], [7, 34, 2], [10, 38, 3, 34], [13, 41, 3]],
        [[0, 31, 6], [7, 31, 2], [10, 35, 3, 31], [13, 43, 2, 31]],
      ] },
      lead: { inst: "bell", bars: [
        [[0, 79, 2], [3, 75, 2], [6, 74, 2], [8, 72, 4], [12, 74, 2], [14, 75, 2]],
        [[0, 72, 3], [4, 68, 4], [8, 67, 8]],
        [[0, 79, 2], [3, 75, 2], [6, 74, 2], [8, 72, 2], [10, 74, 2], [12, 79, 4]],
        [[0, 74, 2], [2, 75, 2], [4, 74, 2], [6, 71, 10]],
      ] },
      vox: [[[0, "ay"]], [], [[0, "ay"]], [[12, "go"]]],
      sections: [
        { bars: 4, on: ["chords", "lead", "hat"], drums: { hat: "x.......x......." } },
        { bars: 2, on: ["chords", "lead", "snare"], riser: true, gap: true, drums: { snare: ["x.......x.......", "x...x...x.x.xxxx"] } },
        { bars: 8, on: ["kick", "snare", "hat", "bass", "chords", "lead", "vox"], crash: true },
        { bars: 4, on: ["chords", "lead", "hat", "bass", "vox"], drums: { hat: "x..x..x.x..x..x." } },
        { bars: 2, on: ["chords", "snare", "hat"], riser: true, gap: true, drums: { snare: ["x...x...x...x...", "x.x.x.x.xxxxxxxx"] } },
        { bars: 8, on: ["kick", "snare", "hat", "bass", "chords", "lead", "vox"], crash: true },
      ],
    },

    // ---------------- City Circuit: west-coast bounce ----------------
    circuit: {
      bpm: 94, swing: 0.14, vol: 1.45,
      drums: {
        kick: ["x..x....x.x.....", "x..x....x.....x.", "x..x....x.x.....", "x..x....x.x..x.."],
        snare: "....X.......X...", clap: "............x...",
        hat: "xgxgxgxgxgxgxgxg", ohat: ["..............x.", "................", "..............x.", "......x.......x."],
      },
      chords: { inst: "keys", prog: [[55, 59, 62, 66], [52, 55, 59, 62], [48, 52, 55, 59], [50, 54, 57, 60]], rhythm: "..x...x...x...x." },
      bass: { inst: "synth", bars: [
        [[0, 43, 3], [3, 43, 1], [4, 55, 1], [6, 43, 2], [10, 47, 2], [12, 50, 3]],
        [[0, 40, 3], [3, 40, 1], [4, 52, 1], [6, 40, 2], [10, 43, 2], [12, 47, 3]],
        [[0, 36, 3], [3, 36, 1], [4, 48, 1], [6, 36, 2], [10, 40, 2], [12, 43, 3]],
        [[0, 38, 3], [3, 38, 1], [4, 50, 1], [6, 38, 2], [10, 42, 2], [12, 45, 3]],
      ] },
      lead: { inst: "whistle", bars: [
        [[0, 79, 4], [4, 83, 4], [8, 81, 2], [10, 79, 2], [12, 76, 4]],
        [[0, 74, 8], [8, 76, 4], [12, 79, 4]],
        [[0, 79, 4], [4, 83, 4], [8, 86, 4], [12, 84, 4]],
        [[0, 83, 4], [4, 81, 4], [8, 79, 8]],
      ] },
      lead2: { inst: "pad", bars: [[[0, 67, 16]], [[0, 64, 16]], [[0, 64, 16]], [[0, 66, 16]]] },
      vox: [[], [[12, "yeah"]], [], []],
      sections: [
        { bars: 4, on: ["lead2", "lead", "hat"], drums: { hat: "x...x...x...x..." } },
        { bars: 8, on: ["kick", "snare", "hat", "bass", "chords", "lead2"] },
        { bars: 8, on: ["kick", "snare", "clap", "hat", "ohat", "bass", "chords", "lead", "vox"], crash: true },
        { bars: 2, on: ["chords", "lead2", "snare"], riser: true, gap: true, drums: { snare: ["x...x...x...x...", "x.x.x.x.xxxxxxxx"] } },
        { bars: 8, on: ["kick", "snare", "clap", "hat", "ohat", "bass", "chords", "lead", "lead2", "vox"], crash: true },
      ],
    },

    // ---------------- The Cage: phonk ----------------
    cage: {
      bpm: 130, swing: 0, vol: 0.56,
      drums: {
        kick: ["x.....x.x.....x.", "x.....x.x.......", "x.....x.x.....x.", "x.....x.x...x.x."],
        snare: "....X.......X...", clap: "....x.......x...",
        hat: "XxxxXxxxXxxxXxxx", ohat: "..x...x...x...x.",
      },
      perc: { inst: "cowbell", bars: [
        [[0, 76, 1], [2, 76, 1], [3, 79, 1], [5, 76, 1], [6, 74, 1], [8, 76, 1], [10, 79, 1], [11, 81, 1], [13, 79, 1], [14, 76, 1]],
        [[0, 74, 1], [2, 74, 1], [3, 76, 1], [5, 74, 1], [6, 71, 1], [8, 74, 1], [10, 76, 1], [11, 79, 1], [13, 76, 1], [14, 74, 1]],
        [[0, 76, 1], [2, 76, 1], [3, 79, 1], [5, 76, 1], [6, 74, 1], [8, 76, 1], [10, 79, 1], [11, 81, 1], [13, 79, 1], [14, 76, 1]],
        [[0, 72, 1], [2, 72, 1], [3, 74, 1], [5, 72, 1], [6, 71, 1], [8, 71, 1], [10, 72, 1], [11, 74, 1], [13, 76, 1], [14, 79, 1]],
      ] },
      chords: { inst: "pad", dark: true, prog: [[52, 55, 59], [50, 54, 57], [52, 55, 59], [48, 52, 55]], rhythm: "x..............." },
      bass: { inst: "808", drive: 1, bars: [
        [[0, 40, 6], [6, 40, 2], [8, 40, 4], [14, 43, 2, 40]],
        [[0, 38, 6], [6, 38, 2], [8, 38, 4], [14, 42, 2, 38]],
        [[0, 40, 6], [6, 40, 2], [8, 40, 4], [14, 43, 2, 40]],
        [[0, 36, 6], [6, 36, 2], [8, 35, 6], [14, 35, 2]],
      ] },
      vox: [[[0, "ay"]], [], [[0, "ay"], [8, "ay"]], [[12, "go"]]],
      sections: [
        { bars: 4, on: ["perc", "chords", "hat"], drums: { hat: "x.x.x.x.x.x.x.x." } },
        { bars: 2, on: ["perc", "snare"], riser: true, gap: true, drums: { snare: ["x...x...x...x...", "x.x.x.x.xxxxxxxx"] } },
        { bars: 8, on: ["kick", "snare", "clap", "hat", "ohat", "bass", "perc", "vox"], crash: true },
        { bars: 4, on: ["perc", "chords", "bass", "vox"] },
        { bars: 2, on: ["perc", "snare", "hat"], riser: true, gap: true, drums: { snare: ["x.x.x.x.x.x.x.x.", "xxxxxxxxxxxxxxxx"] } },
        { bars: 8, on: ["kick", "snare", "clap", "hat", "ohat", "bass", "perc", "chords", "vox"], crash: true },
      ],
    },

    // ---------------- Rooftop 9: future bass ----------------
    rooftop: {
      bpm: 150, swing: 0, vol: 1.0, pump: true,
      drums: {
        kick: ["x.......x..x....", "x.......x.......", "x.......x..x....", "x.......x...x.x."],
        snare: "........X.......", clap: "........x.......",
        hat: ["x.x.x.x.x.x.x.x.", "x.x.x.x.x.x.xrx.", "x.x.x.x.x.x.x.x.", "x.x.x.x.xrx.xRxR"],
      },
      chords: { inst: "saw", wide: true, prog: [[49, 53, 56, 60], [48, 51, 55, 58], [53, 56, 60, 63], [51, 56, 58, 63]], rhythm: "x..x..x...x..x.." },
      bass: { inst: "sub", bars: [[[0, 37, 16]], [[0, 36, 16]], [[0, 41, 16]], [[0, 39, 16]]] },
      lead: { inst: "pluck", bars: [
        [[0, 80, 2], [3, 82, 2], [6, 84, 3], [10, 82, 2], [12, 80, 4]],
        [[0, 79, 2], [3, 80, 2], [6, 82, 6], [12, 75, 4]],
        [[0, 80, 2], [3, 82, 2], [6, 84, 3], [10, 87, 2], [12, 84, 4]],
        [[0, 82, 3], [4, 80, 3], [8, 79, 8]],
      ] },
      vox: [[[6, "ay"], [10, "ay"]], [], [[6, "ay"], [10, "ay"]], [[0, "yeah"]]],
      sections: [
        { bars: 2, on: ["chords", "lead", "hat", "bass"], chordRhythm: "x.......x.......", drums: { hat: "x...x...x...x..." } },
        { bars: 4, on: ["chords", "lead", "snare", "hat"], riser: true, gap: true, chordRhythm: "x.......x.......", drums: { snare: ["x.......x.......", "x...x...x...x...", "x.x.x.x.x.x.x.x.", "xxxxxxxxxxxxxxxx"], hat: "................" } },
        { bars: 8, on: ["kick", "snare", "clap", "hat", "bass", "chords", "lead", "vox"], crash: true },
        { bars: 4, on: ["chords", "lead", "hat", "bass"], chordRhythm: "x.......x.......", drums: { hat: "x...x...x...x..." } },
        { bars: 2, on: ["chords", "snare"], riser: true, gap: true, drums: { snare: ["x...x...x...x...", "x.x.x.x.xxxxxxxx"] } },
        { bars: 8, on: ["kick", "snare", "clap", "hat", "bass", "chords", "lead", "vox"], crash: true },
      ],
    },

    // ---------------- Pier Park: summer dancehall bounce ----------------
    pier: {
      bpm: 102, swing: 0.06, vol: 1.45,
      drums: {
        kick: "x...x...x...x...", snare: "...x..x....x..x.",
        hat: "xgxgxgxgxgxgxgxg", perc: "..x...x..x....x.",
      },
      chords: { inst: "keys", prog: [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 49, 52, 57]], rhythm: "..x...x...x...x." },
      bass: { inst: "synth", bars: [
        [[0, 38, 3], [3, 38, 1], [6, 45, 2], [8, 38, 3], [11, 42, 2], [14, 45, 2]],
        [[0, 35, 3], [3, 35, 1], [6, 42, 2], [8, 35, 3], [11, 38, 2], [14, 42, 2]],
        [[0, 43, 3], [3, 43, 1], [6, 50, 2], [8, 43, 3], [11, 47, 2], [14, 50, 2]],
        [[0, 45, 3], [3, 45, 1], [6, 52, 2], [8, 45, 3], [11, 49, 2], [14, 40, 2]],
      ] },
      lead: { inst: "steelpan", bars: [
        [[0, 78, 2], [2, 81, 2], [4, 78, 1], [6, 76, 2], [8, 74, 2], [10, 76, 2], [12, 78, 4]],
        [[0, 74, 2], [3, 74, 2], [6, 71, 2], [8, 74, 8]],
        [[0, 78, 2], [2, 81, 2], [4, 83, 2], [6, 81, 2], [8, 78, 2], [10, 76, 2], [12, 74, 4]],
        [[0, 76, 2], [3, 78, 2], [6, 76, 2], [8, 73, 8]],
      ] },
      vox: [[], [[14, "hey"]], [], [[10, "hey"], [14, "hey"]]],
      sections: [
        { bars: 4, on: ["lead", "hat", "perc", "chords"] },
        { bars: 8, on: ["kick", "snare", "hat", "perc", "bass", "chords", "lead", "vox"], crash: true },
        { bars: 4, on: ["hat", "perc", "chords", "bass", "vox"] },
        { bars: 2, on: ["chords", "snare", "hat"], riser: true, gap: true, drums: { snare: ["x...x...x...x...", "x.x.x.x.xxxxxxxx"] } },
        { bars: 8, on: ["kick", "snare", "hat", "perc", "bass", "chords", "lead", "vox"], crash: true },
      ],
    },

    // ---------------- 21: jersey club ----------------
    twentyone: {
      bpm: 140, swing: 0, vol: 0.75, pump: true,
      drums: {
        kick: ["x..x..x.x.x..x..", "x..x..x...x.x...", "x..x..x.x.x..x..", "x..x..x.x.xxx.x."],
        clap: "....x.......x...", snare: "............x...",
        hat: "x.x.x.x.x.x.x.x.",
      },
      chords: { inst: "saw", prog: [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]], rhythm: "x.x...x.x...x..." },
      bass: { inst: "808", drive: 0.4, bars: [[[0, 33, 3], [6, 33, 2], [10, 33, 3]], [[0, 29, 3], [6, 29, 2], [10, 29, 3]], [[0, 36, 3], [6, 36, 2], [10, 36, 3]], [[0, 31, 3], [6, 31, 2], [10, 35, 3, 31]]] },
      lead: { inst: "pluck", bars: [
        [[0, 76, 1], [1, 76, 1], [3, 74, 1], [4, 76, 2], [6, 79, 2], [8, 76, 1], [9, 76, 1], [11, 74, 1], [12, 72, 4]],
        [[0, 72, 1], [1, 72, 1], [3, 71, 1], [4, 72, 2], [6, 74, 2], [8, 72, 2], [10, 69, 6]],
        [[0, 76, 1], [1, 76, 1], [3, 74, 1], [4, 76, 2], [6, 79, 2], [8, 76, 1], [9, 76, 1], [11, 74, 1], [12, 72, 4]],
        [[0, 79, 2], [2, 77, 2], [4, 76, 2], [6, 74, 2], [8, 72, 2], [10, 71, 2], [12, 69, 4]],
      ] },
      vox: [[[0, "hey"], [3, "hey"], [6, "hey"]], [[0, "ay"], [8, "ay"]], [[0, "hey"], [3, "hey"], [6, "hey"]], [[8, "go"], [12, "go"]]],
      sections: [
        { bars: 2, on: ["chords", "vox", "hat"] },
        { bars: 8, on: ["kick", "clap", "snare", "hat", "bass", "chords", "lead", "vox"], crash: true },
        { bars: 4, on: ["chords", "lead", "vox", "bass", "hat"] },
        { bars: 2, on: ["clap", "chords"], riser: true, gap: true, drums: { clap: ["x...x...x...x...", "x.x.x.x.xxxxxxxx"] } },
        { bars: 8, on: ["kick", "clap", "snare", "hat", "bass", "chords", "lead", "vox"], crash: true },
      ],
    },

    // ---------------- Dunk Contest: stadium electro ----------------
    dunk: {
      bpm: 128, swing: 0, vol: 1.5, pump: true,
      drums: {
        kick: "x...x...x...x...", clap: "....X.......X...",
        hat: ".xx..xx..xx..xx.", ohat: "..x...x...x...x.",
      },
      chords: { inst: "saw", wide: true, prog: [[55, 58, 62], [51, 55, 58], [50, 53, 58], [53, 57, 60]], rhythm: "x..x..x...x..x.." },
      bass: { inst: "synth", bars: [34, 31, 34, 29].map((r) => [2, 6, 10, 14].map((s) => [s, r + 12, 2])) },
      lead: { inst: "brass", bars: [
        [[0, 79, 2], [2, 79, 2], [4, 82, 2], [6, 79, 2], [8, 77, 4], [12, 74, 4]],
        [[0, 75, 2], [2, 74, 2], [4, 72, 4], [8, 74, 8]],
        [[0, 79, 2], [2, 79, 2], [4, 82, 2], [6, 84, 2], [8, 86, 4], [12, 84, 4]],
        [[0, 82, 2], [2, 79, 2], [4, 77, 4], [8, 79, 8]],
      ] },
      vox: [[[12, "hey"]], [[12, "hey"]], [[12, "hey"]], [[8, "hey"], [12, "hey"]]],
      sections: [
        { bars: 4, on: ["clap", "vox", "chords"], chordRhythm: "x...............", drums: { clap: "x...x...x...x..." } },
        { bars: 4, on: ["kick", "clap", "chords", "snare"], riser: true, gap: true, drums: { kick: ["x...x...x...x...", "x...x...x...x...", "x.x.x.x.x.x.x.x.", "................"], snare: ["................", "x...x...x...x...", "x.x.x.x.x.x.x.x.", "xxxxxxxxxxxxxxxx"] } },
        { bars: 8, on: ["kick", "clap", "hat", "ohat", "bass", "chords", "lead", "vox"], crash: true },
        { bars: 4, on: ["chords", "clap", "vox", "bass", "lead"], chordRhythm: "x.......x......." },
        { bars: 2, on: ["kick", "snare", "chords"], riser: true, gap: true, drums: { kick: "x...x...x...x...", snare: ["x.x.x.x.x.x.x.x.", "xxxxxxxxxxxxxxxx"] } },
        { bars: 8, on: ["kick", "clap", "hat", "ohat", "bass", "chords", "lead", "vox"], crash: true },
      ],
    },
  };

  // ---------- Audio graph ----------
  let A = null, G = null, noiseBuf = null;
  const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const curves = {};
  function driveCurve(k) {
    if (curves[k]) return curves[k];
    const c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * (1 + k * 4)) / Math.tanh(1 + k * 4); }
    return (curves[k] = c);
  }
  function makeNoise(ac) {
    const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function makeVerb(ac) { // a simple hall: decaying stereo noise
    const len = ac.sampleRate * 2.2, b = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const c = ac.createConvolver(); c.buffer = b; return c;
  }
  // master ← compressor ← [drums, music (ducked by the kick when "pump" is on), reverb]
  function buildGraph(ac, dest, vol) {
    const g = {};
    g.master = ac.createGain(); g.master.gain.value = 0.42 * vol;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.18;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -2.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08; // limiter: never clips
    g.master.connect(comp); comp.connect(lim); lim.connect(dest);
    g.drums = ac.createGain(); g.drums.connect(g.master);
    g.music = ac.createGain(); g.music.connect(g.master);
    g.duck = ac.createGain(); g.duck.connect(g.music);
    g.verb = makeVerb(ac); const vr = ac.createGain(); vr.gain.value = 0.55; g.verb.connect(vr); vr.connect(g.master);
    return g;
  }

  // ---------- Instruments ----------
  function env(gn, t, peak, a, d, hold = 0) {
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(peak, t + a);
    if (hold) gn.gain.setValueAtTime(peak, t + a + hold);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
  }
  function osc(type, f, t, end) { const o = A.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(end + 0.05); return o; }
  function noise(t, end) { const s = A.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(t, Math.random()); s.stop(end + 0.05); return s; }
  function filt(type, f, q = 0.7) { const n = A.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
  function pan(v) { const p = A.createStereoPanner ? A.createStereoPanner() : A.createGain(); if (p.pan) p.pan.value = v; return p; }
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
  function send(node, amt) { if (amt > 0) { const s = A.createGain(); s.gain.value = amt; node.connect(s); s.connect(G.verb); } }
  function gain(v) { const n = A.createGain(); n.gain.value = v; return n; }

  const INST = {
    kick(t, v) {
      const o = osc("sine", 165, t, t + 0.5), a = A.createGain();
      o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
      env(a, t, 1.0 * v, 0.002, 0.42);
      const sh = A.createWaveShaper(); sh.curve = driveCurve(0.3);
      chain(o, sh, a, G.drums);
      const c = noise(t, t + 0.02), ca = A.createGain(); env(ca, t, 0.25 * v, 0.001, 0.012); chain(c, filt("highpass", 3000), ca, G.drums); // click
      if (G.pump) { const d = G.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(0.25, t); d.linearRampToValueAtTime(1, t + 0.22); }
    },
    snare(t, v) {
      const n = noise(t, t + 0.3), a = A.createGain(); env(a, t, 0.5 * v, 0.001, 0.2);
      const out = chain(n, filt("highpass", 900), filt("peaking", 2600, 1), a, G.drums); send(a, 0.18 * v);
      const o = osc("triangle", 210, t, t + 0.15), b = A.createGain(); o.frequency.exponentialRampToValueAtTime(160, t + 0.08); env(b, t, 0.32 * v, 0.001, 0.09); chain(o, b, G.drums);
      return out;
    },
    clap(t, v) {
      const n = noise(t, t + 0.4), a = A.createGain(), p = pan(0);
      a.gain.setValueAtTime(0.0001, t);
      for (const d of [0, 0.01, 0.021]) { a.gain.linearRampToValueAtTime(0.55 * v, t + d + 0.001); a.gain.exponentialRampToValueAtTime(0.06, t + d + 0.009); }
      a.gain.linearRampToValueAtTime(0.5 * v, t + 0.032); a.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      chain(n, filt("bandpass", 1400, 0.9), a, p, G.drums); send(a, 0.3 * v);
    },
    hat(t, v, open) {
      const n = noise(t, t + 0.4), a = A.createGain(), p = pan((Math.random() - 0.5) * 0.5);
      env(a, t, (open ? 0.13 : 0.15) * v, 0.001, open ? 0.26 : 0.035);
      chain(n, filt("highpass", 7800), filt("peaking", 10500, 1.2), a, p, G.drums);
    },
    perc(t, v) { // conga-ish tom
      const o = osc("sine", 340, t, t + 0.25), a = A.createGain(), p = pan(0.35);
      o.frequency.exponentialRampToValueAtTime(220, t + 0.06); env(a, t, 0.22 * v, 0.002, 0.16); chain(o, a, p, G.drums); send(a, 0.1);
    },
    crash(t) {
      const n = noise(t, t + 2.2), a = A.createGain(); env(a, t, 0.22, 0.003, 1.9);
      chain(n, filt("highpass", 5200), a, G.drums); send(a, 0.4);
      const o = osc("sine", 90, t, t + 0.8), b = A.createGain(); o.frequency.exponentialRampToValueAtTime(32, t + 0.7); env(b, t, 0.7, 0.005, 0.75); chain(o, b, G.drums); // sub drop
    },
    riser(t, dur) {
      const n = noise(t, t + dur), bp = filt("bandpass", 400, 1.4), a = A.createGain();
      bp.frequency.setValueAtTime(350, t); bp.frequency.exponentialRampToValueAtTime(7000, t + dur);
      a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(0.22, t + dur * 0.95); a.gain.linearRampToValueAtTime(0.0001, t + dur);
      chain(n, bp, a, G.music); send(a, 0.4);
      const o = osc("sawtooth", 110, t, t + dur), b = A.createGain(), lp = filt("lowpass", 800);
      o.frequency.exponentialRampToValueAtTime(880, t + dur); env(b, t, 0.035, dur * 0.9, 0.05);
      chain(o, lp, b, G.music);
    },
    vox(t, word, root = 57) { // a shouted crowd chant: stacked voices through vowel filters
      const shapes = { hey: [[520, 1800], [400, 2300]], ay: [[700, 1700], [450, 2200]], yeah: [[350, 2200], [700, 1250]], go: [[500, 900], [400, 750]] };
      const [[f1a, f2a], [f1b, f2b]] = shapes[word] || shapes.hey;
      const dur = word === "yeah" ? 0.32 : 0.2, a = A.createGain();
      env(a, t, 0.32, 0.012, dur);
      const f1 = filt("bandpass", f1a, 5), f2 = filt("bandpass", f2a, 7);
      f1.frequency.setValueAtTime(f1a, t); f1.frequency.linearRampToValueAtTime(f1b, t + dur);
      f2.frequency.setValueAtTime(f2a, t); f2.frequency.linearRampToValueAtTime(f2b, t + dur);
      const mix = gain(1); f1.connect(mix); f2.connect(mix); chain(mix, a, G.music); send(a, 0.35);
      [-0.6, -0.2, 0.25, 0.6].forEach((pp, k) => { // four people shouting
        const o = osc("sawtooth", freq(root + [0, 0.15, -0.1, 12][k]) * (1 + (Math.random() - 0.5) * 0.02), t, t + dur + 0.1);
        o.frequency.linearRampToValueAtTime(freq(root - 2), t + dur);
        const p = pan(pp), vg = gain(0.6); chain(o, vg, p); p.connect(f1); p.connect(f2);
      });
      const nz = noise(t, t + 0.05), na = A.createGain(); env(na, t, 0.12, 0.002, 0.04); chain(nz, filt("highpass", 3000), na, G.music);
    },
    bass(tr, t, n, dur, v) {
      const [, m, , slide] = n, type = tr.bass.inst, end = t + dur, a = A.createGain();
      if (type === "808") {
        const o = osc("sine", freq(m) * 2, t, end + 0.3);
        o.frequency.exponentialRampToValueAtTime(freq(m), t + 0.03);
        if (slide) { o.frequency.setValueAtTime(freq(m), end - dur * 0.35); o.frequency.exponentialRampToValueAtTime(freq(slide), end); }
        a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.75 * v, t + 0.004);
        a.gain.setValueAtTime(0.65 * v, end); a.gain.exponentialRampToValueAtTime(0.0001, end + 0.2);
        const sh = A.createWaveShaper(); sh.curve = driveCurve(tr.bass.drive ?? 0.3);
        chain(o, sh, a, G.music);
      } else if (type === "sub") {
        const o = osc("sine", freq(m), t, end + 0.2), o2 = osc("triangle", freq(m + 12), t, end + 0.2), b = gain(0.15);
        a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.55 * v, t + 0.02); a.gain.setValueAtTime(0.5 * v, end); a.gain.exponentialRampToValueAtTime(0.0001, end + 0.15);
        o.connect(a); chain(o2, b, a); a.connect(G.duck);
      } else { // punchy synth bass
        const o = osc("sawtooth", freq(m), t, end + 0.1), o2 = osc("square", freq(m) * 0.5, t, end + 0.1), b = gain(0.4), lp = filt("lowpass", 1800, 4);
        lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(280, t + Math.min(0.2, dur));
        a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.32 * v, t + 0.004);
        a.gain.setValueAtTime(0.26 * v, end); a.gain.exponentialRampToValueAtTime(0.0001, end + 0.07);
        o.connect(lp); chain(o2, b, lp); chain(lp, a, G.music);
      }
    },
    chord(tr, t, notes, dur, v) {
      const type = tr.chords.inst, end = t + dur;
      notes.forEach((m, k) => {
        const f = freq(m), a = A.createGain();
        if (type === "saw") { // wide stacked saws: stabs that pump with the kick
          const lp = filt("lowpass", 3800, 0.8);
          lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(2200, t + Math.min(0.3, dur));
          [-16, -7, 0, 7, 16].forEach((det, j) => { const o = osc("sawtooth", f, t, end + 0.3); o.detune.value = det; const p = pan(tr.chords.wide ? (j - 2) * 0.32 : (j - 2) * 0.15); chain(o, p, lp); });
          a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.046 * v, t + 0.005);
          a.gain.exponentialRampToValueAtTime(0.03 * v, t + Math.min(0.25, dur)); a.gain.setValueAtTime(0.03 * v, end); a.gain.exponentialRampToValueAtTime(0.0001, end + 0.12);
          chain(lp, a, G.duck); send(a, 0.25);
        } else if (type === "pad") {
          const lp = filt("lowpass", tr.chords.dark ? 750 : 1500);
          for (const det of [-9, 9]) { const o = osc("sawtooth", f, t, end + 1); o.detune.value = det; const p = pan(det / 18); chain(o, p, lp); }
          a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.12 * v, t + 0.35);
          a.gain.setValueAtTime(0.12 * v, end); a.gain.linearRampToValueAtTime(0.0001, end + 0.8);
          chain(lp, a, G.duck); send(a, 0.35);
        } else if (type === "keys") { // bright e-piano stabs
          const o1 = osc("triangle", f, t, end + 0.4), o2 = osc("sine", f * 2, t, end + 0.4), o3 = osc("sine", f * 4.01, t, t + 0.12), b = gain(0.3), c = gain(0.12), p = pan((k - 1.5) * 0.25);
          env(a, t, 0.13 * v, 0.003, Math.min(0.9, dur + 0.25));
          o1.connect(a); chain(o2, b, a); chain(o3, c, a); chain(a, p, G.duck); send(a, 0.22);
        }
      });
    },
    lead(type, t, m, dur, v) {
      const f = freq(m), a = A.createGain(), end = t + dur;
      if (type === "bell" || type === "steelpan") { // FM: modulator → carrier frequency
        const ratio = type === "bell" ? 3.5 : 2, c = osc("sine", f, t, t + 1.6), mo = osc("sine", f * ratio, t, t + 1.6), mi = A.createGain();
        mi.gain.setValueAtTime(f * (type === "bell" ? 2.2 : 1.6), t); mi.gain.exponentialRampToValueAtTime(f * 0.05, t + (type === "bell" ? 0.9 : 0.35));
        chain(mo, mi); mi.connect(c.frequency);
        env(a, t, (type === "bell" ? 0.26 : 0.26) * v, 0.002, type === "bell" ? 1.3 : 0.6);
        chain(c, a, pan(0.15), G.music); send(a, type === "bell" ? 0.4 : 0.22);
      } else if (type === "pluck") {
        const o = osc("sawtooth", f, t, t + 0.7), o2 = osc("square", f * 1.005, t, t + 0.7), lp = filt("lowpass", 5000, 2), b = gain(0.5);
        lp.frequency.setValueAtTime(6000, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.3);
        env(a, t, 0.19 * v, 0.002, 0.5); o.connect(lp); chain(o2, b, lp); chain(lp, a, G.music); send(a, 0.3);
      } else if (type === "whistle") { // west-coast lead: sine with glide + vibrato
        const o = osc("sine", f, t, end + 0.2), lfo = osc("sine", 5.6, t, end + 0.2), dep = gain(f * 0.012), o2 = osc("triangle", f, t, end + 0.2), b = gain(0.25);
        chain(lfo, dep); dep.connect(o.frequency);
        if (G.lastWhistle) { o.frequency.setValueAtTime(G.lastWhistle, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.07); }
        G.lastWhistle = f;
        a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.15 * v, t + 0.03); a.gain.setValueAtTime(0.13 * v, end); a.gain.exponentialRampToValueAtTime(0.0001, end + 0.15);
        o.connect(a); chain(o2, b, a); a.connect(G.music); send(a, 0.3);
      } else if (type === "pad") {
        INST.chord({ chords: { inst: "pad" } }, t, [m], dur, v * 0.8);
      } else { // brass: a section of detuned saws with a bright attack
        const lp = filt("lowpass", 700, 1.2);
        lp.frequency.setValueAtTime(700, t); lp.frequency.linearRampToValueAtTime(3400, t + 0.035); lp.frequency.exponentialRampToValueAtTime(1500, t + 0.25);
        [-8, 0, 8].forEach((det, j) => { const o = osc("sawtooth", f, t, end + 0.15); o.detune.value = det; chain(o, pan((j - 1) * 0.3), lp); });
        a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.095 * v, t + 0.02);
        a.gain.setValueAtTime(0.08 * v, Math.max(t + 0.03, end - 0.02)); a.gain.exponentialRampToValueAtTime(0.0001, end + 0.1);
        chain(lp, a, G.music); send(a, 0.25);
      }
    },
    cowbell(t, m, v) { // phonk cowbell, pitched to play the melody
      const f = freq(m) * 0.5, a = A.createGain(), bp = filt("bandpass", f * 1.8, 1.5);
      for (const r of [1, 1.48]) chain(osc("square", f * r, t, t + 0.4), bp);
      env(a, t, 0.16 * v, 0.001, 0.28); chain(bp, a, pan(0.1), G.music); send(a, 0.25);
    },
  };

  // ---------- Sequencer ----------
  const at = (pat, b) => (Array.isArray(pat) ? pat[b % pat.length] : pat);
  const songBars = (tr) => tr.sections.reduce((n, s) => n + s.bars, 0);
  function sectionAt(tr, bar) {
    let b = bar % songBars(tr);
    for (const sec of tr.sections) { if (b < sec.bars) return { sec, b }; b -= sec.bars; }
    return { sec: tr.sections[0], b: 0 };
  }

  function scheduleStep(tr, stepIdx, t, spb) {
    const bar = Math.floor(stepIdx / 16), s = stepIdx % 16;
    const { sec, b } = sectionAt(tr, bar);
    const on = (p) => sec.on.includes(p);
    if (s === 0 && b === 0) {
      if (sec.crash) INST.crash(t);
      if (sec.riser) INST.riser(t, sec.bars * 16 * spb);
    }
    if (sec.gap && b === sec.bars - 1 && s >= 12) return; // a beat of silence before the drop
    const prog = sec.riser ? (b * 16 + s) / (sec.bars * 16) : 1; // builds get louder as they go

    for (const name of ["kick", "snare", "clap", "hat", "ohat", "perc"]) {
      if (!on(name)) continue;
      const pat = (sec.drums && sec.drums[name]) || (tr.drums && tr.drums[name]);
      if (!pat) continue;
      const c = at(pat, b)[s];
      if (!c || c === ".") continue;
      let v = c === "X" ? 1.15 : c === "g" ? 0.4 : 1;
      if (sec.riser && (name === "snare" || name === "clap")) v *= 0.35 + 0.75 * prog;
      if (name === "hat" && (c === "r" || c === "R")) { const k = c === "r" ? 3 : 4; for (let j = 0; j < k; j++) INST.hat(t + (j * spb) / k, 0.75, false); continue; }
      if (name === "hat") INST.hat(t, v * (s % 4 === 0 ? 1 : 0.75), false);
      else if (name === "ohat") INST.hat(t, v, true);
      else INST[name](t, v);
    }
    if (on("chords")) {
      const rh = sec.chordRhythm || tr.chords.rhythm;
      if (rh[s] === "x") {
        let len = 1; while (s + len < 16 && rh[s + len] !== "x") len++;
        INST.chord(tr, t, tr.chords.prog[b % tr.chords.prog.length], len * spb * 0.92, 1);
      }
    }
    if (on("bass")) for (const n of tr.bass.bars[b % tr.bass.bars.length]) if (n[0] === s) INST.bass(tr, t, n, n[2] * spb * 0.95, 1);
    for (const part of ["lead", "lead2"]) {
      if (!on(part) || !tr[part]) continue;
      for (const [st, m, len] of tr[part].bars[b % tr[part].bars.length] || []) if (st === s) INST.lead(tr[part].inst, t, m, len * spb * 0.95, 1);
    }
    if (on("perc") && tr.perc) for (const [st, m] of tr.perc.bars[b % tr.perc.bars.length]) if (st === s) INST.cowbell(t, m, 1);
    if (on("vox") && tr.vox) for (const [st, w] of tr.vox[b % tr.vox.length] || []) if (st === s) INST.vox(t, w);
  }

  let current = null, timer = null, nextTime = 0, stepIdx = 0;
  const stepLen = (tr) => 60 / tr.bpm / 4;
  const swingAt = (tr, s, spb) => (s % 2 ? tr.swing * spb : 0);

  function startLoop(name) {
    const tr = TRACKS[name];
    if (!tr) return;
    stopLoop(0.6);
    current = name;
    G = buildGraph(A, A.destination, tr.vol);
    G.pump = !!tr.pump;
    G.master.gain.setValueAtTime(0.0001, A.currentTime); G.master.gain.exponentialRampToValueAtTime(0.42 * tr.vol, A.currentTime + 0.8);
    nextTime = A.currentTime + 0.08; stepIdx = 0;
    timer = setInterval(() => {
      const spb = stepLen(tr);
      while (nextTime < A.currentTime + 0.15) {
        scheduleStep(tr, stepIdx, nextTime + swingAt(tr, stepIdx % 16, spb), spb);
        nextTime += spb; stepIdx++;
      }
    }, 30);
  }
  function stopLoop(fade = 0.3) {
    clearInterval(timer); timer = null;
    if (G) { const m = G.master; m.gain.cancelScheduledValues(A.currentTime); m.gain.setValueAtTime(m.gain.value || 0.0001, A.currentTime); m.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + fade); setTimeout(() => m.disconnect(), fade * 1000 + 300); }
    G = null; current = null;
  }

  function ensureContext() {
    if (A) return true;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    A = new AC();
    noiseBuf = makeNoise(A);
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
      if (header.querySelector(".nav-links")) header.insertBefore(btn, header.querySelector(".nav-toggle")); else header.appendChild(btn);
    }
    const unlock = () => { play(); if (A && A.state === "running") ["pointerdown", "keydown", "touchend"].forEach((ev) => document.removeEventListener(ev, unlock, true)); };
    ["pointerdown", "keydown", "touchend"].forEach((ev) => document.addEventListener(ev, unlock, true));
  }
  function setTrack(name) { want = name; if (on && A) play(); }

  // For testing: render part of a track offline. Returns loudness and a 22 kHz mono copy for previews.
  async function analyze(name, seconds = 20, fromBar = 0) {
    const tr = TRACKS[name], OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    const prev = { A, G, noiseBuf };
    A = new OAC(2, 44100 * seconds, 44100);
    noiseBuf = makeNoise(A);
    G = buildGraph(A, A.destination, tr.vol); G.pump = !!tr.pump;
    const spb = stepLen(tr);
    for (let i = fromBar * 16, t = 0.05; t < seconds - 0.3; i++, t += spb) scheduleStep(tr, i, t + swingAt(tr, i % 16, spb), spb);
    const buf = await A.startRendering();
    ({ A, G, noiseBuf } = prev);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    let peak = 0, sum = 0; const mono = [];
    for (let i = 0; i < L.length; i++) { const x = (L[i] + R[i]) / 2; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sum += x * x; if (i % 2 === 0) mono.push(x); }
    return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / L.length).toFixed(3), samples: mono, bars: songBars(tr), secondsPerLoop: +(songBars(tr) * 16 * spb).toFixed(1) };
  }

  const pause = () => { if (A) A.suspend(); };
  const resume = () => { if (A && on) A.resume(); };
  root.CCMusic = { init, setTrack, toggle, analyze, pause, resume, TRACKS };
})(self);
