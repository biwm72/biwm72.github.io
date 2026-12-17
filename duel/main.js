// Duel District: controls, sounds, the score on top of the picture, and the matches.
import { View } from "./view.js";
const C = DuelCore, $ = id => document.getElementById(id), canvas = $("game"), show = (id, on) => { $(id).hidden = !on; }, text = (id, t) => { const e = $(id); if (e.textContent !== String(t)) e.textContent = t; };
const pref = { get: (k, d) => { try { return localStorage.getItem("biwm_duel_" + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem("biwm_duel_" + k, v); } catch {} } };
let view = null, mode = "lobby", m = null, me = 0, paused = false, yaw = 0, pitch = 0, gun = 0, keys = {}, trigger = false, aiming = false, jump = 0, reload = 0, left = 0, last = 0, round = 0, level = pref.get("level", "standard"), map = +pref.get("map", 0) || 0, speed = +pref.get("speed", 100), muted = pref.get("muted", "0") === "1", over = false;
let look = { yaw: 0, pitch: 0, dx: 0, dy: 0 }, before = null, seenShots = [0, 0], stick = [0, 0], touching = false, touchFire = false, walkOn = false, locked = false, lean = 0, turnEdge = [0, 0], net = null, ghost = null, mine = null;
const touch = matchMedia("(pointer: coarse)").matches || new URLSearchParams(location.search).get("controls") === "mobile";
document.body.classList.toggle("touch", touch);

/* ---------- Sounds, all made on the spot ---------- */
let ac = null, out = null, hiss = null;
function wake() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createDynamicsCompressor(); const v = ac.createGain(); v.gain.value = .7; out.connect(v).connect(ac.destination); hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ac.state === "suspended") ac.resume(); } catch {} }
function place(x, y) { if (x === undefined || !m) return { pan: 0, far: 1 }; const p = m.players[me], d = Math.hypot(x - p.x, y - p.y); return { pan: d < .3 ? 0 : Math.sin(C.angle(Math.atan2(y - p.y, x - p.x) - yaw)) * .85, far: 1 / (1 + d * .16) }; }
function noise(long, freq, gain, at = {}, type = "lowpass", wait = 0, q = .7) { if (muted || !ac || ac.state !== "running") return; const t = ac.currentTime + wait, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = hiss; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (type === "lowpass") f.frequency.exponentialRampToValueAtTime(Math.max(90, freq * .15), t + long); g.gain.setValueAtTime(gain * (at.far ?? 1), t); g.gain.exponentialRampToValueAtTime(.0008, t + long); p.pan.value = at.pan || 0; s.connect(f).connect(g).connect(p).connect(out); s.start(t, Math.random() * .5, long + .02); }
function tone(a, b, long, gain, at = {}, type = "sine", wait = 0) { if (muted || !ac || ac.state !== "running") return; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + long); g.gain.setValueAtTime(gain * (at.far ?? 1), t); g.gain.exponentialRampToValueAtTime(.0008, t + long); p.pan.value = at.pan || 0; o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + long + .02); }
const bang = (k, at) => k === 0 ? (noise(.13, 3800, .5, at), tone(210, 60, .09, .35, at, "triangle")) : k === 1 ? (noise(.34, 2300, .95, at), tone(130, 38, .22, .6, at, "triangle"), noise(.05, 1900, .18, at, "bandpass", .38), noise(.05, 2600, .18, at, "bandpass", .5)) : (noise(.5, 5200, .8, at), tone(320, 40, .3, .5, at, "sawtooth"), noise(.05, 2400, .2, at, "bandpass", .55));
const click = (f, w = 0, v = .22) => noise(.035, f, v, {}, "bandpass", w, 2.5);

