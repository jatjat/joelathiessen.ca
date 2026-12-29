import { Server } from "net";
import { beforeEach, describe, expect, test, vi } from "vitest";
import mediateClientSocketWithKaly2 from "../src/mediator";

vi.mock("../src/mediator", () => ({ default: vi.fn() }));
// The real one writes files
vi.mock("session-file-store", () => ({ default: session => session.MemoryStore }));

// Starts another website on a free port, and gives its address
async function start(siteKey: string) {
  vi.resetModules();
  vi.stubEnv("PORT", "0");
  vi.stubEnv("SITE_KEY", siteKey);
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await import("../src/server");
  const line = await vi.waitFor(() => {
    const found = log.mock.calls.flat().find(text => /listening on port/.test(text));
    expect(found).toBeDefined();
    return found;
  });
  return `127.0.0.1:${line.match(/\d+$/)[0]}`;
}

// Connects like the page's socket.io does
const socket = (address: string, headers = {}) =>
  new Promise<string>(resolve => {
    const ws = new WebSocket(`ws://${address}/socket.io/?EIO=3&transport=websocket`, { headers } as any);
    ws.onmessage = ({ data }) => data === "40" && resolve("connected");
    ws.onerror = () => resolve("refused");
  });

const PHOTO = "/img/JoelThiessenPhotoSmall.jpeg";

beforeEach(() => {
  vi.mocked(mediateClientSocketWithKaly2).mockClear();
});

describe("without a site key", () => {
  test("it serves files", async () => {
    const photo = await fetch(`http://${await start("")}${PHOTO}`);

    expect(photo.status).toBe(200);
    expect(photo.headers.get("content-type")).toBe("image/jpeg");
  });

  test("it compresses answers unless the browser says not to", async () => {
    // The "Cannot GET" page repeats the address, which makes it long enough to compress
    const page = `http://${await start("")}/${"missing".repeat(200)}`;
    const compressed = await fetch(page);
    const plain = await fetch(page, { headers: { "x-no-compression": "1" } });

    expect(compressed.headers.has("content-encoding")).toBe(true);
    expect(plain.headers.has("content-encoding")).toBe(false);
  });

  test("it uses port 3000 if it isn't given one", async () => {
    const listen = vi.spyOn(Server.prototype, "listen").mockReturnThis();
    vi.resetModules();
    vi.stubEnv("PORT", "");
    await import("../src/server");

    expect(listen).toHaveBeenCalledWith(3000, expect.any(Function));
    listen.mockRestore();
  });

  test("a page that connects gets kaly2", async () => {
    vi.stubEnv("KALY2_SERVICE_NAME", "kaly2");

    expect(await socket(await start(""))).toBe("connected");
    expect(mediateClientSocketWithKaly2).toHaveBeenCalledWith(expect.anything(), "kaly2");
  });
});

describe("with a site key", () => {
  const headers = { "x-site-key": "secret" };

  test("only requests that have it get through", async () => {
    const address = await start("secret");

    expect((await fetch(`http://${address}${PHOTO}`)).status).toBe(404);
    expect((await fetch(`http://${address}${PHOTO}`, { headers })).status).toBe(200);
    expect(await socket(address)).toBe("refused");
    expect(await socket(address, headers)).toBe("connected");
  });
});
