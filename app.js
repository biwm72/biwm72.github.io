const $ = id => document.getElementById(id);
const audio = $("audio"), vid = $("bgvid"), enter = $("enter");
const ls = {
  get: k => { try { return localStorage.getItem(k) } catch (e) { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} }
};
const fmt = s => isFinite(s) ? Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0") : "0:00";
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let still = motion.matches;

// Seasonal presentation only: toggle without altering routes, content or music.
// Change DEFAULT_THEME to "classic" to ship with Christmas disabled.
const DEFAULT_THEME = "christmas";
const themeButton = $("themeToggle");
let seasonal = true;
function setTheme(theme, persist = false) {
  seasonal = theme === "christmas";
  document.body.dataset.theme = seasonal ? "christmas" : "classic";
  themeButton.setAttribute("aria-pressed", String(seasonal));
  themeButton.querySelector(".theme-label").textContent = seasonal ? "Winter mode" : "Classic mode";
  themeButton.querySelector(".theme-icon").textContent = seasonal ? "❄" : "◐";
  document.querySelector('meta[name="theme-color"]').content = seasonal ? "#111615" : "#101114";
  if (persist) ls.set("biwm_theme", document.body.dataset.theme);
}
const savedTheme = ls.get("biwm_theme");
setTheme(["christmas", "classic"].includes(savedTheme) ? savedTheme : DEFAULT_THEME);
themeButton.addEventListener("click", () => setTheme(seasonal ? "classic" : "christmas", true));

// Background media is decorative. Respect the visitor's reduced-motion preference.

vid.muted = true; vid.loop = true;
function kick() { if (still || document.hidden || !vid.getAttribute("src")) return; const p = vid.play(); if (p) p.catch(() => {}); }
vid.addEventListener("ended", () => { vid.currentTime = 0; kick(); });
vid.addEventListener("pause", () => { if (!document.hidden && !still) setTimeout(kick, 100); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); else vid.pause(); });
kick();

// Original playlist and playback state.
const tracks = [
  {title: "My Bloody Valentine", artist: "SSJ Twiin", src: "song.mp3", cover: "cover.jpg"},
  {title: "OBSESSIONS", artist: "mangodxwns", src: "obsessions.mp3", cover: "cover-obsessions.jpg"},
  {title: "Flow", artist: "Creo", src: "flow.mp3", cover: "cover-flow.jpg"}
];
let ti = 0, loopOne = false, started = false, ready = false;

{
  const box = $("sparks");
  for (let i = 0; i < 14; i++) {
    const s = document.createElement("i");
    s.style.cssText = "left:" + (Math.random() * 100).toFixed(1) + "%;top:" + (Math.random() * 100).toFixed(1) + "%;animation-delay:" + (-Math.random() * 2).toFixed(2) + "s;animation-duration:" + (1.4 + Math.random() * 1.6).toFixed(2) + "s";
    box.appendChild(s);
  }
}

const lines = ["Hi, I'm Biwm.", "Hi, I'm Biwm. I like Minecraft, and that's about it."];
let typed = false;
function typeBio() {
  if (typed) return;
  typed = true;
  const el = $("bio");
  if (still) { el.textContent = lines[1]; return; }
  let li = 0, n = 0, back = false;
  const step = () => {
    if (still) { el.textContent = lines[1]; return; }
    const full = lines[li];
    if (!back) {
      n++;
      el.textContent = full.slice(0, n);
      if (n < full.length) return setTimeout(step, 45 + Math.random() * 50);
      if (li == lines.length - 1) return;
      back = true;
      return setTimeout(step, 900);
    }
    n--;
    el.textContent = full.slice(0, n);
    if (n > 0) return setTimeout(step, 25);
    back = false; li++;
    setTimeout(step, 300);
  };
  step();
}

// Hash routing and the original keyboard navigation.
const pages = ["home", "stuff", "music", "links", "r34"];
let cur = null;
const entered = () => document.body.classList.contains("in");

