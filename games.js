const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === "button") e.type = "button"; return e; };
const store = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch {} }
};
const rand = n => Math.floor(Math.random() * n);
const stage = $("stage");
const ms = v => v + " ms", plain = v => v.toLocaleString(), secs = v => v + " s";

/* ---------- Helpers every game gets ----------
   Anything added through ui (events, timers, frames) is cleaned up
   by itself when you leave or restart the game.                     */
function makeUI(game) {
  const ctl = new AbortController(), timers = new Set();
  let frame = 0, bestKey = game.key || "biwm_best_" + game.id;
  const ui = {
    on: (t, type, fn, opt) => t.addEventListener(type, fn, { ...opt, signal: ctl.signal }),
    after(wait, fn) { const t = setTimeout(() => { timers.delete(t); fn(); }, wait); timers.add(t); return t; },
    cancel(t) { clearTimeout(t); timers.delete(t); },
    loop(fn) {
      let last = performance.now();
      const run = now => { frame = requestAnimationFrame(run); const dt = Math.min(50, now - last); last = now; fn(dt); };
      frame = requestAnimationFrame(run);
    },
    score(v) { $("score").textContent = typeof v === "number" ? game.show(v) : v; },
    best(v) {                                   // returns true for a new record
      const old = parseFloat(store.get(bestKey)) || 0;
      const record = v != null && (!old || (game.low ? v < old : v > old));
      if (record) store.set(bestKey, v);
      const now = record ? v : old;
      $("best").textContent = now ? game.show(now) : "None yet";
      return record;
    },
    useBest(key) { bestKey = key; ui.best(); },
    message(title, text, button = "Play again", fn = () => play(game)) {
      const m = el("div", "msg"), b = el("button", "btn", button);
      m.setAttribute("role", "status");
      m.append(el("b", "", title), el("span", "", text), b);
      stage.append(m);
      b.disabled = true;                        // so a late tap can't skip it
      ui.after(450, () => { b.disabled = false; b.focus({ preventScroll: true }); });
      b.onclick = () => { m.remove(); fn(); };
    },
    directions(fn) {                            // arrow keys, WASD and swipes
      const keys = { ArrowUp: "u", w: "u", ArrowDown: "d", s: "d", ArrowLeft: "l", a: "l", ArrowRight: "r", d: "r" };
      ui.on(document, "keydown", e => {
        const k = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
        if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault(); fn(k);
      });
      let from = null;
      stage.classList.add("swipe");
      ui.on(stage, "pointerdown", e => { from = [e.clientX, e.clientY]; });
      ui.on(document, "pointermove", e => {
        if (!from) return;
        const x = e.clientX - from[0], y = e.clientY - from[1];
        if (Math.max(Math.abs(x), Math.abs(y)) < 26) return;
        from = game.id === "snake" ? [e.clientX, e.clientY] : null;
        fn(Math.abs(x) > Math.abs(y) ? (x > 0 ? "r" : "l") : (y > 0 ? "d" : "u"));
      });
      for (const t of ["pointerup", "pointercancel"]) ui.on(document, t, () => { from = null; });
    },
    canvas(size) {                              // drawn in size x size units, sharp on any screen
      const c = el("canvas"), g = c.getContext("2d");
      c.setAttribute("role", "img"); c.setAttribute("aria-label", game.name + " board");
      stage.append(c);
      return () => {
        const px = Math.round(c.clientWidth * Math.min(devicePixelRatio || 1, 2)) || size;
        if (c.width !== px) c.width = c.height = px;
        g.setTransform(px / size, 0, 0, px / size, 0, 0);
        return g;
      };
    },
    stop() { ctl.abort(); timers.forEach(clearTimeout); cancelAnimationFrame(frame); stage.classList.remove("swipe"); stage.textContent = ""; $("extra").textContent = ""; }
  };
  return ui;
}
// Instant press for mouse and touch, and still works from the keyboard
function press(ui, target, fn) {
  ui.on(target, "pointerdown", e => { if (e.button === 0) fn(e); });
  ui.on(target, "click", e => { if (e.detail === 0) fn(e); });
}
function bigPad() {
  const b = el("button", "pad"), big = el("b"), small = el("span");
  b.append(big, small); stage.append(b);
  return { b, set(cls, x, y) { b.className = "pad " + cls; big.textContent = x; small.textContent = y; } };
}

/* ---------- Cat run: the level and how the cat moves ---------- */
const CatRun = (() => {
  const SPEED = 8.2, GRAVITY = 70, JUMP = 18.4, BOUNCE = 26, STEP = 1 / 120;
  // f4 = 4 flat tiles, g3 = a gap of 3, u1 / d1 = the roof goes up / down, c2 = 2 cucumbers, h = chimney, p = bouncy awning
  const PLAN = `f12 c1 f8 c1 f8 g2 f8 c1 f7 u1 f7 c1 f7 u1 f7 d2 f7
    c2 f8 g2 f7 c1 f7 h f8 h f7 c2 f8 g3 f7 u1 f6 c1 f7 u1 f6 c1 f7 d2 f7
    p g5 f8 c2 f7 p f2 u3 f7 c1 f7 g3 f7 d1 f6 d1 f6 d1 f7 c2 f7 g2 f6 g2 f7
    h f7 c2 f7 u1 f6 u1 f6 g2 f6 c2 f7 p g5 f8 c1 f6 c1 f6 c1 f7 d2 f7 g3 f7
    c3 f8 u1 f6 c1 f6 g3 f7 h f6 c1 f7 p f2 u3 f7 c2 f7 g3 f6 g2 f7 d3 f8 c2 f6 h f7 c3 f14`;
  const level = [];
  let roof = 1;
  for (const word of PLAN.trim().split(/\s+/)) {
    const kind = word[0], n = +word.slice(1) || 1;
    if (kind === "u") roof += n;
    else if (kind === "d") roof -= n;
    else for (let i = 0; i < n; i++) level.push({ top: kind === "g" ? -99 : roof, it: "chp".includes(kind) ? kind : "" });
  }
  const END = level.length - 9;
  for (let i = 0; i < 12; i++) level.push({ top: roof, it: "" });
  const at = i => level[Math.max(0, Math.min(level.length - 1, i))];
  const floorAt = i => at(i).top + (at(i).it === "h" ? 1 : 0);

  function step(s, hold) {
    if (s.ground && hold) { s.vy = JUMP; s.ground = false; }
    s.x += SPEED * STEP;
    if (s.x >= END) { s.home = true; return; }
    s.vy -= GRAVITY * STEP;
    const a = Math.floor(s.x + .15), b = Math.floor(s.x + .65), next = s.y + s.vy * STEP, floor = Math.max(floorAt(a), floorAt(b));
    if (s.vy <= 0 && next <= floor && s.y >= floor - .4) { s.y = floor; s.vy = 0; s.ground = true; }
    else { s.y = next; s.ground = false; }
    if (floor - s.y > .4 && floor > -9 || s.y < -3) s.dead = true;                       // ran into a wall or fell
    for (const i of [a, b]) {
      const c = at(i);
      if (c.it === "c" && s.x + .65 > i + .25 && s.x + .15 < i + .75 && s.y < c.top + .5) s.dead = true;
      if (c.it === "p" && s.y <= c.top + .1 && s.x + .4 > i) { s.vy = BOUNCE; s.y = c.top + .11; s.ground = false; }
    }
  }
  return { level, END, STEP, step, begin: () => ({ x: 0, y: 1, vy: 0, ground: true, dead: false, home: false }) };
})();

/* ---------- A small cat face for the drawn games ---------- */
const INK = "#0d1d28";
function kitty(g, x, y, r, lookX = 0, lookY = 0) {
  const lx = Math.max(-1, Math.min(1, lookX)) * r * .12, ly = Math.max(-1, Math.min(1, lookY)) * r * .08;
  g.save(); g.translate(x, y); g.fillStyle = INK; g.strokeStyle = INK; g.lineJoin = "round"; g.lineWidth = r * .14; g.beginPath();
  for (const s of [-1, 1]) { g.moveTo(s * r * .86, -r * .2); g.lineTo(s * r * .82, -r * 1.12); g.lineTo(s * r * .2, -r * .8); g.closePath(); } g.fill(); g.stroke();
  g.beginPath(); g.ellipse(0, 0, r * 1.02, r * .9, 0, 0, 7); g.fill();
  for (const s of [-1, 1]) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(s * r * .44, -r * .04, r * .28, r * .31, 0, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.ellipse(s * r * .44 + lx, -r * .04 + ly, r * .1, r * .22, 0, 0, 7); g.fill(); }
  g.fillStyle = "#e4cfa4"; g.beginPath(); g.moveTo(-r * .1, r * .34); g.lineTo(r * .1, r * .34); g.lineTo(0, r * .46); g.fill(); g.restore();
}

