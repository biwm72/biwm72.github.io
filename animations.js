// The "Stop animations" button. Also off when the device asks for less motion.
function setMotion(on) {
  document.documentElement.dataset.motion = on ? "on" : "off";
  document.documentElement.classList.toggle("anim", on);
  document.querySelectorAll(".still").forEach(b => { b.textContent = on ? "Stop animations" : "Start animations"; });
}
let savedMotion = null;
try { savedMotion = localStorage.getItem("biwm_motion"); } catch {}
setMotion(savedMotion ? savedMotion === "on" : !matchMedia("(prefers-reduced-motion: reduce)").matches);

document.addEventListener("click", e => {
  if (!e.target.closest(".still")) return;
  const on = document.documentElement.dataset.motion === "off";
  setMotion(on);
  try { localStorage.setItem("biwm_motion", on ? "on" : "off"); } catch {}
});
document.addEventListener("DOMContentLoaded", () => setMotion(document.documentElement.dataset.motion === "on"));
