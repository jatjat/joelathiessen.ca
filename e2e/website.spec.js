// Uses the website like a visitor does, in Chrome.
//   npm ci && npm test                        starts the site and kaly2 here first
//   SITE_URL=https://joelathiessen.ca/ npm test
import { existsSync } from "node:fs";
import { fromBinary } from "@bufbuild/protobuf";
import { expect, test } from "@playwright/test";
import { ModifySlamSettingsRequestSchema } from "../server/src/gen/SessionService_pb.ts";

// The robot drives in a circle. Splitting it into parts, like the hours on a clock, shows how much of it is done
const PARTS_OF_CIRCLE = 12;

let errors;

test.beforeEach(async ({ page, context, baseURL }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // A preview refuses requests without the site key, so this adds the key to every request to the
  // tested site. Requests to other sites stay without it, because the key is secret
  if (process.env.SITE_KEY) {
    await context.route(`${new URL(baseURL).origin}/**`, (route) =>
      route.continue({ headers: { ...route.request().headers(), "x-site-key": process.env.SITE_KEY } })
    );
  }
});

test.afterEach(() => {
  expect(errors, "errors on the page").toEqual([]);
});

// Finds the robot's paths on the map, for example to check that the map's edges don't cut off the circle that the
// robot drives. The map is a single picture, so this looks at the color of each of its pixels. It returns:
// - fastSLAM, odometry and truth: how many pixels each of the three paths has
// - left, right, top and bottom: how far the robot's true path reaches on the screen
// - partsOfCircle: how many of the circle's 12 parts the robot has driven through
function paths(page) {
  return page.evaluate((allParts) => {
    const canvas = document.querySelector(".map canvas");
    const seen = { fastSLAM: 0, odometry: 0, truth: 0, partsOfCircle: 0, left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    const truePath = [];
    if (!canvas || !canvas.width) return seen;
    const at = canvas.getBoundingClientRect();
    const scale = canvas.width / at.width;
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b, a] = data.subarray(i, i + 4);
      if (a < 60) continue;
      if (b > r + 60 && b > g + 60) seen.fastSLAM++;
      else if (r > g + 60 && r > b + 60) seen.odometry++;
      else if (g > r + 60 && g > b + 60) {
        seen.truth++;
        const x = at.left + ((i / 4) % canvas.width) / scale;
        const y = at.top + Math.floor(i / 4 / canvas.width) / scale;
        seen.left = Math.min(seen.left, x);
        seen.right = Math.max(seen.right, x);
        seen.top = Math.min(seen.top, y);
        seen.bottom = Math.max(seen.bottom, y);
        truePath.push({ x, y });
      }
    }
    const middle = { x: (seen.left + seen.right) / 2, y: (seen.top + seen.bottom) / 2 };
    const turns = truePath.map(({ x, y }) => Math.atan2(y - middle.y, x - middle.x) / (2 * Math.PI) + 0.5);
    seen.partsOfCircle = new Set(turns.map((turn) => Math.floor(turn * allParts) % allParts)).size;
    return seen;
  }, PARTS_OF_CIRCLE);
}

const drawn = async (page) => {
  const { fastSLAM, odometry, truth } = await paths(page);
  return fastSLAM + odometry + truth;
};

async function robotDrives(page, what) {
  const before = await drawn(page);
  await expect.poll(() => drawn(page), { message: what }).toBeGreaterThan(before + 50);
}

const topBar = (page, name) => page.locator(".navbar").getByText(name, { exact: true });

async function openDemo(page) {
  await page.goto("./#/robots");
  await robotDrives(page, "the robot drives when the page opens");
}

test("the front page leads to the demo, with its icons", async ({ page }) => {
  await page.goto("./");
  await topBar(page, "FastSLAM Demo").click();

  await expect(page.locator(".map")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset Simulation" })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => [...document.fonts].some((f) => /bootstrap-icons/.test(f.family) && f.status === "loaded")), {
      message: "the buttons' icons load"
    })
    .toBe(true);
});

