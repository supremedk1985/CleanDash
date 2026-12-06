import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A stand-in for @iobroker/socket-client that behaves like the real pair of client and web adapter (checked against
 * socket-client 5.5 and socket-classes 2.13): after a reconnect the client only subscribes again, and the server sends
 * nothing until a value changes.
 */
const server = new Map<string, unknown>();
let fake: FakeConnection;

class FakeConnection {
  private handlers: ((c: boolean) => void)[] = [];
  private subscribed = new Map<string, (id: string, s: { val: unknown } | null) => void>();
  online = true;
  getStatesCalls = 0;
  constructor() { fake = this; }
  waitForFirstConnection() { return Promise.resolve(); }
  async getStates(ids: string[]) {
    await null;                  // the answer comes later, over the network
    if (!this.online) throw new Error("not connected");
    this.getStatesCalls++;
    return Object.fromEntries(ids.map((id) => [id, server.has(id) ? { val: server.get(id) } : null]));
  }
  async subscribeState(ids: string[], cb: (id: string, s: { val: unknown } | null) => void) {
    for (const id of ids) this.subscribed.set(id, cb);
  }
  registerConnectionHandler(h: (c: boolean) => void) { this.handlers.push(h); }
  /** a value changes in ioBroker; only an open connection hears about it */
  change(id: string, val: unknown) {
    server.set(id, val);
    if (this.online) this.subscribed.get(id)?.(id, { val });
  }
  drop() { this.online = false; this.handlers.forEach((h) => h(false)); }
  back() { this.online = true; this.handlers.forEach((h) => h(true)); }
}

vi.mock("@iobroker/socket-client", () => ({ Connection: FakeConnection }));

const { IoBrokerSource } = await import("../src-www/lib/source");
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("IoBrokerSource after a lost connection (I6, 06.12.2026)", () => {
  let seen: Record<string, unknown>;

  beforeEach(async () => {
    vi.stubGlobal("location", { port: "8082", search: "" });
    server.clear();
    server.set("lamp", false);
    server.set("temp", 21);
    seen = {};
    await new IoBrokerSource(0).watch(["lamp", "temp"], (id, v) => { seen[id] = v; });
  });

  it("reads the current values once the connection is back", async () => {
    expect(seen).toEqual({ lamp: false, temp: 21 });
    fake.drop();
    fake.change("lamp", true);   // switched while the dashboard was away
    fake.change("temp", 27.3);
    expect(seen).toEqual({ lamp: false, temp: 21 });
    fake.back();
    await settle();
    expect(seen).toEqual({ lamp: true, temp: 27.3 });
  });

  it("still follows changes after the reconnect", async () => {
    fake.drop();
    fake.back();
    await settle();
    fake.change("temp", 22);
    expect(seen.temp).toBe(22);
  });

  it("does not read again when nothing was lost", async () => {
    const before = fake.getStatesCalls;
    fake.back();                 // a second "connected" without a drop in between
    await settle();
    expect(fake.getStatesCalls).toBe(before);
  });

  it("tries again with the next connection when the reading fails", async () => {
    fake.drop();
    fake.change("lamp", true);
    fake.back();
    fake.online = false;         // gone again before the answer came
    await settle();
    expect(seen.lamp).toBe(false);
    fake.online = true;
    fake.back();
    await settle();
    expect(seen.lamp).toBe(true);
  });
});
