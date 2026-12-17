/* Duel District: the rules of the game. The browser and the online server both run this same file. */
(function (root, factory) { const api = factory(); if (typeof module === "object" && module.exports) module.exports = api; else root.DuelCore = api; })(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";
  /* ---------- Maps ----------
     # wall, O tall crate, o low crate you can jump on, . floor. Only the top half is written down:
     the bottom half is the same thing turned around, so both sides are fair. */
  const turn = rows => [...rows, ...rows.slice(0, -1).reverse().map(r => [...r].reverse().join(""))];
  const MAPS = [
    { name: "Foundry", spawn: [2.5, 2.5, .9], kit: [9.5, 3.5], rows: turn([
      "###################",
      "#......#..........#",
      "#......#.....oo...#",
      "#..o.............o#",
      "#..oO..##....#....#",
      "#......#.....#..O.#",
      "####.......o.#....#",
      "#.....o..O..o.....#"]) },
    { name: "Rooftops", spawn: [2.5, 1.6, .9], kit: [15.5, 4.5], rows: turn([
      "###################",
      "#.......#.........#",
      "#..oo...#.....oo..#",
      "#..........O...o..#",
      "#...##.....O......#",
      "#...#..o.....##..o#",
      "#o.......oo.......#",
      "#..O...#...#...O..#"]) },
    { name: "Cellar", spawn: [2.5, 1.8, .9], kit: [9.5, 2.5], rows: turn([
      "###################",
      "#....#.......#....#",
      "#....#..o....#.o..#",
      "#.......#.........#",
      "####.####..###.####",
      "#......#....o.....#",
      "#..o...#........O.#",
      "#....#...O...#....#"]) }
  ];
  const TALL = { "#": 2, "O": 1, "o": .5, ".": 0 };
  MAPS.forEach(g => { g.h = g.rows.length; g.w = g.rows[0].length; g.tall = Float32Array.from(g.rows.join(""), c => TALL[c]); g.kits = [g.kit, [g.w - g.kit[0], g.h - g.kit[1]]]; });

  const TAU = Math.PI * 2, R = .23, EYE = .93, BODY = 1.12, HEAD = .84, WIN = 5, ROUND = 75, GRAVITY = 9.2, JUMP = 3.42, KIT = 15;
  const GUNS = [
    { name: "Carbine", mag: 20, wait: .125, hurt: 22, head: 1.9, pellets: 1, spread: .007, run: .034, reload: 1.35, kick: .35 },
    { name: "Scatter", mag: 5, wait: .72, hurt: 12, head: 1.35, pellets: 9, spread: .085, run: .02, reload: 1.9, kick: 1.1 },
    { name: "Longshot", mag: 4, wait: 1.05, hurt: 78, head: 2, pellets: 1, spread: .045, run: .07, reload: 2.1, kick: 1.3 }
  ];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), angle = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  let G = MAPS[0];                                                       // the map in use right now
  const use = i => { G = MAPS[i] || MAPS[0]; return G; };
  const tall = (x, y) => { x = Math.floor(x); y = Math.floor(y); return x < 0 || y < 0 || x >= G.w || y >= G.h ? 2 : G.tall[y * G.w + x]; };
  const under = (x, y, r = R) => Math.max(tall(x - r, y - r), tall(x + r, y - r), tall(x - r, y + r), tall(x + r, y + r));
  const free = (x, y, z = 0, r = R) => under(x, y, r) <= z + .06;

  /* A straight line through the map, with height. d is measured along the floor. */
  function ray(x, y, z, yaw, pitch, max = 40) {
    const dx = Math.cos(yaw) || 1e-9, dy = Math.sin(yaw) || 1e-9, up = Math.tan(pitch), sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, ax = Math.abs(1 / dx), ay = Math.abs(1 / dy);
    let mx = Math.floor(x), my = Math.floor(y), tx = (dx < 0 ? x - mx : mx + 1 - x) * ax, ty = (dy < 0 ? y - my : my + 1 - y) * ay, d = 0, n = [0, 0, 1];
    const end = (d, n, hit) => ({ d, n, hit, x: x + dx * d, y: y + dy * d, z: z + up * d });
    for (let i = 0; i < 90; i++) {
      const h = tall(mx, my), next = Math.min(tx, ty, max);
      if (i && z + up * d < h) return end(d, n, true);                   // into the side of something
      if (up < 0 && z + up * next < h) return end(Math.max(d, (h - z) / up), [0, 0, 1], true);   // down onto the top of it, or the floor
      if (next >= max) return end(max, [0, 0, 0], false);
      if (tx < ty) { d = tx; tx += ax; mx += sx; n = [-sx, 0, 0]; } else { d = ty; ty += ay; my += sy; n = [0, -sy, 0]; }
    }
    return end(max, [0, 0, 0], false);
  }
  const sees = (a, b, at = .95) => { const d = Math.hypot(b.x - a.x, b.y - a.y); return ray(a.x, a.y, a.z + EYE, Math.atan2(b.y - a.y, b.x - a.x), Math.atan((b.z + at - a.z - EYE) / Math.max(d, .01)), d).d >= d - .05; };
  const visible = (a, b) => sees(a, b, 1) || sees(a, b, .55);

  const blank = () => ({ f: 0, s: 0, yaw: 0, pitch: 0, fire: false, reload: false, walk: false, jump: false, aim: false, gun: 0 });
  function spawn(i, round) {
    const side = i ^ ((round - 1) % 2), [x, y, yaw] = G.spawn;
    return { x: side ? G.w - x : x, y: side ? G.h - y : y, z: 0, vz: 0, yaw: side ? angle(yaw + Math.PI) : yaw, pitch: 0, hp: 100, gun: 0, ammo: GUNS.map(g => g.mag), cool: 0, reload: 0, swap: 0, flash: 0, hit: 0, crit: 0, hurt: 0, from: 0, lastShot: 0, shots: [], moving: false, walk: false, aim: false, air: false };
  }
  const brain = () => ({ seen: 0, think: 0, path: [], strafe: 1, known: null, heard: 0, jump: 0, out: 0, aimX: 0, aimY: 0 });
  function start(m) { m.players = [spawn(0, m.round), spawn(1, m.round)]; m.phase = "countdown"; m.time = 3; m.clock = ROUND; m.winner = null; m.reason = ""; m.kits = [0, 0]; m.bot = brain(); }
  function createMatch(map = 0) { use(map); const m = { map: MAPS[map] ? map : 0, scores: [0, 0], round: 1, tick: 0 }; start(m); return m; }
  function nextRound(m) { use(m.map); m.round++; start(m); }
  function finish(m, winner, reason) { m.winner = winner; m.reason = reason; if (winner !== null) m.scores[winner]++; m.phase = m.scores.some(v => v >= WIN) ? "matchOver" : "roundOver"; m.time = m.phase === "roundOver" ? 3.2 : 0; }
  function input(raw) {                                                  // never trust what arrives
    const n = v => typeof v === "number" && Number.isFinite(v) ? v : 0, b = v => v === true;
    return { f: clamp(n(raw?.f), -1, 1), s: clamp(n(raw?.s), -1, 1), yaw: angle(n(raw?.yaw)), pitch: clamp(n(raw?.pitch), -1.2, 1.2), fire: b(raw?.fire), reload: b(raw?.reload), walk: b(raw?.walk), jump: b(raw?.jump), aim: b(raw?.aim), gun: [0, 1, 2].includes(raw?.gun) ? raw.gun : 0 };
  }

  function move(p, u, dt) {
    let f = u.f, s = u.s; const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
    const v = u.aim ? 1.7 : u.walk ? 1.75 : 3.35, dx = (Math.cos(p.yaw) * f - Math.sin(p.yaw) * s) * v * dt, dy = (Math.sin(p.yaw) * f + Math.cos(p.yaw) * s) * v * dt;
    if (free(p.x + dx, p.y, p.z)) p.x += dx; if (free(p.x, p.y + dy, p.z)) p.y += dy;
    if (u.jump && !p.air) { p.vz = JUMP; p.air = true; }
    p.vz -= GRAVITY * dt; p.z += p.vz * dt; const floor = under(p.x, p.y, R - .02);
    if (p.z <= floor) { p.z = floor; p.vz = 0; p.air = false; } else p.air = p.z > floor + .02;
    p.moving = l > .06; p.walk = u.walk; p.aim = u.aim && p.reload === 0;
  }
  const loose = p => { const g = GUNS[p.gun], still = p.aim ? (p.gun === 2 ? .03 : .45) : 1; return (g.spread + (p.moving ? g.run * (p.walk || p.aim ? .35 : 1) : 0) + (p.air ? .05 : 0)) * still; };
  function shoot(p, q) {
    const g = GUNS[p.gun], wide = loose(p); let total = 0, crit = false;
    p.ammo[p.gun]--; p.cool = g.wait; p.flash = .07; p.lastShot++; p.shots = [];
    for (let i = 0; i < g.pellets; i++) {
      const r = Math.sqrt(Math.random()) * wide, t = Math.random() * TAU, yaw = p.yaw + Math.cos(t) * r, pitch = p.pitch + Math.sin(t) * r, hit = ray(p.x, p.y, p.z + EYE, yaw, pitch), off = angle(Math.atan2(q.y - p.y, q.x - p.x) - yaw), d = Math.hypot(q.x - p.x, q.y - p.y), along = Math.cos(off) * d, side = Math.abs(Math.sin(off) * d), h = p.z + EYE + Math.tan(pitch) * along - q.z;
      if (q.hp > 0 && along > 0 && side < .27 && h > .02 && h < BODY && hit.d > along - .22 && !(h > HEAD && side > .17)) {
        const head = h > HEAD; total += g.hurt * (head ? g.head : 1); crit ||= head;
        const a = Math.max(0, along - .2); p.shots.push([p.x + Math.cos(yaw) * a, p.y + Math.sin(yaw) * a, p.z + EYE + Math.tan(pitch) * a, 0, 0, 0, head ? 2 : 1]);
      } else p.shots.push([hit.x, hit.y, hit.z, ...hit.n, hit.hit ? 0 : 3]);
    }
    if (total) { p.hit = .22; p.crit = crit ? .5 : p.crit; } return Math.round(total);
  }
  function step(m, raw, dt = 1 / 60) {
    use(m.map); m.tick++; dt = clamp(dt, 0, .05);
    for (const p of m.players) for (const k of ["flash", "hit", "hurt", "crit"]) p[k] = Math.max(0, p[k] - dt);
    if (m.phase === "matchOver") return;
    if (m.phase === "countdown") { m.time -= dt; if (m.time <= 0) { m.phase = "live"; m.time = 0; } m.players.forEach((p, i) => { const u = input(raw[i]); p.yaw = u.yaw; p.pitch = u.pitch; p.gun = u.gun; }); return; }
    if (m.phase === "roundOver") { m.time -= dt; m.players.forEach((p, i) => { if (p.hp > 0) { const u = input(raw[i]); p.yaw = u.yaw; p.pitch = u.pitch; move(p, { ...u, aim: false }, dt); } }); if (m.time <= 0) nextRound(m); return; }
    m.clock = Math.max(0, m.clock - dt); m.kits = m.kits.map(t => Math.max(0, t - dt));
    const u = raw.map(input), pain = [0, 0];
    m.players.forEach((p, i) => {
      const a = u[i]; p.yaw = a.yaw; p.pitch = a.pitch; p.cool = Math.max(0, p.cool - dt); p.swap = Math.max(0, p.swap - dt);
      if (a.gun !== p.gun) { p.gun = a.gun; p.swap = .32; p.reload = 0; p.cool = Math.max(p.cool, .1); }
      const g = GUNS[p.gun];
      if (p.reload > 0) { p.reload = Math.max(0, p.reload - dt); if (p.reload === 0) p.ammo[p.gun] = g.mag; }
      move(p, a, dt);
      if ((a.reload || p.ammo[p.gun] === 0) && p.ammo[p.gun] < g.mag && p.reload === 0 && p.swap === 0 && p.cool === 0) p.reload = g.reload;
      G.kits.forEach(([x, y], k) => { if (m.kits[k] === 0 && p.hp < 100 && Math.hypot(p.x - x, p.y - y) < .5 && p.z < .5) { p.hp = Math.min(100, p.hp + 50); m.kits[k] = KIT; } });
    });
    m.players.forEach((p, i) => { if (u[i].fire && p.ammo[p.gun] > 0 && p.cool === 0 && p.reload === 0 && p.swap === 0) pain[1 - i] = shoot(p, m.players[1 - i]); });
    m.players.forEach((p, i) => { if (pain[i]) { const q = m.players[1 - i]; p.hp = Math.max(0, p.hp - pain[i]); p.hurt = .35; p.from = Math.atan2(q.y - p.y, q.x - p.x); } });
    const [a, b] = m.players;
    if (!a.hp && !b.hp) finish(m, null, "Both at once"); else if (!a.hp) finish(m, 1, "Knocked out"); else if (!b.hp) finish(m, 0, "Knocked out");
    else if (m.clock === 0) finish(m, a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1, "Time's up");
  }

  /* ---------- The bot ---------- */
  function pathfind(x, y, tx, ty) {
    const W = G.w, at = (a, b) => Math.floor(b) * W + Math.floor(a), from = at(x, y), to = at(tx, ty), back = new Map([[from, -1]]), q = [from];
    for (let n = 0; n < q.length && !back.has(to); n++) for (const d of [1, -1, W, -W]) { const c = q[n] + d; if (G.tall[c] === 0 && !back.has(c)) { back.set(c, q[n]); q.push(c); } }
    const out = []; if (!back.has(to)) return out; for (let c = to; c !== from; c = back.get(c)) out.unshift([c % W + .5, Math.floor(c / W) + .5]); return out;
  }
  const clear = (a, t) => { const d = Math.hypot(t[0] - a.x, t[1] - a.y), n = Math.ceil(d / .15); for (let i = 1; i <= n; i++) if (!free(a.x + (t[0] - a.x) * i / n, a.y + (t[1] - a.y) * i / n, 0, R + .03)) return false; return true; };
  const open = () => { for (;;) { const x = 1 + Math.floor(Math.random() * (G.w - 2)), y = 1 + Math.floor(Math.random() * (G.h - 2)); if (tall(x, y) === 0) return [x + .5, y + .5]; } };
  const SKILL = { easy: { react: 1.05, turn: 2.8, miss: .12, ears: 4 }, standard: { react: .65, turn: 3.5, miss: .075, ears: 7 }, hard: { react: .42, turn: 5.5, miss: .045, ears: 12 } };
  function botInput(m, dt, level = "standard") {
    use(m.map); const k = SKILL[level] || SKILL.standard, [q, p] = m.players, b = m.bot, u = { ...blank(), yaw: p.yaw, pitch: p.pitch, gun: p.gun };
    if (m.phase !== "live") return u;
    const d = Math.hypot(q.x - p.x, q.y - p.y), toward = Math.atan2(q.y - p.y, q.x - p.x), facing = Math.abs(angle(toward - p.yaw)) < 1.15 || d < 1.6, see = visible(p, q) && (facing || b.seen > 0);
    b.think -= dt; b.jump -= dt; if (b.heard === undefined) b.heard = 0;
    if (q.lastShot !== b.heard) { b.heard = q.lastShot; if (!see && d < k.ears) b.known = [q.x + (Math.random() - .5) * 2, q.y + (Math.random() - .5) * 2]; }      // it can only hear you, not see through walls
    if (p.hurt > .3 && !see) b.known = [q.x, q.y];
    const look = (yaw, pitch) => { const t = k.turn * dt; u.yaw = angle(p.yaw + clamp(angle(yaw - p.yaw) * Math.min(1, dt * 14), -t, t)); u.pitch = p.pitch + clamp(pitch - p.pitch, -t * .6, t * .6); };
    if (see) {
      if (b.seen < .02) b.out = .4;                                                     // just came into view: keep walking for a moment, so it can't dither on the edge
      b.seen += dt; b.known = [q.x, q.y]; b.path = [];
      if (b.think <= 0) { b.think = .35 + Math.random() * .7; b.strafe = Math.random() < .5 ? -1 : 1; const r = k.miss * (1.4 - Math.min(.9, b.seen * .4)); b.aimX = (Math.random() - .5) * 2 * r; b.aimY = (Math.random() - .5) * 1.4 * r; if (level !== "easy") u.gun = p.reload === 0 && p.ammo[p.gun] > 0 ? d < 2.7 ? 1 : d > 8 && level === "hard" ? 2 : 0 : p.ammo[0] ? 0 : p.ammo[1] ? 1 : 0; }
      const high = level === "hard" && b.seen > .8 ? .96 : .66, up = Math.atan((q.z + high - p.z - EYE) / Math.max(d, .3)) + b.aimY; look(toward + b.aimX, up);
      const on = Math.abs(angle(toward - u.yaw)) < Math.max(.035, .24 / d) && Math.abs(up - u.pitch) < .09; u.fire = b.seen > k.react && on; u.aim = u.gun === 2 || d > 6 && level !== "easy";
      const back = p.reload > 0 || p.hp < 35; u.s = b.strafe * (level === "easy" ? .35 : .9); u.f = back ? -.8 : d > 6 ? .6 : d < 2 && p.gun !== 1 ? -.5 : p.gun === 1 && d > 1.6 ? .9 : 0;
      if (b.out > 0 || !sees(p, q, .66) || !on && b.seen > 1.2) {                       // only a corner of you is showing: step out, don't hover at the edge
        if (!(b.out > 0)) b.out = .45; b.out -= dt; const t = pathfind(p.x, p.y, q.x, q.y)[0] || [q.x, q.y], w = angle(Math.atan2(t[1] - p.y, t[0] - p.x) - u.yaw); u.f = Math.cos(w); u.s = Math.sin(w);
      }
      if (level === "hard" && b.jump <= 0 && Math.random() < dt * .5) { u.jump = true; b.jump = 2.5; }
    } else {
      b.seen = Math.max(0, b.seen - dt * 3); b.out = 0;
      const kit = p.hp < 60 && G.kits.findIndex((_, i) => m.kits[i] === 0), goal = kit !== false && kit >= 0 ? G.kits[kit] : b.known;
      if (!b.path.length || b.think <= 0 && goal) {
        if (b.known && Math.hypot(b.known[0] - p.x, b.known[1] - p.y) < 1) b.known = null;
        let t = goal || open(); if (tall(...t) !== 0) t = open(); b.path = pathfind(p.x, p.y, ...t); b.think = .6;
      }
      while (b.path.length > 1 && clear(p, b.path[1])) b.path.shift(); let t = b.path[0]; if (t && Math.hypot(t[0] - p.x, t[1] - p.y) < .2) { b.path.shift(); t = b.path[0]; }
      if (t) { const way = Math.atan2(t[1] - p.y, t[0] - p.x); look(way, 0); const a = angle(way - u.yaw); u.f = Math.cos(a) * .9; u.s = Math.sin(a) * .9; } else look(p.yaw + .9, 0);
      u.reload = p.ammo[p.gun] < GUNS[p.gun].mag * .5; if (p.gun && !p.reload && p.ammo[0]) u.gun = 0;
    }
    return u;
  }
  const snapshot = m => ({ map: m.map, players: m.players.map(p => ({ ...p })), scores: [...m.scores], round: m.round, phase: m.phase, time: m.time, clock: m.clock, winner: m.winner, reason: m.reason, kits: [...m.kits], tick: m.tick });
  return { MAPS, GUNS, TAU, R, EYE, BODY, HEAD, WIN, ROUND, KIT, clamp, angle, use, tall, under, free, ray, visible, blank, spawn, createMatch, nextRound, finish, input, move, loose, step, pathfind, botInput, snapshot };
});
