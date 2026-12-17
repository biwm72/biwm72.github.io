// The enter screen. Two cat eyes open little by little as the fonts and pictures load.
// When you click, the white of an eye fills the screen and the music starts.
{
  const root = document.documentElement, gate = document.getElementById("gate"), button = document.getElementById("enter"), say = document.getElementById("gate-say");
  if (!root.classList.contains("gate")) gate.remove();
  else {
    const STEPS = 8, slits = [...gate.querySelectorAll(".slit")], rest = [...document.body.children].filter(e => e !== gate && e.tagName !== "SCRIPT");
    rest.forEach(e => { e.inert = true; });
    const wait = ms => new Promise(r => setTimeout(r, ms));

    const fonts = [document.fonts.load("800 20px Unbounded"), document.fonts.load("20px Rubik")];
    Promise.race([Promise.allSettled(fonts), wait(2500)]).then(() => root.classList.add("lettered"));
    const pictures = [...document.images].filter(i => !gate.contains(i)).map(i => i.decode());
    const jobs = [...fonts, ...pictures, new Promise(r => document.readyState === "complete" ? r() : addEventListener("load", r, { once: true }))];

    let done = 0, lit = 0;
    jobs.forEach(j => Promise.resolve(j).catch(() => {}).then(() => { done++; }));
    const late = performance.now() + 8000;             // never keep anyone waiting longer than this
    (async () => {
      while (lit < STEPS) {
        const share = performance.now() > late ? 1 : done / jobs.length;
        if (lit < Math.floor(share * STEPS)) gate.style.setProperty("--open", (++lit / STEPS).toFixed(3));
        await wait(90);
      }
      await wait(300);
      say.textContent = matchMedia("(pointer: coarse)").matches ? "Tap to enter" : "Click to enter";
      button.disabled = false;
      button.focus({ preventScroll: true });
    })();

    // the eyes follow the pointer
    gate.addEventListener("pointermove", e => slits.forEach(s => { const b = s.parentNode.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.width / 2, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 160) * b.width; s.style.setProperty("--lx", x / d * k * .25 + "px"); s.style.setProperty("--ly", y / d * k * .1 + "px"); }));

    button.addEventListener("click", () => {
      try { sessionStorage.setItem("biwm_in", "1"); } catch {}
      rest.forEach(e => { e.inert = false; });
      dispatchEvent(new Event("biwm-enter"));            // the music starts here
      root.classList.remove("gate");
      if (root.dataset.motion === "off") return gate.remove();
      root.classList.add("gate-open");
      setTimeout(() => { gate.remove(); root.classList.remove("gate-open"); }, 820);
    }, { once: true });
  }
}
