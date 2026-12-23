/**
 * Was die Speedtest-Kachel aus der Messdatei macht.
 *
 * Der wichtigste Test ist die Bewertung: Sie hat bewusst KEINEN festen
 * Sollwert, denn was „gut" ist, hängt am Vertrag. Verglichen wird gegen den
 * eigenen Mittelwert der letzten Messungen.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { rawConfig } from "../src-www/lib/store";
import { speedtest, poll, bewertung, byTimeOfDay, summary, urteil, usable } from "../src-www/features/speedtest";

function antwortMit(daten: unknown, ok = true) {
  return vi.fn().mockResolvedValue({ ok, status: ok ? 200 : 503, json: async () => daten });
}

const messung = {
  ok: true, stand: "2026-09-14T20:40:00", runter: 95.4, hoch: 85.2,
  ping: 10.5, jitter: 1.3, server: "Frankfurt, Germany (FS IT-Systeme GmbH)",
  mittel_runter: 92.0,
  verlauf: [{ wann: "2026-09-14T06:10:00", runter: 90.1, hoch: 84, ping: 11 },
            { wann: "2026-09-14T13:10:00", runter: 95.4, hoch: 85, ping: 10 }],
};

beforeEach(() => {
  rawConfig.value = { speedtestUrl: "http://192.168.1.20/speedtest.json" };
  speedtest.value = {
    ok: false, stand: null, runter: 0, hoch: 0, ping: 0, jitter: 0,
    server: "", mittelRunter: 0, verlauf: [], erreichbar: true,
  };
  vi.restoreAllMocks();
});

describe("Messwerte holen", () => {
  it("übernimmt die letzte Messung samt Verlauf", async () => {
    vi.stubGlobal("fetch", antwortMit(messung));
    await poll();
    expect(speedtest.value.runter).toBe(95.4);
    expect(speedtest.value.hoch).toBe(85.2);
    expect(speedtest.value.mittelRunter).toBe(92);
    expect(speedtest.value.verlauf).toHaveLength(2);
    expect(speedtest.value.stand?.getHours()).toBe(20);
  });

  it("merkt sich, wenn die Datei fehlt, statt Nullen zu zeigen", async () => {
    vi.stubGlobal("fetch", antwortMit({}, false));
    await poll();
    expect(speedtest.value.erreichbar).toBe(false);
  });

  it("übernimmt eine fehlgeschlagene Messung als solche", async () => {
    vi.stubGlobal("fetch", antwortMit({ ok: false, stand: "2026-09-14T20:40:00" }));
    await poll();
    expect(speedtest.value.ok).toBe(false);
  });
});

describe("Die Bewertung misst gegen den eigenen Mittelwert", () => {
  const basis = { ...speedtest.value, mittelRunter: 90 };

  it("nennt eine normale Messung gut", () => {
    expect(bewertung({ ...basis, runter: 88 })).toBe("gut");
  });

  it("nennt zwei Drittel schwach", () => {
    expect(bewertung({ ...basis, runter: 55 })).toBe("schwach");
  });

  it("nennt ein Drittel schlecht", () => {
    expect(bewertung({ ...basis, runter: 30 })).toBe("schlecht");
  });

  it("urteilt nicht, solange es keinen Mittelwert gibt", () => {
    expect(bewertung({ ...basis, mittelRunter: 0, runter: 5 })).toBe("gut");
  });

  it("ein schnellerer Anschluss als sonst ist kein Fehler", () => {
    expect(bewertung({ ...basis, runter: 250 })).toBe("gut");
  });
});

describe("the window behind the tile", () => {
  const at = (d: number, h: number, m: number) => `2026-12-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:48`;
  const days = [20, 21, 22, 23];
  const verlauf = days.flatMap((d) => [
    { wann: at(d, 7, 30), runter: 300 + d, hoch: 90, ping: 10 }, { wann: at(d, 13, 10), runter: d === 23 ? 128 : 350, hoch: 90, ping: d === 21 ? 113 : 10 },
    { wann: at(d, 20, 40), runter: 375, hoch: 60, ping: 10 },
  ]);

  it("puts the measurements in order and leaves out failed and unreadable ones", () => {
    const m = usable([verlauf[1], verlauf[0], { wann: at(23, 21, 0), runter: 0, hoch: 0, ping: 0 }, { wann: "yesterday", runter: 90, hoch: 9, ping: 9 }]);
    expect(m.map((x) => x.wann)).toEqual([verlauf[0].wann, verlauf[1].wann]);
    expect(m[0].at).toBe(new Date(2026, 11, 20, 7, 30, 48).getTime());
  });
  it("sums up the period; one hiccup of the ping does not count", () => {
    const s = summary(usable(verlauf))!;
    expect([s.slowest.runter, s.slowest.wann, s.fastest.runter, s.ping, s.up]).toEqual([128, at(23, 13, 10), 375, 10, 80]);
    expect(s.down).toBeCloseTo((301 * 4 + 20 * 4 + 6 - 4 + 350 * 3 + 128 + 375 * 4) / 12, 5);
    expect(summary([])).toBeNull();
  });
  it("compares the times of day the script measures at", () => {
    const t = byTimeOfDay(usable(verlauf));
    expect(t.map((x) => [x.time, Math.round(x.down), x.count])).toEqual([["07:30", 322, 4], ["13:10", 295, 4], ["20:40", 375, 4]]);
  });
  it("does not compare times with too few measurements", () => {
    expect(byTimeOfDay(usable(verlauf.slice(0, 6)))).toEqual([]);
    expect(byTimeOfDay(usable([...verlauf, { wann: at(23, 16, 0), runter: 10, hoch: 1, ping: 1 }])).map((x) => x.time)).toEqual(["07:30", "13:10", "20:40"]);
  });
  it("rates a single measurement like the tile does", () => {
    expect([urteil(376, 323), urteil(200, 323), urteil(128, 323)]).toEqual(["gut", "schwach", "schlecht"]);
  });
});