/* ---------- Choices in the lobby ---------- */
function choose(name, value, all) { for (const b of document.querySelectorAll(`[data-${name}]`)) b.setAttribute("aria-pressed", b.dataset[name] === String(value)); if (all) pref.set(name, value); }
document.querySelectorAll("[data-map]").forEach(b => { b.onclick = () => { map = +b.dataset.map; choose("map", map, true); }; }); choose("map", map);
document.querySelectorAll("[data-level]").forEach(b => { b.onclick = () => { level = b.dataset.level; choose("level", level, true); }; }); choose("level", level);
const speeds = () => document.querySelectorAll(".speed").forEach(i => { i.value = speed; }); document.querySelectorAll(".speed").forEach(i => { i.oninput = () => { speed = +i.value; pref.set("speed", speed); speeds(); }; }); speeds();
const won = () => { const w = +pref.get("wins", 0); text("wins", w ? `You've won ${w} ${w === 1 ? "match" : "matches"}.` : ""); }; won();

/* ---------- Starting and stopping ---------- */
async function ready(i) { if (view) return view.arena(i); view = await new View().load(canvas, i); addEventListener("resize", () => view.resize()); }
async function play(next, state, side) {
  wake(); say("load"); show("arena", true); document.documentElement.classList.add("dueling"); document.querySelectorAll("body > header, body > main, #player").forEach(e => { e.inert = true; });
  try { await ready(state.map); } catch (e) { console.warn(e); document.documentElement.classList.remove("dueling"); leave(); show("sorry", true); $("sorry").scrollIntoView({ block: "center" }); return false; }
  mode = next; m = state; me = side; round = 0; over = false; seenShots = m.players.map(p => p.lastShot); mine = ghost = null; say(null); view.resize(); fresh(); last = performance.now(); left = 0; capture(); return true;
}
function fresh() { if (!m || m.round === round) return; round = m.round; const p = m.players[me]; yaw = p.yaw; pitch = 0; gun = p.gun; before = null; mine = null; ghost = null; letGo(); view?.clearMarks(); if (view) view.died = 0; }
const botGame = () => { hangUp(); return play("bot", C.createMatch(map), 0); };
function leave() { hangUp(); mode = "lobby"; paused = false; m = null; letGo(); document.exitPointerLock?.(); show("arena", false); say(null); document.documentElement.classList.remove("dueling"); document.querySelectorAll("[inert]").forEach(e => { e.inert = false; }); won(); $("go").focus({ preventScroll: true }); }
function letGo() { keys = {}; trigger = aiming = touchFire = false; jump = reload = 0; stick = [0, 0]; turnEdge = [0, 0]; $("knob").style.transform = ""; }
function pause() { if (mode === "lobby" || over || paused) return; paused = true; letGo(); document.exitPointerLock?.(); say("pause"); }
function resume() { paused = false; say(null); last = performance.now(); capture(); }
function say(which) { for (const id of ["load", "pause", "end"]) show("card-" + id, id === which); show("cards", !!which); if (which && which !== "load") $("card-" + which).querySelector("button").focus({ preventScroll: true }); }
$("go").onclick = botGame; $("resume").onclick = resume; $("again").onclick = () => mode === "net" ? (leave(), queue()) : botGame(); document.querySelectorAll(".leave").forEach(b => { b.onclick = leave; }); $("menu").onclick = pause;
const sound = () => document.querySelectorAll(".mute").forEach(b => { b.textContent = muted ? "Sound is off" : "Sound is on"; b.setAttribute("aria-pressed", !muted); }); document.querySelectorAll(".mute").forEach(b => { b.onclick = () => { muted = !muted; pref.set("muted", muted ? 1 : 0); sound(); wake(); }; }); sound();
if (document.documentElement.requestFullscreen) { show("full", true); $("full").onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await screen.orientation?.lock?.("landscape").catch(() => {}); } } catch {} }; }