/* ---------- Four in a row: finding lines, and how the cat thinks ---------- */
const Four = (() => {
  const WAYS = [[1, 0], [0, 1], [1, 1], [1, -1]], at = (b, c, r) => c >= 0 && c < 7 && r >= 0 ? b[c][r] : undefined;
  function line(b, c, r) {                                                              // the four pieces through this one, if there are four
    const who = b[c][r];
    for (const [x, y] of WAYS) { const l = [[c, r]]; for (const s of [1, -1]) for (let k = 1; at(b, c + x * k * s, r + y * k * s) === who; k++) l.push([c + x * k * s, r + y * k * s]); if (l.length > 3) return l; }
    return null;
  }
  function value(b) {                                                                   // good for the cat is more than 0
    let v = 0; for (const p of b[3]) v += p === 2 ? 3 : -3;
    for (let c = 0; c < 7; c++) for (let r = 0; r < 6; r++) for (const [x, y] of WAYS) { const ec = c + x * 3, er = r + y * 3; if (ec > 6 || er > 5 || er < 0) continue; let me = 0, you = 0; for (let k = 0; k < 4; k++) { const p = b[c + x * k][r + y * k]; if (p === 2) me++; else if (p === 1) you++; } if (!you) v += [0, 0, 2, 7][me] || 0; if (!me) v -= [0, 0, 2, 8][you] || 0; }
    return v;
  }
  const ORDER = [3, 2, 4, 1, 5, 0, 6];
  function look(b, depth, cat, lo, hi) {
    if (!depth) return value(b); let best = null;
    for (const c of ORDER) {
      if (b[c].length > 5) continue; b[c].push(cat ? 2 : 1); const won = line(b, c, b[c].length - 1), v = won ? (cat ? 1 : -1) * (10000 + depth) : look(b, depth - 1, !cat, lo, hi); b[c].pop();
      if (best === null || (cat ? v > best : v < best)) best = v; if (cat) lo = Math.max(lo, v); else hi = Math.min(hi, v); if (lo >= hi) break;
    }
    return best ?? 0;
  }
  function move(b, hard) {
    const open = ORDER.filter(c => b[c].length < 6); if (!hard && Math.random() < .22) return open[Math.floor(Math.random() * open.length)];
    let pick = open[0], best = -Infinity;
    for (const c of open) { b[c].push(2); const v = line(b, c, b[c].length - 1) ? 1e6 : look(b, hard ? 5 : 1, false, -Infinity, Infinity) + Math.random(); b[c].pop(); if (v > best) { best = v; pick = c; } }
    return pick;
  }
  return { line, move };
})();

