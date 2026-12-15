// Sørensen–Dice bigram similarity with a precomputed haystack index.
// Numerically identical to `diceCoefficient(haystack, needle)` from the
// "dice-coefficient" package, but the haystack bigrams are counted once per
// build instead of on every comparison (the call sites compare one needle
// against the whole bibliography/scholar list, thousands of times per build).

const pairs = (value) => {
  const s = String(value).toLowerCase();
  if (s.length === 1) return [s];
  const out = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
};

const countsOf = (list) => {
  const map = new Map();
  for (const p of list) map.set(p, (map.get(p) || 0) + 1);
  return map;
};

// index[i] corresponds to haystack[i]
export function makeDiceIndex(haystack) {
  return haystack.map((s) => {
    const ps = pairs(s);
    return { counts: countsOf(ps), len: ps.length };
  });
}

// Best match for `needle` in the index. Ties keep the first entry, like
// `if (test > best)` loops do. Returns { index, score } (score NaN if both empty).
export function bestDiceMatch(needle, index) {
  const needlePairs = pairs(needle);
  const needleCounts = countsOf(needlePairs);
  let best = 0;
  let bestIndex = -1;
  for (let i = 0; i < index.length; i++) {
    const h = index[i];
    let intersections = 0;
    for (const [p, c] of needleCounts) {
      const hc = h.counts.get(p);
      if (hc) intersections += Math.min(c, hc);
    }
    const score = (2 * intersections) / (needlePairs.length + h.len);
    if (score > best) {
      best = score;
      bestIndex = i;
    }
  }
  return { index: bestIndex, score: best };
}
