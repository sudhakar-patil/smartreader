"use client";

import { useState, type MouseEvent } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Sparkles,
  Type,
} from "lucide-react";
import { getLanguageName } from "@/lib/demo-content";
import type {
  LanguageCode,
  ReaderDocument,
  TranslationRequest,
} from "@/types/reader";

type ReaderViewProps = {
  document: ReaderDocument;
  language: LanguageCode;
  onLanguageChange: (language: LanguageCode) => void;
  onBack: () => void;
  onTranslate: (request: TranslationRequest) => void;
  onNotice: (message: string) => void;
};

type TranslateAction = {
  top: number;
  left: number;
  request: TranslationRequest;
};

export function ReaderView({
  document,
  language,
  onLanguageChange,
  onBack,
  onTranslate,
  onNotice,
}: ReaderViewProps) {
  const [fontSize, setFontSize] = useState(19);
  const [pageIndex, setPageIndex] = useState(0);
  const [translateAction, setTranslateAction] = useState<TranslateAction | null>(
    null,
  );
  const [showSettings, setShowSettings] = useState(false);
  const currentPage = document.pages[pageIndex];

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
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const ancestor = range?.commonAncestorContainer;
    const selectionElement =
      ancestor?.nodeType === Node.ELEMENT_NODE
        ? (ancestor as Element)
        : ancestor?.parentElement;
    const readerCopy = selectionElement?.closest(".reader-copy");

    if (!selectedText || !range || !readerCopy) {
      setTranslateAction(null);
      return;
    }

    const rect = range.getBoundingClientRect();
    const selectedParagraphs = Array.from(
      readerCopy.querySelectorAll<HTMLElement>("[data-paragraph-id]"),
    ).filter((paragraph) => range.intersectsNode(paragraph));
    const context = selectedParagraphs
      .map((paragraph) => paragraph.textContent?.trim())
      .filter((text): text is string => Boolean(text))
      .join(" ");

    if (!context) {
      setTranslateAction(null);
      return;
    }

    setTranslateAction({
      top: Math.max(12, rect.top - 48),
      left: Math.min(
        Math.max(12, rect.left + rect.width / 2 - 65),
        window.innerWidth - 142,
      ),
      request: {
        selectedText,
        context,
      },
    });
  }

  function handleMouseUp(event: MouseEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest(".translate-selection")) return;
    captureSelection();
  }

  function handleTouchEnd() {
    window.setTimeout(captureSelection, 0);
  }

  function startTranslation() {
    if (!translateAction) return;
    onTranslate(translateAction.request);
    setTranslateAction(null);
  }

  return (
    <main className="reader-page">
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
          <label className="reader-language-select">
            <span className="sr-only">Translation language</span>
            <select
              value={language}
              onChange={(event) =>
                onLanguageChange(event.target.value as LanguageCode)
              }
            >
              <option value="hi">हिन्दी</option>
              <option value="mr">मराठी</option>
            </select>
          </label>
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
          <span className="settings-language">
            <Sparkles size={14} />
            {getLanguageName(language)} translations
          </span>
        </div>
      ) : null}

      <div className="reader-workspace">
        <aside className="reader-margin-note">
          <span className="margin-note-icon">
            <BookOpen size={16} />
          </span>
          <strong>Read gently</strong>
          <span>Select a sentence, then choose Translate.</span>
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
            onClick={() => {
              setPageIndex((index) => index - 1);
              setTranslateAction(null);
            }}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            aria-label="Next page"
            disabled={pageIndex >= document.pages.length - 1}
            onClick={() => {
              setPageIndex((index) => index + 1);
              setTranslateAction(null);
            }}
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

      {translateAction ? (
        <button
          className="translate-selection"
          style={{ top: translateAction.top, left: translateAction.left }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={startTranslation}
        >
          <Sparkles size={15} />
          Translate
        </button>
      ) : null}
    </main>
  );
}
