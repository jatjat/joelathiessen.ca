import { ConnectRouter, createClient } from "@connectrpc/connect";
import { createGrpcWebTransport } from "@connectrpc/connect-node";
import http2 from "http2";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SessionService } from "../src/gen/SessionService_pb";
import mediatePagesWithKaly2 from "../src/mediator";

vi.mock("../src/mediator", () => ({ default: vi.fn() }));
// The real one writes files
vi.mock("session-file-store", () => ({ default: session => session.MemoryStore }));

const PHOTO = "/img/JoelThiessenPhotoSmall.jpeg";
const siteKey = { "x-site-key": "secret" };
let baseUrl: string;
let cloudRun: http2.ClientHttp2Session;
let pageLeft: ReturnType<typeof vi.fn>;

// Cloud Run speaks HTTP/2 with the website when it's started like this
beforeEach(async () => {
  pageLeft = vi.fn();
  vi.mocked(mediatePagesWithKaly2).mockReturnValue((router: ConnectRouter) =>
    router.service(SessionService, {
      async *subscribeNew(_, { signal }) {
        signal.addEventListener("abort", pageLeft);
        yield { robotSessionId: 7n };
        await new Promise(resolve => signal.addEventListener("abort", resolve));
      }
    })
  );
  vi.resetModules();
  vi.stubEnv("PORT", "0");
  vi.stubEnv("SITE_KEY", "secret");
  vi.stubEnv("HTTP2", "true");
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await import("../src/server");
  await vi.waitFor(() => expect(log).toHaveBeenLastCalledWith(expect.stringMatching(/listening on port/)));
  baseUrl = `http://127.0.0.1:${log.mock.lastCall[0].match(/\d+$/)[0]}`;
  cloudRun = http2.connect(baseUrl);
});

afterEach(() => cloudRun.destroy());

async function get(path: string, headers = {}) {
  const request = cloudRun.request({ ":path": path, ...headers });
  let answer: http2.IncomingHttpHeaders & http2.IncomingHttpStatusHeader;
  request.on("response", received => (answer = received));
  let size = 0;
  for await (const part of request) size += part.length;
  return { ...answer, size };
}

test("it serves files, also only to requests with the site key", async () => {
  const photo = await get(PHOTO, siteKey);

  expect(photo).toMatchObject({ ":status": 200, "content-type": "image/jpeg" });
  expect(photo.size).toBe(Number(photo["content-length"]));
  expect(await get(PHOTO)).toMatchObject({ ":status": 404 });
});

test("it compresses answers", async () => {
  const missing = await get(`/${"missing".repeat(200)}`, { ...siteKey, "accept-encoding": "gzip" });

  expect(missing).toMatchObject({ ":status": 404, "content-encoding": "gzip" });
});

test("it notices that a page was closed", async () => {
  const pages = createClient(SessionService, createGrpcWebTransport({ baseUrl, httpVersion: "2" }));
  const page = new AbortController();

  await expect(async () => {
    for await (const { robotSessionId } of pages.subscribeNew({}, { headers: siteKey, signal: page.signal })) {
      expect(robotSessionId).toBe(7n);
      expect(pageLeft).not.toHaveBeenCalled();
      page.abort();
    }
  }).rejects.toThrow("aborted");
  await vi.waitFor(() => expect(pageLeft).toHaveBeenCalled());
});
