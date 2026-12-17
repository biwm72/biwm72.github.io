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

const games = [
/* ---------- Reaction test ---------- */
{ id: "reaction", name: "Reaction test", blurb: "Click when it turns green.", how: "Click to start, then click again the moment it turns green.", label: "Last try", show: ms, low: true, key: "biwm_best",
  start(ui) {
    const p = bigPad();
    let state = "idle", t0, timer;
    ui.score("None yet");
    p.set("", "Click to start", "Then wait for green");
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
    const hint = el("div", "field"); hint.style.background = "none"; hint.style.setProperty("--hint", "#fff"); hint.style.pointerEvents = "none";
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
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { g.fillStyle = (x + y) % 2 ? "#3f55cf" : "#3a4fc6"; g.fillRect(x, y, 1.02, 1.02); }
      const ring = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      ring(apple[0] + .5, apple[1] + .55, .38, "#f08fb4");
      g.strokeStyle = "#8ab8f7"; g.lineWidth = .16; g.lineCap = g.lineJoin = "round";
      g.beginPath(); g.moveTo(apple[0] + .5, apple[1] + .2); g.lineTo(apple[0] + .64, apple[1] + .02); g.stroke();
      g.strokeStyle = "#f7eeb5"; g.lineWidth = .8;
      g.beginPath(); snake.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x + .5, y + .5)); g.stroke();
      const [hx, hy] = snake[0], [dx, dy] = step[queue[0] || dir];
      for (const s of [-1, 1]) ring(hx + .5 + dx * .14 + dy * s * .2, hy + .5 + dy * .14 + dx * s * .2, .09, "#14154f");
    });
  } },

/* ---------- Minesweeper ---------- */
{ id: "minesweeper", name: "Minesweeper", blurb: "Clear the field without digging up a mine.", how: "Numbers show how many mines touch that square. Right click, or press and hold, to put down a flag.", label: "Time", show: secs, low: true,
  start(ui) {
    const N = 9, hard = store.get("biwm_mines") === "16", MINES = hard ? 16 : 10;
    const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#b95c9d" d="M8 3l12 5.5L8 14z" stroke="#b95c9d" stroke-width="1.5" stroke-linejoin="round"/><path stroke="#14154f" stroke-width="2.6" stroke-linecap="round" d="M7 3v18M4 21h7"/></svg>';
    const MINE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="#14154f" stroke-width="2.6" stroke-linecap="round" d="M12 2v20M2 12h20M5 5l14 14M19 5L5 19"/><circle cx="12" cy="12" r="7" fill="#14154f"/><circle cx="9.5" cy="9.5" r="1.8" fill="#fff"/></svg>';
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
    const COLOR = { 2: "#e3ecfc", 4: "#c6dbfa", 8: "#8fbcf5", 16: "#6ba3f0", 32: "#f5e49e", 64: "#f3d56b", 128: "#f0b84b", 256: "#f0a04b", 512: "#ee8a7a", 1024: "#a98be0", 2048: "#7fcf6b" };
    const wrap = el("div", "grid48"), box = el("div");
    wrap.append(box); stage.append(wrap);
    for (let i = 0; i < 16; i++) { const c = el("div", "cell"); c.style.cssText = `left:${i % 4 * 25}%;top:${Math.floor(i / 4) * 25}%`; box.append(c); }
    let tiles = [], score = 0, busy = false, won = false, over = false;
    ui.score(0);
    const at = (r, c) => tiles.find(t => t.r === r && t.c === c);
    const paint = t => { t.e.style.left = t.c * 25 + "%"; t.e.style.top = t.r * 25 + "%"; t.e.firstChild.textContent = t.v; t.e.firstChild.style.background = COLOR[t.v] || "#7fcf6b"; if (t.v > 999) t.e.firstChild.style.fontSize = "clamp(20px, 5.6vw, 32px)"; };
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
    const S = 320, H = 26, draw = ui.canvas(S), COLORS = ["#4a78d6", "#7a5bb5", "#e0565f", "#f0a04b", "#f5e49e", "#6fbf5a"];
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
      g.fillStyle = "#8fbcf5"; g.fillRect(0, 0, S, S);
      g.fillStyle = "#1f2358"; g.fillRect(70, y(0), 180, H + .5);
      for (let i = Math.max(1, pile.length - 14); i < pile.length; i++) { g.fillStyle = COLORS[i % 6]; g.fillRect(pile[i].x, y(i), pile[i].w, H + .5); }
      if (flash && pile.length > 1) { g.globalAlpha = flash * .7; g.fillStyle = "#fff"; g.fillRect(pile.at(-1).x, y(pile.length - 1), pile.at(-1).w, H); g.globalAlpha = 1; }
      if (!over) { g.fillStyle = COLORS[pile.length % 6]; g.fillRect(block.x, y(pile.length), block.w, H); }
      bits = bits.filter(b => b.v < 900);
      for (const b of bits) { b.v += dt * 1.1; b.fall = (b.fall || 0) + b.v * dt / 1000; g.fillStyle = COLORS[b.c % 6]; g.fillRect(b.x, y(b.y) + b.fall, b.w, H); }
    });
  } }
];

/* ---------- Menu and switching between games ---------- */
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
  for (const g of games) {
    const key = g.id === "minesweeper" ? "biwm_best_mines" + (store.get("biwm_mines") === "16" ? 16 : 10) : g.key || "biwm_best_" + g.id;
    const best = parseFloat(store.get(key)), li = el("li"), a = el("a"), img = el("img");
    a.href = "#" + g.id; img.src = "icons/" + g.id + ".svg"; img.alt = ""; img.width = 120; img.height = 160; img.style.height = "auto";
    a.append(img, el("b", "", g.name), el("span", "", g.blurb));
    if (best) a.append(el("em", "", "Your best: " + g.show(best)));
    li.append(a); $("menu").append(li);
  }
}
let first = true;
function route() {
  const game = games.find(g => g.id === location.hash.slice(1));
  ui?.stop(); ui = null;
  $("menu").hidden = !!game; $("game").hidden = $("back").hidden = !game;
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
