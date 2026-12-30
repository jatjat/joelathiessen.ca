import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { CtrlForm } from "../src/RobotsAppClient/ctrlForm";

const PARTICLES = "Number of Particles";
const DISTANCE = "Hypothetical sensor distance variance";
const ANGLE = "Hypothetical sensor angle variance";

function open(connected = "connected") {
  const onCtrlMsg = vi.fn();
  const openHelpModal = vi.fn();
  render(<CtrlForm connected={connected} onCtrlMsg={onCtrlMsg} openHelpModal={openHelpModal} />);
  return { onCtrlMsg, openHelpModal };
}

afterEach(cleanup);

test.each([
  [PARTICLES, "0", "An integer between 1 and 100 is required"],
  [PARTICLES, "101", "An integer between 1 and 100 is required"],
  [PARTICLES, "lots", "A valid integer is required"],
  [PARTICLES, "51", "A large number of particles may result in diminished localization returns"],
  [DISTANCE, "-1", "A positive number is required"],
  [DISTANCE, "far", "A valid postive number is required"],
  [ANGLE, "-1", "A positive number is required"],
  [ANGLE, "wide", "A valid positive number is required"]
])("%s of %s says: %s", async (label, value, help) => {
  open();
  await page.getByLabelText(label).fill(value);

  await expect.element(page.getByText(help, { exact: true })).toBeVisible();
});

test.each([[PARTICLES, "0"], [DISTANCE, "-1"], [ANGLE, "-1"]])("a wrong %s isn't applied", async (label, value) => {
  const { onCtrlMsg } = open();
  await page.getByLabelText(label).fill(value);
  await page.getByRole("button", { name: "Apply" }).click();

  expect(onCtrlMsg).not.toHaveBeenCalled();
});

test("nothing is applied while there's no connection", async () => {
  const { onCtrlMsg } = open("disconnected");
  await page.getByRole("button", { name: "Apply" }).click();

  expect(onCtrlMsg).not.toHaveBeenCalled();
});

test("empty fields apply the defaults", async () => {
  const { onCtrlMsg } = open();
  await page.getByRole("button", { name: "Apply" }).click();

  expect(onCtrlMsg).toHaveBeenCalledWith({
    msgType: "slamSettings",
    msg: { numParticles: 20, sensorDistVar: 0.5, sensorAngVar: 0.01 }
  });
});

test("filled in fields are applied", async () => {
  const { onCtrlMsg } = open();
  await page.getByLabelText(PARTICLES).fill("30");
  await page.getByLabelText(DISTANCE).fill("0.4");
  await page.getByLabelText(ANGLE).fill("0.02");
  await page.getByRole("button", { name: "Apply" }).click();

  expect(onCtrlMsg).toHaveBeenCalledWith({
    msgType: "slamSettings",
    msg: { numParticles: 30, sensorDistVar: 0.4, sensorAngVar: 0.02 }
  });
});

test("the question button opens the help", async () => {
  const { openHelpModal } = open();
  await page.getByRole("button", { name: "What do these settings do?" }).click();

  expect(openHelpModal).toHaveBeenCalled();
});