test("the map shows all three paths, and the robot's whole circle is in view", async ({ page }) => {
  await openDemo(page);
  await expect.poll(async () => (await paths(page)).fastSLAM, { message: "FastSLAM's path" }).toBeGreaterThan(0);
  await expect.poll(async () => (await paths(page)).odometry, { message: "the odometry's path" }).toBeGreaterThan(0);
  await expect.poll(async () => (await paths(page)).truth, { message: "the true path" }).toBeGreaterThan(0);

  // The circle has to be complete first. Otherwise, a side that the map would cut off might not be drawn yet
  await expect.poll(async () => (await paths(page)).partsOfCircle, { message: "the true path goes all the way round" }).toBe(PARTS_OF_CIRCLE);
  const map = await page.locator(".map").boundingBox();
  const { left, right, top, bottom } = await paths(page);
  expect(left).toBeGreaterThan(map.x);
  expect(right).toBeLessThan(map.x + map.width);
  expect(top).toBeGreaterThan(map.y);
  expect(bottom).toBeLessThan(map.y + map.height);
  // A robot that only turns on the spot makes a small dot
  expect(Math.min(right - left, bottom - top), "the circle fills a good part of the map").toBeGreaterThan(map.height / 2);
});

test("Pause stops the robot, and Start carries on", async ({ page, context }) => {
  await openDemo(page);
  const otherPage = await context.newPage();
  await openDemo(otherPage);

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
  // The paused robot's last steps can still arrive, so this waits until the other page's robot has driven a bit
  await robotDrives(otherPage, "the other page's robot drives");
  const paused = await drawn(page);
  await robotDrives(otherPage, "the other page's robot keeps driving");
  expect(await drawn(page), "nothing more is drawn while paused").toBe(paused);

  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await robotDrives(page, "the robot drives again");
});

test("Reset clears the map and starts a new robot", async ({ page }) => {
  await openDemo(page);
  await expect.poll(async () => (await paths(page)).partsOfCircle, { message: "the robot drives half of its circle" })
    .toBeGreaterThanOrEqual(PARTS_OF_CIRCLE / 2);
  const before = await drawn(page);

  await page.getByRole("button", { name: "Reset Simulation" }).click();
  await expect.poll(() => drawn(page), { message: "the old paths are gone", intervals: [100] }).toBeLessThan(before / 2);
  await robotDrives(page, "the new robot drives");
});

test("the settings are checked, sent to kaly2, and the robot keeps driving", async ({ page }) => {
  const sent = [];
  page.on("request", (request) => {
    if (request.url().endsWith("SessionService/ModifySlamSettings")) sent.push(request.postDataBuffer());
  });
  await openDemo(page);
  const particles = page.getByLabel("Number of Particles");

  await particles.fill("200");
  await expect(page.getByText("An integer between 1 and 100 is required")).toBeVisible();
  await particles.fill("lots");
  await expect(page.getByText("A valid integer is required")).toBeVisible();
  await page.getByRole("button", { name: "Apply" }).click();
  expect(sent, "wrong settings aren't sent").toEqual([]);

  await particles.fill("30");
  await page.getByLabel("Hypothetical sensor distance variance").fill("0.4");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect.poll(() => sent).toHaveLength(1);
  // The message comes after the 5 bytes that every gRPC message starts with
  const settings = fromBinary(ModifySlamSettingsRequestSchema, sent[0].subarray(5));
  expect(settings.numParticles).toBe(30);
  expect(settings.sensorDistVar).toBeCloseTo(0.4);
  await robotDrives(page, "the robot drives with the new settings");
});

test("the help opens and closes", async ({ page }) => {
  await page.goto("./#/robots");
  await page.getByRole("button", { name: "What do these settings do?" }).click();
  await expect(page.getByRole("heading", { name: "What is FastSLAM?", exact: true })).toBeVisible();
  await page.locator(".modal-footer button").click();
  await expect(page.locator(".modal-dialog")).toBeHidden();
});

test("the resume and about pages show their contents", async ({ page }) => {
  const resume = new URL("../server/public/res.pdf", import.meta.url);
  test.skip(!process.env.SITE_URL && !existsSync(resume), "the resume isn't in git");

  await page.goto("./");
  await topBar(page, "Resume").click();
  await expect(page.locator(".pdf-viewer canvas").first()).toBeVisible();

  await topBar(page, "About").click();
  await expect(page.getByText("About this website")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.querySelector("img[src*=JoelThiessen]").naturalWidth)).toBeGreaterThan(0);
});
