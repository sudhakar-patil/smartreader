"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import {
  Check,
  Copy,
  Headphones,
  Languages,
  LoaderCircle,
  RotateCcw,
  X,
} from "lucide-react";
import { getLanguageName } from "@/lib/demo-content";
import type { LanguageCode } from "@/types/reader";

type TranslationSheetProps = {
  language: LanguageCode;
  context: string;
  selectedText: string;
  status: "loading" | "ready" | "error";
  loadingMessage?: string;
  translation: string;
  error?: string;
  onClose: () => void;
  onNotice: (message: string) => void;
  onRetry?: () => void;
};

export function TranslationSheet({
  language,
  context,
  selectedText,
  status,
  loadingMessage,
  translation,
  error,
  onClose,
  onNotice,
  onRetry,
}: TranslationSheetProps) {
  const dragStartY = useRef<number | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function startSheetDrag(event: PointerEvent<HTMLDivElement>) {
    dragStartY.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function finishSheetDrag(event: PointerEvent<HTMLDivElement>) {
    if (dragStartY.current !== null && event.clientY - dragStartY.current > 72) {
      onClose();
    }
    dragStartY.current = null;
  }

  async function copyTranslation() {
    if (status !== "ready") return;
    try {
      await navigator.clipboard.writeText(translation);
      onNotice("Translation copied to your clipboard.");
    } catch {
      onNotice("Clipboard access isn’t available in this browser.");
    }
  }

  function readTranslation() {
    if (status !== "ready") return;
    if (!("speechSynthesis" in window)) {
      onNotice("Read aloud isn’t supported in this browser.");
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(translation);
    utterance.lang = language === "hi" ? "hi-IN" : "mr-IN";
    window.speechSynthesis.speak(utterance);
  }

  return (
    <div className="translation-overlay" onMouseDown={onClose}>
      <section
        className="translation-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="translation-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div
          className="sheet-drag-handle"
          aria-hidden="true"
          onPointerDown={startSheetDrag}
          onPointerUp={finishSheetDrag}
          onPointerCancel={() => {
            dragStartY.current = null;
          }}
        >
          <span />
        </div>
        <header className="sheet-header">
          <div className="sheet-title-group">
            <span className="sheet-icon">
              <Languages size={18} />
            </span>
            <div>
              <span className="eyebrow">YOUR READING COMPANION</span>
              <h2 id="translation-title">{getLanguageName(language)} translation</h2>
            </div>
          </div>
          <button
            className="sheet-close"
            aria-label="Close translation"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>

        <div className="sheet-content">
          <div className="original-text">
            <div className="text-label">
              <span>ENGLISH · FULL CONTEXT</span>
              <span className="selection-count">
                {selectedText.trim().split(/\s+/).length} words selected
              </span>
            </div>
            <p>{context}</p>
            <span className="selected-phrase">“{selectedText}”</span>
          </div>

          <div className="translated-text">
            <div className="text-label">
              <span>{language === "hi" ? "हिन्दी" : "मराठी"}</span>
              <span className="preview-label">
                {status === "ready" ? "LIVE" : status === "loading" ? "…" : "ERROR"}
              </span>
            </div>
            {status === "loading" ? (
              <div className="translation-loading" role="status" aria-live="polite">
                <LoaderCircle className="spin-icon" size={18} />
                {loadingMessage ?? "Translating on this device…"}
              </div>
            ) : status === "error" ? (
              <div className="translation-error" role="alert">
                <p>{error ?? "Translation failed. Please try again."}</p>
                {onRetry ? (
                  <button className="translation-retry" onClick={onRetry}>
                    <RotateCcw size={14} />
                    Try again
                  </button>
                ) : null}
              </div>
            ) : (
              <p lang={language === "hi" ? "hi" : "mr"}>{translation}</p>
            )}
          </div>

          <p className="translation-footnote">
            Your PDF and selected text stay on this device. Chrome may download its translation model the first time.
          </p>
        </div>

        <footer className="sheet-actions">
          <button
            className="sheet-action-button"
            onClick={readTranslation}
            disabled={status !== "ready"}
          >
            <Headphones size={17} />
            Listen
          </button>
          <button
            className="sheet-action-button copy-action"
            onClick={copyTranslation}
            disabled={status !== "ready"}
          >
            <Copy size={16} />
            Copy
          </button>
          <button className="sheet-done-button" onClick={onClose}>
            <Check size={16} />
            Done
          </button>
        </footer>
      </section>
    </div>
  );
}
