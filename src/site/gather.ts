// DOM side of "bring a route together": where cards rest, the slide to a new order, and the scroll.
// The order itself is a pure function in src/core/route.ts.

export type Spot = { x: number; y: number; w: number; h: number };

const SLIDE = "slide";

// Where a card sits in the chart once any slide has finished. A slide is a transform, and
// getBoundingClientRect includes transforms, so the slide's own offset is taken back out.
export function restingBox(li: HTMLElement, chart: HTMLElement): Spot {
  const r = li.getBoundingClientRect();
  const o = chart.getBoundingClientRect();
  const t = new DOMMatrixReadOnly(getComputedStyle(li).transform);
  return { x: r.left - t.m41 - o.left, y: r.top - t.m42 - o.top, w: r.width, h: r.height };
}

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Slides every card that moved from where it was (`before`, resting spots) to where it rests now.
// A card caught mid-slide starts from where it is on screen, so an interrupted slide does not jump.
export function slideCards(chart: HTMLElement, before: Map<string, Spot>) {
  const css = getComputedStyle(document.documentElement);
  const duration = parseFloat(css.getPropertyValue("--dur-move")) || 240;
  const easing = css.getPropertyValue("--ease-out").trim() || "ease-out";
  const skip = reduced();
  chart.querySelectorAll<HTMLElement>("li[data-card]").forEach((li) => {
    const old = before.get(li.dataset.card!);
    const now = restingBox(li, chart);
    const running = li.getAnimations().filter((a) => a.id === SLIDE);
    if (!old || skip) return running.forEach((a) => a.cancel());
    if (Math.abs(old.x - now.x) < 0.5 && Math.abs(old.y - now.y) < 0.5) return; // not moving: leave any running slide alone
    const t = new DOMMatrixReadOnly(getComputedStyle(li).transform);
    running.forEach((a) => a.cancel());
    const dx = old.x + t.m41 - now.x;
    const dy = old.y + t.m42 - now.y;
    const a = li.animate(
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
      { duration, easing },
    );
    a.id = SLIDE;
  });
}

const MARGIN = 8;

// Scrolls the page the least that keeps the traced card and the first linked card of every column
// (they now sit at the top of the chart) in view together; if both cannot fit, the traced card wins.
export function frameRoute(chart: HTMLElement, cardId: string) {
  const li = chart.querySelector<HTMLElement>(`[data-card="${CSS.escape(cardId)}"]`);
  if (!li) return;
  const top = chart.getBoundingClientRect().top + scrollY;
  const bottomOf = (el: HTMLElement) => {
    const box = restingBox(el, chart);
    return top + box.y + box.h + MARGIN - innerHeight; // the scroll at which this card's bottom just fits
  };
  const firsts = [...chart.querySelectorAll<HTMLElement>("section.col > ul > li:first-child")].filter((f) => f.dataset.trace === "on" || f.dataset.trace === "focus");
  const high = top - MARGIN; // scrolling above this hides the column headings
  const lowCard = bottomOf(li);
  const lowAll = Math.max(lowCard, ...firsts.map(bottomOf));
  const low = lowAll <= high ? lowAll : lowCard;
  const want = low > high ? low : Math.min(Math.max(scrollY, low), high);
  scrollTo({ top: Math.max(0, want), behavior: "instant" });
}
