import { expect, test } from "vitest";
import { robotSessionSettingsState } from "../src/util";

// The page only draws the robot while resetting is false, and kaly2's replies have no hasJustReset
test("a reply without hasJustReset means the robot isn't resetting", () => {
  expect(robotSessionSettingsState({ isRunning: true })).toEqual({
    isRunning: true,
    resetting: false
  });
});
