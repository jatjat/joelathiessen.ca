// Checks the built website. CI starts its image on port 3102 with a kaly2 address that has
// nothing listening.
import worker from "../worker/index.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = "127.0.0.1:3102";

let failed = false;
const check = (ok, what) => {
  console.log(`${ok ? "PASS" : "FAIL"}: ${what}`);
  if (!ok) failed = true;
};

for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(`http://${base}/`)).ok) break;
  } catch {}
  await sleep(500);
}

// The Cloudflare Worker sends paths it doesn't know to the other server, so every file the
// site is built from has to get through it. CI passes in their names. Only browsers from
// before 2014 use .eot and .svg fonts
const env = { PROD_ORIGIN: `http://${base}`, OTHER_ORIGIN: "http://other.invalid", SITE_KEY: "" };
const files = (process.env.BUILT_FILES || "").split(/\s+/).filter((f) => /\.\w+$/.test(f) && !/^(index\.html|server\.bundle\.js)$|\.(eot|svg)$/.test(f));
check(files.length >= 5, `CI says which files were built (${files.length})`);
for (const path of ["/", ...files.map((f) => "/" + f)]) {
  const response = await worker.fetch(new Request("https://joelathiessen.ca" + path), env);
  check(response.ok, `the Worker lets ${path} through (${response.status})`);
}

// Browsers keep scripts for hours, so a script that changes needs a new name
const page = await (await fetch(`http://${base}/`)).text();
const scripts = [...page.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
check(scripts.length > 0 && new Set(scripts).size === scripts.length, `the page loads each script once (${scripts})`);
for (const script of scripts) check(/[0-9a-f]{16,}/.test(script), `${script} has a code made from its contents in its name`);

// A browser connects, so the website tries to reach kaly2 and fails
const ws = new WebSocket(`ws://${base}/socket.io/?EIO=3&transport=websocket`);
ws.onerror = () => {};
await sleep(3000);

let stillUp = false;
try {
  stillUp = (await fetch(`http://${base}/`)).ok;
} catch {}
check(stillUp, "the website keeps serving pages after it fails to reach kaly2");
process.exit(failed ? 1 : 0);
