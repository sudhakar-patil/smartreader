"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
} from "react";
import {
  BookMarked,
  BookOpenText,
  Library,
  Settings2,
  Sparkles,
} from "lucide-react";
import { AnimatePresence } from "motion/react";
import { LibraryView } from "@/components/library-view";
import { ReaderView } from "@/components/reader-view";
import { DictionaryCallout } from "@/components/dictionary-callout";
import { DEMO_DOCUMENT } from "@/lib/demo-content";
import { lookupWord } from "@/lib/dictionary-provider";
import {
  deleteStoredPdf,
  listStoredPdfs,
  MAX_SAVED_PDFS,
  saveImportedPdf,
  saveReadingProgress,
} from "@/lib/reader-storage";
import {
  importPdfFile,
  importPdfUrl,
  type PdfImportProgress,
} from "@/lib/pdf-importer";
import type {
  DictionaryRequest,
  DictionaryLanguage,
  ReaderDocument,
  ReaderNotice,
} from "@/types/reader";
import type { DictionaryLookup } from "@/types/dictionary";

type ActiveView = "library" | "reader";
type DictionaryState =
  | { status: "loading" }
  | { status: "ready"; result: DictionaryLookup }
  | { status: "error"; message: string };

const dictionaryLanguageEvent = "smartreader-language-change";

function isDictionaryLanguage(value: string | null): value is DictionaryLanguage {
  return value === "en" || value === "hi" || value === "mr";
}

function subscribeToDictionaryLanguage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(dictionaryLanguageEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(dictionaryLanguageEvent, onChange);
  };
}

function getDictionaryLanguageSnapshot(): DictionaryLanguage {
  const savedLanguage = window.localStorage.getItem("smartreader-language");
  return isDictionaryLanguage(savedLanguage) ? savedLanguage : "hi";
}

function getServerDictionaryLanguageSnapshot(): DictionaryLanguage {
  return "hi";
}