const games = [
/* ---------- Cat run ---------- */
{ id: "catrun", name: "Cat run", blurb: "Jump across the rooftops to get home.", how: "Click, tap or press Space to jump. Hold to keep jumping. One mistake and you start again.", label: "Distance", show: v => v + "%",
  start(ui) {
    const S = 320, T = 20, AT = 4, draw = ui.canvas(S);
    let cat = CatRun.begin(), trips = 1, held = false, crash = 0, done = false, time = 0, left = 0, top = 0, squash = 0, puffs = [], camY = 1;
    const started = () => cat.x > 0.01, far = () => Math.min(100, Math.floor(cat.x / CatRun.END * 100));
    ui.score(0);
    const note = el("p", "", "1st try");
    $("extra").append(note);
    const hint = el("div", "field"); hint.style.cssText = "background:none;pointer-events:none;--hint:#fff";
    hint.append(el("p", "", "Click, tap or press Space to start")); stage.append(hint);
    let going = false;
    const down = () => { if (done) return; if (!going) { going = true; hint.remove(); return; } held = true; };
    const up = () => { held = false; };
    ui.on(stage, "pointerdown", e => { if (e.button === 0 && !e.target.closest(".msg")) down(); });
    for (const t of ["pointerup", "pointercancel", "blur"]) ui.on(window, t, up);
    ui.on(document, "keydown", e => { if ((e.key === " " || e.key === "ArrowUp" || e.key === "w") && !e.target.closest("button, a, input")) { e.preventDefault(); if (!e.repeat) down(); } });
    ui.on(document, "keyup", up);
    stage.style.touchAction = "none";
    const ended = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th") + " try";

    function again() { cat = CatRun.begin(); crash = 0; trips++; note.textContent = ended(trips); left = 0; camY = 1; puffs = []; ui.score(0); }
    function puff(n, color) { for (let i = 0; i < n; i++) puffs.push([cat.x + .4, cat.y + .4, (Math.random() - .5) * 9, Math.random() * 8, .6, color]); }

    ui.loop(dt => {
      dt /= 1000; time += dt;
      if (going && !done) {
        if (crash) { crash += dt; if (crash > .75) again(); }
        else {
          left += dt;
          while (left > CatRun.STEP - 1e-6 && !cat.dead && !cat.home) {
            const air = !cat.ground; CatRun.step(cat, held); left -= CatRun.STEP;
            if (air && cat.ground) { squash = 1; puff(3, "#6295aa"); }
          }
          ui.score(far());
          if (cat.dead) { crash = .001; puff(16, "#0d1d28"); if (far() > 0) ui.best(far()); }
          if (cat.home) { done = true; held = false; const r = ui.best(100); ui.score(100); ui.after(500, () => ui.message("Home safe", (r ? "New best! " : "") + (trips === 1 ? "First try, wow" : "It took " + trips + " tries"))); }
        }
      }
      squash = Math.max(0, squash - dt * 6);
      camY += (Math.max(1, cat.y) - camY) * Math.min(1, dt * 4);

      /* drawing: x and y in tiles, y goes up */
      const g = draw(), cam = cat.x - AT, X = x => (x - cam) * T, Y = y => S - 92 - (y - camY) * T;
      g.fillStyle = "#e3eff5"; g.fillRect(0, 0, S, S);
      g.fillStyle = "#fff"; g.beginPath(); g.arc(250 - cat.x * .12, 62, 24, 0, 7); g.fill();
      for (const [speed, color, base, seedy] of [[.18, "#bedae6", 150, 3], [.4, "#8bb1c1", 108, 8]]) {           // far away houses
        g.fillStyle = color;
        const w = 46, shift = cat.x * T * speed;
        for (let i = Math.floor(shift / w); i * w - shift < S; i++) { const r = Math.abs(Math.sin(i * 12.9 + seedy) * 43758.5) % 1, h = base + r * 60 + (camY - 1) * T * speed; g.fillRect(i * w - shift, S - h, w - (r > .5 ? 0 : 7), h); }
      }
      const a = Math.floor(cam), b = Math.min(CatRun.level.length - 1, Math.ceil(cam + 17));
      for (let i = a; i <= b; i++) {
        const c = CatRun.level[Math.max(0, i)]; if (c.top < -9) continue;
        g.fillStyle = "#1e3139"; g.fillRect(X(i), Y(c.top), T + .6, S);
        g.fillStyle = "#0d1d28"; g.fillRect(X(i), Y(c.top), T + .6, 5);
        if (i % 4 === 1 && Math.abs(Math.sin(i * 7.7)) > .35) { g.fillStyle = "#ffffff"; g.fillRect(X(i) + 5, Y(c.top) + 18, 10, 13); }      // lit windows
        if (c.it === "h") { g.fillStyle = "#3e6373"; g.fillRect(X(i) + 1, Y(c.top + 1), T - 2, T + 1); g.fillStyle = "#0d1d28"; g.fillRect(X(i) - 1, Y(c.top + 1), T + 2, 5); }
        if (c.it === "c") {
          g.fillStyle = "#304c58"; g.beginPath(); g.roundRect(X(i) + 4, Y(c.top) - 12, 12, 13, 6); g.fill();
          g.fillStyle = "#ffffff"; g.fillRect(X(i) + 7, Y(c.top) - 8, 2, 6); g.fillRect(X(i) + 11.5, Y(c.top) - 9, 2, 7);
        }
        if (c.it === "p") { g.fillStyle = "#0d1d28"; g.beginPath(); g.roundRect(X(i) - 2, Y(c.top) - 5, T + 4, 7, 3); g.fill(); g.fillStyle = "#fff"; for (const k of [2, 10]) g.fillRect(X(i) + k, Y(c.top) - 5, 4, 5); }
      }
      const hx = X(CatRun.END) + 34, hy = Y(CatRun.level[CatRun.END].top);                                         // home: a window with a light on
      if (hx < S + 90) { g.fillStyle = "#0d1d28"; g.fillRect(hx, hy - 74, 90, 80); g.fillStyle = "#fff"; g.fillRect(hx + 14, hy - 44, 28, 36); g.fillStyle = "#0d1d28"; g.fillRect(hx + 27, hy - 44, 2, 36); }

      puffs = puffs.filter(p => p[4] > 0);
      for (const p of puffs) { p[0] += p[2] * dt; p[1] += p[3] * dt; p[3] -= 20 * dt; p[4] -= dt; g.globalAlpha = Math.max(0, p[4] / .6); g.fillStyle = p[5]; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 3, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      if (crash) return;
      g.save();
      g.translate(X(cat.x + .4), Y(cat.y)); g.rotate(cat.ground ? 0 : Math.max(-.45, Math.min(.45, -cat.vy * .022))); g.scale(1 + squash * .12, 1 - squash * .16);
      const run = going && !done ? time * 17 : 0;
      g.strokeStyle = g.fillStyle = "#0d1d28"; g.lineCap = g.lineJoin = "round";
      g.lineWidth = 3.2;
      for (const [x, ph] of [[-7, 0], [-5, 2.2], [5, 3.4], [7, 5.4]]) { const k = cat.ground ? Math.sin(run + ph) * 5 : (x < 0 ? -6 : 6); g.beginPath(); g.moveTo(x, -8); g.lineTo(x + k * .5, -4); g.lineTo(x + k, -1.5); g.stroke(); }
      g.beginPath(); g.moveTo(-9, -11); g.quadraticCurveTo(-18, -11 - Math.sin(time * 6) * 2, -19, -20 - Math.sin(time * 6) * 3); g.stroke();
      g.beginPath(); g.ellipse(0, -10.5, 11, 5.2, 0, 0, 7); g.fill();
      g.beginPath(); g.arc(11, -15, 6.2, 0, 7); g.fill();
      g.beginPath(); g.moveTo(5.5, -17); g.lineTo(6, -25); g.lineTo(11, -20.5); g.lineTo(16, -25); g.lineTo(16.8, -17); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(13.5, -15.5, 1.3, 0, 7); g.fill();
      g.beginPath(); g.moveTo(5, -10); g.lineTo(1, -14); g.lineTo(1, -7); g.lineTo(5, -10); g.lineTo(8, -14); g.lineTo(9, -8); g.fill();      // her white ribbon
      g.restore();
    });
  } },

/* ---------- Reaction test ---------- */
{ id: "reaction", name: "Reaction test", blurb: "Click when it turns white.", how: "Click to start, then click again the moment it turns white.", label: "Last try", show: ms, low: true, key: "biwm_best",
  start(ui) {
    const p = bigPad();
    let state = "idle", t0, timer;
    ui.score("None yet");
    p.set("", "Click to start", "Then wait for white");
    press(ui, p.b, () => {
      if (state === "wait") { ui.cancel(timer); state = "idle"; p.set("", "Too early", "Click to try again"); }
      else if (state === "go") {
        const t = Math.max(1, Math.round(performance.now() - t0));
        state = "idle"; ui.score(t);
        const record = ui.best(t);
        p.set("", t + " ms", (record ? "New best" : t < 200 ? "Insane" : t < 260 ? "Fast" : t < 350 ? "Not bad" : "Kinda slow") + ". Click to go again");
      } else {
        state = "wait"; p.set("wait", "Wait for it", "Not yet");
        timer = ui.after(1200 + Math.random() * 2800, () => { state = "go"; t0 = performance.now(); p.set("go", "Click!", "Now"); });
      }
    });
  } },

/* ---------- Click speed ---------- */
{ id: "clicks", name: "Click speed", blurb: "How many clicks a second can you do?", how: "Click as fast as you can for 5 seconds. The timer starts on your first click.", label: "Last try", show: v => v + " CPS",
  start(ui) {
    const p = bigPad(), LENGTH = 5000;
    let state = "idle", count = 0, t0;
    ui.score("None yet");
    p.set("", "Click to start", "You get 5 seconds");
    press(ui, p.b, () => {
      if (state === "rest") return;
      if (state === "idle") {
        state = "on"; count = 0; t0 = performance.now();
        ui.after(LENGTH, () => {
          state = "rest";
          const cps = Math.round(count / LENGTH * 10000) / 10;
          ui.score(cps);
          const record = ui.best(cps);
          p.set("", cps + " CPS", (record ? "New best, " : "") + count + " clicks");
          ui.after(1200, () => { state = "idle"; p.set("", cps + " CPS", count + " clicks. Click to go again"); });
        });
      }
      count++;
      p.set(count % 2 ? "down" : "", String(count), "Keep clicking");
    });
    ui.loop(() => { if (state === "on") p.b.lastChild.textContent = Math.max(0, (LENGTH - performance.now() + t0) / 1000).toFixed(1) + " seconds left"; });
  } },

/* ---------- Aim trainer ---------- */
{ id: "aim", name: "Aim trainer", blurb: "Hit 20 targets as fast as you can.", how: "Hit 20 targets as fast as you can. Your score is the average time per target, and each miss adds a little.", label: "Last try", show: ms, low: true,
  start(ui) {
    const field = el("div", "field"), note = el("p", "", "Hit the target to start"), t = el("button", "target");
    t.setAttribute("aria-label", "Target");
    field.append(note, t); stage.append(field);
    let hits = -1, misses = 0, t0, x = 50, y = 50;
    const place = () => { t.style.left = x + "%"; t.style.top = y + "%"; };
    place(); ui.score("None yet");
    press(ui, t, e => {
      e.stopPropagation();
      if (hits === 20) return;
      if (++hits === 0) t0 = performance.now();
      if (hits === 20) {
        const avg = Math.round((performance.now() - t0) / 20 + misses * 15);
        t.remove(); note.textContent = ""; ui.score(avg);
        ui.message(avg + " ms each", (ui.best(avg) ? "New best! " : "") + (misses ? misses + (misses === 1 ? " miss" : " misses") : "No misses"));
        return;
      }
      note.textContent = 20 - hits + " left";
      let nx, ny;
      do { nx = 9 + Math.random() * 82; ny = 9 + Math.random() * 76; } while (Math.hypot(nx - x, ny - y) < 22);
      x = nx; y = ny; place();
    });
    ui.on(field, "pointerdown", () => { if (hits >= 0 && hits < 20) misses++; });
  } },

/* ---------- Snake ---------- */
{ id: "snake", name: "Snake", blurb: "Eat apples, don't hit the walls.", how: "Use the arrow keys or WASD, or swipe on the board. Don't hit the walls or yourself.", label: "Score", show: plain,
  start(ui) {
    const N = 16, draw = ui.canvas(N), step = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }, back = { u: "d", d: "u", l: "r", r: "l" };
    let snake = [[5, 8], [4, 8], [3, 8]], dir = "r", queue = [], apple = [11, 8], moving = false, over = false, wait = 0;
    ui.score(0);
    const turn = k => {
      if (over) return;
      const last = queue.at(-1) || dir;
      if (!moving) { if (k === "l") return; moving = true; hint.remove(); }
      if (k !== last && k !== back[last] && queue.length < 3) queue.push(k);
    };
    const hint = el("div", "field"); hint.style.background = "none"; hint.style.setProperty("--hint", "#0d1d28"); hint.style.pointerEvents = "none";
    hint.append(el("p", "", "Press an arrow key or swipe to start")); stage.append(hint);
    ui.directions(turn);

    const pad = el("div", "pad4");
    for (const [k, name, d] of [["u", "Up", "M12 6l9 11H3z"], ["l", "Left", "M6 12l11-9v18z"], ["d", "Down", "M12 18L3 7h18z"], ["r", "Right", "M18 12L7 21V3z"]]) {
      const b = el("button"); b.style.gridArea = k; b.setAttribute("aria-label", name);
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
      press(ui, b, () => turn(k)); pad.append(b);
    }
    if (navigator.maxTouchPoints > 0) $("extra").append(pad);

    ui.on(document, "visibilitychange", () => { wait = 0; });
    ui.loop(dt => {
      const pace = Math.max(72, 135 - snake.length * 1.6);
      if (moving && !over && (wait += dt) >= pace) {
        wait -= pace;
        dir = queue.shift() || dir;
        const head = [snake[0][0] + step[dir][0], snake[0][1] + step[dir][1]], eat = head[0] === apple[0] && head[1] === apple[1];
        const body = eat ? snake : snake.slice(0, -1);
        if (head.some(v => v < 0 || v >= N) || body.some(c => c[0] === head[0] && c[1] === head[1])) {
          over = true;
          const s = snake.length - 3;
          ui.message("Game over", (s && ui.best(s) ? "New best! " : "") + s + (s === 1 ? " apple" : " apples"));
        } else {
          snake = [head, ...body];
          if (eat) {
            ui.score(snake.length - 3);
            const free = [];
            for (let i = 0; i < N * N; i++) if (!snake.some(c => c[1] * N + c[0] === i)) free.push(i);
            if (free.length) { const i = free[rand(free.length)]; apple = [i % N, Math.floor(i / N)]; }
            else { over = true; ui.best(snake.length - 3); ui.message("You filled the board", "How did you even do that"); }
          }
        }
      }
      const g = draw();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { g.fillStyle = (x + y) % 2 ? "#e1eef3" : "#d0e4ed"; g.fillRect(x, y, 1.02, 1.02); }
      const ring = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      ring(apple[0] + .5, apple[1] + .55, .4, "#0d1d28"); ring(apple[0] + .5, apple[1] + .55, .24, "#fff");
      g.strokeStyle = "#497487"; g.lineWidth = .16; g.lineCap = g.lineJoin = "round";
      g.beginPath(); g.moveTo(apple[0] + .5, apple[1] + .2); g.lineTo(apple[0] + .64, apple[1] + .02); g.stroke();
      g.strokeStyle = "#0d1d28"; g.lineWidth = .8;
      g.beginPath(); snake.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x + .5, y + .5)); g.stroke();
      const [hx, hy] = snake[0], [dx, dy] = step[queue[0] || dir];
      g.fillStyle = "#0d1d28";                          // little cat ears
      for (const s of [-1, 1]) { const at = (f, w) => [hx + .5 + dx * f + dy * s * w, hy + .5 + dy * f + dx * s * w]; g.beginPath(); g.moveTo(...at(.2, .06)); g.lineTo(...at(.78, .36)); g.lineTo(...at(.05, .42)); g.fill(); }
      for (const s of [-1, 1]) ring(hx + .5 + dx * .14 + dy * s * .2, hy + .5 + dy * .14 + dx * s * .2, .09, "#fff");
    });
  } },

