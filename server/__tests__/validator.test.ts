import { expect, test } from "vitest";
import validatedClientMessage from "../src/validator";

const sent = (msgType: string, msg: {}) =>
  validatedClientMessage({ msgType, msg }).data;

test.each([
  [{ numParticles: 20, sensorDistVar: 0.5, sensorAngVar: 0.01 }, { numParticles: 20, sensorDistVar: 0.5, sensorAngVar: 0.01 }],
  [{ numParticles: 1000, sensorDistVar: -1, sensorAngVar: -1 }, { numParticles: 100, sensorDistVar: 0, sensorAngVar: 0 }],
  [{ numParticles: 0, sensorDistVar: 0, sensorAngVar: 0 }, { numParticles: 1, sensorDistVar: 0, sensorAngVar: 0 }]
])("SLAM settings %o are sent as %o", (asked, allowed) => {
  expect(sent("slamSettings", asked)).toEqual({ msgType: "slamSettings", msg: allowed });
});

test("SLAM settings can name a session", () => {
  const msg = { numParticles: 20, sensorDistVar: 0.5, sensorAngVar: 0.01 };
  expect(sent("slamSettings", { ...msg, sessionID: 7 })).toEqual({ msgType: "slamSettings", msg, sessionID: 7 });
});

test("only true starts or resets a robot", () => {
  expect(sent("robotSessionSettings", { shouldRun: true, shouldReset: "yes", sessionID: 7 })).toEqual({
    msgType: "robotSessionSettings",
    msg: { shouldRun: true, shouldReset: false, sessionID: 7 }
  });
});

test("a page can subscribe to a new robot or to one it knows", () => {
  expect(sent("robotSessionSubscribe", { sessionID: null })).toEqual({ msgType: "robotSessionSubscribe", msg: { sessionID: 0 } });
  expect(sent("robotSessionSubscribe", { sessionID: 7 })).toEqual({ msgType: "robotSessionSubscribe", msg: { sessionID: 7 }, sessionID: 7 });
});

test("anything else isn't valid", () => {
  expect(validatedClientMessage({ msgType: "deleteEverything" })).toEqual({ isValid: false, data: undefined });
});
