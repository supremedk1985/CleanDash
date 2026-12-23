/**
 * The windows with a choice of period: when someone switches quickly, two requests are on their way and the answer to the
 * earlier one may arrive last. It must neither replace what is shown for the later choice nor turn it into an error.
 *
 * The components' own setup() runs here, without a page: what it returns is what the template sees.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSSRApp, effectScope, ssrContextKey, type EffectScope } from "vue";

interface Asked { ids: string[]; from: number; to: number; step?: number; answer: (v: unknown) => void; fail: () => void }
let asked: Asked[] = [];
vi.mock("../src-www/compat/iobroker", async (original) => ({
  ...(await original<object>()),
  history: (ids: string[], from: number, to: number, step?: number) =>
    new Promise((answer, reject) => asked.push({ ids, from, to, step, answer, fail: () => reject(new Error("too slow")) })),
}));

const { rawConfig, config } = await import("../src-www/lib/store");
const { ID } = await import("../src-www/features/luftentfeuchter");
const settle = () => new Promise((r) => setTimeout(r, 0));

let scope: EffectScope;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function open(file: Promise<{ default: any }>) {
  const component = (await file).default;
  const app = createSSRApp({}).provide(ssrContextKey, {});           // vitest compiles components for the server
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return app.runWithContext(() => scope.run(() => component.setup({}, { expose: () => undefined, emit: () => undefined, attrs: {}, slots: {} }))) as any;
}

beforeEach(() => {
  asked = [];
  scope = effectScope();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);     // "useModel() called without active instance"
});
afterEach(() => { scope.stop(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("dehumidifier window", () => {
  const dialog = () => open(import("../src-www/components/kitchen/LuftentfeuchterDialog.vue"));
  /** asks for the week, then for the day; returns the requests of both */
  async function weekThenDay() {
    rawConfig.value = { dehumidifierDevice: "plug" };
    const d = await dialog();
    d.zeitraum.value = "woche"; const w = d.laden(); const week = asked.splice(0);
    d.zeitraum.value = "tag"; const t = d.laden(); const day = asked.splice(0);
    return { d, week, day, both: Promise.all([w, t]) };
  }
  const answer = (requests: Asked[], watts: number) => requests.forEach((r) => r.answer(Object.fromEntries(r.ids.map((id) => [id, id === ID.leistung ? [[watts, r.from]] : []]))));

  it("keeps the day when the answer for the week arrives later", async () => {
    const { d, week, day, both } = await weekThenDay();
    expect([week.some((r) => r.step), day.some((r) => r.step)]).toEqual([true, false]);
    answer(day, 111); await settle();
    answer(week, 777); await both;
    expect(d.v.value[ID.leistung]).toEqual([[111, day[1].from]]);
    expect(d.laedt.value).toBe(false);
  });
  it("does not report the failure of the earlier request", async () => {
    const { d, week, day, both } = await weekThenDay();
    answer(day, 111); await settle();
    week.forEach((r) => r.fail()); await both;
    expect([d.fehler.value, d.v.value[ID.leistung].length]).toEqual([false, 1]);
  });
  it("goes on loading when only the earlier request has ended", async () => {
    const { d, week, day, both } = await weekThenDay();
    week.forEach((r) => r.fail()); await settle();
    expect([d.laedt.value, d.fehler.value]).toEqual([true, false]);
    day.forEach((r) => r.fail()); await both;
    expect([d.laedt.value, d.fehler.value]).toEqual([false, true]);
  });
});

describe("energy window", () => {
  const period = (art: string) => ({ art, schluessel: "x" });
  /** the files that were asked for, answered or failed by name */
  function files() {
    const open = new Map<string, { answer: (body: unknown) => void; fail: () => void }>();
    vi.stubGlobal("fetch", (url: string) => new Promise((ok, no) => open.set(String(url).split("/").slice(-2)[0], {
      answer: (body) => ok({ ok: true, status: 200, json: async () => body }), fail: () => no(new Error("offline")),
    })));
    return open;
  }
  async function weekThenDay() {
    config.value = { energy: { historyUrl: "http://192.168.1.20/energy" } } as unknown as typeof config.value;
    const f = files();
    const d = await open(import("../src-www/components/EnergyHistoryDialog.vue"));
    d.art.value = "woche"; d.aufAktuell(); const w = d.laden();
    d.art.value = "tag"; d.aufAktuell(); const t = d.laden();
    return { d, f, both: Promise.all([w, t]) };
  }

  it("keeps the day when the request for the week fails later", async () => {
    const { d, f, both } = await weekThenDay();
    f.get("tag")!.answer(period("tag")); await settle();
    f.get("woche")!.fail(); await both;
    expect([d.zeitraum.value?.art, d.fehler.value, d.laedt.value]).toEqual(["tag", false, false]);
  });
  it("keeps the day when the week arrives later, but remembers the week", async () => {
    const { d, f, both } = await weekThenDay();
    f.get("tag")!.answer(period("tag")); await settle();
    f.get("woche")!.answer(period("woche")); await both;
    expect(d.zeitraum.value?.art).toBe("tag");
    f.clear();
    d.art.value = "woche"; d.aufAktuell(); await d.laden();
    expect([d.zeitraum.value?.art, f.size]).toEqual(["woche", 0]);
  });
  it("says so when the request that counts fails, and forgets it with the next choice", async () => {
    const { d, f, both } = await weekThenDay();
    f.get("woche")!.answer(period("woche"));
    f.get("tag")!.fail(); await both;
    expect([d.zeitraum.value, d.fehler.value]).toEqual([null, true]);
    d.art.value = "woche"; d.aufAktuell(); await d.laden();
    expect([d.zeitraum.value?.art, d.fehler.value]).toEqual(["woche", false]);
  });
});

describe("fireplace window", () => {
  it("does not report the failure of an earlier request", async () => {
    rawConfig.value = { stovePrefix: "stove" };
    const d = await open(import("../src-www/components/kitchen/KaminDialog.vue"));
    d.bereich.value = "monat"; const m = d.laden(); const month = asked.splice(0);
    d.bereich.value = "tag"; const t = d.laden(); const day = asked.splice(0);
    day.forEach((r) => r.answer(Object.fromEntries(r.ids.map((id) => [id, id.endsWith(".temperatur") ? [[42, r.to]] : []])))); await settle();
    month.forEach((r) => r.fail()); await Promise.all([m, t]);
    expect([d.fehler.value, d.laedt.value, d.temps.value.length]).toEqual([false, false, 1]);
  });
});