/* ---------- Minesweeper ---------- */
{ id: "minesweeper", name: "Minesweeper", blurb: "Clear the field without digging up a mine.", how: "Numbers show how many mines touch that square. Right click, or press and hold, to put down a flag.", label: "Time", show: secs, low: true,
  bestKey: () => "biwm_best_mines" + (store.get("biwm_mines") === "16" ? 16 : 10),
  start(ui) {
    const N = 9, hard = store.get("biwm_mines") === "16", MINES = hard ? 16 : 10;
    const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#0d1d28" d="M8 3l12 5.5L8 14z" stroke="#0d1d28" stroke-width="1.5" stroke-linejoin="round"/><path stroke="#0d1d28" stroke-width="2.6" stroke-linecap="round" d="M7 3v18M4 21h7"/></svg>';
    const MINE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="#0d1d28" stroke-width="2.6" stroke-linecap="round" d="M12 2v20M2 12h20M5 5l14 14M19 5L5 19"/><circle cx="12" cy="12" r="7" fill="#0d1d28"/><circle cx="9.5" cy="9.5" r="1.8" fill="#fff"/></svg>';
    const board = el("div", "mines"), cells = [];
    let mines = null, over = false, t0 = 0, open = 0, flagMode = false, touch = false, held = false, hold;
    ui.useBest("biwm_best_mines" + MINES); ui.score(0);
    const left = el("p"), flags = () => cells.filter(c => c.flag).length;
    const near = i => { const r = [], x = i % N, y = Math.floor(i / N); for (let b = y - 1; b <= y + 1; b++) for (let a = x - 1; a <= x + 1; a++) if (a >= 0 && b >= 0 && a < N && b < N && (a !== x || b !== y)) r.push(b * N + a); return r; };
    const name = (i, what) => cells[i].b.setAttribute("aria-label", `Row ${Math.floor(i / N) + 1}, column ${i % N + 1}, ${what}`);
    const count = () => { left.textContent = MINES - flags() + " mines left to find"; };
    function flag(i) {
      const c = cells[i];
      if (over || c.open) return;
      c.flag = !c.flag; c.b.innerHTML = c.flag ? FLAG : ""; name(i, c.flag ? "flag" : "covered"); count();
    }
    function lose(i) {
      over = true;
      mines.forEach(m => { cells[m].b.innerHTML = MINE; cells[m].b.classList.add("open"); });
      cells[i].b.classList.add("boom");
      ui.after(700, () => ui.message("Boom", "That one was a mine"));
    }
    function dig(i) {
      if (over || cells[i].flag) return;
      if (!mines) {                               // the first dig is always safe
        const safe = new Set([i, ...near(i)]);
        mines = new Set();
        while (mines.size < MINES) { const m = rand(N * N); if (!safe.has(m)) mines.add(m); }
        t0 = performance.now();
      }
      if (cells[i].open) {                        // click a finished number to open around it
        const around = near(i);
        if (cells[i].n && around.filter(k => cells[k].flag).length === cells[i].n) around.forEach(k => { if (!cells[k].open) dig(k); });
        return;
      }
      if (mines.has(i)) return lose(i);
      const todo = [i];
      while (todo.length) {
        const k = todo.pop(), c = cells[k];
        if (c.open || c.flag) continue;
        c.open = true; open++;
        c.n = near(k).filter(m => mines.has(m)).length;
        c.b.className = "open n" + c.n; c.b.textContent = c.n || ""; name(k, c.n ? c.n + " mines nearby" : "empty");
        if (!c.n) todo.push(...near(k).filter(m => !cells[m].open));
      }
      if (open === N * N - MINES) {
        over = true;
        const t = Math.max(1, Math.round((performance.now() - t0) / 1000));
        ui.score(t);
        ui.message("Field cleared", (ui.best(t) ? "New best! " : "") + "It took you " + t + (t === 1 ? " second" : " seconds"));
      }
    }
    for (let i = 0; i < N * N; i++) {
      const b = el("button"); cells.push({ b }); name(i, "covered"); board.append(b);
      ui.on(b, "pointerdown", e => {
        touch = e.pointerType !== "mouse"; held = false; ui.cancel(hold);
        if (touch) hold = ui.after(380, () => { held = true; flag(i); });
      });
      for (const t of ["pointerup", "pointerleave", "pointercancel"]) ui.on(b, t, () => ui.cancel(hold));
      ui.on(b, "click", () => { if (held) { held = false; return; } if (flagMode && !cells[i].open) flag(i); else dig(i); });
      ui.on(b, "contextmenu", e => { e.preventDefault(); if (!touch) flag(i); });
      ui.on(b, "keydown", e => {
        if (e.key === "f") flag(i);
        const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -N, ArrowDown: N }[e.key];
        if (k) { e.preventDefault(); cells[i + k]?.b.focus(); }
      });
    }
    stage.append(board);
    const choice = (text, on, fn) => { const b = el("button", "pick", text); b.setAttribute("aria-pressed", on); b.onclick = () => fn(b); $("extra").append(b); };
    $("extra").append(left); count();
    choice("10 mines", !hard, () => { store.set("biwm_mines", 10); play(this); });
    choice("16 mines", hard, () => { store.set("biwm_mines", 16); play(this); });
    choice("Place flags", false, b => { flagMode = !flagMode; b.setAttribute("aria-pressed", flagMode); });
    ui.loop(() => { if (t0 && !over) ui.score(Math.floor((performance.now() - t0) / 1000)); });
  } },

