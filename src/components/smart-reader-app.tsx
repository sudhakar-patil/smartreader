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
  ChevronDown,
  Library,
  Settings2,
  Sparkles,
} from "lucide-react";
import { LibraryView } from "@/components/library-view";
import { ReaderView } from "@/components/reader-view";
import { TranslationSheet } from "@/components/translation-sheet";
import { DEMO_DOCUMENT } from "@/lib/demo-content";
import { translateOnDevice } from "@/lib/translation/browser-provider";
import {
  importPdfFile,
  importPdfUrl,
  type PdfImportProgress,
} from "@/lib/pdf-importer";
import type {
  LanguageCode,
  ReaderDocument,
  ReaderNotice,
  TranslationRequest,
} from "@/types/reader";

type ActiveView = "library" | "reader";
type TranslationState =
  | { status: "loading"; message: string }
  | { status: "ready"; text: string }
  | { status: "error"; message: string };

const languageChangeEvent = "smartreader-language-change";

function subscribeToLanguage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(languageChangeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(languageChangeEvent, onChange);
  };
}

function getLanguageSnapshot(): LanguageCode {
  return window.localStorage.getItem("smartreader-language") === "mr"
    ? "mr"
    : "hi";
}

function getServerLanguageSnapshot(): LanguageCode {
  return "hi";
}

export function SmartReaderApp() {
  const [activeView, setActiveView] = useState<ActiveView>("library");
  const language = useSyncExternalStore(
    subscribeToLanguage,
    getLanguageSnapshot,
    getServerLanguageSnapshot,
  );
  const [translationRequest, setTranslationRequest] =
    useState<TranslationRequest | null>(null);
  const [translationState, setTranslationState] =
    useState<TranslationState | null>(null);
  const [notice, setNotice] = useState<ReaderNotice | null>(null);
  const [documents, setDocuments] = useState<ReaderDocument[]>([DEMO_DOCUMENT]);
  const [activeDocumentId, setActiveDocumentId] = useState(DEMO_DOCUMENT.id);
  const [isImporting, setIsImporting] = useState(false);
  const [importStatus, setImportStatus] = useState("Preparing your PDF…");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const translationControllerRef = useRef<AbortController | null>(null);
  const activeDocument =
    documents.find((document) => document.id === activeDocumentId) ??
    DEMO_DOCUMENT;

  function setLanguage(nextLanguage: LanguageCode) {
    window.localStorage.setItem("smartreader-language", nextLanguage);
    window.dispatchEvent(new Event(languageChangeEvent));
  }

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const closeTranslation = useCallback(() => {
    translationControllerRef.current?.abort();
    translationControllerRef.current = null;
    setTranslationRequest(null);
    setTranslationState(null);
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
    setActiveDocumentId(document.id);
    setActiveView("reader");
  }

  async function handleFile(file: File) {
    setIsImporting(true);
    try {
      const document = await importPdfFile(file, (progress) =>
        setImportStatus(formatImportProgress(progress)),
      );
      addImportedDocument(document);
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
      const document = await importPdfUrl(url, (progress) =>
        setImportStatus(formatImportProgress(progress)),
      );
      addImportedDocument(document);
    } finally {
      setIsImporting(false);
    }
  }

  async function handleTranslate(request: TranslationRequest) {
    translationControllerRef.current?.abort();
    const controller = new AbortController();
    translationControllerRef.current = controller;
    setTranslationRequest(request);
    setTranslationState({
      status: "loading",
      message: "Preparing on-device translation…",
    });

    try {
      const translatedText = await translateOnDevice(
        request.context,
        language,
        controller.signal,
        (message) => {
          if (!controller.signal.aborted) {
            setTranslationState({ status: "loading", message });
          }
        },
      );
      setTranslationState({ status: "ready", text: translatedText });
    } catch (error) {
      if (controller.signal.aborted) return;
      setTranslationState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Translation failed unexpectedly. Please try again.",
      });
    }
  }

  return (
    <div className="app-frame">
      <aside className="app-sidebar">
        <button
          className="brand-lockup"
          onClick={() => setActiveView("library")}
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
            onClick={() => setActiveView("library")}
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

        <div className="sidebar-language-card">
          <div className="sidebar-language-top">
            <span className="language-icon">
              <Sparkles size={15} />
            </span>
            <span>YOUR LANGUAGE</span>
            <ChevronDown size={14} />
          </div>
          <label className="sidebar-language-select">
            <span className="sr-only">Default translation language</span>
            <select
              value={language}
              onChange={(event) =>
                setLanguage(event.target.value as LanguageCode)
              }
            >
              <option value="hi">हिन्दी · Hindi</option>
              <option value="mr">मराठी · Marathi</option>
            </select>
          </label>
          <p>We’ll keep translations in your preferred language.</p>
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
            onClick={() => setActiveView("library")}
            aria-label="SmartReader home"
          >
            <span className="brand-icon">
              <BookOpenText size={19} />
            </span>
            <span className="brand-name">SmartReader</span>
            <span className="brand-period">.</span>
          </button>
          <button
            className="mobile-language"
            aria-label="Change translation language"
            onClick={() => setLanguage(language === "hi" ? "mr" : "hi")}
          >
            {language === "hi" ? "हि" : "म"}
          </button>
        </div>

        {activeView === "library" ? (
          <LibraryView
            language={language}
            documents={documents}
            isImporting={isImporting}
            importStatus={importStatus}
            onLanguageChange={setLanguage}
            onOpenReader={(documentId) => {
              setActiveDocumentId(documentId);
              setActiveView("reader");
            }}
            onUpload={() => fileInputRef.current?.click()}
            onAddLink={handleAddLink}
          />
        ) : (
          <ReaderView
            key={activeDocument.id}
            document={activeDocument}
            language={language}
            onLanguageChange={setLanguage}
            onBack={() => setActiveView("library")}
            onTranslate={handleTranslate}
            onNotice={(message) => showNotice(message, "success")}
          />
        )}
      </div>

      <nav className="mobile-navigation" aria-label="Mobile navigation">
        <button
          className={activeView === "library" ? "active" : ""}
          onClick={() => setActiveView("library")}
        >
          <Library size={19} />
          <span>Library</span>
        </button>
        <button
          className={activeView === "reader" ? "active" : ""}
          onClick={() => setActiveView("reader")}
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

      {translationRequest ? (
        <TranslationSheet
          language={language}
          context={translationRequest.context}
          selectedText={translationRequest.selectedText}
          status={translationState?.status ?? "loading"}
          loadingMessage={
            translationState?.status === "loading"
              ? translationState.message
              : undefined
          }
          translation={
            translationState?.status === "ready" ? translationState.text : ""
          }
          error={
            translationState?.status === "error"
              ? translationState.message
              : undefined
          }
          onClose={closeTranslation}
          onNotice={(message) => showNotice(message, "success")}
          onRetry={
            translationRequest
              ? () => void handleTranslate(translationRequest)
              : undefined
          }
        />
      ) : null}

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
