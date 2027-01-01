import { once } from "events";
import { createServer, Http2Server, ServerHttp2Session } from "http2";
import net, { AddressInfo } from "net";
import { PassThrough } from "stream";
import { Code, createClient, createRouterTransport } from "@connectrpc/connect";
import * as connectNode from "@connectrpc/connect-node";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SessionService } from "../src/gen/SessionService_pb";
import mediatePagesWithKaly2 from "../src/mediator";

vi.mock("@connectrpc/connect-node", { spy: true });

const PAGE_KEEP_ALIVE_MS = 30000;
const KALY_ADDRESS_ATTEMPT_TIMEOUT_MS = 2000;
const iteration = { bestPose: { x: 1.5, y: 2.5 } };

// kaly2's end of one page's stream
class Robot {
  requests: {}[] = [];
  left = false;
  responses = new PassThrough({ objectMode: true });
  // Every kaly2 server counts its robots from 1
  takesAStep = () => this.responses.write({ robotSessionId: 1n, iteration });
}

let kaly2: Http2Server;
let connections: ServerHttp2Session[];
let robots: Robot[];

beforeEach(async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  robots = [];
  connections = [];
  kaly2 = createServer(
    connectNode.connectNodeAdapter({
      routes: ({ service }) =>
        service(SessionService, {
          async *control(requests, { signal }) {
            const robot = new Robot();
            robots.push(robot);
            signal.addEventListener("abort", () => robot.responses.end());
            (async () => {
              for await (const { request } of requests) {
                const { $typeName, ...value } = request.value;
                robot.requests.push({ [request.case]: value });
              }
            })().catch(() => {});
            try {
              yield* robot.responses;
            } finally {
              robot.left = true;
            }
          }
        })
    })
  ).listen(0);
  kaly2.on("session", session => connections.push(session));
  await once(kaly2, "listening");
  vi.stubEnv("KALY2_ADDR", `http://127.0.0.1:${(kaly2.address() as AddressInfo).port}`);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  connections.forEach(connection => connection.destroy());
  kaly2.close();
});

const website = () => createClient(SessionService, createRouterTransport(mediatePagesWithKaly2()));

// Opens a page, and gives its end of the stream after its robot's first step
async function open(pages = website(), headers = {}) {
  const leaving = new AbortController();
  const stream = pages.subscribeNew({}, { signal: leaving.signal, headers })[Symbol.asyncIterator]();
  const opened = robots.length;
  const first = stream.next();
  await vi.waitFor(() => expect(robots.length).toBeGreaterThan(opened));
  const robot = robots.at(-1);
  robot.takesAStep();
  const { robotSessionId } = (await first).value;
  return { pages, robot, robotSessionId, next: () => stream.next(), leave: () => leaving.abort() };
}

test("a page gets a new robot, and every step it takes", async () => {
  const { robot, next } = await open();
  expect(robot.requests).toEqual([{ subscribeNew: { robotId: 0n, mapId: 0n } }]);

  robot.takesAStep();
  expect((await next()).value.iteration.bestPose).toMatchObject(iteration.bestPose);
});

test("only valid settings reach kaly2", async () => {
  const { pages, robot, robotSessionId } = await open();
  await pages.modifySlamSettings({ robotSessionId, numParticles: 1000, sensorDistVar: -1, sensorAngVar: 0.5 });
  await pages.modifySessionSettings({ robotSessionId, shouldRun: true });

  await vi.waitFor(() =>
    expect(robot.requests.slice(1)).toEqual([
      { modifySlamSettings: { robotSessionId: 0n, numParticles: 100, sensorDistVar: 0, sensorAngVar: 0.5 } },
      { modifySessionSettings: { robotSessionId: 0n, shouldRun: true } }
    ])
  );
});

test("a page changes its own robot, although kaly2 gives both the same number", async () => {
  const pages = website();
  const first = await open(pages);
  const second = await open(pages);
  await pages.modifySessionSettings({ robotSessionId: second.robotSessionId, shouldRun: false });

  await vi.waitFor(() => expect(second.robot.requests).toHaveLength(2));
  expect(first.robot.requests).toHaveLength(1);
});

test("a visitor can run ten robots at once, and another one when a page is closed", async () => {
  const pages = website();
  const visitor = { "cf-connecting-ip": "203.0.113.1" };
  const opened = [];
  for (let i = 0; i < 10; i++) opened.push(await open(pages, visitor));

  const eleventh = () => pages.subscribeNew({}, { headers: visitor })[Symbol.asyncIterator]().next();
  await expect(eleventh()).rejects.toMatchObject({ code: Code.ResourceExhausted });
  await open(pages, { "cf-connecting-ip": "203.0.113.2" });

  opened[0].leave();
  await vi.waitFor(() => expect(opened[0].robot.left).toBe(true));
  await open(pages, visitor);
});

test("a robot that isn't here can't be changed", async () => {
  await expect(website().modifySessionSettings({ robotSessionId: 1n })).rejects.toMatchObject({ code: Code.NotFound });
});

test.each(["between two steps", "while it waits for a step"])("the robot is let go when the page leaves %s", async when => {
  const { pages, robot, robotSessionId, next, leave } = await open();
  const waiting = when === "while it waits for a step" ? next() : null;
  leave();

  await expect(waiting ?? next()).rejects.toMatchObject({ code: Code.Canceled });
  await vi.waitFor(() => expect(robot.left).toBe(true));
  await vi.waitFor(() =>
    expect(pages.modifySessionSettings({ robotSessionId })).rejects.toMatchObject({ code: Code.NotFound })
  );
  expect(console.log).not.toHaveBeenCalledWith("Error encountered in connection to kaly2: ", expect.anything());
});

test("the page is told when kaly2 can't be reached", async () => {
  vi.stubEnv("KALY2_ADDR", "http://127.0.0.1:9");
  const stream = website().subscribeNew({})[Symbol.asyncIterator]();

  await expect(stream.next()).rejects.toMatchObject({ code: Code.Unavailable, rawMessage: "Lost the connection to kaly2" });
});

test("the page is told when kaly2 is gone", async () => {
  const { next } = await open();
  connections.forEach(connection => connection.destroy());

  await expect(next()).rejects.toMatchObject({ code: Code.Unavailable });
});

test("the page's stream isn't quiet for long, even when the robot is paused", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const { robotSessionId, next } = await open();
  vi.advanceTimersByTime(PAGE_KEEP_ALIVE_MS);

  const quiet = (await next()).value;
  expect(quiet.robotSessionId).toBe(robotSessionId);
  expect(quiet.iteration).toBeUndefined();
});

test.each([
  ["the address it's given", "https://kaly2.test", "kaly2", "https://kaly2.test"],
  ["kaly2's service", "", "kaly2", "http://kaly2:50051"],
  ["this computer", "", undefined, "http://localhost:50051"]
])("the website connects to %s, and checks that it's still there", (_, address, service, baseUrl) => {
  vi.stubEnv("KALY2_ADDR", address);
  mediatePagesWithKaly2(service);

  expect(connectNode.createGrpcTransport).toHaveBeenLastCalledWith(
    expect.objectContaining({ baseUrl, pingIntervalMs: 15000 })
  );
});

test("the website gives each of kaly2's IP addresses long enough to answer", async () => {
  const connect = vi.spyOn(net, "connect");
  await open();

  expect(connect).toHaveBeenCalledWith(
    expect.objectContaining({ autoSelectFamilyAttemptTimeout: KALY_ADDRESS_ATTEMPT_TIMEOUT_MS })
  );
});