/* ---------- 2048 ---------- */
{ id: "2048", name: "2048", blurb: "Slide matching numbers together.", how: "Use the arrow keys or swipe to slide every tile. Two matching numbers join into one. Try to reach 2048.", label: "Score", show: plain,
  start(ui) {
    const COLOR = { 2: "#ffffff", 4: "#e5f0f5", 8: "#c8e0ea", 16: "#b0c9d4", 32: "#8eb2c2", 64: "#6d9cb1", 128: "#426a7c", 256: "#345462", 512: "#273f49", 1024: "#18262c", 2048: "#ffffff" };
    const wrap = el("div", "grid48"), box = el("div");
    wrap.append(box); stage.append(wrap);
    for (let i = 0; i < 16; i++) { const c = el("div", "cell"); c.style.cssText = `left:${i % 4 * 25}%;top:${Math.floor(i / 4) * 25}%`; box.append(c); }
    let tiles = [], score = 0, busy = false, won = false, over = false;
    ui.score(0);
    const at = (r, c) => tiles.find(t => t.r === r && t.c === c);
    const paint = t => { t.e.style.left = t.c * 25 + "%"; t.e.style.top = t.r * 25 + "%"; t.e.firstChild.textContent = t.v; t.e.firstChild.style.background = COLOR[t.v] || "#ffffff"; t.e.firstChild.style.color = t.v > 64 && t.v < 2048 ? "#fff" : ""; t.e.firstChild.classList.toggle("top", t.v > 1024); if (t.v > 999) t.e.firstChild.style.fontSize = "clamp(20px, 5.6vw, 32px)"; };
    const add = (r, c, v) => { const t = { r, c, v, e: el("div", "tile new") }; t.e.append(el("i")); box.append(t.e); tiles.push(t); paint(t); };
    const spawn = () => { const free = []; for (let i = 0; i < 16; i++) if (!at(i >> 2, i % 4)) free.push(i); const i = free[rand(free.length)]; add(i >> 2, i % 4, Math.random() < .9 ? 2 : 4); };
    const stuck = () => tiles.length === 16 && !tiles.some(t => [[0, 1], [1, 0]].some(([a, b]) => at(t.r + a, t.c + b)?.v === t.v));
    spawn(); spawn();
    ui.directions(d => {
      if (busy || over) return;
      let moved = false; const gone = [], grown = [];
      const flip = d === "r" || d === "d", side = d === "l" || d === "r";
      for (let line = 0; line < 4; line++) {
        const row = tiles.filter(t => (side ? t.r : t.c) === line).sort((a, b) => ((side ? a.c - b.c : a.r - b.r) * (flip ? -1 : 1)));
        let pos = 0, last = null;
        for (const t of row) {
          if (last && last.v === t.v) { gone.push(t); grown.push(last); pos--; last = null; } else last = t;
          const to = flip ? 3 - pos : pos; pos++;
          if ((side ? t.c : t.r) !== to) moved = true;
          if (side) t.c = to; else t.r = to;
        }
      }
      if (!moved && !gone.length) return;
      busy = true;
      tiles.forEach(t => { t.e.classList.remove("new"); paint(t); });
      ui.after(115, () => {
        tiles = tiles.filter(t => !gone.includes(t)); gone.forEach(t => t.e.remove());
        grown.forEach(t => { t.v *= 2; score += t.v; t.e.classList.add("new"); paint(t); });
        ui.score(score); const record = score > 0 && ui.best(score);
        spawn(); busy = false;
        if (!won && tiles.some(t => t.v === 2048)) { won = busy = true; ui.message("You made 2048", "You can keep going for a higher score", "Keep going", () => { busy = false; }); }
        else if (stuck()) { over = true; ui.message("No moves left", (record ? "New best! " : "") + "You scored " + plain(score)); }
      });
    });
  } },

