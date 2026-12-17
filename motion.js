// Moving backgrounds. Everything here is decoration: the site works without it.
{
  const root = document.documentElement;
  if (document.body.classList.contains("games")) try { sessionStorage.setItem("biwm_in", "1"); } catch {}
  const moving = () => root.dataset.motion !== "off";
  const between = (a, b) => a + Math.random() * (b - a);

  /* ---------- Floating lights behind each section ---------- */
  function drift(parent, kind, count, style) {
    if (!parent) return;
    const box = document.createElement("div");
    box.className = "drift " + kind;
    box.setAttribute("aria-hidden", "true");
    for (let i = 0; i < count; i++) {
      const light = document.createElement("i");
      light.style.cssText = style(i, count);
      box.append(light);
    }
    parent.prepend(box);
  }
  const t = (a, b) => { const s = between(a, b); return `--t:${s.toFixed(1)}s;--d:-${between(0, s).toFixed(1)}s;`; };
  drift(document.querySelector("#music"), "rise", 11, (i, n) => {
    const w = between(50, 170);
    return `--x:${((i + Math.random()) / n * 100).toFixed(1)}%;--w:${w.toFixed(0)}px;--h:${(w * .58).toFixed(0)}px;--s:${between(-90, 90).toFixed(0)}px;--far:${between(1150, 1300).toFixed(0)}px;` + t(16, 34);
  });
  const eyes = spots => i => `--x:${spots[i][0]}%;--y:${spots[i][1]}%;--w:${spots[i][2]}px;--h:${spots[i][2] * .62}px;--d:-${between(0, 11).toFixed(1)}s`;
  drift(document.querySelector(".toys > div:first-child"), "eyes", 6, eyes([[38, 24, 74], [5, 52, 100], [90, 46, 92], [61, 31, 56], [13, 84, 62], [82, 80, 110]]));
  drift(document.querySelector(".games main"), "eyes", 7, eyes([[2, 30, 70], [93, 22, 80], [47, 14, 60], [23, 52, 64], [72, 52, 70], [1, 84, 84], [92, 80, 66]]));
  drift(document.querySelector(".toys > div:last-child"), "ring", 12, (i, n) => `--a:${i / n * 360}deg`);
  drift(document.querySelector("#links"), "pass", 7, i => {
    const w = between(130, 340);
    return `--y:${(i * 15 + between(-4, 4)).toFixed(0)}%;--w:${w.toFixed(0)}px;--h:${(w * .34).toFixed(0)}px;` + t(26, 52);
  });

  /* ---------- Records and games arrive when you reach them ---------- */
  const seen = new IntersectionObserver(list => {
    for (const e of list) if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); }
  }, { threshold: .2 });
  document.querySelectorAll(".songs, .shelf").forEach(e => seen.observe(e));

  /* ---------- The wall of light bars at the top ---------- */
  const hero = document.querySelector(".hero"), canvas = document.createElement("canvas"), g = canvas.getContext("2d");
  canvas.className = "bars";
  canvas.setAttribute("aria-hidden", "true");
  hero.prepend(canvas);

  const PITCH = 24, ROW = 78, THICK = 13, SHADES = 28;
  const stops = [[21, 23, 88], [30, 36, 122], [46, 60, 178], [88, 124, 232], [166, 200, 250]];
  const shade = Array.from({ length: SHADES }, (_, i) => {
    const v = i / (SHADES - 1) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(v)), f = v - k;
    return "rgb(" + stops[k].map((c, j) => Math.round(c + (stops[k + 1][j] - c) * f)).join() + ")";
  });
  let W = 0, H = 0, bars = [], sparks = [], ripples = [], pointer = null, energy = 0, clock = 0, last = 0, shown = true, ready = false;

  function layout() {
    const r = hero.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // stay dark behind words so they are always easy to read
    const quiet = [...hero.querySelectorAll("h1, p, .top a, .actions, #back")].filter(e => e.offsetParent).map(e => e.getBoundingClientRect())
      .map(q => [q.left - r.left - 16, q.top - r.top - 10, q.right - r.left + 16, q.bottom - r.top + 10]);
    const calm = (x, y) => {
      let m = 1;
      for (const [a, b, c, d] of quiet) m = Math.min(m, Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d)) / 130);
      return .2 + .8 * Math.min(1, m);
    };
    bars = [];
    for (let c = 0; c * PITCH < W + PITCH; c++) {
      const push = Math.sin(c * 12.9898) * 43758.5453 % 1 * 30;
      for (let y = -ROW + push; y < H + ROW; y += ROW) {
        const x = c * PITCH + PITCH / 2, len = ROW * .62;
        bars.push([x, y, len, calm(x, y + len / 2)]);
      }
    }
    sparks = Array.from({ length: Math.round(W * H / 26000) }, () => [Math.random() * W, Math.random() * H, between(1, 2.6), between(0, 9), between(.5, 1.3)]).filter(s => calm(s[0], s[1]) > .85);
    ready = true;
  }
  function paint() {
    const T = clock, buckets = Array.from({ length: SHADES }, () => []);
    ripples = ripples.filter(r => T - r[2] < 2.4);
    for (const b of bars) {
      const [x, y, len, calm] = b, my = y + len / 2;
      // slow waves crossing each other, like the picture's background glowing
      let v = .42 + .23 * Math.sin(x * .0062 + my * .004 - T * .85) + .18 * Math.sin(x * .0031 - my * .011 + T * .6) + .12 * Math.sin((x + my) * .017 + T * 1.5);
      v += energy * .22 * Math.max(0, Math.sin(x * .02 - T * 6));          // dances while music plays
      if (pointer) v += .5 * Math.exp(-((x - pointer[0]) ** 2 + (my - pointer[1]) ** 2) / 14000);
      for (const r of ripples) { const age = T - r[2], d = Math.hypot(x - r[0], my - r[1]) - age * 520; v += .8 * Math.exp(-d * d / 3600) * (1 - age / 2.4); }
      buckets[Math.max(0, Math.min(SHADES - 1, Math.floor(v * calm * SHADES)))].push(b);
    }
    g.fillStyle = "#14154f"; g.fillRect(0, 0, W, H);
    g.lineCap = "round"; g.lineWidth = THICK;
    buckets.forEach((list, i) => {
      if (!list.length) return;
      g.strokeStyle = shade[i]; g.beginPath();
      for (const [x, y, len] of list) { g.moveTo(x, y); g.lineTo(x, y + len); }
      g.stroke();
    });
    g.fillStyle = "#fbf4c4";
    for (const [x, y, r, p, s] of sparks) {
      const a = Math.sin(T * s + p); if (a < .2) continue;
      g.globalAlpha = (a - .2) * .9; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }
  const audio = document.getElementById("audio");
  function frame(now) {
    requestAnimationFrame(frame);
    if (now - last < 30) return;                          // about 30 pictures a second is plenty
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (!shown || !ready || !moving() || document.body.classList.contains("in-game")) return;
    energy += ((audio && !audio.paused ? 1 : 0) - energy) * dt * 1.5;
    clock += dt * (1 + energy * .6);
    paint();
  }
  new IntersectionObserver(e => { shown = e[0].isIntersecting; }).observe(hero);
  const relayout = () => { layout(); paint(); };
  new ResizeObserver(relayout).observe(hero);
  document.fonts?.ready.then(relayout);
  addEventListener("click", e => { if (e.target.closest(".still")) relayout(); });

  hero.addEventListener("pointermove", e => {
    const r = hero.getBoundingClientRect();
    pointer = [e.clientX - r.left, e.clientY - r.top];
    if (e.pointerType !== "mouse" || !moving()) return;
    root.style.setProperty("--px", (pointer[0] / r.width * 2 - 1).toFixed(2));
    root.style.setProperty("--py", (pointer[1] / r.height * 2 - 1).toFixed(2));
  });
  for (const t of ["pointerleave", "pointercancel"]) hero.addEventListener(t, () => { pointer = null; });
  hero.addEventListener("pointerdown", e => { const r = hero.getBoundingClientRect(); ripples.push([e.clientX - r.left, e.clientY - r.top, clock]); if (ripples.length > 5) ripples.shift(); });
  requestAnimationFrame(frame);
}
