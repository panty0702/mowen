import type { Category, Term } from "./vocabulary";

export const shades: Record<Category, string[]> = {
  名词: ["#12665c", "#238272", "#359284", "#145b53", "#4c9584"],
  动词: ["#bf5941", "#d0744f", "#ac4930"],
  形容词: ["#4a72a0", "#607fb0", "#335f87"],
  短语: ["#886396", "#78538c", "#9876a2"],
  其他: ["#a47b37", "#bc8a3a", "#976d2d"],
};

export type Placed = {
  term: Term;
  x: number;
  y: number;
  width: number;
  height: number;
  vertical: boolean;
  size: number;
  weight: number;
  color: string;
};

export const cloudFont =
  '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "SimSun", serif';

// Pack measured labels along an elliptical spiral. A padded rectangle is also
// the hit target, so neither glyphs nor buttons can cover another entry.
export function packCloud(
  list: Term[],
  width: number,
  height: number,
  seed: number,
  metric: "score" | "count",
  measure: (word: string, weight: number) => number,
): Placed[] {
  if (!list.length || width < 80 || height < 80) return [];
  let state = seed * 7369 + 108;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const min = list[list.length - 1][metric];
  const span = list[0][metric] - min;
  const plan = list.map((term, i) => {
    const ratio = span ? Math.max(0, (term[metric] - min) / span) : 1;
    const scale = 0.24 + 0.61 * Math.sqrt(ratio) + 0.15 * Math.exp(-i / 15);
    const weight = scale > 0.65 ? 830 : scale > 0.38 ? 700 : 580;
    const length = Math.max(1, measure(term.word, weight));
    const vertical =
      i >= 3 &&
      length <= 4 &&
      /^[\p{Script=Han}]+$/u.test(term.word) &&
      random() < 0.16;
    return { term, scale, weight, length, vertical };
  });
  const area = plan.reduce(
    (sum, item) => sum + (item.length + 0.25) * (item.scale + 0.07) ** 2,
    0,
  );
  const base = Math.min(
    height * 0.25,
    width * 0.15,
    Math.sqrt((width * height * 0.61) / area),
  );
  const placed: Placed[] = [];
  const gutter = width < 480 ? 3 : 5;
  for (const item of plan) {
    const { term, weight, length, vertical } = item;
    const palette = shades[term.category];
    const color =
      palette[placed.length ? Math.floor(random() * palette.length) : 0];
    const phase = random() * Math.PI * 2;
    const preferred = Math.min(
      (width - 12) / (vertical ? 1 : length),
      (height - 12) / (vertical ? length : 1),
      Math.max(width < 500 ? 13 : 15, base * item.scale),
    );
    let found = false;
    for (
      let size = Math.floor(preferred);
      size >= Math.min(Math.floor(preferred), 12) && !found;
      size -= 2
    ) {
      const w = Math.ceil((vertical ? 1 : length) * size) + gutter;
      const h = Math.ceil((vertical ? length : 1) * size) + gutter;
      const a = Math.max(1, width / height);
      for (let step = 0; step < 2250; step++) {
        const r = 5.25 * Math.sqrt(step);
        const angle = phase + 2.39996323 * step;
        const dx = Math.round(Math.cos(angle) * r * a);
        const dy = Math.round(Math.sin(angle) * r);
        const x = Math.round((width - w) / 2 + dx);
        const y = Math.round((height - h) / 2 + dy);
        if (r > Math.max(height, width / a) * 0.59) break;
        if (x < 1 || y < 1 || x + w > width - 1 || y + h > height - 1) continue;
        if (
          placed.some(
            (p) =>
              x < p.x + p.width &&
              x + w > p.x &&
              y < p.y + p.height &&
              y + h > p.y,
          )
        )
          continue;
        placed.push({
          term,
          x,
          y,
          width: w,
          height: h,
          vertical,
          size,
          weight,
          color,
        });
        found = true;
        break;
      }
    }
  }
  return placed;
}
