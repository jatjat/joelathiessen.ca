import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Page, PDF, ReactPDF } from "../src/pdfViewer/reactPDF";

const pdfPage = (width: number, height: number) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] >>`;
const TWO_PAGES = `data:application/pdf;base64,${btoa(`%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj
3 0 obj ${pdfPage(100, 200)} endobj
4 0 obj ${pdfPage(300, 400)} endobj
trailer << /Root 1 0 R >>
%%EOF`)}`;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const sizes = (container: Element) => [...container.querySelectorAll("canvas")].map(({ width, height }) => [width, height]);

test("it shows every page of a PDF, a little enlarged", async () => {
  vi.stubGlobal("devicePixelRatio", 1);
  const { container } = render(<ReactPDF src={TWO_PAGES} />);

  await vi.waitFor(() => expect(sizes(container)).toEqual([[120, 240], [360, 480]]));
});

test("it draws sharper on screens with small pixels", async () => {
  vi.stubGlobal("devicePixelRatio", 2);
  const { container } = render(<ReactPDF src={TWO_PAGES} />);

  await vi.waitFor(() => expect(sizes(container)).toEqual([[240, 480], [720, 960]]));
  expect(container.querySelector("canvas").style.width).toBe("120px");
});

// The viewer only adds pages once it has their PDF
test("a page that's there before its PDF stays empty", async () => {
  const ready = vi.spyOn(PDF.prototype, "setState");
  const { container } = render(
    <PDF src={TWO_PAGES}>
      <Page index={1} />
    </PDF>
  );
  const empty = sizes(container);

  await vi.waitFor(() => expect(ready).toHaveBeenCalled());
  expect(sizes(container)).toEqual(empty);
});