/* ---------- Memory ---------- */
{ id: "memory", name: "Memory", blurb: "Find all eight matching pairs.", how: "Turn over two cards at a time and find all eight pairs in as few turns as you can.", label: "Turns", show: plain, low: true,
  start(ui) {
    const pics = ["heart", "bolt", "gem", "tree", "moon", "ghost", "apple", "key"], deck = [...pics, ...pics];
    for (let i = deck.length - 1; i > 0; i--) { const j = rand(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const grid = el("div", "cards");
    let up = [], turns = 0, found = 0, timer;
    ui.score(0);
    const hide = () => { ui.cancel(timer); up.forEach(c => { c.b.className = ""; c.b.setAttribute("aria-label", c.label); }); up = []; };
    deck.forEach((pic, i) => {
      const c = { pic, b: el("button"), label: "Card " + (i + 1) }, img = el("img");
      img.src = "icons/card-" + pic + ".svg"; img.alt = ""; c.b.append(img); c.b.setAttribute("aria-label", c.label);
      ui.on(c.b, "click", () => {
        if (c.b.className && up.length < 2) return;
        if (c.b.className === "done") return;
        if (up.length === 2) hide();             // don't make people wait
        c.b.className = "up"; c.b.setAttribute("aria-label", c.label + ", " + pic); up.push(c);
        if (up.length < 2) return;
        ui.score(++turns);
        if (up[0].pic === up[1].pic) {
          up.forEach(k => { k.b.className = "done"; }); up = [];
          if (++found === 8) ui.after(500, () => ui.message("All eight pairs", (ui.best(turns) ? "New best! " : "") + "Done in " + turns + " turns"));
        } else timer = ui.after(900, hide);
      });
      grid.append(c.b);
    });
    stage.append(grid);
  } },

/* ---------- Stack ---------- */
{ id: "stack", name: "Stack", blurb: "Drop each block on the one below.", how: "Click, tap or press Space to drop the block. Anything hanging over the edge gets cut off.", label: "Blocks", show: plain,
  start(ui) {
    const S = 320, H = 26, draw = ui.canvas(S), COLORS = ["#0d1d28", "#6a9aaf", "#29414b", "#b2cbd6", "#426a7c", "#d5e7ef"];
    let pile = [{ x: 70, w: 180 }], block, dir = 1, over = false, cam = 0, bits = [], flash = 0;
    const next = () => { const w = pile.at(-1).w; dir = pile.length % 2 ? 1 : -1; block = { x: dir > 0 ? -w * .6 : S - w * .4, w }; };
    next(); ui.score(0);
    const drop = () => {
      if (over) return;
      const under = pile.at(-1), gap = block.x - under.x;
      if (Math.abs(gap) >= under.w) {
        over = true; bits.push({ ...block, y: pile.length, v: 0, c: pile.length });
        const s = pile.length - 1;
        ui.after(500, () => ui.message("Missed it", (s && ui.best(s) ? "New best! " : "") + s + (s === 1 ? " block" : " blocks")));
        return;
      }
      if (Math.abs(gap) < 5) { block.x = under.x; flash = 1; }     // close enough counts as perfect
      else {
        const x = Math.max(block.x, under.x), w = under.w - Math.abs(gap);
        bits.push({ x: gap > 0 ? x + w : block.x, w: Math.abs(gap), y: pile.length, v: 0, c: pile.length });
        block.x = x; block.w = w;
      }
      pile.push(block); ui.score(pile.length - 1); next();
    };
    ui.on(stage, "pointerdown", e => { if (e.button === 0 && !e.target.closest(".msg")) drop(); });
    ui.on(document, "keydown", e => { if (e.key === " " && !e.target.closest("button, a")) { e.preventDefault(); if (!e.repeat) drop(); } });
    stage.style.touchAction = "manipulation";
    ui.loop(dt => {
      if (!over) {
        block.x += dir * Math.min(330, 130 + pile.length * 6) * dt / 1000;
        if (block.x > S - block.w * .4) dir = -1;
        if (block.x < -block.w * .6) dir = 1;
      }
      cam += (Math.max(0, pile.length - 6) * H - cam) * Math.min(1, dt / 120);
      flash = Math.max(0, flash - dt / 260);
      const g = draw(), y = i => S - (i + 1) * H + cam;
      const edge = (x, y, w) => { g.lineWidth = 3; g.strokeStyle = "#0d1d28"; g.strokeRect(x + 1.5, y + 1.5, Math.max(0, w - 3), H - 2); };
      g.fillStyle = "#ecf4f8"; g.fillRect(0, 0, S, S);
      g.fillStyle = "#0d1d28"; g.fillRect(70, y(0), 180, H + .5);
      for (let i = Math.max(1, pile.length - 14); i < pile.length; i++) { g.fillStyle = COLORS[i % 6]; g.fillRect(pile[i].x, y(i), pile[i].w, H + .5); edge(pile[i].x, y(i), pile[i].w); }
      if (flash && pile.length > 1) { g.globalAlpha = flash * .7; g.fillStyle = "#fff"; g.fillRect(pile.at(-1).x, y(pile.length - 1), pile.at(-1).w, H); g.globalAlpha = 1; }
      if (!over) { g.fillStyle = COLORS[pile.length % 6]; g.fillRect(block.x, y(pile.length), block.w, H); edge(block.x, y(pile.length), block.w); }
      bits = bits.filter(b => b.v < 900);
      for (const b of bits) { b.v += dt * 1.1; b.fall = (b.fall || 0) + b.v * dt / 1000; g.fillStyle = COLORS[b.c % 6]; g.fillRect(b.x, y(b.y) + b.fall, b.w, H); }
    });
  } },

/* ---------- Cat tower ---------- */
{ id: "tower", name: "Cat tower", blurb: "Hop up as high as you can.", how: "The cat hops by itself. Move the mouse, slide your finger or use the left and right arrows to steer, and don't fall.", label: "Height", show: plain,
  start(ui) {
    const S = 320, draw = ui.canvas(S), UP = -430, FALL = 820;
    let cat = { x: 160, y: 250, vx: 0, vy: 0 }, aim = null, keys = 0, cam = 0, top = 0, going = false, over = false, spot = 250, shelves = [{ x: 110, y: 268, w: 100, m: 0 }], squash = 0;
    const grow = () => {                                          // shelves get smaller, further apart and start to slide
      while (spot > cam - 60) {
        const hard = Math.min(1, (250 - spot) / 6000); spot -= 46 + hard * 40 + Math.random() * 8; const w = 74 - hard * 28;
        shelves.push({ x: Math.random() * (S - w), y: spot, w, m: Math.random() < hard * .7 + .08 ? (Math.random() < .5 ? -1 : 1) * (28 + hard * 50) : 0 });
      }
    };
    grow(); ui.score(0);
    const hint = el("p", "hint", "Click, tap or press a key to start"); stage.append(hint);
    const begin = () => { if (!going) { going = true; cat.vy = UP; hint.remove(); } };
    const follow = e => { const b = stage.getBoundingClientRect(); aim = (e.clientX - b.left) / b.width * S; };
    ui.on(stage, "pointerdown", e => { if (e.target.closest(".msg")) return; follow(e); begin(); });
    ui.on(document, "pointermove", follow); stage.style.touchAction = "none";
    const turn = (e, on) => { const k = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 }[e.key]; if (k) { e.preventDefault(); keys = on ? k : keys === k ? 0 : keys; aim = null; } if (on && (k || e.key === " ") && !e.target.closest("button, a")) { e.preventDefault(); begin(); } };
    ui.on(document, "keydown", e => turn(e, true)); ui.on(document, "keyup", e => turn(e, false));
    ui.loop(t => {
      const dt = t / 1000;
      if (going && !over) {
        const want = aim === null ? keys * 260 : Math.max(-420, Math.min(420, (aim - cat.x) * 9)); cat.vx += (want - cat.vx) * Math.min(1, dt * 12);
        for (let i = 0; i < 3; i++) {
          const d = dt / 3, was = cat.y; cat.vy += FALL * d; cat.y += cat.vy * d; cat.x += cat.vx * d;
          if (aim === null) { if (cat.x < -12) cat.x = S + 12; if (cat.x > S + 12) cat.x = -12; } else cat.x = Math.max(8, Math.min(S - 8, cat.x));
          for (const s of shelves) { s.x += s.m * d; if (s.x < 0 || s.x > S - s.w) { s.m = -s.m; s.x = Math.max(0, Math.min(S - s.w, s.x)); } if (cat.vy > 0 && was + 16 <= s.y + 1 && cat.y + 16 >= s.y && cat.x > s.x - 9 && cat.x < s.x + s.w + 9) { cat.y = s.y - 16; cat.vy = UP; squash = 1; } }
        }
        cam = Math.min(cam, cat.y - 130); grow(); shelves = shelves.filter(s => s.y < cam + S + 30);
        const h = Math.max(0, Math.round((250 - cat.y) / 10)); if (h > top) { top = h; ui.score(top); }
        if (cat.y > cam + S + 30) { over = true; ui.after(250, () => ui.message("You fell", (top && ui.best(top) ? "New best! " : "") + "You got up to " + top)); }
      }
      squash = Math.max(0, squash - dt * 5);
      const g = draw(); g.fillStyle = "#f8f2e7"; g.fillRect(0, 0, S, S);
      g.fillStyle = "#f2e6d0"; for (let i = 0; i < 4; i++) { const y = ((i * 110 - cam * .35) % 440 + 440) % 440 - 60; g.beginPath(); g.ellipse(i % 2 ? 60 : 262, y, 58, 40, 0, 0, 7); g.fill(); }
      g.fillStyle = INK; g.strokeStyle = "#e4cfa4"; for (const s of shelves) { g.fillStyle = s.m ? "#6898ad" : INK; g.beginPath(); g.roundRect(s.x, s.y - cam, s.w, 11, 5.5); g.fill(); }
      g.save(); g.translate(cat.x, cat.y - cam + squash * 3); g.scale(1 + squash * .14, 1 - squash * .16); kitty(g, 0, 0, 15, cat.vx / 300, cat.vy / 500); g.restore();
    });
  } },

/* ---------- Bricks ---------- */
{ id: "bricks", name: "Bricks", blurb: "Bounce the yarn and break them all.", how: "Move the mouse, slide your finger or use the arrow keys. Click, tap or press Space to launch the yarn. You have three lives.", label: "Bricks", show: plain,
  start(ui) {
    const S = 320, draw = ui.canvas(S), COLS = 7, ROWS = 5, BW = 40, BH = 16, TOP = 34, TONES = ["#0d1d28", "#3d6171", "#a1453f", "#6898ad", "#e4cfa4"];
    let pad = 160, keys = 0, ball = null, lives = 3, level = 0, broken = 0, bricks = [], over = false, bits = [], flash = 0;
    const W = () => Math.max(46, 70 - level * 5), fast = () => 215 + level * 22;
    const wall = () => { bricks = []; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!(level % 3 === 1 && (r + c) % 4 === 3) && !(level % 3 === 2 && c === 3 && r > 0)) bricks.push({ x: 11 + c * (BW + 3), y: TOP + r * (BH + 4), r }); };
    wall(); ui.score(0);
    const left = el("p"); $("extra").append(left); const say = () => { left.textContent = lives + (lives === 1 ? " life left" : " lives left") + (level ? ", wall " + (level + 1) : ""); }; say();
    const hint = el("p", "hint", "Click, tap or press Space to launch"); hint.style.bottom = "32%"; stage.append(hint);
    const launch = () => { if (ball || over) return; hint.remove(); const a = -Math.PI / 2 + (Math.random() - .5) * .8; ball = { x: pad, y: 282, vx: Math.cos(a) * fast(), vy: Math.sin(a) * fast() }; };
    const follow = e => { const b = stage.getBoundingClientRect(); pad = Math.max(W() / 2, Math.min(S - W() / 2, (e.clientX - b.left) / b.width * S)); };
    ui.on(document, "pointermove", follow); ui.on(stage, "pointerdown", e => { if (e.target.closest(".msg")) return; follow(e); launch(); }); stage.style.touchAction = "none";
    ui.on(document, "keydown", e => { const k = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 }[e.key]; if (k) { e.preventDefault(); keys = k; } else if (e.key === " " && !e.target.closest("button, a")) { e.preventDefault(); launch(); } });
    ui.on(document, "keyup", e => { if (["ArrowLeft", "ArrowRight", "a", "d"].includes(e.key)) keys = 0; });
    ui.loop(t => {
      const dt = t / 1000; pad = Math.max(W() / 2, Math.min(S - W() / 2, pad + keys * 330 * dt)); flash = Math.max(0, flash - dt * 4);
      if (ball && !over) {
        const n = Math.ceil(Math.hypot(ball.vx, ball.vy) * dt / 3);
        for (let i = 0; i < n && ball; i++) {
          ball.x += ball.vx * dt / n; ball.y += ball.vy * dt / n;
          if (ball.x < 7) { ball.x = 7; ball.vx = Math.abs(ball.vx); } if (ball.x > S - 7) { ball.x = S - 7; ball.vx = -Math.abs(ball.vx); } if (ball.y < 7) { ball.y = 7; ball.vy = Math.abs(ball.vy); }
          if (ball.vy > 0 && ball.y > 283 && ball.y < 298 && Math.abs(ball.x - pad) < W() / 2 + 7) {                    // where it lands on the cat decides the angle
            const a = -Math.PI / 2 + Math.max(-1, Math.min(1, (ball.x - pad) / (W() / 2))) * 1.05; ball.vx = Math.cos(a) * fast(); ball.vy = Math.sin(a) * fast(); ball.y = 283; flash = 1;
          }
          const k = bricks.findIndex(b => ball.x > b.x - 6 && ball.x < b.x + BW + 6 && ball.y > b.y - 6 && ball.y < b.y + BH + 6);
          if (k >= 0) {
            const b = bricks.splice(k, 1)[0], dx = Math.min(Math.abs(ball.x - b.x + 6), Math.abs(b.x + BW + 6 - ball.x)), dy = Math.min(Math.abs(ball.y - b.y + 6), Math.abs(b.y + BH + 6 - ball.y));
            if (dx < dy) ball.vx = ball.x < b.x + BW / 2 ? -Math.abs(ball.vx) : Math.abs(ball.vx); else ball.vy = ball.y < b.y + BH / 2 ? -Math.abs(ball.vy) : Math.abs(ball.vy);
            for (let q = 0; q < 5; q++) bits.push([b.x + Math.random() * BW, b.y + BH / 2, (Math.random() - .5) * 120, -Math.random() * 60, .5, TONES[b.r]]);
            ui.score(++broken); if (!bricks.length) { level++; ball = null; wall(); say(); }
          }
          if (ball && ball.y > S + 12) {
            ball = null; lives--; say();
            if (!lives) { over = true; ui.after(300, () => ui.message("Out of yarn", (broken && ui.best(broken) ? "New best! " : "") + "You broke " + broken + (broken === 1 ? " brick" : " bricks"))); }
          }
        }
      }
      const g = draw(); g.fillStyle = "#f8f2e7"; g.fillRect(0, 0, S, S);
      for (const b of bricks) { g.fillStyle = TONES[b.r]; g.beginPath(); g.roundRect(b.x, b.y, BW, BH, 8); g.fill(); }
      bits = bits.filter(b => b[4] > 0); for (const b of bits) { b[0] += b[2] * dt; b[1] += b[3] * dt; b[3] += 400 * dt; b[4] -= dt; g.globalAlpha = Math.max(0, b[4] * 2); g.fillStyle = b[5]; g.beginPath(); g.arc(b[0], b[1], 3, 0, 7); g.fill(); } g.globalAlpha = 1;
      const w = W(); g.fillStyle = INK; g.beginPath(); g.roundRect(pad - w / 2, 289 + flash * 2, w, 16, 8); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.lineCap = "round"; g.beginPath(); g.moveTo(pad - w / 2 + 6, 297); g.quadraticCurveTo(pad - w / 2 - 10, 296, pad - w / 2 - 8, 284); g.stroke(); kitty(g, pad + w / 2 - 6, 294 + flash * 2, 10, ball ? (ball.x - pad) / 90 : 0, -.6);
      const x = ball ? ball.x : pad, y = ball ? ball.y : 282; if (!over) { g.fillStyle = "#a1453f"; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.strokeStyle = "#e3b8b3"; g.lineWidth = 1.2; g.save(); g.translate(x, y); g.rotate(x / 14); g.beginPath(); g.arc(-3, 0, 6, -.8, .8); g.moveTo(1, -6); g.arc(-6, -1, 8.6, -.6, .7); g.stroke(); g.restore(); }
    });
  } },

