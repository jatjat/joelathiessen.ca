import { Server } from "net";
import { brotliCompressSync } from "zlib";
import { ConnectRouter, createClient } from "@connectrpc/connect";
import { createConnectTransport, createGrpcWebTransport } from "@connectrpc/connect-node";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { SessionService } from "../src/gen/SessionService_pb";
import mediatePagesWithKaly2 from "../src/mediator";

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
  return `http://127.0.0.1:${line.match(/\d+$/)[0]}`;
}

// Calls the website like the page does, and gives the headers of the answer
async function subscribe(baseUrl: string, headers = {}, createTransport: typeof createConnectTransport = createGrpcWebTransport) {
  let answered: Headers;
  const pages = createClient(SessionService, createTransport({ baseUrl, httpVersion: "1.1" }));
  for await (const { robotSessionId } of pages.subscribeNew({}, { headers, onHeader: h => (answered = h) })) {
    expect(robotSessionId).toBe(7n);
  }
  return answered;
}

const PHOTO = "/img/JoelThiessenPhotoSmall.jpeg";

beforeEach(() => {
  vi.mocked(mediatePagesWithKaly2).mockReturnValue((router: ConnectRouter) =>
    router.service(SessionService, {
      async *subscribeNew() {
        yield { robotSessionId: 7n };
      }
    })
  );
});

describe("without a site key", () => {
  test("it serves files", async () => {
    const photo = await fetch((await start("")) + PHOTO);

    expect(photo.status).toBe(200);
    expect(photo.headers.get("content-type")).toBe("image/jpeg");
  });

  test("it compresses answers unless the browser says not to", async () => {
    // The "Cannot GET" page repeats the address, which makes it long enough to compress
    const page = `${await start("")}/${"missing".repeat(200)}`;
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

  test("a page that asks for a robot gets kaly2's", async () => {
    vi.stubEnv("KALY2_SERVICE_NAME", "kaly2");
    const answered = await subscribe(await start(""));

    expect(mediatePagesWithKaly2).toHaveBeenLastCalledWith("kaly2");
    // Steps have to reach the page right away, and compression waits for more
    expect(answered.has("content-encoding")).toBe(false);
    expect(answered.has("set-cookie")).toBe(false);
  });

  test("it only speaks gRPC-Web", async () => {
    const address = await start("");

    await expect(subscribe(address, {}, createConnectTransport)).rejects.toThrow("HTTP 415");
  });

  test("a small message that unpacks to a huge one is refused", async () => {
    const packed = brotliCompressSync(Buffer.alloc(50_000_000));
    // Every message starts with whether it's compressed, and its size
    const header = Buffer.from([1, 0, 0, 0, 0]);
    header.writeUInt32BE(packed.length, 1);
    const answer = await fetch(`${await start("")}/ca.joelathiessen.kaly2.proto.SessionService/ModifySlamSettings`, {
      method: "POST",
      headers: { "content-type": "application/grpc-web+proto", "grpc-encoding": "br" },
      body: Buffer.concat([header, packed])
    });

    expect(packed.length).toBeLessThan(1000);
    // 8 is gRPC's number for "resource exhausted"
    expect(await answer.text()).toContain("grpc-status: 8");
  });
});

describe("with a site key", () => {
  const headers = { "x-site-key": "secret" };

  test("only requests that have it get through", async () => {
    const address = await start("secret");

    expect((await fetch(address + PHOTO)).status).toBe(404);
    expect((await fetch(address + PHOTO, { headers })).status).toBe(200);
    await expect(subscribe(address)).rejects.toThrow("HTTP 404");
    await subscribe(address, headers);
  });
});
