import { EventEmitter, once } from "events";
import { createServer } from "http";
import { AddressInfo } from "net";
import WebSocket, { WebSocketServer } from "ws";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import mediateClientSocketWithKaly2 from "../src/mediator";

const PING_INTERVAL_MS = 15000;

// The page's end of the connection. What the website sends it goes to toPage
class Page extends EventEmitter {
  toPage = vi.fn();
  disconnect = vi.fn();
  says = (msg: {}) => super.emit("message", msg);
  leaves = () => super.emit("disconnect");
  emit(event: string, msg: any) {
    this.toPage(event, msg);
    return true;
  }
}

let kaly2: WebSocketServer;
let page: Page;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  vi.spyOn(console, "log").mockImplementation(() => {});
  const server = createServer().listen(0);
  await once(server, "listening");
  kaly2 = new WebSocketServer({ server });
  vi.stubEnv("WS_ADDR", `ws://127.0.0.1:${(server.address() as AddressInfo).port}`);
  page = new Page();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  kaly2.close();
});

// Connects a page, and gives kaly2's end of the connection
async function connect(): Promise<WebSocket> {
  const connected = once(kaly2, "connection");
  mediateClientSocketWithKaly2(page as any, undefined);
  const [socket] = await connected;
  await vi.waitFor(() => expect(page.listenerCount("message")).toBe(1));
  return socket;
}

const settings = { msgType: "slamSettings", msg: { numParticles: 20, sensorDistVar: 0.5, sensorAngVar: 0.01 } };

test("kaly2's numbers reach the page with two decimals", async () => {
  (await connect()).send('{"msgType":"slamInfo","msg":{"x":1.23456,"name":"robot"}}');

  await vi.waitFor(() =>
    expect(page.toPage).toHaveBeenCalledWith("message", '{"msgType":"slamInfo","msg":{"x":1.23,"name":"robot"}}')
  );
});

test("only valid messages reach kaly2", async () => {
  const received = vi.fn();
  (await connect()).on("message", received);
  page.says({ msgType: "deleteEverything" });
  page.says(settings);

  await vi.waitFor(() => expect(received).toHaveBeenCalled());
  expect(received.mock.calls.map(([data]) => data.toString())).toEqual([JSON.stringify(settings)]);
});

test("nothing is sent once kaly2 is gone", async () => {
  const send = vi.spyOn(WebSocket.prototype, "send");
  (await connect()).terminate();
  await vi.waitFor(() => {
    page.says(settings);
    expect(console.log).toHaveBeenCalledWith("Not sending to kaly2; connection is not open");
  });

  send.mockClear();
  page.says(settings);
  expect(send).not.toHaveBeenCalled();
});

test("a message that can't be sent is logged", async () => {
  await connect();
  const error = new Error("no");
  vi.spyOn(WebSocket.prototype, "send").mockImplementation((data, callback) => (callback as any)(error));
  page.says(settings);

  expect(console.log).toHaveBeenCalledWith("Error sending to kaly2: ", error);
});

test("kaly2's connection closes when the page leaves", async () => {
  const socket = await connect();
  const closed = once(socket, "close");
  page.leaves();

  await closed;
});

test("the page is told when kaly2 can't be reached", async () => {
  vi.stubEnv("WS_ADDR", "ws://127.0.0.1:9");
  mediateClientSocketWithKaly2(page as any, undefined);

  await vi.waitFor(() =>
    expect(page.toPage).toHaveBeenCalledWith("message", expect.objectContaining({ msgType: "connectionToKaly2Error" }))
  );
});

test("the page stays while kaly2 answers pings", async () => {
  const socket = await connect();
  for (let i = 0; i < 3; i++) {
    const pinged = once(socket, "ping");
    vi.advanceTimersByTime(PING_INTERVAL_MS);
    await pinged;
    // The answer has to arrive before the next ping
    await new Promise(resolve => setTimeout(resolve, 50));
  }

  expect(page.disconnect).not.toHaveBeenCalled();
});

test("the page is disconnected when kaly2 stops answering pings", async () => {
  const socket = await connect();
  socket.pong = () => {};
  vi.advanceTimersByTime(2 * PING_INTERVAL_MS);

  expect(page.disconnect).toHaveBeenCalledTimes(1);
});

test("the page is disconnected when kaly2 closes", async () => {
  (await connect()).terminate();

  await vi.waitFor(() => {
    vi.advanceTimersByTime(PING_INTERVAL_MS);
    expect(page.disconnect).toHaveBeenCalledTimes(1);
  });
});
