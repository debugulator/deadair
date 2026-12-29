// Remembers answers. Reading a sentence is slow, and every update asks about the same thousand headlines again.

/** Wrap a function of text so each different text is only worked out once. key turns its arguments into one string. */
export function memo(run, key = text => text, max = 6000) {
  const known = new Map();
  return (...args) => {
    const k = key(...args);
    if (known.has(k)) return known.get(k);
    const answer = run(...args);
    if (known.size >= max) known.delete(known.keys().next().value);
    known.set(k, answer);
    return answer;
  };
}
