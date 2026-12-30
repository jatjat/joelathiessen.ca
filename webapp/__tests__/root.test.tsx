import { getDocument } from "../src/pdfViewer/pdfjs";
import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import { page } from "vitest/browser";

vi.mock("../src/pdfViewer/pdfjs", () => ({ getDocument: vi.fn(() => ({ promise: new Promise(() => {}) })) }));

beforeAll(async () => {
  document.body.innerHTML = '<div id="app"></div>';
  await import("../src/root");
});

beforeEach(async () => {
  location.hash = "#/";
  await expect.element(page.getByRole("heading", { name: "Welcome!" })).toBeVisible();
});

const topBar = (name: string) => page.getByRole("navigation").getByText(name, { exact: true });

test("the front page's button opens the robot demo", async () => {
  const call = vi.spyOn(window, "fetch").mockReturnValue(new Promise(() => {}));
  await page.getByText("Show me!").click();

  await expect.element(page.getByText("Reset Simulation")).toBeVisible();
  // In the page's own folder, so that previews work too
  const address = new URL("./ca.joelathiessen.kaly2.proto.SessionService/SubscribeNew", document.baseURI).href;
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith(address, expect.objectContaining({ method: "POST" })));
  call.mockRestore();
});

test("the top bar opens the resume", async () => {
  await topBar("Resume").click();

  await expect.element(page.getByRole("link", { name: "(direct link)" })).toHaveAttribute("download", "JoelThiessenResume.pdf");
  expect(getDocument).toHaveBeenCalledWith({ url: expect.stringMatching(/\/public\/res\.pdf$/) });
});

test("the top bar opens the about page", async () => {
  await topBar("About").click();

  await expect.element(page.getByText(/About this website/)).toBeVisible();
});