/* ---------- Mouse and keys ---------- */
let calm = 0;                                                            // the first twitch after clicking a button isn't aiming
function capture() { calm = performance.now() + 180; if (touch || mode === "lobby" || paused || over) return; try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {} }
document.addEventListener("pointerlockchange", () => { const was = locked; locked = document.pointerLockElement === canvas; if (was && !locked && mode !== "lobby" && !over) pause(); });
const turn = (dx, dy, k = 1) => { const z = aiming ? (gun === 2 ? .34 : .75) : 1, s = speed / 100 * k * z; yaw = C.angle(yaw + dx * .0023 * s); pitch = C.clamp(pitch - dy * .0021 * s, -1.2, 1.2); look.dx += dx * .012; look.dy += dy * .012; };
addEventListener("mousemove", e => { if (touch || mode === "lobby" || paused || over || performance.now() < calm) return; turn(C.clamp(e.movementX, -180, 180), C.clamp(e.movementY, -180, 180)); if (!locked) { const x = e.clientX / innerWidth, y = e.clientY / innerHeight; turnEdge = [x < .1 ? x / .1 - 1 : x > .9 ? (x - .9) / .1 : 0, y < .08 ? y / .08 - 1 : y > .92 ? (y - .92) / .08 : 0]; } });      // where a page can't hold the mouse, its edges keep turning you
canvas.addEventListener("mousedown", e => { if (touch || paused || over) return; wake(); if (!locked && mode !== "lobby") capture(); if (e.button === 0) trigger = true; if (e.button === 2) aiming = true; }); addEventListener("mouseup", e => { if (e.button === 0) trigger = false; if (e.button === 2) aiming = false; }); $("arena").addEventListener("contextmenu", e => e.preventDefault());
addEventListener("wheel", e => { if (mode !== "lobby" && !paused && !over && Math.abs(e.deltaY) > 3 && performance.now() > (addEventListener.next || 0)) { pick((gun + (e.deltaY > 0 ? 1 : 2)) % 3); addEventListener.next = performance.now() + 160; } }, { passive: true });
function pick(k) { if (k === gun || !m) return; gun = k; aiming = false; click(1500); click(900, .12); }
addEventListener("keydown", e => {
  if (mode === "lobby" || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); return paused ? resume() : pause(); } if (paused || over) return;
  if (/^(Key[WASDRQE]|Arrow|Space|Shift|Digit[123])/.test(e.code)) e.preventDefault(); keys[e.code] = true; if (e.repeat) return;
  if (e.code === "Space") jump = .12; if (e.code === "KeyR") reload = .15; if (e.code === "KeyQ") pick((gun + 1) % 3); if (/^Digit[123]$/.test(e.code)) pick(+e.code[5] - 1);
});
addEventListener("keyup", e => { keys[e.code] = false; }); addEventListener("blur", letGo); document.addEventListener("visibilitychange", () => { if (document.hidden && mode !== "lobby") pause(); });

