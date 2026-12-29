import { EventEmitter } from "events";
import WebSocket from "ws";
import { afterEach, expect, test, vi } from "vitest";
import mediateClientSocketWithKaly2 from "../src/mediator";

vi.mock("ws", () => ({ default: vi.fn(class extends EventEmitter {}) }));

afterEach(() => {
  vi.unstubAllEnvs();
});

test.each([
  ["the address it's given", "wss://kaly2.test", "kaly2", "wss://kaly2.test"],
  ["kaly2's service", "", "kaly2", "ws://kaly2:9000/api/ws/robot"],
  ["this computer", "", undefined, "ws://localhost:9000/api/ws/robot"]
])("the website connects to %s", (_, address, service, expected) => {
  vi.stubEnv("WS_ADDR", address);
  mediateClientSocketWithKaly2(new EventEmitter() as any, service);

  expect(WebSocket).toHaveBeenLastCalledWith(expected);
});
