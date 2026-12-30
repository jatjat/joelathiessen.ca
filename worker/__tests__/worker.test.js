import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import worker from "../index.js";

const SITE = "https://joelathiessen.ca";
const PREVIEW = "/share/website/my-branch/";
const OWNER = `share-owner=${env.SHARE_CODE}`;

const visit = (path, init) => worker.fetch(new Request(new URL(path, SITE), { redirect: "manual", ...init }), env);
const withCookie = (cookie, headers) => ({ headers: { cookie, ...headers } });
const asBrowser = { "sec-fetch-mode": "navigate" };

let upstream;

beforeEach(() => {
  upstream = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("the page"));
});

afterEach(() => {
  vi.restoreAllMocks();
});

const forwardedTo = () => upstream.mock.calls[0][0];
const forwardedHeaders = () => upstream.mock.calls[0][1].headers;

// The link that opens only one preview, which the owner can ask for
async function itemLink(preview = PREVIEW) {
  const response = await visit(`${preview}?link`, withCookie(OWNER));
  return (await response.text()).trim();
}

describe("the site itself", () => {
  test("www goes to the address without it", async () => {
    const response = await worker.fetch(new Request("https://www.joelathiessen.ca/a?b=c", { redirect: "manual" }), env);

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://joelathiessen.ca/a?b=c");
  });

  const CALL = "/ca.joelathiessen.kaly2.proto.SessionService/SubscribeNew";

  test.each(["/", "/favicon.ico", "/main-0123.bundle.js", "/0.worker.js", "/font.woff2", "/css/a.css", CALL])(
    "%s comes from the website",
    async (path) => {
      expect((await visit(path)).status).toBe(200);
      expect(forwardedTo()).toBe(env.PROD_ORIGIN + path);
      expect(forwardedHeaders().get("x-site-key")).toBe(env.SITE_KEY);
    }
  );

  test("other paths go to the other server", async () => {
    const response = await visit("/share/an-older-link?x=1");

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://other.test/share/an-older-link?x=1");
    expect(upstream).not.toHaveBeenCalled();
  });

  test("the website gets the visitor's cookies, but not the share ones", async () => {
    await visit("/", withCookie(`a=1; ${OWNER}; b=2`));
    expect(forwardedHeaders().get("cookie")).toBe("a=1; b=2");
  });

  test("no cookie header is sent when only share cookies are left", async () => {
    await visit("/", withCookie(OWNER));
    expect(forwardedHeaders().has("cookie")).toBe(false);
  });
});

