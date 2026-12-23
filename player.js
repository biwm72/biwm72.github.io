// The music bar at the bottom of both pages. Music starts by itself when you come
// in, and carries on from the same spot when you change page.
{
  // Add a song: drop the mp3 and cover next to this file and add a line here.
  const songs = [
    { title: "STRANGER", artist: "MXPEX", src: "stranger.mp3", cover: "cover-stranger.jpg", length: "2:54" },
    { title: "GRAILED (armani west Remix)", artist: "1nonly", src: "grailed.mp3", cover: "cover-grailed.jpg", length: "3:02" },
    { title: "Grim Reaper", artist: "PAINLIKESHADOWS", src: "grimreaper.mp3", cover: "cover-grimreaper.jpg", length: "2:05" },
    { title: "all my time", artist: "Pozle", src: "allmytime.mp3", cover: "cover-allmytime.jpg", length: "1:44" },
    { title: "DI$ SIDE", artist: "GODHANDUSA", src: "diside.mp3", cover: "cover-diside.jpg", length: "3:08" },
    { title: "CAMELOT", artist: "1nonly", src: "camelot.mp3", cover: "cover-camelot.jpg", length: "2:46" },
    { title: "Hanglo", artist: "1nonly", src: "hanglo.mp3", cover: "cover-hanglo.jpg", length: "3:12" },
    { title: "I tuck glocks not chains", artist: "1nonly", src: "tuckglocks.mp3", cover: "cover-tuckglocks.jpg", length: "2:14" },
    { title: "Wrath", artist: "Freddie Dredd", src: "wrath.mp3", cover: "cover-wrath.jpg", length: "1:54" }
  ];
  const PLAY = "M8 5v14l11-7z", PAUSE = "M6 5h4v14H6zm8 0h4v14h-4z";
  const bar = document.createElement("div");
  bar.id = "player"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Music player");
  bar.innerHTML = `<div class="wrap">
    <button id="pnow" type="button" aria-expanded="false" aria-controls="queue" title="Show what plays next">
      <img id="pcover" src="${songs[0].cover}" alt="" width="48" height="48">
      <span class="now"><b id="ptitle"></b><span id="partist"></span></span>
      <svg class="caret" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14l5-5 5 5z"/></svg>
    </button>
    <div class="ctrl">
      <button id="prev" type="button" aria-label="Previous song"><svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg></button>
      <button id="play" type="button" aria-label="Play"><svg viewBox="0 0 24 24"><path id="picon" d="${PLAY}"/></svg></button>
      <button id="next" type="button" aria-label="Next song"><svg viewBox="0 0 24 24"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg></button>
    </div>
    <div class="seek"><span id="ct">0:00</span><input id="bar" type="range" min="0" max="1" step="1" value="0" aria-label="Position in song"><span id="dur">0:00</span></div>
    <label class="vol">Volume <input id="volume" type="range" min="0" max="1" step="0.01"></label>
  </div>
  <div id="queue" hidden><h2>Up next</h2><ol id="qlist"></ol></div>`;
  // the list of songs that opens above the bar; styled here so every page gets the same one
  const css = document.createElement("style");
  css.textContent = `
    #player .wrap { grid-template-columns: minmax(0, 1.25fr) auto minmax(0, 2fr) auto }
    #pnow { display: grid; grid-template-columns: 48px minmax(0, 1fr) 20px; align-items: center; gap: 16px; min-width: 0; padding: 6px 10px 6px 6px; margin-left: -6px; border: 0; border-radius: 40px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer }
    #pnow:hover, #pnow[aria-expanded=true] { background: rgb(236 230 214 / .08) }
    #pnow .caret { width: 20px; fill: var(--dim, #aaa); transition: transform .25s }
    #pnow[aria-expanded=true] .caret { transform: rotate(180deg) }
    #queue { position: absolute; left: var(--gutter, 24px); bottom: calc(100% + 10px); width: min(420px, calc(100vw - 32px)); max-height: min(460px, 62vh); overflow: auto; padding: 18px 10px 10px; border: 1px solid rgb(236 230 214 / .16); border-radius: 22px; background: #0a090c; box-shadow: 0 24px 60px -20px #000; overscroll-behavior: contain }
    #queue h2 { margin: 0 12px 10px; font: 600 15px/1.3 Figtree, sans-serif; letter-spacing: 0; color: var(--dim, #aaa) }
    #qlist { margin: 0; padding: 0; list-style: none }
    #qlist button { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; align-items: center; gap: 14px; width: 100%; padding: 8px 12px; border: 0; border-radius: 14px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer }
    #qlist button:hover { background: rgb(236 230 214 / .08) }
    #qlist img { width: 44px; height: 44px; border-radius: 8px; object-fit: cover }
    #qlist b, #qlist small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
    #qlist b { font-weight: 600; font-size: 16px }
    #qlist small, #qlist time { color: var(--dim, #aaa); font-size: 14px }
    #qlist .playing b { color: var(--soul, #b9a4ee) }
    #qlist li.playing + li { margin-top: 10px; padding-top: 10px; border-top: 1px solid rgb(236 230 214 / .12) }
    @media (max-width: 1000px) { #player .wrap { grid-template-columns: minmax(0, 1.25fr) auto minmax(0, 2fr) } }
    @media (max-width: 760px) { #player .wrap { grid-template-columns: minmax(0, 1fr) auto } #pnow { grid-template-columns: 44px minmax(0, 1fr); gap: 10px; padding-right: 6px } #pnow img { width: 44px; height: 44px } #pnow .caret { display: none } #queue { left: 16px } #player .seek input { height: 28px } }
  `;
  document.head.append(css);
  document.body.append(bar);
  document.body.classList.add("playing-bar");
  const $ = id => document.getElementById(id), audio = new Audio();
  audio.id = "audio"; audio.preload = "auto"; bar.append(audio);

  // remembered for this visit: which song, how far in, how loud, and whether you paused it
  let memory = {};
  try { memory = JSON.parse(sessionStorage.getItem("biwm_music")) || {}; } catch {}
  const keep = more => { Object.assign(memory, more); try { sessionStorage.setItem("biwm_music", JSON.stringify(memory)); } catch {} };
  const clock = s => isFinite(s) ? Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0") : "0:00";
  let current = 0;

  function show(i, at = 0) {
    current = (i + songs.length) % songs.length;
    const s = songs[current];
    audio.src = s.src;
    if (at) audio.addEventListener("loadedmetadata", () => { audio.currentTime = Math.min(at, audio.duration - 1); }, { once: true });
    $("pcover").src = s.cover; $("ptitle").textContent = s.title; $("partist").textContent = s.artist;
    $("bar").value = at; $("ct").textContent = clock(at); $("dur").textContent = s.length;
    keep({ song: current, time: at });
  }
  // Browsers refuse sound before the first click, so if that happens it starts on the next click or key.
  function start() {
    if (memory.paused) return;
    audio.play().catch(e => {
      if (e.name !== "NotAllowedError") return;
      const go = e => { off(); if (!memory.paused && !e.target.closest?.("#player")) audio.play().catch(() => {}); };
      const off = () => { removeEventListener("click", go, true); removeEventListener("keydown", go, true); };
      addEventListener("click", go, true); addEventListener("keydown", go, true);
    });
  }
  const jump = i => { show(i); keep({ paused: false }); audio.play().catch(() => {}); list(); };

  // the list: the song playing now first, then the rest in the order they will play
  function list() {
    const ol = $("qlist"); ol.textContent = "";
    for (let k = 0; k < songs.length; k++) {
      const i = (current + k) % songs.length, s = songs[i], li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; if (!k) { li.className = "playing"; b.setAttribute("aria-current", "true"); }
      b.innerHTML = `<img src="${s.cover}" alt="" width="44" height="44"><span><b></b><small></small></span><time></time>`;
      b.querySelector("b").textContent = s.title; b.querySelector("small").textContent = k ? s.artist : "Playing now" + (s.artist ? " · " + s.artist : "");
      b.querySelector("time").textContent = s.length;
      b.onclick = () => { if (k) jump(i); else close(); };
      li.append(b); ol.append(li);
    }
  }
  const open = () => { list(); $("queue").hidden = false; $("pnow").setAttribute("aria-expanded", "true"); };
  const close = () => { $("queue").hidden = true; $("pnow").setAttribute("aria-expanded", "false"); };
  $("pnow").onclick = () => $("queue").hidden ? open() : close();
  addEventListener("keydown", e => { if (e.key === "Escape" && !$("queue").hidden) { close(); $("pnow").focus(); } });
  addEventListener("pointerdown", e => { if (!$("queue").hidden && !bar.contains(e.target)) close(); });
  $("play").onclick = () => { if (audio.paused) { keep({ paused: false }); audio.play().catch(() => {}); } else { keep({ paused: true }); audio.pause(); } };
  $("next").onclick = () => jump(current + 1);
  $("prev").onclick = () => { if (audio.currentTime > 3) audio.currentTime = 0; else jump(current - 1); };
  audio.onplay = audio.onpause = () => {
    $("picon").setAttribute("d", audio.paused ? PLAY : PAUSE);
    $("play").setAttribute("aria-label", audio.paused ? "Play" : "Pause");
    bar.classList.toggle("on", !audio.paused);
  };
  audio.onended = () => jump(current + 1);
  $("prev").addEventListener("click", list); $("next").addEventListener("click", list);
  audio.onloadedmetadata = () => { $("bar").max = Math.floor(audio.duration); $("dur").textContent = clock(audio.duration); };
  audio.ontimeupdate = () => {
    $("ct").textContent = clock(audio.currentTime);
    $("bar").value = audio.currentTime;
    $("bar").setAttribute("aria-valuetext", clock(audio.currentTime) + " of " + clock(audio.duration));
    if (audio.currentTime) keep({ time: audio.currentTime });
  };
  $("bar").oninput = e => { audio.currentTime = +e.target.value; };
  $("volume").oninput = e => { audio.volume = +e.target.value; keep({ volume: audio.volume }); };
  // give the keyboard back to the game after using the bar with a mouse or finger
  bar.addEventListener("pointerup", e => setTimeout(() => { if (bar.contains(document.activeElement) && !e.target.closest("#pnow, #queue")) document.activeElement.blur(); }));

  audio.volume = $("volume").value = memory.volume ?? .5;
  show(memory.song || 0, memory.time || 0);
  // on the enter screen it waits for your click (enter.js), otherwise it starts right away
  if (document.documentElement.classList.contains("gate")) addEventListener("biwm-enter", start, { once: true });
  else start();
}
