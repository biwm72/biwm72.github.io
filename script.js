const $ = id => document.getElementById(id);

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