/* ---------- Touch: every finger is followed on its own ---------- */
{
  const pad = $("stick"), move = e => { const b = pad.getBoundingClientRect(), r = b.width * .36, x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2, l = Math.hypot(x, y) || 1, k = Math.min(1, l / r); stick = l < 6 ? [0, 0] : [x / l * k, -y / l * k]; $("knob").style.transform = `translate(${x / l * k * r}px, ${y / l * k * r}px)`; };
  const hold = (el, start, drag, end) => { let id = null, x = 0, y = 0; const stop = e => { if (e.pointerId !== id) return; id = null; end?.(); }; el.addEventListener("pointerdown", e => { if (id !== null || paused || over) return; e.preventDefault(); wake(); id = e.pointerId; x = e.clientX; y = e.clientY; try { el.setPointerCapture(id); } catch {} start?.(e); }); el.addEventListener("pointermove", e => { if (e.pointerId !== id) return; drag?.(e, e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; }); for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(t, stop); };
  const swipe = (e, dx, dy) => turn(dx, dy, 2.1);
  hold(pad, move, move, () => { stick = [0, 0]; $("knob").style.transform = ""; }); hold($("swipe"), null, swipe); hold($("t-fire"), () => { touchFire = true; }, swipe, () => { touchFire = false; }); hold($("t-jump"), () => { jump = .12; }, swipe); hold($("t-reload"), () => { reload = .15; }); hold($("t-gun"), () => pick((gun + 1) % 3)); hold($("t-aim"), () => { aiming = !aiming; });
}
const wish = () => { const k = (...c) => c.some(x => keys[x]) ? 1 : 0; return { f: C.clamp(k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + stick[1], -1, 1), s: C.clamp(k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + stick[0], -1, 1), yaw, pitch, fire: trigger || touchFire, reload: reload > 0, walk: !!k("ShiftLeft", "ShiftRight"), jump: jump > 0 || !!keys.Space, aim: aiming, gun }; };

/* ---------- Online. Only used where a server is set, see the readme of the game ---------- */
const server = new URLSearchParams(location.search).get("server") || document.querySelector('meta[name="duel-server"]')?.content || ""; show("online", !!server);
function hangUp() { const n = net; net = null; if (!n) return; clearInterval(n.timer); n.source?.close(); fetch(n.base + "/api/leave?id=" + n.id, { method: "POST", keepalive: true }).catch(() => {}); }
function trouble(t) { hangUp(); if (mode === "net") leave(); text("netsay", t); $("online").textContent = "Find a real opponent"; }
async function queue() {
  if (net) { hangUp(); text("netsay", ""); $("online").textContent = "Find a real opponent"; return; } wake(); const n = net = { base: server.replace(/\/$/, ""), seq: 0 }; text("netsay", "Connecting"); $("online").textContent = "Stop looking";
  try {
    const r = await fetch(n.base + "/api/session", { method: "POST" }), d = await r.json(); if (!r.ok) throw new Error(d.error); if (net !== n) return; n.id = d.id; const q = "?id=" + n.id, s = n.source = new EventSource(n.base + "/api/events" + q), on = (t, f) => s.addEventListener(t, e => { if (net === n) f(JSON.parse(e.data)); });
    on("ready", () => { if (!n.asked) { n.asked = true; fetch(n.base + "/api/queue" + q, { method: "POST" }).catch(() => trouble("The server didn't answer.")); } }); on("queue", () => text("netsay", "Waiting for someone to join"));
    on("match", async d => { text("netsay", ""); if (mode !== "net" && !await play("net", d.state, d.index)) return; m = d.state; me = d.index; n.timer ||= setInterval(() => { if (net !== n) return; const u = paused || over ? { ...C.blank(), yaw, pitch, gun } : wish(); fetch(n.base + "/api/input" + q, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...u, seq: ++n.seq }) }).catch(() => {}); }, 50); });
    on("state", d => { if (mode !== "net") return; m = d; fresh(); }); on("left", d => trouble(d.message || "Your opponent left.")); s.onerror = () => { if (net === n) trouble("The connection was lost."); };
  } catch { if (net === n) trouble("Couldn't reach the server."); }
}
$("online").onclick = queue;