/* ---------- Flying cat ---------- */
{ id: "flap", name: "Flying cat", blurb: "Flap through the gaps.", how: "Click, tap or press Space to flap. Fly through the gaps and don't touch the posts or the floor.", label: "Posts", show: plain,
  start(ui) {
    const S = 320, FLOOR = 292, draw = ui.canvas(S), X = 92, W = 46;
    let y = 150, v = 0, posts = [], going = false, over = false, passed = 0, time = 0, slide = 0, flap = 0;
    const gap = () => Math.max(84, 112 - passed * .9), add = x => posts.push({ x, g: gap(), y: 54 + Math.random() * (FLOOR - 108 - gap()), done: false });
    ui.score(0); add(S + 60); add(S + 226);
    const hint = el("p", "hint", "Click, tap or press Space to flap"); stage.append(hint);
    const up = () => { if (over) return; if (!going) { going = true; hint.remove(); } v = -252; flap = 1; };
    ui.on(stage, "pointerdown", e => { if (e.button === 0 && !e.target.closest(".msg")) up(); });
    ui.on(document, "keydown", e => { if ((e.key === " " || e.key === "ArrowUp" || e.key === "w") && !e.target.closest("button, a")) { e.preventDefault(); if (!e.repeat) up(); } });
    stage.style.touchAction = "none";
    ui.loop(t => {
      const dt = t / 1000; time += dt; flap = Math.max(0, flap - dt * 4);
      if (going && !over) {
        const run = (118 + Math.min(40, passed)) * dt; slide += run; v += 830 * dt; y += v * dt; if (y < 12) { y = 12; v = 0; }
        for (const p of posts) { p.x -= run; if (!p.done && p.x + W < X - 11) { p.done = true; ui.score(++passed); } }
        if (posts[0].x < -W - 8) { posts.shift(); add(posts.at(-1).x + 166); }
        const hit = posts.some(p => X + 11 > p.x && X - 11 < p.x + W && (y - 10 < p.y || y + 10 > p.y + p.g));
        if (hit || y > FLOOR - 11) { over = true; v = -200; ui.after(600, () => ui.message("Ouch", (passed && ui.best(passed) ? "New best! " : "") + (passed === 1 ? "You passed 1 post" : `You passed ${passed} posts`))); }
      } else if (over && y < FLOOR - 11) { v += 830 * dt; y = Math.min(FLOOR - 11, y + v * dt); }
      else if (!going) y = 150 + Math.sin(time * 3) * 6;
      const g = draw(); g.fillStyle = "#f4ebda"; g.fillRect(0, 0, S, S); g.fillStyle = "#fff";
      for (let i = 0; i < 4; i++) { const x = ((i * 120 - slide * .25) % 480 + 480) % 480 - 80; g.beginPath(); g.ellipse(x, 70 + (i * 53 % 110), 44, 19, 0, 0, 7); g.ellipse(x + 24, 60 + (i * 53 % 110), 25, 18, 0, 0, 7); g.fill(); }
      for (const p of posts) for (const [a, b, lip] of [[-20, p.y, p.y - 13], [p.y + p.g, FLOOR, p.y + p.g]]) {              // scratching posts
        g.fillStyle = "#e4cfa4"; g.fillRect(p.x + 5, a, W - 10, b - a); g.strokeStyle = "#d8b879"; g.lineWidth = 2; g.beginPath(); for (let q = Math.ceil(a / 9) * 9; q < b; q += 9) { g.moveTo(p.x + 5, q); g.lineTo(p.x + W - 5, q + 4); } g.stroke();
        g.fillStyle = INK; g.beginPath(); g.roundRect(p.x, lip, W, 13, 6.5); g.fill();
      }
      g.fillStyle = INK; g.fillRect(0, FLOOR, S, S); g.fillStyle = "#273e48"; for (let i = 0; i < 9; i++) g.fillRect(((i * 44 - slide) % 396 + 396) % 396 - 44, FLOOR + 10, 22, 5);
      g.save(); g.translate(X, y); g.rotate(Math.max(-.4, Math.min(.9, v / 480)));
      g.strokeStyle = INK; g.lineWidth = 4.5; g.lineCap = "round"; g.beginPath(); g.moveTo(-18, 7); g.quadraticCurveTo(-30, 9, -31, -2); g.stroke(); g.fillStyle = INK;
      g.beginPath(); g.ellipse(-9, 5, 14, 8, 0, 0, 7); g.fill(); kitty(g, 4, -1, 11.5, .7, v / 500);
      g.fillStyle = "#fff"; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.ellipse(-17, 0 - flap * 4, 11, 5, .75 - flap * 1.6, 0, 7); g.fill(); g.stroke(); g.restore();
    });
  } },

/* ---------- Catch the mice ---------- */
{ id: "mice", name: "Catch the mice", blurb: "Tap the mice before they hide.", how: "You have 30 seconds. Click or tap every mouse that pops up, but leave the sleeping cat alone, that takes 2 points away.", label: "Caught", show: plain,
  start(ui) {
    const MOUSE = '<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="#6898ad"><circle cx="27" cy="34" r="19"/><circle cx="73" cy="34" r="19"/><path d="M18 100V62a32 34 0 0 1 64 0v38z"/></g><circle cx="27" cy="34" r="10" fill="#e4cfa4"/><circle cx="73" cy="34" r="10" fill="#e4cfa4"/><circle cx="39" cy="58" r="5" fill="#0d1d28"/><circle cx="61" cy="58" r="5" fill="#0d1d28"/><circle cx="50" cy="70" r="5" fill="#a1453f"/></svg>';
    const CAT = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#0d1d28" stroke="#0d1d28" stroke-width="6" stroke-linejoin="round" d="M18 60V18l22 16h20l22-16v82H18z"/><path fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" d="M27 58q8 8 16 0M57 58q8 8 16 0"/><path fill="#e4cfa4" d="M45 71h10l-5 6z"/></svg>';
    const yard = el("div", "yard"), holes = []; let caught = 0, ends = 0, over = false, going = false;
    for (let i = 0; i < 9; i++) { const b = el("button", "hole"), inn = el("i"); b.setAttribute("aria-label", "Hole " + (i + 1)); b.append(inn); holes.push({ b, inn, what: "", t: 0 }); yard.append(b); }
    stage.append(yard); const left = el("p", "", "The time starts when you catch the first one"); $("extra").append(left); ui.score(0);
    const hide = h => { ui.cancel(h.t); h.what = ""; h.b.classList.remove("out"); };
    const pop = () => {
      if (over) return; const free = holes.filter(h => !h.what), part = going ? 1 - Math.max(0, ends - performance.now()) / 30000 : 0;
      if (free.length > 4 || !going) { const h = free[rand(free.length)]; h.what = going && Math.random() < .2 ? "cat" : "mouse"; h.inn.innerHTML = h.what === "cat" ? CAT : MOUSE; h.b.classList.remove("hit"); h.b.classList.add("out"); if (going) h.t = ui.after(1150 - part * 480, () => hide(h)); }
      if (going) ui.after(640 - part * 300, pop);
    };
    holes.forEach(h => press(ui, h.b, () => {
      if (over || !h.what) return; const good = h.what === "mouse"; caught = Math.max(0, caught + (good ? 1 : -2)); ui.score(caught); hide(h); h.b.classList.add("hit"); ui.after(260, () => h.b.classList.remove("hit"));
      if (!going) { going = true; ends = performance.now() + 30000; pop(); tick(); }
    }));
    const tick = () => { const s = Math.ceil((ends - performance.now()) / 1000); if (s > 0) { left.textContent = s + (s === 1 ? " second left" : " seconds left"); return ui.after(200, tick); } over = true; left.textContent = "Time's up"; holes.forEach(hide); ui.after(350, () => ui.message("Time's up", (caught && ui.best(caught) ? "New best! " : "") + "You caught " + caught + (caught === 1 ? " mouse" : " mice"))); };
    pop();
  } },

