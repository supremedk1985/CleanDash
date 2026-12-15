import { beforeEach, describe, expect, it } from "vitest";
import { dayLabel, duration, fromHome, isStale, kmText, moment, parseDetails, parseVehicles, placeShort, placeText, signalText, STALE_MS, timeline, what, where } from "../src-www/features/vehicles";
import { lang, price, upTo1 } from "../src-www/lib/i18n";

// local times on purpose: the tile speaks in the reader's clock
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const NOW = at(2026, 12, 8, 16, 30);

const FILE = {
  stand: NOW.toISOString(),
  fahrzeuge: [
    { name: "Car", art: "auto", wann: at(2026, 12, 4, 18, 15).toISOString(), faehrt: false, seit: at(2026, 12, 4, 18, 14).toISOString(), zuhause: true, akku: 100 },
    { name: "Camper", art: "wohnmobil", wann: NOW.toISOString(), faehrt: true, kmh: 61.6, zuhause: false, ort: "Hilltown", ortKm: 3, km: 7.4 },
    { name: "Bike", art: "rad", wann: at(2026, 12, 8, 14, 10).toISOString(), faehrt: false, verloren: true, zuhause: false, ort: "Carnac", ortKm: 0.4, land: "FR", km: 1180 },
    { name: "", art: "auto" }, null, { art: "auto" },
  ],
};

beforeEach(() => { lang.value = "de"; });

describe("parseVehicles", () => {
  const p = parseVehicles(FILE);
  it("reads the vehicles and leaves out entries without a name", () => {
    expect(p.vehicles.map((v) => v.name)).toEqual(["Car", "Camper", "Bike"]);
    expect(p.stand?.getTime()).toBe(NOW.getTime());
  });
  it("maps the kind and keeps unknown things null", () => {
    expect(p.vehicles.map((v) => v.kind)).toEqual(["car", "camper", "bike"]);
    expect(p.vehicles[0]).toMatchObject({ moving: false, lost: false, home: true, km: null, place: "", speed: null, battery: 100 });
    expect(p.vehicles[1]).toMatchObject({ moving: true, speed: 61.6, since: null, home: false, km: 7.4 });
    expect(p.vehicles[2]).toMatchObject({ moving: false, lost: true, country: "FR" });
    expect(parseVehicles({ fahrzeuge: [{ name: "X" }] }).vehicles[0]).toMatchObject({ kind: "car", home: null, at: null, since: null });
  });
  it("survives rubbish", () => {
    for (const d of [null, undefined, 5, "x", [], { fahrzeuge: "nein" }]) expect(parseVehicles(d)).toEqual({ stand: null, vehicles: [] });
  });
});

describe("where", () => {
  const [car, camper, bike] = parseVehicles(FILE).vehicles;
  it("says at home, near a place or in a place (with the country abroad)", () => {
    expect(where(car)).toBe("zu Hause");
    expect(where(camper)).toBe("bei Hilltown");
    expect(where(bike)).toBe("in Carnac (FR)");
    expect(where({ ...bike, place: "" })).toBe("Ort unbekannt");
  });
  it("speaks English when asked", () => {
    lang.value = "en";
    expect(where(car)).toBe("at home");
    expect(where(camper)).toBe("near Hilltown");
  });
});

describe("what", () => {
  const [car, camper, bike] = parseVehicles(FILE).vehicles;
  it("driving with the speed, parked with since when, lost with the last time", () => {
    expect(what(camper, NOW)).toBe("fährt · 62 km/h");
    expect(what(car, NOW)).toBe("steht seit Fr 18:14");
    expect(what(bike, NOW)).toBe("zuletzt unterwegs gesehen, 14:10");
    expect(what({ ...car, since: null }, NOW)).toBe("steht");
  });
});

describe("moment", () => {
  it("is as short as it stays unambiguous", () => {
    expect(moment(at(2026, 12, 8, 9, 5), NOW)).toBe("09:05");
    expect(moment(at(2026, 12, 7, 23, 59), NOW)).toBe("Mo 23:59");
    expect(moment(at(2026, 12, 2, 8, 0), NOW)).toBe("Mi 08:00");
    expect(moment(at(2026, 12, 1, 8, 0), NOW)).toBe("01.12.");
    expect(moment(at(2026, 10, 26, 18, 22), NOW)).toBe("26.10.");
    expect(moment(at(2025, 10, 26, 18, 22), NOW)).toBe("26.10.2025");
  });
});

describe("fromHome and isStale", () => {
  const [car, camper, bike] = parseVehicles(FILE).vehicles;
  it("gives the distance only when away", () => {
    expect(fromHome(car)).toBe("");
    expect(fromHome(camper)).toBe("7,4 km von zu Hause");
    expect(fromHome(bike)).toBe("1.180 km von zu Hause");
    expect(fromHome({ ...camper, home: null })).toBe("");
  });
  it("calls the file old after a quarter of an hour, and when there is none", () => {
    expect(isStale(NOW, NOW.getTime() + STALE_MS)).toBe(false);
    expect(isStale(NOW, NOW.getTime() + STALE_MS + 1)).toBe(true);
    expect(isStale(null, NOW.getTime())).toBe(true);
  });
});

describe("numbers in the reader's notation", () => {
  it("rounds to at most one decimal with a comma in German", () => {
    expect(upTo1(8.409999999999998)).toBe("8,4");
    expect(upTo1(3)).toBe("3");
    expect(upTo1(-0.04)).toBe("0");
    expect(upTo1(null)).toBe("–");
    lang.value = "en";
    expect(upTo1(8.409999999999998)).toBe("8.4");
  });
  it("writes prices with two decimals and differences with their sign", () => {
    expect(price(2.01)).toBe("2,01");
    expect(price(2)).toBe("2,00");
    expect(price(-0.04, true)).toBe("-0,04");
    expect(price(0.03, true)).toBe("+0,03");
    expect(price(0, true)).toBe("0,00");
    expect(price(undefined)).toBe("–");
  });
});

