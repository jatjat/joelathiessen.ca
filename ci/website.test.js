// CI starts the built website on port 3102, with a kaly2 address where nothing is listening
import { beforeAll, expect, test, vi } from "vitest";
import worker from "../worker/index.js";

const SITE = "127.0.0.1:3102";
const env = { PROD_ORIGIN: `http://${SITE}`, OTHER_ORIGIN: "http://other.invalid", SITE_KEY: "" };

// CI passes in the names of the built files. Only browsers from before 2014 use .eot and .svg fonts
const files = (process.env.BUILT_FILES || "")
  .split(/\s+/)
  .filter((file) => /\.(js|css|ico|ttf|woff2?)$/.test(file) && file !== "server.bundle.js");

beforeAll(async () => {
  await vi.waitFor(async () => expect((await fetch(`http://${SITE}/`)).ok).toBe(true), { timeout: 30000, interval: 500 });
}, 31000);

test("CI says which files were built", () => {
  expect(files.length).toBeGreaterThanOrEqual(5);
});

// The Worker sends paths it doesn't know to the other server
test.each(["", ...files])("the Worker lets /%s through", async (file) => {
  const response = await worker.fetch(new Request(`https://joelathiessen.ca/${file}`), env);
  expect(response.status).toBe(200);
});

// Browsers keep scripts for hours, so a script that changes needs a new name
test("the page loads each script once, and their names change with their contents", async () => {
  const page = await (await fetch(`http://${SITE}/`)).text();
  const scripts = [...page.matchAll(/<script[^>]*src="([^"]+)"/g)].map(([, src]) => src);

  expect(scripts).not.toHaveLength(0);
  expect(new Set(scripts).size).toBe(scripts.length);
  for (const script of scripts) expect(script).toMatch(/[0-9a-f]{16,}/);
});

test("the website keeps serving pages when it can't reach kaly2", async () => {
  const socket = new WebSocket(`ws://${SITE}/socket.io/?EIO=3&transport=websocket`);
  await new Promise((resolve) => {
    socket.onmessage = ({ data }) => String(data).includes("connectionToKaly2Error") && resolve();
  });

  expect((await fetch(`http://${SITE}/`)).ok).toBe(true);
});
