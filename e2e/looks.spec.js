// Shows if a change makes the pages look different. The pictures stay on your computer, not in git.
// Save them before the change with: npm run test:looks -- --update-snapshots
// Compare the pages with them after it with: npm run test:looks
import { expect, test } from "@playwright/test";

const PDF_PAGE = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F 6 0 R >> >> >>";
const TEXT = "BT /F 48 Tf 72 640 Td (A resume) Tj ET";
// Stands in for the resume, which isn't in git
const RESUME = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj
3 0 obj ${PDF_PAGE} endobj
4 0 obj ${PDF_PAGE} endobj
5 0 obj << /Length ${TEXT.length} >> stream
${TEXT}
endstream endobj
6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
trailer << /Root 1 0 R >>
%%EOF`;

const openDemo = async (page) => {
  await page.goto("./#/robots");
  await expect(page.getByRole("button", { name: "Reset Simulation" })).toBeVisible();
};

test("the front page", async ({ page }) => {
  await page.goto("./");
  await expect(page).toHaveScreenshot({ fullPage: true });
});

test("the robot demo", async ({ page }) => {
  await openDemo(page);
  await expect(page).toHaveScreenshot({ fullPage: true });
});

test("the robot demo's settings, right and wrong", async ({ page }) => {
  await openDemo(page);
  await page.getByLabel("Number of Particles").fill("200");
  await page.getByLabel("Hypothetical sensor distance variance").fill("0.4");
  await page.getByLabel("Hypothetical sensor angle variance").fill("wide");
  await page.getByLabel("Hypothetical sensor angle variance").blur();
  await expect(page).toHaveScreenshot({ fullPage: true });
});

test("the robot demo's help", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "What do these settings do?" }).click();
  await expect(page.getByRole("heading", { name: "What is FastSLAM?", exact: true })).toBeVisible();
  await expect(page).toHaveScreenshot();
});

test("the resume", async ({ page }) => {
  await page.route("**/public/res.pdf", (route) => route.fulfill({ contentType: "application/pdf", body: RESUME }));
  await page.goto("./#/resume");
  await expect(page.locator("canvas")).toHaveCount(2);
  await expect(page).toHaveScreenshot({ fullPage: true });
});

test("the about page", async ({ page }) => {
  await page.goto("./#/about");
  await expect(page.getByText("About this website")).toBeVisible();
  await expect(page).toHaveScreenshot({ fullPage: true });
});

test("the menu on a phone", async ({ page }, { project }) => {
  test.skip(project.name !== "phone", "wide screens show the links right away");
  await page.goto("./");
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  await expect(page.locator(".navbar").getByText("Resume", { exact: true })).toBeVisible();
  await expect(page).toHaveScreenshot();
});