describe("trip window", () => {
  const DETAILS = {
    stand: NOW.toISOString(), tage: 30,
    summen: { woche: 20.4, monat: 93.3, tage: 878.4, fahrten: 38 },
    tracker: { wann: at(2026, 12, 7, 8, 11).toISOString(), online: false, akku: 100, spannung: 4.29, empfang: -85, satelliten: 7 },
    position: [51.5, 8.1],
    fahrten: [
      { ab: at(2026, 12, 6, 6, 28).toISOString(), an: at(2026, 12, 6, 6, 39).toISOString(), von: { zuhause: true },
        nach: { zuhause: false, ort: "Hilltown", ortKm: 0.4 }, km: 10.2, kmhMax: 105, kmhSchnitt: 55, route: [[51.5, 8.1], [51.6, 8.2], [51.7, 8.3]] },
      { ab: at(2026, 12, 6, 21, 57).toISOString(), an: at(2026, 12, 6, 22, 9).toISOString(), von: { zuhause: false, ort: "Hilltown", ortKm: 0.4 },
        nach: { zuhause: true }, km: 10.2, ohneAnfang: 7.9, route: [[51.7, 8.3], [99, 8.2], [51.5, 8.1]] },
      { an: "kaputt" }, null,
    ],
  };
  const car = parseVehicles({ fahrzeuge: [{ name: "Car", zuhause: true, details: "fahrzeuge/car.json" }] }, "http://192.168.1.10/haus/fahrzeuge.json").vehicles[0];

  it("finds the detail file next to the vehicles file", () => {
    expect(car.details).toBe("http://192.168.1.10/haus/fahrzeuge/car.json");
    expect(parseVehicles({ fahrzeuge: [{ name: "X" }] }).vehicles[0].details).toBe("");
  });
  it("reads trips newest first, drops broken ones and bad points", () => {
    const d = parseDetails(DETAILS);
    expect(d.trips.map((x) => x.from.getHours())).toEqual([21, 6]);
    expect(d.trips[0].route).toEqual([[51.7, 8.3], [51.5, 8.1]]);
    expect(d.trips[1]).toMatchObject({ km: 10.2, maxSpeed: 105, avgSpeed: 55, running: false });
    expect(d.trips[0].maxSpeed).toBeNull();
    expect(d.trips[0].gapKm).toBe(7.9);
    expect(d.trips[1].gapKm).toBeNull();
    expect(d.sums).toEqual({ week: 20.4, month: 93.3, days: 878.4, trips: 38 });
    expect(d.tracker).toMatchObject({ battery: 100, volts: 4.29, rssi: -85, satellites: 7, online: false });
    expect(d.position).toEqual([51.5, 8.1]);
  });
  it("survives rubbish", () => {
    for (const x of [null, 5, "x", [], { fahrten: "nein", summen: 3 }]) {
      const d = parseDetails(x);
      expect(d.trips).toEqual([]);
      expect(d.days).toBe(30);
      expect(d.position).toBeNull();
    }
  });
  it("puts stops between the trips and the current one on top", () => {
    const d = parseDetails(DETAILS);
    const list = timeline(d, car, NOW);
    expect(list.map((e) => e.kind)).toEqual(["stop", "trip", "stop", "trip"]);
    const [now, , between] = list;
    expect(now).toMatchObject({ kind: "stop", to: null, at: [51.5, 8.1] });
    expect(now.kind === "stop" && now.from?.getHours()).toBe(22);
    expect(between.kind === "stop" && placeText(between.place)).toBe("in Hilltown");
    expect(between.kind === "stop" && duration(between.to!.getTime() - between.from!.getTime())).toBe("15 Std. 18 min");
    expect(list[1].day).toBe("So, 06.12.");
  });
  it("shows no stop on top while driving", () => {
    const d = parseDetails({ fahrten: [{ ...DETAILS.fahrten[1], laeuft: true }] });
    expect(timeline(d, { ...car, moving: true }, NOW).map((e) => e.kind)).toEqual(["trip"]);
  });
  it("speaks in short words", () => {
    expect(duration(7 * 60_000)).toBe("7 min");
    expect(duration(65 * 60_000)).toBe("1 Std. 05 min");
    expect(duration(2 * 3_600_000)).toBe("2 Std.");
    expect(duration((24 + 14) * 3_600_000)).toBe("1 Tag 14 Std.");
    expect(duration(3 * 86_400_000)).toBe("3 Tage");
    expect(duration((49 * 24 + 17) * 3_600_000)).toBe("49 Tage");
    expect(kmText(878.4)).toBe("878 km");
    expect(kmText(10.2)).toBe("10,2 km");
    expect(kmText(2.25)).toBe("2,3 km");
    expect(signalText(-70)).toBe("gut");
    expect(signalText(-85)).toBe("mittel");
    expect(signalText(-101)).toBe("schwach");
    expect(dayLabel(NOW, NOW)).toBe("Heute");
    expect(dayLabel(at(2026, 12, 7, 23), NOW)).toBe("Gestern");
    expect(dayLabel(at(2026, 12, 5, 10), NOW)).toBe("Sa, 05.12.");
    expect(placeShort({ home: false, place: "Hilltown", placeKm: 4, country: "FR" })).toBe("bei Hilltown (FR)");
  });
});
