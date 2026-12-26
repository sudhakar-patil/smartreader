"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minus,
  Minimize,
  Moon,
  Plus,
  Sun,
  Type,
} from "lucide-react";
import { normalizeSelectedWord } from "@/lib/dictionary-provider";
import type {
  DictionaryLanguage,
  DictionaryRequest,
  ReaderDocument,
} from "@/types/reader";

type ReaderViewProps = {
  document: ReaderDocument;
  dictionaryLanguage: DictionaryLanguage;
  initialPageIndex: number;
  isImmersive: boolean;
  onBack: () => void;
  onDictionaryLanguageChange: (language: DictionaryLanguage) => void;
  onProgressChange: (documentId: string, pageIndex: number) => void;
  onToggleImmersive: (isImmersive: boolean) => void;
  onLookupWord: (request: DictionaryRequest) => void;
  onNotice: (message: string) => void;
};

export function ReaderView({
  document,
  dictionaryLanguage,
  initialPageIndex,
  isImmersive,
  onBack,
  onDictionaryLanguageChange,
  onProgressChange,
  onToggleImmersive,
  onLookupWord,
  onNotice,
}: ReaderViewProps) {
  const [fontSize, setFontSize] = useState(19);
  const [pageIndex, setPageIndex] = useState(() =>
    Math.min(
      Math.max(0, initialPageIndex),
      Math.max(0, document.pages.length - 1),
    ),
  );
  const [showSettings, setShowSettings] = useState(false);
  const [isNightMode, setIsNightMode] = useState(false);
  const pendingLookupTimerRef = useRef<number | null>(null);
  const currentPage = document.pages[pageIndex];

  useEffect(
    () => () => {
      if (pendingLookupTimerRef.current !== null) {
        window.clearTimeout(pendingLookupTimerRef.current);
      }
    },
    [],
  );

  if (!currentPage) {
    return (
      <main className="reader-page">
        <button className="back-button" onClick={onBack}>
          <ArrowLeft size={18} />
          <span>Library</span>
        </button>
        <p className="reader-empty-state">
          This PDF page does not contain readable text.
        </p>
      </main>
    );
  }

  function captureSelection() {
    const selection = window.getSelection();
    const selectedText = selection?.toString().trim();
    const word = selectedText ? normalizeSelectedWord(selectedText) : null;
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const ancestor = range?.commonAncestorContainer;
    const selectionElement =
      ancestor?.nodeType === Node.ELEMENT_NODE
        ? (ancestor as Element)
        : ancestor?.parentElement;
    const readerCopy = selectionElement?.closest(".reader-copy");

    if (!word || !range || !readerCopy) {
      if (selectedText && readerCopy) {
        onNotice("Select one English word to look up its meaning.");
      }
      return;
    }

    const rect = range.getBoundingClientRect();
    onLookupWord({
      word,
      language: dictionaryLanguage,
      anchor: {
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        left: rect.left,
      },
    });
  }

  function clearPendingLookup() {
    if (pendingLookupTimerRef.current !== null) {
      window.clearTimeout(pendingLookupTimerRef.current);
      pendingLookupTimerRef.current = null;
    }
  }

  function handleTouchEnd() {
    clearPendingLookup();
    window.setTimeout(captureSelection, 0);
  }

  function handleMouseUp(event: MouseEvent<HTMLDivElement>) {
    clearPendingLookup();
    if (event.detail > 1) return;
    pendingLookupTimerRef.current = window.setTimeout(() => {
      pendingLookupTimerRef.current = null;
      captureSelection();
    }, 500);
  }

  function handleDoubleClick() {
    clearPendingLookup();
    captureSelection();
  }

  function changePage(nextPageIndex: number) {
    const nextIndex = Math.min(
      Math.max(0, nextPageIndex),
      Math.max(0, document.pages.length - 1),
    );
    setPageIndex(nextIndex);
    if (document.source === "pdf") {
      onProgressChange(document.id, nextIndex);
    }
  }

  return (
    <main
      className={`reader-page${isNightMode ? " is-night" : ""}${isImmersive ? " is-immersive" : ""}`}
    >
      <header className="reader-topbar">
        <button className="back-button" onClick={onBack}>
          <ArrowLeft size={18} />
          <span>Library</span>
        </button>
        <div className="reader-book-heading">
          <span className="reader-book-title">{document.title}</span>
          <span className="reader-chapter">
            {document.source === "sample"
              ? "A room of her own"
              : `PDF page ${currentPage.pageNumber}`}
          </span>
        </div>
        <div className="reader-tools">
          <button
            className={`reader-tool-button mobile-reader-tool${isNightMode ? " is-active" : ""}`}
            aria-label={isNightMode ? "Turn off night mode" : "Turn on night mode"}
            aria-pressed={isNightMode}
            onClick={() => setIsNightMode((current) => !current)}
          >
            {isNightMode ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            className="reader-tool-button mobile-reader-tool"
            aria-label={
              isImmersive
                ? "Exit full-screen reading"
                : "Enter full-screen reading"
            }
            aria-pressed={isImmersive}
            onClick={() => onToggleImmersive(!isImmersive)}
          >
            {isImmersive ? <Minimize size={17} /> : <Maximize size={17} />}
          </button>
          <button
            className={`reader-tool-button${showSettings ? " is-active" : ""}`}
            aria-label="Reading settings"
            aria-expanded={showSettings}
            onClick={() => setShowSettings((current) => !current)}
          >
            <Type size={18} />
          </button>
        </div>
      </header>

      {showSettings ? (
        <div className="reading-settings" role="group" aria-label="Reading settings">
          <span>Text size</span>
          <button
            aria-label="Decrease text size"
            disabled={fontSize <= 17}
            onClick={() => setFontSize((size) => Math.max(17, size - 1))}
          >
            <Minus size={15} />
          </button>
          <span className="font-size-value">{fontSize}px</span>
          <button
            aria-label="Increase text size"
            disabled={fontSize >= 24}
            onClick={() => setFontSize((size) => Math.min(24, size + 1))}
          >
            <Plus size={15} />
          </button>
          <span className="settings-divider" />
          <label className="settings-language-control">
            <span>Meaning</span>
            <select
              className="reader-language-select"
              aria-label="Dictionary language"
              value={dictionaryLanguage}
              onChange={(event) => {
                const language = event.target.value;
                if (
                  language === "en" ||
                  language === "hi" ||
                  language === "mr"
                ) {
                  onDictionaryLanguageChange(language);
                }
              }}
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="mr">Marathi</option>
            </select>
          </label>
        </div>
      ) : null}

      <div className="reader-workspace">
        <aside className="reader-margin-note">
          <span className="margin-note-icon">
            <BookOpen size={16} />
          </span>
          <strong>Read gently</strong>
          <span>Select or double-click one English word to see its meaning.</span>
        </aside>

        <article className="reading-paper">
          <div className="paper-meta">
            <span>{document.source === "sample" ? "SAMPLE READING" : "REFLOWED PDF"}</span>
            <span>{currentPage.pageNumber}</span>
          </div>
          <h1>
            {document.source === "sample"
              ? "A room of her own"
              : document.title}
          </h1>
          <p className="chapter-intro">
            {document.source === "sample"
              ? "A small pause before the world asks anything of you."
              : "The text from this PDF page, reflowed for comfortable reading."}
          </p>
          <div
            className="reader-copy"
            style={{ fontSize: `${fontSize}px` }}
            onMouseUp={handleMouseUp}
            onDoubleClick={handleDoubleClick}
            onTouchEnd={handleTouchEnd}
          >
            {currentPage.paragraphs.map((paragraph) => (
              <p
                className="reader-paragraph"
                data-paragraph-id={paragraph.id}
                key={paragraph.id}
              >
                {paragraph.text}
              </p>
            ))}
          </div>
          <div className="paper-endnote">
            <span>—</span>
            <span>{document.source === "sample" ? "A SMARTREADER SAMPLE" : "END OF PAGE"}</span>
            <span>—</span>
          </div>
        </article>
      </div>

      <footer className="reader-progress-footer">
        <div className="reader-progress-meta">
          <span>
            {document.source === "sample"
              ? "Sample chapter"
              : `PDF page ${currentPage.pageNumber}`}
          </span>
          <span>
            {currentPage.pageNumber} / {document.totalPages}
          </span>
        </div>
        <div className="reader-progress-track">
          <span
            style={{
              width: `${(currentPage.pageNumber / document.totalPages) * 100}%`,
            }}
          />
        </div>
        <div className="page-controls" aria-label="PDF page controls">
          <button
            aria-label="Previous page"
            disabled={pageIndex === 0}
            onClick={() => changePage(pageIndex - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            aria-label="Next page"
            disabled={pageIndex >= document.pages.length - 1}
            onClick={() => changePage(pageIndex + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
        {document.source === "sample" ? (
          <button
            className="mark-read-button"
            onClick={() => onNotice("Your reading progress is saved in this demo.")}
          >
            <Check size={15} />
            <span>Saved just now</span>
          </button>
        ) : null}
      </footer>

    </main>
  );
}
