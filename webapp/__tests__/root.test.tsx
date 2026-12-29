import pdfjs from "../src/pdfViewer/pdfjs";
import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import IO from "socket.io-client";

vi.mock("socket.io-client", () => ({ __esModule: true, default: vi.fn(() => ({ on: vi.fn(), disconnect: vi.fn() })) }));

beforeAll(async () => {
  vi.spyOn(pdfjs, "getDocument").mockReturnValue(new Promise(() => {}));
  document.body.innerHTML = '<div id="app"></div>';
  await import("../src/root");
});

beforeEach(async () => {
  location.hash = "#/";
  await expect.element(page.getByRole("heading", { name: "Welcome!" })).toBeVisible();
});

const topBar = (name: string) => page.getByRole("navigation").getByText(name, { exact: true });

test("the front page's button opens the robot demo", async () => {
  await page.getByText("Show me!").click();

  await expect.element(page.getByText("Reset Simulation")).toBeVisible();
  expect(IO).toHaveBeenCalledWith("/", expect.anything());
});

test("the top bar opens the resume", async () => {
  await topBar("Resume").click();

  await expect.element(page.getByRole("link", { name: "(direct link)" })).toHaveAttribute("download", "JoelThiessenResume.pdf");
  expect(pdfjs.getDocument).toHaveBeenCalledWith(expect.stringMatching(/\/public\/res\.pdf$/));
});

test("the top bar opens the about page", async () => {
  await topBar("About").click();

  await expect.element(page.getByText(/About this website/)).toBeVisible();
});
