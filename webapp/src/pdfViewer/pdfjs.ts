// PDF.js, set up to do its work in a web worker
import pdfjs from "pdfjs-dist";
import workerSrc from "pdfjs-dist/build/pdf.worker.js?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

export default pdfjs;
