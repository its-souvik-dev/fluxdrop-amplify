import type { PDFDocumentProxy } from "pdfjs-dist";

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/engines/pdf.worker.min.mjs";
  try {
    return await pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      cMapUrl: "/engines/cmaps/", cMapPacked: true,
      standardFontDataUrl: "/engines/standard_fonts/",
      wasmUrl: "/engines/pdfwasm/",
    }).promise;
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException") throw new Error("This PDF is password protected. Remove the password in the app that made it, then try again.");
    throw new Error("This file couldn't be read as a PDF. It may be damaged.");
  }
}
