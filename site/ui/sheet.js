// Phones: the lists sit in a sheet that slides over the map.
import { phone } from "./map.js";

const $ = s => document.querySelector(s);
/** Set how far it is open: "peek", "half" or "full". */
export const sheet = s => {
  document.body.dataset.sheet = s;
  document.body.style.removeProperty("--sheet");
};
/** Let people drag it by its handle. */
export function draggable() {
  let from = null;
  for (const h of ["#workhead", "#insp"])
    $(h).addEventListener("pointerdown", e => {
      if (!phone() || !e.target.closest(".workhead,.ihead") || e.target.closest("button")) return;
      from = { y: e.clientY, h: $(!$("#insp").hidden ? "#insp" : "#work").offsetHeight, id: e.pointerId, moved: 0 };
    });
  addEventListener("pointermove", e => {
    if (!from || e.pointerId !== from.id) return;
    from.moved = e.clientY - from.y;
    if (Math.abs(from.moved) > 4) {
      document.body.classList.add("dragging");
      document.body.style.setProperty(
        "--sheet",
        Math.max(60, Math.min(innerHeight - $("#nav").offsetHeight - 62, from.h - from.moved)) + "px",
      );
    }
  });
  const end = () => {
    if (!from) return;
    const h = from.h - from.moved;
    const m = Math.abs(from.moved);
    from = null;
    document.body.classList.remove("dragging");
    if (m > 4) sheet(h < innerHeight * 0.24 ? "peek" : h < innerHeight * 0.64 ? "half" : "full");
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
}