function go(name) {
  if (!pages.includes(name)) name = "home";
  if (name == cur) return;
  if (cur) $("p-" + cur).classList.remove("on");
  $("p-" + name).classList.add("on");
  $("stage").scrollTop = 0;
  cur = name;
  document.querySelectorAll(".tabs a").forEach(a => {
    const on = a.dataset.p == name;
    a.classList.toggle("on", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  document.title = name == "home" ? "Biwm" : "Biwm / " + name;
  updMini();
  rick(name == "r34");
}

const RICK = "https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&controls=0&modestbranding=1&rel=0&playsinline=1";
let rickOn = false, wasPlaying = false;
function rick(on) {
  if (on == rickOn || (on && !entered())) return;
  rickOn = on;
  const box = $("rick");
  if (on) {
    wasPlaying = !audio.paused;
    audio.pause();
    const f = document.createElement("iframe");
    f.title = "never gonna give you up";
    f.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture";
    f.allowFullscreen = true;
    f.referrerPolicy = "strict-origin-when-cross-origin";
    f.src = RICK;
    box.appendChild(f);
  } else {
    box.innerHTML = "";
    if (wasPlaying) audio.play().catch(() => {});
    else if (!started) start();
  }
}

function fromHash() {
  let h = location.hash.slice(1);
  if (h[0] == "/") h = h.slice(1);
  return h || "home";
}
addEventListener("hashchange", () => go(fromHash()));
addEventListener("keydown", e => {
  if (!entered() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input,textarea,[role=slider]")) return;
  const i = pages.indexOf(cur);
  if (e.key == "ArrowRight") location.hash = pages[(i + 1) % pages.length];
  else if (e.key == "ArrowLeft") location.hash = pages[(i + pages.length - 1) % pages.length];
  else if (e.key == " " && cur !== "r34" && !e.target.closest("button,a")) { e.preventDefault(); toggle(); }
});

function reveal() {
  if (!ready || entered()) return;
  enter.classList.add("off");
  document.body.classList.add("in");
  $("stage").inert = false;
  document.querySelector(".tabs a.on")?.focus({preventScroll:true});
  updMini();
  setTimeout(typeBio, 400);
  if (cur == "r34") rick(true);
}
function start() {
  if (started || !ready || cur == "r34") return;
  audio.play().then(() => { started = true; if (cur === "r34") audio.pause(); }).catch(() => {});
}
audio.volume = .5;
enter.addEventListener("click", () => {
  reveal(); start(); kick(); hookAnalyser();
});
// A user gesture can resume Web Audio, but must not restart paused music.
["pointerdown", "keydown"].forEach(type => addEventListener(type, () => {
  if (!entered()) return;
  kick(); hookAnalyser();
}, {passive:true}));

// Preload only artwork; stream the original audio and video directly.
async function preload() {
  const images = [...new Set([...document.querySelectorAll("img[data-src]")].map(im => im.dataset.src))];
  let loaded = 0;
  const update = () => {
    const percent = Math.min(100, Math.round(loaded / images.length * 100));
    $("ldfill").style.width = percent + "%";
    $("ldpct").textContent = "loading " + percent + "%";
  };
  const tasks = images.map(file => new Promise(resolve => {
    const img = new Image();
    img.onload = img.onerror = () => { loaded++; update(); resolve(); };
    img.src = file;
  }));
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  await Promise.all([wait(500), Promise.race([Promise.all(tasks), wait(4000)])]);
  loaded = images.length; update();
}
function useAssets() {
  document.querySelectorAll("img[data-src]").forEach(im => im.src = im.dataset.src);
  vid.src = "bg.mp4"; kick();
  audio.src = tracks[ti].src;
  tracks.forEach((t, i) => {
    const pr = new Audio();
    pr.preload = "metadata";
    pr.addEventListener("loadedmetadata", () => { qEl.children[i].querySelector(".qd").textContent = fmt(pr.duration) }, {once:true});
    pr.src = t.src;
  });
}

// Live stats and original local-storage visit counter.
const born = Date.parse("2026-11-30T08:00:00Z");
function tick() {
  const d = new Date();
  $("hclock").textContent = d.toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"});
  $("clock").textContent = d.toLocaleTimeString([], {hour: "2-digit", minute: "2-digit", second: "2-digit"});
  $("date").textContent = d.toLocaleDateString([], {weekday: "long", month: "long", day: "numeric"});
  let s = Math.max(0, Math.floor((Date.now() - born) / 1000));
  $("ad").textContent = Math.floor(s / 86400); s %= 86400;
  $("ah").textContent = Math.floor(s / 3600); s %= 3600;
  $("am").textContent = Math.floor(s / 60);
  $("as").textContent = s % 60;
  if (d.getMonth() == 11 && d.getDate() == 25) $("xmasin").textContent = "it's today!!";
  else {
    let x = new Date(d.getFullYear(), 11, 25);
    if (x < d) x = new Date(d.getFullYear() + 1, 11, 25);
    const k = Math.floor((x - d) / 1000);
    $("xmasin").textContent = Math.floor(k / 86400) + "d " + Math.floor(k % 86400 / 3600) + "h " + Math.floor(k % 3600 / 60) + "m";
  }
}
tick(); setInterval(tick, 1000);

const visits = (parseInt(ls.get("biwm_visits")) || 0) + 1;
ls.set("biwm_visits", visits);
if (!ls.get("biwm_first")) ls.set("biwm_first", new Date().toISOString());
$("visits").textContent = $("views").textContent = visits.toLocaleString();
$("vnote").textContent = visits == 1 ? "first time here? hi" :
  "first visit was " + new Date(ls.get("biwm_first") || Date.now()).toLocaleDateString([], {month: "short", day: "numeric"});

{
  const box = $("react");
  let st = "idle", t0 = 0, tm;
  let best = parseInt(ls.get("biwm_best")) || 0;
  const showBest = () => $("best").textContent = best ? "best: " + best + "ms" : "";
  const set = (c, h) => { box.className = c; box.innerHTML = h; };
  showBest();
  // Pointer timing stays immediate; native button keyboard activation is also supported.
  const react = () => {
    if (st == "wait") {
      clearTimeout(tm); st = "idle";
      set("", "too early lol, click to try again");
      return;
    }
    if (st == "go") {
      const ms = Math.round(performance.now() - t0);
      st = "idle";
      if (!best || ms < best) { best = ms; ls.set("biwm_best", ms); showBest(); }
      const w = ms < 200 ? "insane" : ms < 260 ? "fast" : ms < 350 ? "not bad" : "kinda slow";
      set("", "<span><b>" + ms + "ms</b>" + w + ", click to go again</span>");
      return;
    }
    st = "wait"; set("wait", "wait for it...");
    tm = setTimeout(() => { st = "go"; t0 = performance.now(); set("go", "click!"); }, 1200 + Math.random() * 2800);
  };
  box.addEventListener("pointerdown", e => { if (e.button === 0) react(); });
  box.addEventListener("click", e => { if (e.detail === 0) react(); });
}

const facts = [
  "Octopuses have three hearts and blue blood.",
  "A day on Venus is longer than a year on Venus.",
  "Bananas are technically berries, but strawberries aren't.",
  "Sharks have been around longer than trees.",
  "Wombats make cube-shaped poop.",
  "Scotland's national animal is the unicorn.",
  "Pluto hasn't finished a single orbit of the Sun since it was discovered in 1930.",
  "A bolt of lightning is about five times hotter than the surface of the Sun.",
  "A group of flamingos is called a flamboyance.",
  "Honey stored sealed can stay edible for thousands of years.",
  "The Eiffel Tower gets several centimeters taller in summer because the metal expands.",
  "Oxford University is older than the Aztec Empire.",
  "There are more possible games of chess than atoms in the observable universe.",
  "Your stomach grows a new lining every few days so it doesn't digest itself.",
  "Neptune was found with math before anyone actually saw it through a telescope.",
  "Sea otters hold hands while they sleep so they don't drift apart.",
  "A cloud can weigh more than a million pounds.",
  "Cleopatra lived closer in time to the Moon landing than to the building of the Great Pyramid."
];
let fi = Math.floor(Math.random() * facts.length);
$("fact").textContent = facts[fi];
$("another").addEventListener("click", () => {
  let n = fi;
  while (n == fi) n = Math.floor(Math.random() * facts.length);
  fi = n; $("fact").textContent = facts[n];
});

// Shared audio player, playlist, home preview and mini-player.
const PLAY = "M8 5v14l11-7z", PAUSE = "M6 5h4v14H6zm8 0h4v14h-4z";
const VON = "M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z";
const VOFF = "M16.5 12A4.5 4.5 0 0 0 14 8v2.2l2.45 2.45c.03-.2.05-.4.05-.65zM19 12c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.8 8.8 0 0 0 21 12a9 9 0 0 0-7-8.8v2.1A7 7 0 0 1 19 12zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.1a9 9 0 0 0 3.69-1.81L19.73 21 21 19.73 4.27 3zM12 4 9.91 6.09 12 8.18V4z";

const qEl = $("queue");
$("trackCount").textContent = String(tracks.length).padStart(2, "0") + " TRACKS";
tracks.forEach((t, i) => {
  const b = document.createElement("button");
  b.className = "q";
  b.innerHTML = '<span class="qn">' + (i + 1) + '</span><span class="eq"><i></i><i></i><i></i></span>' +
    '<img alt="" data-src="' + t.cover + '"><span class="qtx"><span class="qt"></span><span class="qa"></span></span><span class="qd">-:--</span>';
  b.querySelector(".qt").textContent = t.title;
  b.querySelector(".qa").textContent = t.artist;
  b.onclick = () => { started = true; if (i == ti) toggle(); else load(i, true); };
  qEl.appendChild(b);
});

function load(i, play) {
  ti = (i + tracks.length) % tracks.length;
  const t = tracks[ti];
  audio.src = t.src;
  audio.load();
  for (const id of ["pcover", "hcover", "mcover"]) $(id).src = t.cover;
  for (const id of ["ptitle", "htitle", "mtitle"]) $(id).textContent = t.title;
  for (const id of ["partist", "hartist", "martist"]) $(id).textContent = t.artist;
  $("fill").style.width = $("hfill").style.width = "0%";
  $("ct").textContent = $("dur").textContent = "0:00";
  [...qEl.children].forEach((b, k) => b.classList.toggle("on", k == ti));
  if (play) audio.play().catch(() => {});
}
qEl.children[0].classList.add("on");

function toggle() {
  started = true;
  if (audio.paused) audio.play().catch(() => {});
  else audio.pause();
}
const next = () => { started = true; load(ti + 1, true); };
const prev = () => { started = true; if (audio.currentTime > 3) audio.currentTime = 0; else load(ti - 1, true); };
audio.addEventListener("ended", () => {
  if (loopOne) { audio.currentTime = 0; audio.play().catch(() => {}); }
  else next();
});

$("play").onclick = $("hplay").onclick = $("miniPlay").onclick = toggle;
$("next").onclick = $("hnext").onclick = $("miniNext").onclick = next;
$("prev").onclick = prev;
document.querySelectorAll(".cover-link").forEach(b => b.onclick = () => location.hash = "music");
$("repeat").onclick = () => {
  loopOne = !loopOne;
  $("repeat").classList.toggle("lit", loopOne);
  $("repeat").setAttribute("aria-pressed", loopOne);
  toast(loopOne ? "repeating this song" : "playing the whole queue");
};

function syncPlay() {
  const d = audio.paused ? PLAY : PAUSE;
  ["playIcon", "hplayIcon", "miniIcon"].forEach(id => $(id).setAttribute("d", d));
  document.body.classList.toggle("paused", audio.paused);
  $("playingState").textContent = audio.paused ? "PAUSED" : "NOW PLAYING";
  ["play", "hplay", "miniPlay"].forEach(id => $(id).setAttribute("aria-label", audio.paused ? "Play" : "Pause"));
}
audio.addEventListener("play", syncPlay);
audio.addEventListener("pause", syncPlay);
syncPlay();

const volIcon = () => $("volIcon").setAttribute("d", audio.muted || !audio.volume ? VOFF : VON);
volIcon();
$("mute").onclick = () => { audio.muted = !audio.muted; volIcon(); };
$("volume").oninput = e => { audio.volume = +e.target.value; audio.muted = false; volIcon(); };

const showDur = () => {
  $("dur").textContent = fmt(audio.duration);
  $("bar").setAttribute("aria-valuemax", String(Number.isFinite(audio.duration) ? Math.floor(audio.duration) : 0));
};
audio.addEventListener("loadedmetadata", showDur);
audio.addEventListener("durationchange", showDur);
audio.addEventListener("timeupdate", () => {
  $("ct").textContent = fmt(audio.currentTime);
  $("bar").setAttribute("aria-valuenow", String(Math.floor(audio.currentTime)));
  $("bar").setAttribute("aria-valuetext", fmt(audio.currentTime) + " of " + fmt(audio.duration));
  $("fill").style.width = $("hfill").style.width = (audio.currentTime / audio.duration * 100 || 0) + "%";
});
$("bar").addEventListener("click", e => {
  const r = $("bar").getBoundingClientRect();
  if (isFinite(audio.duration)) audio.currentTime = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) * audio.duration;
});

$("bar").addEventListener("keydown", e => {
  if (!Number.isFinite(audio.duration)) return;
  const offsets = {ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5};
  if (!(e.key in offsets) && !["Home", "End"].includes(e.key)) return;
  e.preventDefault();
  const t = e.key === "Home" ? 0 : e.key === "End" ? audio.duration : audio.currentTime + offsets[e.key];
  audio.currentTime = Math.max(0, Math.min(audio.duration, t));
});

function updMini() {
  const visible = entered() && (cur === "stuff" || cur === "links");
  $("mini").classList.toggle("show", visible);
  $("mini").inert = !visible;
}

let tt;
function toast(msg) {
  const el = $("toast");
  el.textContent = msg; el.classList.add("show");
  clearTimeout(tt);
  tt = setTimeout(() => el.classList.remove("show"), 1800);
}
const here = /^https?:$/.test(location.protocol) ? location.origin + "/" : "https://biwm.space/";
async function copy(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch (e) {}
  try {
    const ta = document.createElement("textarea");
    ta.value = txt; ta.readOnly = true;
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta);
    ta.select(); ta.setSelectionRange(0, txt.length);
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch (e) { return false; }
}
$("copy").onclick = async () => toast(await copy(here) ? "copied " + here : "couldn't copy it, it's " + here);

// Web Audio visualizer; the original fallback is kept for unsupported contexts.
const vz = $("viz"), vc = vz.getContext("2d");
let an = null, fq = null, ac = null, lvl = 0;
function hookAnalyser() {
  if (ac) { if (ac.state === "suspended") ac.resume().catch(() => {}); return; }
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const src = ac.createMediaElementSource(audio);
    an = ac.createAnalyser();
    an.fftSize = 256; an.smoothingTimeConstant = .8;
    src.connect(an); an.connect(ac.destination);
    fq = new Uint8Array(an.frequencyBinCount);
    if (ac.resume) ac.resume().catch(() => {});
  } catch (e) { an = null; }
}

// Canvas snow uses capped DPR, bounded particle counts and reduced-motion support.
const cv = $("dust"), dc = cv.getContext("2d");
let W, H, flakes = [];
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  cv.style.width = W + "px"; cv.style.height = H + "px";
  dc.setTransform(dpr, 0, 0, dpr, 0, 0);
  const n = still ? 0 : Math.round(Math.min(115, W * H / 9500));
  flakes = [];
  for (let i = 0; i < n; i++) flakes.push({
    x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.8 + .6,
    vx: (Math.random() - .5) * .3, vy: Math.random() * .8 + .4,
    a: Math.random() * .42 + .18, p: Math.random() * 6.28, gold: Math.random() < .09, depth: Math.random()
  });
}
resize();
addEventListener("resize", resize);
motion.addEventListener("change", e => {
  still = e.matches; resize();
  if (still) vid.pause(); else kick();
});

// Depth-aware snow, with slower and fewer particles in classic mode.
function dust(dt) {
  dc.clearRect(0, 0, W, H);
  if (still) return;
  const boost = seasonal ? 1 + lvl * .22 : -.24;
  for (const f of flakes) {
    f.p += .012 * dt;
    f.x += (f.vx + Math.sin(f.p) * .37) * dt;
    f.y += f.vy * boost * (.6 + f.depth) * dt;
    if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
    if (f.y < -5) { f.y = H + 5; f.x = Math.random() * W; }
    if (f.x < -5) f.x = W + 5;
    if (f.x > W + 5) f.x = -5;
    if (!seasonal && f.depth < .42) continue;
    dc.fillStyle = seasonal && f.gold ? "#eac28a" : "#f5f5f3";
    dc.globalAlpha = f.a * (seasonal ? .65 + f.depth * .35 : .38);
    dc.beginPath(); dc.arc(f.x, f.y, seasonal ? f.r * (.65 + f.depth * .55) : f.r * .55, 0, 6.283); dc.fill();
  }
}

let lastFrame = 0;
function frame(t) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const dt = Math.min(2, (t - lastFrame) / 16.667 || 1);
  lastFrame = t;
  dust(dt);
  const live = an && ac.state == "running";
  if (live) an.getByteFrequencyData(fq);
  let target = 0;
  if (live && !audio.paused) {
    let sum = 0;
    for (let i = 1; i < 12; i++) sum += fq[i];
    target = Math.pow(sum / (11 * 255), 2.2);
  } else if (!audio.paused) target = .12 + .08 * Math.sin(t / 500);
  lvl += (target - lvl) * .25;
  $("player").style.setProperty("--lvl", still ? "0" : lvl.toFixed(3));

  if (cur != "music") return;
  const dpr = Math.min(devicePixelRatio || 1, 2), w = vz.clientWidth, h = vz.clientHeight;
  if (!w) return;
  if (vz.width != Math.round(w * dpr) || vz.height != Math.round(h * dpr)) { vz.width = Math.round(w * dpr); vz.height = Math.round(h * dpr); }
  vc.setTransform(dpr, 0, 0, dpr, 0, 0);
  vc.clearRect(0, 0, w, h);
  const gradient = vc.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, seasonal ? "#f2d5a5" : "#f5f5f5");
  gradient.addColorStop(1, seasonal ? "#8caa99" : "#777e86");
  vc.fillStyle = gradient;
  const n = Math.max(16, Math.floor(w / 6)), bw = w / n;
  for (let i = 0; i < n; i++) {
    let v;
    if (still) v = .08;
    else if (live) v = Math.min(1, fq[Math.floor(Math.pow(i / n, 1.5) * fq.length * .6)] / 255 * (.85 + i / n * .9));
    else v = audio.paused ? .06 : .25 + .2 * Math.sin(t / 380 + i * .45) * Math.sin(t / 900 + i * .13);
    const bh = Math.max(1, Math.round(v * h));
    vc.globalAlpha = .3 + v * .7;
    vc.fillRect(Math.round(i * bw), h - bh, Math.max(1, Math.round(bw) - 2), bh);
  }
}
requestAnimationFrame(frame);

go(fromHash());

preload().then(() => {
  useAssets();
  ready = true;
  $("loader").classList.add("gone");
  // Always require explicit entry, even when autoplay is allowed.
  enter.classList.remove("off");
  enter.focus({preventScroll:true});
});
