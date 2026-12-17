// The cats. Their eyes look at your mouse or finger, and you can pet them.
// They are ordinary parts of the page: nothing is redrawn while you scroll.
{
  const heads = [...document.querySelectorAll(".cat-head")];
  let at = null, waiting = false;
  function look() {
    waiting = false;
    for (const h of heads) {
      const b = h.getBoundingClientRect(); if (!b.width || b.bottom < 0 || b.top > innerHeight) continue;
      const x = at[0] - b.left - b.width / 2, y = at[1] - b.top - b.height * .55, d = Math.hypot(x, y) || 1, k = Math.min(1, d / b.width);
      h.style.setProperty("--lx", (x / d * k * 13).toFixed(1) + "px"); h.style.setProperty("--ly", (y / d * k * 7).toFixed(1) + "px");
    }
  }
  const follow = e => { if (e.type === "pointermove" && e.pointerType !== "mouse") return; at = [e.clientX, e.clientY]; if (!waiting) { waiting = true; requestAnimationFrame(look); } };
  addEventListener("pointermove", follow, { passive: true }); addEventListener("pointerdown", follow, { passive: true });
  heads.forEach(h => { let t; h.addEventListener("click", () => { h.classList.add("petted"); clearTimeout(t); t = setTimeout(() => h.classList.remove("petted"), 1500); }); });
}
