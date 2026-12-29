/** Redraw without losing the reader's place or what they're typing. */
export function keep(el, fn) {
  const a = document.activeElement;
  const inside = a && el.contains(a);
  const id = inside && (a.id ? "#" + a.id : a.dataset.note ? `[data-note="${CSS.escape(a.dataset.note)}"]` : null);
  const sel = inside && "selectionStart" in a ? [a.selectionStart, a.selectionEnd] : null;
  const top = el.scrollTop;
  if (!fn()) return;
  el.scrollTop = top;
  const b = id && el.querySelector(id);
  if (b) {
    b.focus({ preventScroll: true });
    if (sel && sel[0] != null)
      try {
        b.setSelectionRange(...sel);
      } catch {
        /* not a text box */
      }
  }
}
