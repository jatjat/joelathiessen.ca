// What pdfjs-dist/webpack does in the real build: PDF.js with its worker set up
import pdfjs from "pdfjs-dist";
import workerSrc from "pdfjs-dist/build/pdf.worker.js?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

export default pdfjs;
