import { afterEach, describe, expect, it, vi } from "vitest";
import { readCardView, saveCardView } from "../src/ui/viewStore";

const KEY = "tft-playbook-card-view";
const blocked = () => ({
  getItem: () => { throw new DOMException("blocked", "SecurityError"); },
  setItem: () => { throw new DOMException("blocked", "SecurityError"); },
});
const memory = (start: Record<string, string> = {}) => {
  const data = { ...start };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
};

afterEach(() => vi.unstubAllGlobals());

describe("the remembered card view", () => {
  it("is Compact when nothing is stored", () => {
    vi.stubGlobal("localStorage", memory());
    expect(readCardView()).toBe("compact");
  });

  it("reads back what was saved", () => {
    const store = memory();
    vi.stubGlobal("localStorage", store);
    saveCardView("full");
    expect(store.data[KEY]).toBe("full");
    expect(readCardView()).toBe("full");
  });

  it("treats anything else stored as Compact", () => {
    vi.stubGlobal("localStorage", memory({ [KEY]: "huge" }));
    expect(readCardView()).toBe("compact");
  });

  it("falls back to Compact when storage is blocked, and saving does not throw", () => {
    vi.stubGlobal("localStorage", blocked());
    expect(readCardView()).toBe("compact");
    expect(() => saveCardView("full")).not.toThrow();
  });

  it("falls back to Compact when there is no storage at all", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(readCardView()).toBe("compact");
    expect(() => saveCardView("full")).not.toThrow();
  });
});
