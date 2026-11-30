// Concrete Crown — keyboard + touch controls (shared by both game modes).
// handlers: { canShoot(), onInput(keys), onShootStart(), onShootRelease(holdMs), onSteal(), onShove()? }
(function (root) {
  function attach(h) {
    const keys = { up: false, down: false, left: false, right: false };
    const KEYMAP = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
    const ctl = { chargeStart: null, keys };
    const input = () => h.onInput({ ...keys });

    function shootDown() {
      if (ctl.chargeStart !== null || !h.canShoot()) return;
      ctl.chargeStart = performance.now();
      h.onShootStart();
    }
    function shootUp() {
      if (ctl.chargeStart === null) return;
      const hold = performance.now() - ctl.chargeStart;
      ctl.chargeStart = null;
      h.onShootRelease(hold);
    }

    document.addEventListener("keydown", (e) => {
      if (e.target.tagName === "INPUT") return;
      if (KEYMAP[e.code]) { e.preventDefault(); if (!keys[KEYMAP[e.code]]) { keys[KEYMAP[e.code]] = true; input(); } }
      else if (e.code === "Space") { e.preventDefault(); if (!e.repeat) shootDown(); }
      else if (e.code === "KeyE") h.onSteal();
      else if (e.code === "KeyQ" && h.onShove) h.onShove();
    });
    document.addEventListener("keyup", (e) => {
      if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = false; input(); }
      else if (e.code === "Space") shootUp();
    });
    window.addEventListener("blur", () => { for (const k in keys) keys[k] = false; input(); shootUp(); });

    document.querySelectorAll(".dpad button").forEach((b) => {
      const set = (v) => (e) => { e.preventDefault(); keys[b.dataset.dir] = v; b.classList.toggle("on", v); input(); };
      b.addEventListener("pointerdown", set(true));
      ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, set(false)));
    });
    const shoot = document.getElementById("t-shoot"), stl = document.getElementById("t-steal");
    if (shoot) {
      shoot.addEventListener("pointerdown", (e) => { e.preventDefault(); shootDown(); });
      ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => shoot.addEventListener(ev, shootUp));
    }
    if (stl) stl.addEventListener("pointerdown", (e) => { e.preventDefault(); h.onSteal(); });
    const shv = document.getElementById("t-shove");
    if (shv && h.onShove) shv.addEventListener("pointerdown", (e) => { e.preventDefault(); h.onShove(); });

    ctl.cancel = () => { ctl.chargeStart = null; };
    return ctl;
  }
  root.CCControls = { attach };
})(self);
