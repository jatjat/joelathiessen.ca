// End-to-end test: talk to the website like the page does, start a robot, change its SLAM settings
// and check it keeps running. Needs npm ci in the top folder.
// The address can include a path prefix, e.g. https://example.com/share/website/my-branch
import { Code, createClient } from "@connectrpc/connect";
import { createGrpcWebTransport } from "@connectrpc/connect-node";
import { SessionService } from "../server/src/gen/SessionService_pb.ts";

const baseUrl = process.argv[2] || "http://localhost:3000";
const headers = new Headers();
if (process.env.SITE_KEY) headers.set("x-site-key", process.env.SITE_KEY);
if (process.env.COOKIE) headers.set("cookie", process.env.COOKIE);
const website = createClient(SessionService, createGrpcWebTransport({ baseUrl, httpVersion: "1.1" }));

let failed = false;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"}: ${what}`);
  if (!ok) failed = true;
};
const seconds = (number) => new Promise((resolve) => setTimeout(resolve, number * 1000));
setTimeout(() => {
  check(false, "the test finished within 90 s");
  process.exit(1);
}, 90000);

// Ten visitors come and go first. If their robots kept running, the next one would be slow
for (let visitor = 1; visitor <= 10; visitor++) {
  const page = new AbortController();
  try {
    for await (const step of website.subscribeNew({}, { headers, signal: page.signal })) {
      if (step.iteration) page.abort();
    }
  } catch (error) {
    if (!page.signal.aborted) throw error;
  }
}

const leaving = new AbortController();
let robotSessionId;
let steps = 0;
let truePose;

// Browsers send back the cookies they get. Cloud Run's makes sure that the page's other calls reach
// the server that has its robot
function onHeader(answer) {
  const cookies = answer.getSetCookie().map((cookie) => cookie.split(";")[0]);
  if (cookies.length) headers.append("cookie", cookies.join("; "));
}

async function watchRobot() {
  for await (const step of website.subscribeNew({}, { headers, onHeader, signal: leaving.signal })) {
    if (!step.iteration) continue;
    ({ robotSessionId } = step);
    ({ truePose } = step.iteration);
    steps++;
  }
  throw new Error("the robot's stream ended");
}
watchRobot().catch((error) => {
  if (leaving.signal.aborted) return;
  check(false, `the robot's stream stays open (${error.message})`);
  process.exit(1);
});

async function nextStep() {
  const before = steps;
  while (steps === before) await seconds(0.05);
}

await nextStep();
check(true, "the robot starts and its SLAM data arrives");
const firstAt = Date.now();
const start = truePose;

await seconds(5);
const moved = Math.hypot(truePose.x - start.x, truePose.y - start.y);
check(moved >= 10, `the robot travels at least 10 units in 5 s (${moved.toFixed(1)})`);

// The demo should move smoothly, faster than the old demo's 30 steps a second. Measure
// for 20 s, since Cloud Run gives a new instance extra CPU for only its first few seconds
await seconds(15);
const perSecond = (steps - 1) / ((Date.now() - firstAt) / 1000);
check(perSecond > 30, `the robot takes more than 30 steps a second for 20 s (${perSecond.toFixed(1)} a second)`);

// What the page sends when Apply is pressed with the form's defaults
const appliedAt = Date.now();
await website.modifySlamSettings({ robotSessionId, numParticles: 20, sensorDistVar: 0.5, sensorAngVar: 0.01 }, { headers });
await Promise.race([nextStep(), seconds(20)]);
const waited = (Date.now() - appliedAt) / 1000;
check(waited < 20, `the robot keeps running after its SLAM settings change (next step after ${waited.toFixed(1)} s)`);

await website.modifySessionSettings({ robotSessionId, shouldRun: false }, { headers });
await seconds(1);
const paused = steps;
await seconds(2);
check(steps === paused, "the robot stops when it's paused");

// Otherwise it keeps running, and after a few visitors kaly2 has no time left for the next one
await website.modifySessionSettings({ robotSessionId, shouldRun: true }, { headers });
await nextStep();
leaving.abort();
const leftAt = Date.now();
let robotGone = false;
while (!robotGone && Date.now() - leftAt < 10000) {
  await seconds(0.5);
  robotGone = await website.modifySessionSettings({ robotSessionId, shouldRun: true }, { headers })
    .then(() => false, (error) => error.code === Code.NotFound);
}
check(robotGone, `the robot is gone within 10 s after its page is closed (${((Date.now() - leftAt) / 1000).toFixed(1)} s)`);
process.exit(failed ? 1 : 0);