export function SmartReaderApp() {
  const [activeView, setActiveView] = useState<ActiveView>("library");
  const dictionaryLanguage = useSyncExternalStore(
    subscribeToDictionaryLanguage,
    getDictionaryLanguageSnapshot,
    getServerDictionaryLanguageSnapshot,
  );
  const [dictionaryRequest, setDictionaryRequest] =
    useState<DictionaryRequest | null>(null);
  const [dictionaryState, setDictionaryState] =
    useState<DictionaryState | null>(null);
  const [notice, setNotice] = useState<ReaderNotice | null>(null);
  const [documents, setDocuments] = useState<ReaderDocument[]>([DEMO_DOCUMENT]);
  const [readingProgress, setReadingProgress] = useState<
    Record<string, number>
  >({});
  const [activeDocumentId, setActiveDocumentId] = useState(DEMO_DOCUMENT.id);
  const [isImporting, setIsImporting] = useState(false);
  const [isLoadingSavedPdfs, setIsLoadingSavedPdfs] = useState(true);
  const [isImmersive, setIsImmersive] = useState(false);
  const [importStatus, setImportStatus] = useState("Preparing your PDF…");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dictionaryControllerRef = useRef<AbortController | null>(null);
  const activeDocument =
    documents.find((document) => document.id === activeDocumentId) ??
    DEMO_DOCUMENT;
  const savedPdfCount = documents.filter(
    (document) => document.source === "pdf",
  ).length;

  function handleDictionaryLanguageChange(language: DictionaryLanguage) {
    window.localStorage.setItem("smartreader-language", language);
    window.dispatchEvent(new Event(dictionaryLanguageEvent));
  }

  useEffect(() => {
    let cancelled = false;
    void listStoredPdfs()
      .then((storedPdfs) => {
        if (cancelled) return;
        setDocuments([
          DEMO_DOCUMENT,
          ...storedPdfs.map((storedPdf) => storedPdf.document),
        ]);
        setReadingProgress(
          Object.fromEntries(
            storedPdfs.map(({ document, pageIndex }) => [
              document.id,
              Math.min(
                Math.max(0, pageIndex),
                Math.max(0, document.pages.length - 1),
              ),
            ]),
          ),
        );
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setNotice({
          message:
            error instanceof Error
              ? error.message
              : "Could not load PDFs saved in this browser.",
          kind: "info",
        });
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSavedPdfs(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const closeDictionary = useCallback(() => {
    dictionaryControllerRef.current?.abort();
    dictionaryControllerRef.current = null;
    setDictionaryRequest(null);
    setDictionaryState(null);
    window.getSelection()?.removeAllRanges();
  }, []);

  function showNotice(message: string, kind: ReaderNotice["kind"] = "info") {
    setNotice({ message, kind });
  }

  function formatImportProgress(progress: PdfImportProgress) {
    if (progress.phase === "downloading") return "Downloading PDF…";
    if (!progress.totalPages) return "Opening PDF…";
    return `Reading page ${progress.currentPage} of ${progress.totalPages}…`;
  }

  function addImportedDocument(document: ReaderDocument) {
    setDocuments((current) => [
      document,
      ...current.filter((item) => item.id !== document.id),
    ]);
    setReadingProgress((current) => ({ ...current, [document.id]: 0 }));
    setActiveDocumentId(document.id);
    setIsImmersive(false);
    setActiveView("reader");
  }

  async function handleFile(file: File) {
    if (savedPdfCount >= MAX_SAVED_PDFS) {
      showNotice(
        `Your ${MAX_SAVED_PDFS} saved PDF slots are full. Delete a PDF from your library first.`,
      );
      return;
    }

    setIsImporting(true);
    try {
      const importedPdf = await importPdfFile(file, (progress) =>
        setImportStatus(formatImportProgress(progress)),
      );
      await saveImportedPdf(importedPdf.document, importedPdf.file);
      addImportedDocument(importedPdf.document);
    } catch (error) {
      showNotice(
        error instanceof Error
          ? error.message
          : "Could not read this PDF. Try another file.",
      );
    } finally {
      setIsImporting(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void handleFile(file);
  }

  async function handleAddLink(url: string) {
    if (savedPdfCount >= MAX_SAVED_PDFS) {
      throw new Error(
        `Your ${MAX_SAVED_PDFS} saved PDF slots are full. Delete a PDF from your library first.`,
      );
    }

    try {
      const parsedUrl = new URL(url);
      if (
        !["http:", "https:"].includes(parsedUrl.protocol) ||
        parsedUrl.username ||
        parsedUrl.password
      ) {
        throw new Error("Use a public http:// or https:// PDF link.");
      }

      setIsImporting(true);
      const importedPdf = await importPdfUrl(url, (progress) =>
        setImportStatus(formatImportProgress(progress)),
      );
      await saveImportedPdf(importedPdf.document, importedPdf.file);
      addImportedDocument(importedPdf.document);
    } finally {
      setIsImporting(false);
    }
  }

  async function handleDeletePdf(documentId: string) {
    const document = documents.find((item) => item.id === documentId);
    if (!document || document.source !== "pdf") {
      showNotice("This PDF is no longer in your library.");
      return;
    }

    try {
      await deleteStoredPdf(documentId);
      setDocuments((current) =>
        current.filter((item) => item.id !== documentId),
      );
      setReadingProgress((current) => {
        const next = { ...current };
        delete next[documentId];
        return next;
      });
      if (activeDocumentId === documentId) {
        setActiveDocumentId(DEMO_DOCUMENT.id);
      }
      showNotice(`Deleted “${document.title}” from this browser.`, "success");
    } catch (error) {
      showNotice(
        error instanceof Error
          ? error.message
          : "Could not delete this PDF from browser storage.",
      );
    }
  }

  function handleProgressChange(documentId: string, pageIndex: number) {
    setReadingProgress((current) => ({ ...current, [documentId]: pageIndex }));
    void saveReadingProgress(documentId, pageIndex).catch((error: unknown) => {
      showNotice(
        error instanceof Error
          ? error.message
          : "Could not save your reading progress.",
      );
    });
  }

  function returnToLibrary() {
    setIsImmersive(false);
    setActiveView("library");
  }

  async function handleLookupWord(request: DictionaryRequest) {
    dictionaryControllerRef.current?.abort();
    const controller = new AbortController();
    dictionaryControllerRef.current = controller;
    setDictionaryRequest(request);
    setDictionaryState({ status: "loading" });

    try {
      const result = await lookupWord(
        request.word,
        request.language,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setDictionaryState({ status: "ready", result });
    } catch (error) {
      if (controller.signal.aborted) return;
      setDictionaryState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Word lookup failed unexpectedly. Please try again.",
      });
    }
  }

  return (
    <div
      className={`app-frame${isImmersive ? " is-mobile-immersive" : ""}${activeView === "reader" ? " is-mobile-reading" : ""}`}
    >
      <aside className="app-sidebar">
        <button
          className="brand-lockup"
          onClick={returnToLibrary}
          aria-label="SmartReader home"
        >
          <span className="brand-icon">
            <BookOpenText size={20} strokeWidth={1.8} />
          </span>
          <span className="brand-name">SmartReader</span>
          <span className="brand-period">.</span>
        </button>

        <div className="sidebar-label">WORKSPACE</div>
        <nav className="main-navigation" aria-label="Main navigation">
          <button
            className={`nav-item${activeView === "library" ? " active" : ""}`}
            onClick={returnToLibrary}
          >
            <Library size={18} />
            <span>My library</span>
            <span className="nav-count">{documents.length}</span>
          </button>
          <button
            className={`nav-item${activeView === "reader" ? " active" : ""}`}
            onClick={() => setActiveView("reader")}
          >
            <BookMarked size={18} />
            <span>Continue reading</span>
          </button>
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-dictionary-card">
          <div className="sidebar-dictionary-top">
            <span className="language-icon">
              <Sparkles size={15} />
            </span>
            <span>WORD DICTIONARY</span>
          </div>
          <p>Look up selected English words in English, Hindi, or Marathi.</p>
        </div>

        <button
          className="sidebar-settings"
          onClick={() => showNotice("More reading preferences are coming soon.")}
        >
          <Settings2 size={17} />
          Reading preferences
        </button>
        <div className="sidebar-profile">
          <div className="profile-avatar">R</div>
          <div className="profile-copy">
            <strong>Your reading space</strong>
            <span>Just for you</span>
          </div>
          <span className="profile-online" />
        </div>
      </aside>

      <div className="app-main">
        <div className="mobile-brandbar">
          <button
            className="brand-lockup"
            onClick={returnToLibrary}
            aria-label="SmartReader home"
          >
            <span className="brand-icon">
              <BookOpenText size={19} />
            </span>
            <span className="brand-name">SmartReader</span>
            <span className="brand-period">.</span>
          </button>
        </div>

        {activeView === "library" ? (
          <LibraryView
            documents={documents}
            dictionaryLanguage={dictionaryLanguage}
            isImporting={isImporting}
            isLoadingSavedPdfs={isLoadingSavedPdfs}
            importStatus={importStatus}
            pdfLimitReached={savedPdfCount >= MAX_SAVED_PDFS}
            maxSavedPdfs={MAX_SAVED_PDFS}
            readingProgress={readingProgress}
            onDictionaryLanguageChange={handleDictionaryLanguageChange}
            onOpenReader={(documentId) => {
              setActiveDocumentId(documentId);
              setIsImmersive(false);
              setActiveView("reader");
            }}
            onDeletePdf={handleDeletePdf}
            onUpload={() => fileInputRef.current?.click()}
            onAddLink={handleAddLink}
          />
        ) : (
          <ReaderView
            key={activeDocument.id}
            document={activeDocument}
            dictionaryLanguage={dictionaryLanguage}
            initialPageIndex={readingProgress[activeDocument.id] ?? 0}
            isImmersive={isImmersive}
            onBack={returnToLibrary}
            onDictionaryLanguageChange={handleDictionaryLanguageChange}
            onProgressChange={handleProgressChange}
            onToggleImmersive={setIsImmersive}
            onLookupWord={handleLookupWord}
            onNotice={(message) => showNotice(message, "success")}
          />
        )}
      </div>

      <nav className="mobile-navigation" aria-label="Mobile navigation">
        <button
          className={activeView === "library" ? "active" : ""}
          onClick={returnToLibrary}
        >
          <Library size={19} />
          <span>Library</span>
        </button>
        <button
          className={activeView === "reader" ? "active" : ""}
          onClick={() => {
            setIsImmersive(false);
            setActiveView("reader");
          }}
        >
          <BookMarked size={19} />
          <span>Reader</span>
        </button>
      </nav>

      <input
        ref={fileInputRef}
        className="sr-only"
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
      />

      <AnimatePresence initial={false} mode="wait">
        {dictionaryRequest ? (
          <DictionaryCallout
            key={`${dictionaryRequest.language}:${dictionaryRequest.word}`}
            request={dictionaryRequest}
            status={dictionaryState?.status ?? "loading"}
            result={
              dictionaryState?.status === "ready"
                ? dictionaryState.result
                : undefined
            }
            error={
              dictionaryState?.status === "error"
                ? dictionaryState.message
                : undefined
            }
            onClose={closeDictionary}
          />
        ) : null}
      </AnimatePresence>

      {notice ? (
        <div
          className={`app-toast ${notice.kind === "success" ? "success" : ""}`}
          role="status"
          aria-live="polite"
        >
          <span className="toast-icon">
            <CheckToastIcon />
          </span>
          {notice.message}
        </div>
      ) : null}
    </div>
  );
}

function CheckToastIcon() {
  return <span aria-hidden="true">✓</span>;
}
