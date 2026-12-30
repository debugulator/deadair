// Remembers answers. Reading a sentence is slow, and every update asks about the same thousand headlines again.

/** Wrap a function of text so each different text is only worked out once. key turns its arguments into one string. max is how many answers fill a set, and two sets are kept. */
export function memo(run, key = text => text, max = 5000) {
  let known = new Map();
  let before = new Map();
  return (...args) => {
    const k = key(...args);
    if (known.has(k)) return known.get(k);
    const answer = before.has(k) ? before.get(k) : run(...args);
    // When full, start a new set and keep the old one a while longer. Whatever is still in use moves across, and the rest is forgotten.
    if (known.size >= max) [before, known] = [known, new Map()];
    known.set(k, answer);
    return answer;
  };
}
