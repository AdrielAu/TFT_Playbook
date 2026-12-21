// DOM side of "bring a route together": where cards rest, the slide to a new order, and the scroll.
// The order itself is a pure function in src/core/route.ts, the scroll maths in scrollPlan.ts.
import { frameScroll } from "./scrollPlan";

export type Spot = { x: number; y: number; w: number; h: number };

const SLIDE = "slide";

// Where a card sits in the chart once any slide has finished. A slide is a transform, and
// getBoundingClientRect includes transforms, so the slide's own offset is taken back out.
// The box is the card itself, not its list item: a dashed card has a Pick row under it, and links meet the card.
export function restingBox(li: HTMLElement, chart: HTMLElement): Spot {
  const r = (li.querySelector(".card") ?? li).getBoundingClientRect();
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

// Scrolls the page the least that keeps the traced card and the first linked card of every column in view together.
export function frameRoute(chart: HTMLElement, cardId: string) {
  const li = chart.querySelector<HTMLElement>(`[data-card="${CSS.escape(cardId)}"]`);
  if (!li) return;
  const box = (el: HTMLElement) => {
    const { y, h } = restingBox(el, chart);
    return { y, h };
  };
  const firsts = [...chart.querySelectorAll<HTMLElement>("section.col > ul > li:first-child")].filter((f) => f.dataset.trace === "on" || f.dataset.trace === "focus");
  const want = frameScroll({
    scroll: scrollY,
    innerHeight,
    chartTop: chart.getBoundingClientRect().top + scrollY,
    card: box(li),
    firsts: firsts.map(box),
  });
  scrollTo({ top: want, behavior: "instant" });
}
