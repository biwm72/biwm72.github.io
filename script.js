const $ = id => document.getElementById(id);

/* ---------- Music ---------- */
// Add a song: drop the mp3 and cover next to this file and add a line here.
const songs = [
  { title: "My Bloody Valentine", artist: "SSJ Twiin", src: "song.mp3", cover: "cover.jpg", length: "2:18" },
  { title: "OBSESSIONS", artist: "mangodxwns", src: "obsessions.mp3", cover: "cover-obsessions.jpg", length: "1:35" },
  { title: "Flow", artist: "Creo", src: "flow.mp3", cover: "cover-flow.jpg", length: "3:26" }
];
const PLAY = "M8 5v14l11-7z", PAUSE = "M6 5h4v14H6zm8 0h4v14h-4z";
const audio = $("audio");
let current = -1;
audio.volume = .5;

const rows = songs.map((s, i) => {
  const li = document.createElement("li");
  li.innerHTML = `<button type="button"><img src="${s.cover}" alt=""><div><b></b><span></span></div><time>${s.length}</time><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PLAY}"/></svg></button>`;
  li.querySelector("b").textContent = s.title;
  li.querySelector("span").textContent = s.artist;
  li.firstChild.onclick = () => i === current ? toggle() : load(i);
  $("songs").append(li);
  return li;
});

const clock = s => isFinite(s) ? Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0") : "0:00";

function load(i) {
  current = (i + songs.length) % songs.length;
  const s = songs[current];
  audio.src = s.src;
  $("pcover").src = s.cover;
  $("ptitle").textContent = s.title;
  $("partist").textContent = s.artist;
  $("bar").value = 0;
  $("ct").textContent = "0:00";
  $("dur").textContent = s.length;
  $("player").hidden = false;
  document.body.classList.add("playing-bar");
  audio.play().catch(() => {});
}
function toggle() {
  if (audio.paused) audio.play().catch(() => {});
  else audio.pause();
}
function sync() {
  $("picon").setAttribute("d", audio.paused ? PLAY : PAUSE);
  $("play").setAttribute("aria-label", audio.paused ? "Play" : "Pause");
  rows.forEach((li, i) => {
    const on = i === current, going = on && !audio.paused;
    li.classList.toggle("on", on);
    li.classList.toggle("playing", going);
    li.querySelector("path").setAttribute("d", going ? PAUSE : PLAY);
    li.firstChild.setAttribute("aria-label", (going ? "Pause " : "Play ") + songs[i].title + " by " + songs[i].artist);
  });
}
$("play").onclick = toggle;
$("next").onclick = () => load(current + 1);
$("prev").onclick = () => { if (audio.currentTime > 3) audio.currentTime = 0; else load(current - 1); };
audio.onplay = audio.onpause = sync;
audio.onended = () => load(current + 1);
audio.onloadedmetadata = () => { $("bar").max = Math.floor(audio.duration); $("dur").textContent = clock(audio.duration); };
audio.ontimeupdate = () => {
  $("ct").textContent = clock(audio.currentTime);
  $("bar").value = audio.currentTime;
  $("bar").setAttribute("aria-valuetext", clock(audio.currentTime) + " of " + clock(audio.duration));
};
$("bar").oninput = e => { audio.currentTime = +e.target.value; };
$("volume").oninput = e => { audio.volume = +e.target.value; };
sync();

/* ---------- Random facts ---------- */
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
let factNow = -1;
function newFact() {
  let n = factNow;
  while (n === factNow) n = Math.floor(Math.random() * facts.length);
  factNow = n;
  const f = $("fact");
  f.textContent = facts[n];
  f.classList.remove("swap"); void f.offsetWidth; f.classList.add("swap");
}
$("another").onclick = newFact;
newFact();

/* ---------- Links and footer ---------- */
$("copy").onclick = async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText("Bi.wm"); b.textContent = "Copied"; }
  catch { b.textContent = "It's Bi.wm"; }
  setTimeout(() => { b.textContent = "Copy username"; }, 1800);
};
{
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const up = Math.max(0, Math.floor((now - Date.parse("2026-11-30T08:00:00Z")) / 864e5));
  let xmas = new Date(now.getFullYear(), 11, 25);
  if (xmas < today) xmas = new Date(now.getFullYear() + 1, 11, 25);
  const left = Math.round((xmas - today) / 864e5);
  const days = n => n + (n === 1 ? " day" : " days");
  $("uptime").textContent = `This site has been up for ${days(up)}. ` + (left ? `Christmas is in ${days(left)}.` : "Merry Christmas!");
}
