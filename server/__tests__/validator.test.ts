import { expect, test } from "vitest";
import validatedSlamSettings from "../src/validator";

test.each([
  [{ numParticles: 20, sensorDistVar: 0.5, sensorAngVar: 0.01 }, { numParticles: 20, sensorDistVar: 0.5, sensorAngVar: 0.01 }],
  [{ numParticles: 1000, sensorDistVar: -1, sensorAngVar: -1 }, { numParticles: 100, sensorDistVar: 0, sensorAngVar: 0 }],
  [{ numParticles: 0, sensorDistVar: 0, sensorAngVar: 0 }, { numParticles: 1, sensorDistVar: 0, sensorAngVar: 0 }]
])("SLAM settings %o are sent as %o", (asked, allowed) => {
  expect(validatedSlamSettings(asked)).toEqual(allowed);
});

test.each([NaN, Infinity, -Infinity])("a variance of %s is refused", variance => {
  expect(() => validatedSlamSettings({ numParticles: 20, sensorDistVar: variance, sensorAngVar: 0.01 })).toThrow("numbers");
  expect(() => validatedSlamSettings({ numParticles: 20, sensorDistVar: 0.5, sensorAngVar: variance })).toThrow("numbers");
});
