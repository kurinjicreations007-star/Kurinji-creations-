import type { Piece } from "@/data/shop";

/** Other words shoppers use, including Tamil and Hindi names, and the word the shop uses for them. */
const synonyms: Record<string, string> = {
  jhumka: "earrings", jhumki: "earrings", jimikki: "earrings", kammal: "earrings", thodu: "earrings", bali: "earrings", tops: "earrings", studs: "earrings",
  kolusu: "anklets", payal: "anklets", golusu: "anklets",
  bangle: "bracelets", kada: "bracelets", valayal: "bracelets", kangan: "bracelets", chudi: "bracelets",
  mangalsutra: "necklaces", neckpiece: "necklaces", haram: "necklaces", malai: "necklaces", chain: "necklaces", pendant: "necklaces", locket: "necklaces",
  mothiram: "rings", modhiram: "rings", anguthi: "rings", band: "rings",
  juda: "hair", hairpin: "hair", clip: "hair", jada: "hair",
};
const ignore = new Set(["a", "an", "and", "for", "in", "of", "on", "the", "to", "with", "my"]);
/** Lower-case words without accents, and without a plural s, so “rings” and “ring” are the same. */
const words = (text: string) => text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));

/** Letters that must be added, removed, changed or swapped to turn one word into the other. */
export function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let before: number[] = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row; row = next;
  }
  return row[b.length];
}
type Match = (typed: string, word: string) => number;
const exact: Match = (typed, word) => (typed === word ? 1 : typed.length > 1 && word.startsWith(typed) ? 0.8 : 0);
function close(typed: string, word: string) {
  if (typed.length < 3) return 0;
  const allowed = typed.length >= 8 ? 2 : 1, d = Math.min(distance(typed, word), distance(typed, `${word}s`));
  if (d <= allowed) return d === 1 ? 0.55 : 0.4;
  // Still typing: “neclk” is close to the start of “necklace”.
  return typed.length >= 4 && word.length > typed.length && distance(typed, word.slice(0, typed.length)) <= 1 ? 0.3 : 0;
}

const index = new WeakMap<Piece, [string[], number][]>();
function fields(p: Piece) {
  let f = index.get(p);
  if (!f) index.set(p, f = [[words(p.name), 10], [words(p.type.name), 7], [words(p.tags.join(" ")), 6], [words([p.colour, p.material, ...p.occasions, ...p.variants.map((v) => v.colour ?? "")].join(" ")), 4], [words(`${p.summary} ${p.details.join(" ")}`), 1.5]]);
  return f;
}
const best = (p: Piece, typed: string, match: Match) => Math.max(0, ...fields(p).map(([list, weight]) => weight * Math.max(0, ...list.map((w) => match(typed, w)))));

/** Pieces for what was typed, best first. Exact words win; a wrong, missing or swapped letter still finds the piece. */
export function search(pieces: Piece[], text: string): Piece[] {
  const typed = words(text).filter((w) => !ignore.has(w)).slice(0, 8);
  if (!typed.length) return [];
  const scores = typed.map((t) => {
    // Another word for the same thing counts for less than the word itself, and less again if it was misspelt.
    const score = (match: Match) => {
      const other = Object.keys(synonyms).map((k) => ({ word: words(synonyms[k])[0], sure: match(t, words(k)[0]) })).filter((o) => o.sure >= (match === exact ? 1 : 0.5));
      return pieces.map((p) => Math.max(best(p, t, match), ...other.map((o) => best(p, o.word, exact) * 0.6 * o.sure)));
    };
    const sure = score(exact);
    return sure.some((n) => n > 0) ? sure : score(close);
  });
  const ranked = pieces.map((piece, i) => ({ piece, hits: scores.filter((s) => s[i] > 0).length, score: scores.reduce((n, s) => n + s[i], 0) })).filter((r) => r.hits);
  const all = ranked.filter((r) => r.hits === typed.length);
  return (all.length ? all : ranked).sort((a, b) => b.hits - a.hits || b.score - a.score).map((r) => r.piece);
}
