import React from "react";
import { io } from "socket.io-client";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { RobotsApp } from "../src/RobotsAppClient/robotsAppClient";

vi.mock("socket.io-client", () => ({ io: vi.fn() }));

const pose = { x: 1, y: 2 };
const slamInfo = { particles: [pose], odoPose: pose, truePose: pose, bestPose: pose };

let handlers: { [event: string]: Function };
let socket;

beforeEach(() => {
  handlers = {};
  socket = { on: (event, handler) => (handlers[event] = handler), emit: vi.fn(), disconnect: vi.fn() };
  vi.mocked(io).mockReturnValue(socket);
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const says = (msgType: string, msg = {}) => handlers.message(JSON.stringify({ msgType, msg }));
const sent = () => socket.emit.mock.calls.map(([, msg]) => msg);

// Gets as far as a robot that's running
function start() {
  const { unmount } = render(<RobotsApp namespace="/" />);
  handlers.connect();
  says("connectionOpen");
  says("robotSessionSubscribe", { success: true, sessionID: 7 });
  says("robotSessionSettings", { isRunning: true });
  return unmount;
}

test("it asks for a new robot, then starts it", () => {
  start();

  expect(io).toHaveBeenCalledWith("/", { path: expect.stringMatching(/\/socket\.io$/) });
  expect(sent()).toEqual([
    { msgType: "robotSessionSubscribe", msg: { sessionID: undefined } },
    { msgType: "robotSessionSettings", msg: { sessionID: 7, shouldRun: true, shouldReset: false } }
  ]);
});

test("it doesn't start a robot it couldn't get", () => {
  render(<RobotsApp namespace="/" />);
  says("robotSessionSubscribe", { success: false });

  expect(sent()).toEqual([]);
});

test("Pause stops the robot, and Start carries on", async () => {
  start();
  await page.getByRole("button", { name: "Pause" }).click();
  expect(sent().pop().msg).toEqual({ sessionID: 7, shouldRun: false, shouldReset: false });

  says("robotSessionSettings", { isRunning: false });
  await page.getByRole("button", { name: "Start" }).click();
  expect(sent().pop().msg).toEqual({ sessionID: 7, shouldRun: true, shouldReset: false });
});

test("Reset asks for a new robot, and the map waits for it", async () => {
  start();
  const stroke = vi.spyOn(CanvasRenderingContext2D.prototype, "stroke");
  await page.getByRole("button", { name: "Reset Simulation" }).click();
  expect(sent().pop().msg).toEqual({ sessionID: 7, shouldRun: true, shouldReset: true });

  says("slamInfo", slamInfo);
  await new Promise(requestAnimationFrame);
  expect(stroke).not.toHaveBeenCalled();

  says("robotSessionSettings", { isRunning: true });
  // The robot keeps sending steps, and the map shows them once the page knows about its reply
  await vi.waitFor(() => {
    says("slamInfo", slamInfo);
    expect(stroke).toHaveBeenCalled();
  });
});

test("applied settings name the robot", async () => {
  start();
  await page.getByRole("button", { name: "Apply" }).click();

  expect(sent().pop()).toEqual({
    msgType: "slamSettings",
    msg: { numParticles: 20, sensorDistVar: 0.5, sensorAngVar: 0.01, sessionID: 7 }
  });
});

test.each(["disconnect", "connect_error"])("the buttons do nothing after: %s", async event => {
  start();
  handlers[event]();
  socket.emit.mockClear();
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Reset Simulation" }).click();

  expect(sent()).toEqual([]);
});

test("the help opens and closes", async () => {
  start();
  await page.getByRole("button", { name: "What do these settings do?" }).click();
  await expect.element(page.getByText("What is FastSLAM?", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Close" }).last().click();
  await expect.element(page.getByText("What is FastSLAM?", { exact: true })).not.toBeInTheDocument();
});

test("messages that come before the map is ready are ignored", () => {
  socket.on = (event, handler) => {
    handlers[event] = handler;
    if (event === "message") handler(JSON.stringify({ msgType: "connectionOpen" }));
  };
  render(<RobotsApp namespace="/" />);

  expect(sent()).toEqual([]);
});

test("leaving the page closes the connection", () => {
  start()();
  expect(socket.disconnect).toHaveBeenCalled();
});