/* ---------- What's on top of the picture ---------- */
const ctx = $("radar").getContext("2d"); let steps = [0, 0], air = [false, false], old = { hp: 100, hit: 0, phase: "", time: 0, kits: [0, 0], reload: 0 }, pain = 0, painFrom = 0;
function hud(p, q, scope) {
  const g = C.GUNS[p.gun], s = Math.ceil(m.clock); text("you", m.scores[me]); text("them", m.scores[1 - me]); text("clock", Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0")); text("hp", p.hp); $("hpbar").style.transform = `scaleX(${p.hp / 100})`; $("life").classList.toggle("low", p.hp <= 35);
  text("ammo", p.ammo[p.gun]); text("mag", "of " + g.mag); text("gun", p.reload > 0 ? "Reloading" : g.name); $("guns").querySelectorAll("i").forEach((e, i) => e.classList.toggle("on", i === p.gun));
  const spread = C.loose(p) * innerHeight / (2 * Math.tan(view.fov * Math.PI / 360)) + 4 + view.kick * 7, x = $("cross"); x.style.setProperty("--gap", spread.toFixed(1) + "px"); x.hidden = m.phase !== "live" || p.hp <= 0 || scope || p.aim && p.gun === 2; show("scope", scope); show("hit", p.hit > 0); $("hit").classList.toggle("crit", p.crit > .28);
  if (p.hurt > .3 && old.hp > p.hp) { pain = 1; painFrom = p.from; } pain = Math.max(0, pain - .022); $("ouch").style.opacity = pain; $("ouch").style.transform = `rotate(${C.angle(painFrom - yaw)}rad)`;
  const big = m.phase === "countdown" ? [String(Math.max(1, Math.ceil(m.time))), m.round === 1 ? "First to five" : "Round " + m.round] : m.phase === "roundOver" ? [m.winner === null ? "Draw" : m.winner === me ? "Round won" : "Round lost", m.reason] : null; show("banner", !!big && !over); if (big) { text("big", big[0]); text("small", big[1]); }
  // radar: the other one only shows while you can see it, or just after it shot
  const M = C.MAPS[m.map], k = 160 / M.w; ctx.clearRect(0, 0, 160, 130); for (let y = 0; y < M.h; y++) for (let a = 0; a < M.w; a++) { const t = C.tall(a, y); if (!t) continue; ctx.fillStyle = t > 1.5 ? "#8f8986" : "#4b4745"; ctx.fillRect(a * k, y * k, k + .3, k + .3); }
  M.kits.forEach(([a, y], i) => { if (!m.kits[i]) { ctx.fillStyle = "#e3e0df"; ctx.beginPath(); ctx.arc(a * k, y * k, 2.6, 0, 7); ctx.fill(); } }); ctx.save(); ctx.translate(p.x * k, p.y * k); ctx.rotate(yaw); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -5); ctx.lineTo(-5, 5); ctx.fill(); ctx.restore(); if (q.hp > 0 && (C.visible(p, q) || q.flash > 0)) { ctx.fillStyle = "#ff6a55"; ctx.beginPath(); ctx.arc(q.x * k, q.y * k, 4.4, 0, 7); ctx.fill(); }
}
function hear(p, q, dt) {
  m.players.forEach((a, i) => {
    if (a.lastShot !== seenShots[i]) { if (a.lastShot > seenShots[i]) { view.shot(a, i === me); bang(a.gun, i === me ? {} : place(a.x, a.y)); if (i === me && a.hit > .19) { const c = a.crit > .4; tone(c ? 1500 : 1050, c ? 1900 : 900, .07, .28); if (c) tone(2100, 2500, .09, .2, {}, "sine", .05); } } seenShots[i] = a.lastShot; }
    const at = i === me ? { far: .35 } : place(a.x, a.y); if (a.moving && !a.air && a.hp > 0) { steps[i] += dt * (a.walk || a.aim ? 0 : 3.35); if (steps[i] > 1) { steps[i] = 0; noise(.07, 620, i === me ? .22 : .8, at); } } if (air[i] && !a.air) noise(.1, 420, .5, at); air[i] = a.air;
  });
  if (p.reload > 0 && !old.reload) { click(1100); click(700, C.GUNS[p.gun].reload * .45); click(1700, C.GUNS[p.gun].reload * .88); } if (p.hp < old.hp) tone(170, 70, .16, .5, {}, "triangle"); if (p.hp > old.hp && m.phase === "live" && old.phase === "live") { tone(520, 780, .12, .25); tone(780, 1040, .16, .25, {}, "sine", .1); }
  if (m.phase === "countdown" && Math.ceil(m.time) !== old.time) tone(440, 440, .09, .2); if (m.phase !== old.phase) { if (m.phase === "live") tone(880, 880, .22, .25); if (m.phase === "roundOver" || m.phase === "matchOver") { const w = m.winner === me; [0, 1, 2].forEach(i => tone((w ? [523, 659, 784] : [392, 330, 262])[i], (w ? [523, 659, 784] : [392, 330, 262])[i], .2, .22, {}, "triangle", .12 + i * .13)); } }
  old = { hp: p.hp, phase: m.phase, time: Math.ceil(m.time), reload: p.reload };
}
const mix = (a, b, t) => a && Math.hypot(a.x - b.x, a.y - b.y) < 1.5 ? { ...b, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + C.angle(b.yaw - a.yaw) * t } : b;
function frame(now) {
  requestAnimationFrame(frame); if (mode === "lobby" || !m || !view) return; const ms = now - last; last = now; const dt = Math.min(.05, ms / 1000); if (dt <= 0) return; if (!paused && m.phase === "live" && ms < 120) view.pace(ms);
  if (!paused && !over) { if (turnEdge[0] || turnEdge[1]) if (!locked && !touch) turn(turnEdge[0] * 1300 * dt, turnEdge[1] * 420 * dt); jump = Math.max(0, jump - dt); reload = Math.max(0, reload - dt); }
  let p, q;
  if (mode === "bot") {
    if (!paused) for (left += dt; left >= 1 / 60; left -= 1 / 60) { before = m.players.map(a => ({ x: a.x, y: a.y, z: a.z, yaw: a.yaw })); const u = over ? { ...C.blank(), yaw, pitch, gun } : wish(); C.step(m, [u, C.botInput(m, 1 / 60, level)], 1 / 60); fresh(); }
    const t = left * 60; p = mix(before?.[me], m.players[me], t); q = mix(before?.[1 - me], m.players[1 - me], t);
  } else {                                                               // online: walk right away yourself, and slide towards what the server says
    const s = m.players[me]; C.use(m.map); if (!mine || Math.hypot(mine.x - s.x, mine.y - s.y) > 1.4) mine = { ...s }; const live = m.phase === "live" && s.hp > 0; Object.assign(mine, { yaw, gun: s.gun, reload: s.reload });
    if (live) for (left += dt; left >= 1 / 60; left -= 1 / 60) { C.move(mine, paused ? C.blank() : { ...wish(), yaw }, 1 / 60); mine.x += (s.x - mine.x) * .03; mine.y += (s.y - mine.y) * .03; if (!C.free(mine.x, mine.y, mine.z)) Object.assign(mine, { x: s.x, y: s.y, z: s.z }); }
    p = { ...s, x: mine.x, y: mine.y, z: mine.z, air: mine.air, moving: mine.moving }; const b = m.players[1 - me]; ghost = ghost && Math.hypot(ghost.x - b.x, ghost.y - b.y) < 1.5 ? mix(ghost, b, Math.min(1, dt * 14)) : { ...b }; q = { ...b, x: ghost.x, y: ghost.y, z: ghost.z, yaw: ghost.yaw };
  }
  look.yaw = yaw; look.pitch = pitch; hear(p, q, dt); const scope = view.render(paused ? 1e-6 : dt, p, q, m, look); look.dx *= .55; look.dy *= .55; hud(p, q, scope);
  if (m.phase === "matchOver" && !over) { over = true; letGo(); document.exitPointerLock?.(); const w = m.winner === me; if (w && mode === "bot") pref.set("wins", +pref.get("wins", 0) + 1); text("endbig", w ? "You won" : "You lost"); text("endsay", `${m.scores[me]} to ${m.scores[1 - me]}` + (w ? ", nice aim" : ", so close")); setTimeout(() => { if (over) say("end"); }, 1100); }
}
requestAnimationFrame(frame);
if (location.hash === "#test") window.DUEL = { get m() { return m; }, get view() { return view; }, set aim(v) { [yaw, pitch] = v; }, get aim() { return [yaw, pitch]; }, wish };
