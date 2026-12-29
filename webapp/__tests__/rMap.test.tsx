import React from "react";
import Leaflet from "leaflet";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RMap } from "../src/RobotsAppClient/rMap";

const pose = (x: number, y: number) => ({ x, y });
const step = (x: number, y: number, particles = [pose(x, y)]) => ({
  particles,
  odoPose: pose(x + 1, y),
  truePose: pose(x + 2, y),
  bestPose: pose(x + 3, y)
});

let draw;
let lines;

beforeEach(() => {
  lines = vi.spyOn(Leaflet.GeoJSON.prototype, "addData");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const map = (resetting = false) => <RMap resetting={resetting} mapDataHandler={handler => (draw = handler)} />;
const drawn = () => lines.mock.calls.map(([line]) => line.coordinates);

test("it draws a line from each step to the next, for all three paths", () => {
  render(map());
  draw(step(10, 20));
  expect(drawn()).toEqual([]);

  draw(step(30, 40));
  // Leaflet's lines have y first
  expect(drawn()).toEqual([[[20, 11], [40, 31]], [[20, 12], [40, 32]], [[20, 13], [40, 33]]]);
});

test("it draws at most 10 particles a step", () => {
  const marker = vi.spyOn(Leaflet, "circleMarker");
  render(map());
  draw(step(10, 20, Array.from({ length: 30 }, (_, i) => pose(i, i))));

  expect(marker).toHaveBeenCalledTimes(10);
});

test("it stops showing particles after 2000 steps, to stay fast", () => {
  const remove = vi.spyOn(Leaflet.Map.prototype, "removeLayer");
  render(map());
  for (let i = 0; i < 2000; i++) draw(step(10, 20, []));
  expect(remove).not.toHaveBeenCalled();

  draw(step(10, 20, []));
  expect(remove).toHaveBeenCalled();
});

test("a reset starts with an empty map", () => {
  const { container, rerender } = render(map());
  draw(step(10, 20));
  rerender(map(true));
  lines.mockClear();
  draw(step(30, 40));

  expect(drawn()).toEqual([]);
  expect(container.querySelectorAll(".leaflet-control-layers")).toHaveLength(1);
});