/* ---------- Copy cat ---------- */
{ id: "copycat", name: "Copy cat", blurb: "Remember the pattern and repeat it.", how: "Watch which cats open their eyes, then click them in the same order. It gets one longer every round.", label: "Round", show: plain,
  start(ui) {
    const FACE = '<svg viewBox="-120 -125 240 225" aria-hidden="true"><path class="fur" stroke-width="14" stroke-linejoin="round" d="M-86-20L-82-112L-20-82zM86-20L82-112L20-82z"/><ellipse class="fur" rx="102" ry="88"/><g class="shut"><path d="M-66-2q22 22 44 0M22-2q22 22 44 0"/></g><g class="awake"><ellipse cx="-44" cy="-4" rx="28" ry="31"/><ellipse cx="44" cy="-4" rx="28" ry="31"/><ellipse class="slit" cx="-44" cy="-4" rx="9" ry="23"/><ellipse class="slit" cx="44" cy="-4" rx="9" ry="23"/></g><path class="nose" d="M-9 34h18l-9 10z"/></svg>';
    const box = el("div", "four-cats"), cats = []; let order = [], at = 0, mine = false;
    for (let i = 0; i < 4; i++) { const b = el("button", "copy c" + i); b.innerHTML = FACE; b.setAttribute("aria-label", ["Black", "Grey", "Red", "Pink"][i] + " cat"); cats.push(b); box.append(b); }
    const say = el("p", "hint dark", "Click a cat to start"); stage.append(box, say); ui.score(0); say.setAttribute("role", "status");
    const wake = (i, time) => { cats[i].classList.add("on"); ui.after(time, () => cats[i].classList.remove("on")); };
    const round = () => {
      mine = false; at = 0; order.push(rand(4)); ui.score(order.length); say.textContent = "Watch";
      const beat = Math.max(330, 680 - order.length * 28);
      order.forEach((c, k) => ui.after(600 + k * beat, () => wake(c, beat * .62))); ui.after(600 + order.length * beat, () => { mine = true; say.textContent = "Your turn"; });
    };
    cats.forEach((b, i) => press(ui, b, () => {
      if (!order.length) { wake(i, 250); return round(); }
      if (!mine) return; wake(i, 220);
      if (order[at] !== i) { mine = false; const done = order.length - 1; cats[order[at]].classList.add("on"); say.textContent = "It was this one"; ui.after(1100, () => ui.message("Wrong cat", (done && ui.best(done) ? "New best! " : "") + "You remembered " + done)); return; }
      if (++at === order.length) { mine = false; say.textContent = "Nice"; ui.after(450, round); }
    }));
  } },

/* ---------- Four in a row ---------- */
{ id: "four", name: "Four in a row", blurb: "Beat the cat by getting four in a line.", how: "You're red and the cat is white. Click a column to drop your piece. Four in a line wins, in any direction. Your score is how many times you win in a row.", label: "Win streak", show: plain,
  start(ui) {
    const hard = store.get("biwm_four") === "hard", KEY = "biwm_four_run" + (hard ? "_hard" : ""); let run = +store.get(KEY) || 0;
    ui.useBest("biwm_best_four" + (hard ? "_hard" : "")); ui.score(run);
    for (const [name, on] of [["Easy cat", !hard], ["Smart cat", hard]]) { const b = el("button", "pick", name); b.setAttribute("aria-pressed", on); b.onclick = () => { store.set("biwm_four", name === "Smart cat" ? "hard" : "easy"); play(this); }; $("extra").append(b); }
    const note = el("p", "", "Your turn"); note.setAttribute("role", "status"); $("extra").append(note);
    const board = Array.from({ length: 7 }, () => []), box = el("div", "rows"), cells = []; let busy = false, over = false;
    for (let c = 0; c < 7; c++) { const b = el("button"); b.setAttribute("aria-label", "Column " + (c + 1)); for (let r = 5; r >= 0; r--) { const i = el("i"); (cells[c] ||= [])[r] = i; b.append(i); } press(ui, b, () => mine(c)); box.append(b); }
    stage.append(box);
    const drop = (c, who) => { const r = board[c].length; board[c].push(who); const i = cells[c][r]; i.className = who === 1 ? "you" : "cat"; i.style.setProperty("--from", -(6 - r) * 116 + "%"); const w = Four.line(board, c, r); if (w) { over = true; w.forEach(([x, y]) => cells[x][y].classList.add("won")); } return w; };
    const end = (title, text, won) => { over = true; if (won !== null) { run = won ? run + 1 : 0; store.set(KEY, run); ui.score(run); } const rec = won && ui.best(run); note.textContent = ""; ui.after(900, () => ui.message(title, (rec ? "New best! " : "") + text)); };
    const full = () => board.every(c => c.length === 6);
    function mine(c) {
      if (busy || over || board[c].length === 6) return;
      if (drop(c, 1)) return end("You win", run ? `That's ${run + 1} wins in a row` : "Nice one", true); if (full()) return end("It's a tie", "The board is full", null);
      busy = true; note.textContent = "The cat is thinking";
      ui.after(420, () => { const won = drop(Four.move(board, hard), 2); busy = false; if (won) return end("The cat wins", "Try again?", false); if (full()) return end("It's a tie", "The board is full", null); note.textContent = "Your turn"; });
    }
  } }
];

/* ---------- Menu and switching between games ---------- */
const SHELF = ["catrun", "tower", "bricks", "flap", "snake", "mice", "copycat", "four", "reaction", "aim", "2048", "minesweeper", "memory", "stack", "clicks"];
games.sort((a, b) => SHELF.indexOf(a.id) - SHELF.indexOf(b.id));
let ui = null;
function play(game) {
  ui?.stop();
  stage.style.touchAction = "";
  ui = makeUI(game);
  $("slabel").textContent = game.label;
  ui.best();
  game.start(ui);
}
function menu() {
  $("menu").innerHTML = "";
  if (!$("big-game")) {                                   // Duel District is its own page, so it gets its own big spot on top
    const a = el("a"); a.id = "big-game"; a.href = "duel.html"; const img = el("img"), t = el("div"); img.src = "duel/rooftops-wide.webp"; img.alt = ""; img.width = 1280; img.height = 540;
    t.append(el("b", "", "Duel District"), el("span", "", "A 3D one against one. Your paws, a blaster and a robot."), el("i", "btn", "Play in 3D")); a.append(img, t); $("menu").before(a);
  }
  for (const g of games) {
    const best = parseFloat(store.get(g.bestKey ? g.bestKey() : g.key || "biwm_best_" + g.id)), li = el("li"), a = el("a"), img = el("img"), b = el("b", "", g.name);
    a.href = "#" + g.id; img.src = "art/" + g.id + ".svg"; img.alt = ""; img.width = 300; img.height = 400;
    b.append(el("span", "", g.blurb));
    a.append(img, b);
    if (best) a.append(el("em", "", "Best " + g.show(best)));
    li.style.setProperty("--n", $("menu").children.length); li.append(a); $("menu").append(li);
  }
}
let first = true;
function route() {
  if (location.hash === "#duel") return location.replace("duel.html");
  const game = games.find(g => g.id === location.hash.slice(1));
  ui?.stop(); ui = null;
  $("menu").hidden = !!game; { const b = $("big-game"); if (b) b.hidden = !!game; } $("game").hidden = $("back").hidden = !game;
  $("title").textContent = game ? game.name : "Games";
  $("how").textContent = game ? game.how : "Your best scores are saved in this browser.";
  $("howto").textContent = game ? game.how : "";
  document.body.classList.toggle("in-game", !!game);
  document.title = (game ? game.name : "Games") + " | Biwm";
  if (game) play(game); else menu();
  if (!first) { scrollTo({ top: 0, behavior: "instant" }); $("title").focus({ preventScroll: true }); }
  first = false;
}
$("again").onclick = () => { const g = games.find(x => x.id === location.hash.slice(1)); if (g) play(g); $("again").blur(); };
addEventListener("hashchange", route);
route();