describe("turning share links on", () => {
  test.each(["/share", "/share/"])("%s with the code makes this browser the owner's", async (path) => {
    const response = await visit(`${path}?key=${env.SHARE_CODE}`);

    expect(await response.text()).toBe("Share links are on for this browser.\n");
    expect(response.headers.get("set-cookie")).toContain(OWNER);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  test("the owner's browser stays on", async () => {
    expect((await visit("/share/", withCookie(OWNER))).status).toBe(200);
  });

  test.each(["/share/", "/share/?key=wrong", "/share/?key="])("%s is not found for anyone else", async (path) => {
    expect((await visit(path, withCookie("junk; share-owner=wrong"))).status).toBe(404);
  });
});

test.each(["/share/", "/share/?key="])("%s is not found for anyone if the share code isn't set", async (path) => {
  const response = await worker.fetch(new Request(new URL(path, SITE)), { ...env, SHARE_CODE: "" });

  expect(response.status).toBe(404);
});

describe("a branch's preview", () => {
  test.each([
    ["/share/website/my-branch/robots?a=1", "https://w-my-branch.preview.test/robots?a=1"],
    ["/share/kaly2/my-branch/", "https://k-my-branch.preview.test/"]
  ])("the owner sees %s", async (path, origin) => {
    const response = await visit(path, withCookie(OWNER));

    expect(await response.text()).toBe("the page");
    expect(forwardedTo()).toBe(origin);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("set-cookie")).toContain(OWNER);
  });

  test("nobody else does", async () => {
    expect((await visit(PREVIEW)).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  test("an address without the last slash gets one", async () => {
    const response = await visit("/share/website/my-branch?a=1", withCookie(OWNER));
    expect(response.headers.get("location")).toBe(`${PREVIEW}?a=1`);
  });

  test("the robot's steps arrive one by one, while the call is still going", async () => {
    const { readable, writable } = new TransformStream();
    upstream.mockResolvedValue(new Response(readable));
    const call = `${PREVIEW}ca.joelathiessen.kaly2.proto.SessionService/SubscribeNew`;
    const steps = (await visit(call, { method: "POST", body: "subscribe", ...withCookie(OWNER) })).body.getReader();

    writable.getWriter().write(new TextEncoder().encode("a step"));
    expect(new TextDecoder().decode((await steps.read()).value)).toBe("a step");
    expect(upstream.mock.calls[0][1].method).toBe("POST");
  });

  test.each([
    [`${PREVIEW}robots`, `${PREVIEW}robots`],
    ["/share/website/my-branch", PREVIEW]
  ])("the owner's code in the address %s becomes a cookie", async (path, page) => {
    const response = await visit(`${path}?key=${env.SHARE_CODE}&a=1`);

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(`${page}?a=1`);
    expect(response.headers.get("set-cookie")).toContain(OWNER);
  });

  test("a wrong key is not found", async () => {
    expect((await visit(`${PREVIEW}?key=wrong`)).status).toBe(404);
  });

  test("only the owner can make links", async () => {
    const link = await itemLink();
    expect(link).toMatch(/^https:\/\/joelathiessen\.ca\/share\/website\/my-branch\/\?key=[0-9a-f]{32}$/);

    const cookie = (await visit(link, { headers: asBrowser })).headers.get("set-cookie").split(";")[0];
    expect((await visit(PREVIEW, withCookie(cookie))).status).toBe(200);
    expect((await visit(`${PREVIEW}?link`, withCookie(cookie))).status).toBe(404);
    expect((await visit("/share/website/other-branch/", withCookie(cookie))).status).toBe(404);
  });
});

describe("a preview's link in a chat app", () => {
  const html = (picture) => `<meta property="og:image" content="${picture}">`;
  const allowed = (body) => new Response(body, { headers: { "x-link-preview": "1", etag: "old" } });

  test("gets the page, and a picture that opens without a cookie", async () => {
    upstream.mockImplementation(async () => allowed(html("picture.png")));
    const response = await visit(await itemLink());
    const page = await response.text();
    const [, picture] = page.match(/content="([^"]+)"/);

    expect(response.status).toBe(200);
    expect(response.headers.has("etag")).toBe(false);
    expect(picture).toMatch(/^https:\/\/joelathiessen\.ca\/share\/website\/my-branch\/picture\.png\?picture=[0-9a-f]{32}$/);
    expect((await visit(picture)).status).toBe(200);
    expect((await visit(picture.replace("picture.png", "other.png"))).status).toBe(404);
  });

  test.each([["https://elsewhere.test/a.png"], ["/outside.png"]])("leaves a picture at %s alone", async (picture) => {
    upstream.mockImplementation(async () => allowed(html(picture)));
    expect(await (await visit(await itemLink())).text()).toBe(html(picture));
  });

  test("gets a page without a picture as it is", async () => {
    upstream.mockImplementation(async () => allowed("no picture"));
    expect(await (await visit(await itemLink())).text()).toBe("no picture");
  });

  test.each([
    ["the page's server doesn't allow it", () => new Response("the page"), "", {}],
    ["the page's server fails", () => new Response("broken", { status: 500 }), "", {}],
    ["it's a browser", () => allowed("the page"), "", { headers: asBrowser }],
    ["it posts something", () => allowed("the page"), "", { method: "POST" }],
    ["it asks for a page further in", () => allowed("the page"), "robots", {}]
  ])("is sent on with a cookie when %s", async (_, answer, rest, init) => {
    upstream.mockImplementation(async () => answer());
    const link = (await itemLink()).replace("/?key", `/${rest}?key`);

    expect((await visit(link, init)).status).toBe(302);
  });

  test("works without the last slash too", async () => {
    upstream.mockImplementation(async () => allowed("the page"));
    const link = (await itemLink()).replace("/?key", "?key");

    expect(await (await visit(link)).text()).toBe("the page");
  });
});
