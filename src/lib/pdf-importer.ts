import type {
  ReaderDocument,
  ReaderPage,
  ReaderParagraph,
} from "@/types/reader";

const MAX_PDF_BYTES = 40 * 1024 * 1024;
const MAX_PDF_PAGES = 500;

export type PdfImportProgress =
  | { phase: "downloading" }
  | { phase: "extracting"; currentPage: number; totalPages: number };

export type ImportedPdf = {
  document: ReaderDocument;
  file: Blob;
};

type PdfTextItem = {
  str: string;
  hasEOL?: boolean;
};

function isPdfTextItem(item: unknown): item is PdfTextItem {
  return (
    typeof item === "object" &&
    item !== null &&
    "str" in item &&
    typeof item.str === "string"
  );
}

function splitIntoParagraphs(
  pageNumber: number,
  pageText: string,
): ReaderParagraph[] {
  const sections = pageText
    .split(/\n\s*\n/)
    .map((section) => section.replace(/[ \t]*\n[ \t]*/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const paragraphs: ReaderParagraph[] = [];

  for (const section of sections) {
    const sentences =
      section.match(/[^.!?]+[.!?]+(?:["'”’)]?)(?=\s|$)|[^.!?]+$/g) ?? [section];
    let chunk = "";

    for (const sentence of sentences) {
      const next = `${chunk}${chunk ? " " : ""}${sentence.trim()}`;
      if (chunk && next.length > 700) {
        paragraphs.push({
          id: `page-${pageNumber}-paragraph-${paragraphs.length + 1}`,
          text: chunk,
          pageNumber,
        });
        chunk = sentence.trim();
      } else {
        chunk = next;
      }
    }

    if (chunk) {
      paragraphs.push({
        id: `page-${pageNumber}-paragraph-${paragraphs.length + 1}`,
        text: chunk,
        pageNumber,
      });
    }
  }

  return paragraphs;
}

function buildPageText(items: unknown[]) {
  const lines: string[] = [];
  let line = "";

  for (const item of items) {
    if (!isPdfTextItem(item) || !item.str) continue;
    line += item.str;
    if (item.hasEOL) {
      if (line.trim()) lines.push(line.trim());
      line = "";
    } else if (!/\s$/.test(item.str)) {
      line += " ";
    }
  }

  if (line.trim()) lines.push(line.trim());
  return lines.join("\n");
}

function validatePdfBytes(bytes: Uint8Array) {
  const header = new TextDecoder().decode(bytes.subarray(0, 1024));
  if (!header.includes("%PDF-")) {
    throw new Error("That link or file does not appear to be a PDF.");
  }
}

async function readResponseWithinLimit(response: Response) {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_PDF_BYTES) {
    throw new Error("PDFs must be 40 MB or smaller.");
  }

  if (!response.body) {
    throw new Error("The PDF response did not contain a readable file.");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_PDF_BYTES) {
        await reader.cancel();
        throw new Error("PDFs must be 40 MB or smaller.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function parsePdf(
  bytes: Uint8Array,
  title: string,
  onProgress?: (progress: PdfImportProgress) => void,
): Promise<ReaderDocument> {
  validatePdfBytes(bytes);
  onProgress?.({ phase: "extracting", currentPage: 0, totalPages: 0 });

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const loadingTask = pdfjs.getDocument({ data: bytes });

  try {
    const pdf = await loadingTask.promise;
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new Error(`PDFs must have ${MAX_PDF_PAGES} pages or fewer.`);
    }

    const pages: ReaderPage[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      onProgress?.({
        phase: "extracting",
        currentPage: pageNumber,
        totalPages: pdf.numPages,
      });
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = buildPageText(content.items).trim();
      const paragraphs = splitIntoParagraphs(pageNumber, pageText);
      if (paragraphs.length) pages.push({ pageNumber, paragraphs });
      page.cleanup();
    }

    if (!pages.length) {
      throw new Error(
        "This PDF has no selectable text. Scanned PDFs need OCR, which is not enabled yet.",
      );
    }

    return {
      id: crypto.randomUUID(),
      title,
      subtitle: `PDF · ${pdf.numPages} pages`,
      source: "pdf",
      totalPages: pdf.numPages,
      pages,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export async function importPdfFile(
  file: File,
  onProgress?: (progress: PdfImportProgress) => void,
): Promise<ImportedPdf> {
  if (file.size > MAX_PDF_BYTES) {
    throw new Error("PDFs must be 40 MB or smaller.");
  }
  if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
    throw new Error("Choose a PDF file to continue.");
  }

  const document = await parsePdf(
    new Uint8Array(await file.arrayBuffer()),
    file.name.replace(/\.pdf$/i, "") || "Untitled PDF",
    onProgress,
  );
  return {
    document,
    file: file.slice(0, file.size, file.type || "application/pdf"),
  };
}

export async function importPdfUrl(
  value: string,
  onProgress?: (progress: PdfImportProgress) => void,
) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a complete PDF link, including https://.");
  }

  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Use a public http:// or https:// PDF link.");
  }

  onProgress?.({ phase: "downloading" });
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "omit",
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error("This PDF link took too long to respond. Try uploading the file instead.");
    }
    throw new Error(
      "This site did not allow the browser to read the PDF. Try downloading it and using Upload a PDF instead.",
    );
  }

  if (!response.ok) {
    throw new Error(`Could not download the PDF (HTTP ${response.status}).`);
  }

  const bytes = await readResponseWithinLimit(response);
  const pathName = url.pathname.split("/").pop() ?? "";
  let filename = pathName;
  try {
    filename = decodeURIComponent(pathName);
  } catch {
    filename = pathName;
  }
  filename = filename.replace(/\.pdf$/i, "").trim();

  const document = await parsePdf(
    bytes,
    filename || url.hostname,
    onProgress,
  );
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return {
    document,
    file: new Blob([buffer], { type: "application/pdf" }),
  };
}
