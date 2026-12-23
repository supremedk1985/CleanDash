import { describe, expect, it } from "vitest";
import { latest } from "../src-www/lib/latest";

describe("latest", () => {
  it("voids every earlier ticket as soon as a new one is drawn", () => {
    const ticket = latest();
    const first = ticket();
    expect(first()).toBe(true);
    const second = ticket();
    expect([first(), second()]).toEqual([false, true]);
  });
  it("lets the slow answer to the earlier question go unheard", async () => {
    const ticket = latest();
    let shown = "";
    const load = async (what: string, ms: number) => {
      const valid = ticket();
      await new Promise((r) => setTimeout(r, ms));
      if (valid()) shown = what;
    };
    await Promise.all([load("week", 30), load("day", 5)]);
    expect(shown).toBe("day");
  });
  it("counts separately for every window", () => {
    const a = latest(), b = latest();
    const x = a();
    b();
    expect(x()).toBe(true);
  });
});
