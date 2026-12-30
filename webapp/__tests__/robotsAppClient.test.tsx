import React from "react";
import Leaflet from "leaflet";
import { Code, ConnectError, createRouterTransport } from "@connectrpc/connect";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { SessionService } from "../src/gen/SessionService_pb";
import { RobotsApp } from "../src/RobotsAppClient/robotsAppClient";

const pose = { x: 1, y: 2 };
const step = { particles: [pose], odoPose: pose, truePose: pose, bestPose: pose };

// The robots that the page asked for. Each one is numbered, and takes a step when a test says so
class Robot {
  id = BigInt(robots.length + 1);
  signal: AbortSignal;
  private controller: ReadableStreamDefaultController;
  responses = new ReadableStream({ start: controller => (this.controller = controller) });
  takesAStep = () => this.controller.enqueue({ robotSessionId: this.id, iteration: step });
  isQuiet = () => this.controller.enqueue({ robotSessionId: this.id });
  isLost = () => this.controller.error(new ConnectError("gone", Code.Unavailable));
}

let robots: Robot[];
let changes: {}[];
let stroke;
const asked = vi.fn();
const answer = vi.fn();

const transport = createRouterTransport(({ service }) =>
  service(SessionService, {
    async *subscribeNew(_, { signal }) {
      asked();
      const robot = new Robot();
      robot.signal = signal;
      robots.push(robot);
      for await (const response of robot.responses as any) yield response;
    },
    modifySlamSettings({ $typeName, ...settings }) {
      changes.push(settings);
      return answer();
    },
    modifySessionSettings({ $typeName, ...settings }) {
      changes.push(settings);
      return answer();
    }
  })
);

beforeEach(() => {
  robots = [];
  changes = [];
  asked.mockReset();
  answer.mockReset().mockReturnValue({});
  vi.spyOn(console, "log").mockImplementation(() => {});
  stroke = vi.spyOn(CanvasRenderingContext2D.prototype, "stroke");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const button = (name: string) => page.getByRole("button", { name });

// The robot keeps taking steps until the map shows them
async function isShown(robot: Robot) {
  stroke.mockClear();
  await vi.waitFor(() => {
    robot.takesAStep();
    expect(stroke).toHaveBeenCalled();
  });
}

// Waits for the page's next robot, and until it's on the map
async function robotNumber(number: number) {
  await vi.waitFor(() => expect(robots).toHaveLength(number), 5000);
  await isShown(robots[number - 1]);
  return robots[number - 1];
}

async function start() {
  const { unmount } = render(<RobotsApp transport={transport} />);
  return { robot: await robotNumber(1), unmount };
}

test("it asks for a new robot, and shows the steps it takes", async () => {
  await start();

  await expect.element(button("Pause")).toBeVisible();
  expect(changes).toEqual([]);
});

test("Pause stops the robot, and Start carries on", async () => {
  await start();
  await button("Pause").click();
  await button("Start").click();
  await expect.element(button("Pause")).toBeVisible();

  expect(changes).toEqual([
    { robotSessionId: 1n, shouldRun: false },
    { robotSessionId: 1n, shouldRun: true }
  ]);
});

test("a robot that couldn't be paused keeps its Pause button", async () => {
  await start();
  answer.mockRejectedValue(new ConnectError("busy", Code.Unavailable));
  await button("Pause").click();
  await vi.waitFor(() => expect(changes).toHaveLength(1));

  await expect.element(button("Pause")).toBeVisible();
  expect(robots).toHaveLength(1);
});

test("Reset asks for a new robot, and the map waits for it", async () => {
  const { robot } = await start();
  await button("Reset Simulation").click();
  await vi.waitFor(() => expect(robot.signal.aborted).toBe(true));

  stroke.mockClear();
  robot.takesAStep();
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  expect(stroke).not.toHaveBeenCalled();

  await robotNumber(2);
  expect(changes).toEqual([]);
});

test("a step that was already on its way when Reset was pressed isn't shown", async () => {
  let arrives: Function;
  const arrived = new Promise(resolve => (arrives = resolve));
  const robot = vi.fn(async function* () {
    yield { robotSessionId: 1n, iteration: step };
    yield { robotSessionId: 1n, iteration: step };
    await arrived;
    yield { robotSessionId: 1n, iteration: { ...step, truePose: { x: 90, y: 90 } } };
  });
  const addData = vi.spyOn(Leaflet.GeoJSON.prototype, "addData");
  render(<RobotsApp transport={{ stream: async () => ({ message: robot() }) } as any} />);
  await vi.waitFor(() => expect(addData).toHaveBeenCalled());

  robot.mockImplementation(async function* () {
    await new Promise(() => {});
  });
  await button("Reset Simulation").click();
  addData.mockClear();
  arrives();
  await new Promise(requestAnimationFrame);
  expect(addData).not.toHaveBeenCalled();
});

test("a robot that was paused is still paused after Reset", async () => {
  await start();
  await button("Pause").click();
  await expect.element(button("Start")).toBeVisible();
  await button("Reset Simulation").click();
  await robotNumber(2);

  await vi.waitFor(() => expect(changes.at(-1)).toEqual({ robotSessionId: 2n, shouldRun: false }));
  await expect.element(button("Start")).toBeVisible();
});

test("applied settings name the robot", async () => {
  await start();
  await button("Apply").click();

  await vi.waitFor(() => expect(changes).toHaveLength(1));
  expect(changes[0]).toEqual({
    robotSessionId: 1n,
    numParticles: 20,
    sensorDistVar: 0.5,
    sensorAngVar: expect.closeTo(0.01)
  });
});

test("without a connection the buttons do nothing, and the page gets another robot", async () => {
  const { robot } = await start();
  robot.isLost();
  await vi.waitFor(() => expect(console.log).toHaveBeenCalledWith("disconnected"));
  await button("Pause").click();
  await button("Reset Simulation").click();
  await button("Apply").click();
  expect(changes).toEqual([]);

  await robotNumber(2);
});

test("it keeps trying while kaly2 can't be reached", async () => {
  asked.mockImplementationOnce(() => {
    throw new ConnectError("down", Code.Unavailable);
  });

  await start();
  expect(asked).toHaveBeenCalledTimes(2);
});

test("a robot that the website no longer knows is replaced", async () => {
  await start();
  answer.mockRejectedValueOnce(new ConnectError("who?", Code.NotFound));
  await button("Pause").click();

  await robotNumber(2);
});

test("messages that only keep the connection open change nothing", async () => {
  const { robot } = await start();
  robot.isQuiet();

  await isShown(robot);
  expect(robots).toHaveLength(1);
});

test("the help opens and closes", async () => {
  await start();
  await button("What do these settings do?").click();
  await expect.element(page.getByText("What is FastSLAM?", { exact: true })).toBeVisible();

  await button("Close").last().click();
  await expect.element(page.getByText("What is FastSLAM?", { exact: true })).not.toBeInTheDocument();
});

test("leaving the page lets the robot go", async () => {
  const { robot, unmount } = await start();
  unmount();

  await vi.waitFor(() => expect(robot.signal.aborted).toBe(true));
  expect(robots).toHaveLength(1);
});
