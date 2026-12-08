import { beforeEach, describe, expect, it } from "vitest";
import { fromHome, isStale, moment, parseVehicles, STALE_MS, what, where } from "../src-www/features/vehicles";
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
