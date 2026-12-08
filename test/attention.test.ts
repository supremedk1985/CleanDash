import { describe, expect, it } from "vitest";
import { attentionWords, showAttention } from "../src-www/lib/attention";

describe("attentionWords", () => {
  it("is empty while the page has nothing to say", () => {
    expect(attentionWords(0, false)).toBe("");
  });
  it("names timers and notices", () => {
    expect(attentionWords(0, true)).toBe("timers");
    expect(attentionWords(2, false)).toBe("notices");
    expect(attentionWords(1, true)).toBe("timers notices");
  });
});

describe("showAttention", () => {
  it("sets the attribute and takes it away again", () => {
    const seen: Record<string, string> = {};
    const root = { setAttribute: (n: string, v: string) => { seen[n] = v; }, removeAttribute: (n: string) => { delete seen[n]; } };
    showAttention(root, "timers");
    expect(seen).toEqual({ "data-attention": "timers" });
    showAttention(root, "");
    expect(seen).toEqual({});
  });
});
