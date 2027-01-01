// End-to-end test: talk to the website like the page does, start robots, change their SLAM settings
// and check they keep running. Needs npm ci in the top folder.
// The address can include a path prefix, e.g. https://example.com/share/website/my-branch
import { Code, createClient } from "@connectrpc/connect";
import { createGrpcWebTransport } from "@connectrpc/connect-node";
import { SessionService } from "../server/src/gen/SessionService_pb.ts";

const VISITORS_BEFORE = 10;
const MIN_DISTANCE = 10;
const MIN_STEPS_A_SECOND = 30;
// Cloud Run gives a new server extra CPU for its first few seconds, so count steps after those
const SECONDS_BEFORE_COUNTING = 5;
const SECONDS_OF_COUNTING = 10;
const STEPS_WHILE_PAUSED = 60;
// kaly2 starts its robots with a distance variance of 1, so this changes it
const NEW_SETTINGS = { numParticles: 20, sensorDistVar: 0.5, sensorAngVar: 0.01 };
const MAX_SECONDS_TO_NEXT_STEP = 20;
const MAX_SECONDS_TO_LEAVE = 10;
const MAX_SECONDS = 90;

const baseUrl = process.argv[2] || "http://localhost:3000";
const website = createClient(SessionService, createGrpcWebTransport({ baseUrl, httpVersion: "1.1" }));

let failed = false;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"}: ${what}`);
  if (!ok) failed = true;
};
const seconds = (number) => new Promise((resolve) => setTimeout(resolve, number * 1000));
setTimeout(() => {
  check(false, `the test finished within ${MAX_SECONDS} s`);
  process.exit(1);
}, MAX_SECONDS * 1000);

// A page with its robot
class Page {
  steps = 0;
  headers = new Headers();
  leaving = new AbortController();

  constructor() {
    if (process.env.SITE_KEY) this.headers.set("x-site-key", process.env.SITE_KEY);
    if (process.env.COOKIE) this.headers.set("cookie", process.env.COOKIE);
  }

  // The website can run on several servers at once, and only one of them is connected to this page's robot.
  // Google Cloud Run, which hosts the website, sets a cookie to send a page's calls to the same server each
  // time. Browsers return cookies by themselves, but this test has to do it
  keepCookies(answer) {
    const cookies = answer.getSetCookie().map((cookie) => cookie.split(";")[0]);
    if (cookies.length) this.headers.append("cookie", cookies.join("; "));
  }

  async open() {
    this.watchRobot().catch((error) => {
      if (this.leaving.signal.aborted) return;
      check(false, `the robot's stream stays open (${error.message})`);
      process.exit(1);
    });
    await this.nextStep();
  }

  async watchRobot() {
    const options = { headers: this.headers, onHeader: (answer) => this.keepCookies(answer), signal: this.leaving.signal };
    for await (const step of website.subscribeNew({}, options)) {
      if (!step.iteration) continue;
      this.robotSessionId = step.robotSessionId;
      this.truePose = step.iteration.truePose;
      this.steps++;
    }
    throw new Error("the robot's stream ended");
  }

  async nextStep() {
    await this.nextSteps(1);
  }

  async nextSteps(count) {
    const before = this.steps;
    while (this.steps < before + count) await seconds(0.05);
  }

  changeSettings(settings) {
    return website.modifySlamSettings({ robotSessionId: this.robotSessionId, ...settings }, { headers: this.headers });
  }

  setRunning(shouldRun) {
    return website.modifySessionSettings({ robotSessionId: this.robotSessionId, shouldRun }, { headers: this.headers });
  }
}

// The demo should move smoothly, faster than the old demo's 30 steps a second
async function robotDrivesFast(page) {
  await page.open();
  check(true, "the robot starts and its SLAM data arrives");
  const start = page.truePose;
  await seconds(SECONDS_BEFORE_COUNTING);
  const moved = Math.hypot(page.truePose.x - start.x, page.truePose.y - start.y);
  check(moved >= MIN_DISTANCE, `the robot travels at least ${MIN_DISTANCE} units in ${SECONDS_BEFORE_COUNTING} s (${moved.toFixed(1)})`);

  const stepsBefore = page.steps;
  const countingSince = Date.now();
  await seconds(SECONDS_OF_COUNTING);
  const perSecond = (page.steps - stepsBefore) / ((Date.now() - countingSince) / 1000);
  check(perSecond > MIN_STEPS_A_SECOND, `the robot takes more than ${MIN_STEPS_A_SECOND} steps a second for ${SECONDS_OF_COUNTING} s (${perSecond.toFixed(1)} a second)`);
}

// Tests the controls of the website's robot demo: the settings form, Pause, Start, and closing the page. It sends
// the same requests as the demo page, but without a browser. Meanwhile the robot of otherPage keeps driving,
// which shows that kaly2 isn't just stuck when the first robot is paused
async function robotDoesAsItsTold(page, otherPage) {
  await page.open();

  const appliedAt = Date.now();
  await page.changeSettings(NEW_SETTINGS);
  await Promise.race([page.nextStep(), seconds(MAX_SECONDS_TO_NEXT_STEP)]);
  const waited = (Date.now() - appliedAt) / 1000;
  check(waited < MAX_SECONDS_TO_NEXT_STEP, `the robot keeps running after its SLAM settings change (next step after ${waited.toFixed(1)} s)`);

  await page.setRunning(false);
  // Steps that the robot took just before it was paused can still arrive
  await otherPage.nextSteps(STEPS_WHILE_PAUSED);
  const paused = page.steps;
  await otherPage.nextSteps(STEPS_WHILE_PAUSED);
  check(page.steps === paused, "the robot stops when it's paused");

  // kaly2 has to stop a robot when its page is closed. Robots that nobody watches would slow down the other
  // visitors' robots
  await page.setRunning(true);
  await page.nextStep();
  page.leaving.abort();
  const leftAt = Date.now();
  let robotGone = false;
  while (!robotGone && Date.now() - leftAt < MAX_SECONDS_TO_LEAVE * 1000) {
    await seconds(0.5);
    robotGone = await page.setRunning(true).then(() => false, (error) => error.code === Code.NotFound);
  }
  check(robotGone, `the robot is gone within ${MAX_SECONDS_TO_LEAVE} s after its page is closed (${((Date.now() - leftAt) / 1000).toFixed(1)} s)`);
}

async function visitBriefly() {
  const page = new Page();
  try {
    for await (const step of website.subscribeNew({}, { headers: page.headers, signal: page.leaving.signal })) {
      if (step.iteration) page.leaving.abort();
    }
  } catch (error) {
    if (!page.leaving.signal.aborted) throw error;
  }
}

// Ten visitors come and go first, in pairs. If their robots kept running, the next ones would be slow
for (let pair = 1; pair <= VISITORS_BEFORE / 2; pair++) await Promise.all([visitBriefly(), visitBriefly()]);
const [fastPage, toldPage] = [new Page(), new Page()];
await Promise.all([robotDrivesFast(fastPage), robotDoesAsItsTold(toldPage, fastPage)]);
fastPage.leaving.abort();
process.exit(failed ? 1 : 0);
