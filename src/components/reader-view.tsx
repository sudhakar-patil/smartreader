"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent,
  type TouchEvent,
} from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minus,
  Minimize,
  Palette,
  Plus,
  Type,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { normalizeSelectedWord } from "@/lib/dictionary-provider";
import type {
  DictionaryLanguage,
  DictionaryRequest,
  ReaderDocument,
} from "@/types/reader";

const readerThemes = [
  { id: "paper", label: "Warm paper", color: "#f6efe2" },
  { id: "sage", label: "Soft sage", color: "#edf1e8" },
  { id: "sepia", label: "Sepia", color: "#f0e2c9" },
  { id: "lavender", label: "Lavender", color: "#ece6f6" },
  { id: "night", label: "Night", color: "#222a25" },
] as const;

type ReaderTheme = (typeof readerThemes)[number]["id"];
const readerThemeStorageKey = "smartreader-reader-theme";

const readerFonts = [
  { id: "georgia", label: "Georgia" },
  { id: "literata", label: "Literata" },
  { id: "lora", label: "Lora" },
  { id: "merriweather", label: "Merriweather" },
] as const;

type ReaderFont = (typeof readerFonts)[number]["id"];
const readerFontStorageKey = "smartreader-reader-font";

function isReaderFont(value: string | null): value is ReaderFont {
  return readerFonts.some((font) => font.id === value);
}

const readerFontChangeEvent = "smartreader-reader-font-change";

function subscribeToReaderFont(onChange: () => void) {
  window.addEventListener(readerFontChangeEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(readerFontChangeEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getReaderFontSnapshot(): ReaderFont {
  const savedFont = window.localStorage.getItem(readerFontStorageKey);
  return isReaderFont(savedFont) ? savedFont : "georgia";
}

function getServerReaderFontSnapshot(): ReaderFont {
  return "georgia";
}
const pageThemeStorageKey = "smartreader-page-theme";
const readerThemeChangeEvent = "smartreader-reader-theme-change";

function isReaderTheme(value: string | null): value is ReaderTheme {
  return readerThemes.some((theme) => theme.id === value);
}

function subscribeToReaderTheme(onChange: () => void) {
  window.addEventListener(readerThemeChangeEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(readerThemeChangeEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getReaderThemeSnapshot(): ReaderTheme {
  const savedTheme = window.localStorage.getItem(readerThemeStorageKey);
  return isReaderTheme(savedTheme) ? savedTheme : "paper";
}

function getPageThemeSnapshot(): ReaderTheme {
  const savedTheme = window.localStorage.getItem(pageThemeStorageKey);
  return isReaderTheme(savedTheme) ? savedTheme : getReaderThemeSnapshot();
}

function getServerReaderThemeSnapshot(): ReaderTheme {
  return "paper";
}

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
  const fontFamily = useSyncExternalStore(
    subscribeToReaderFont,
    getReaderFontSnapshot,
    getServerReaderFontSnapshot,
  );
  const [pageIndex, setPageIndex] = useState(() =>
    Math.min(
      Math.max(0, initialPageIndex),
      Math.max(0, document.pages.length - 1),
    ),
  );
  const [showSettings, setShowSettings] = useState(false);
  const readerTheme = useSyncExternalStore(
    subscribeToReaderTheme,
    getReaderThemeSnapshot,
    getServerReaderThemeSnapshot,
  );
  const pageTheme = useSyncExternalStore(
    subscribeToReaderTheme,
    getPageThemeSnapshot,
    getServerReaderThemeSnapshot,
  );
  const prefersReducedMotion = useReducedMotion();
  const [showQuickFontSlider, setShowQuickFontSlider] = useState(false);
  const [showImmersiveExit, setShowImmersiveExit] = useState(false);
  const [pageTurnDirection, setPageTurnDirection] = useState<
    "next" | "previous" | null
  >(null);
  const pendingLookupTimerRef = useRef<number | null>(null);
  const pageTurnTimerRef = useRef<number | null>(null);
  const fontHoldTimerRef = useRef<number | null>(null);
  const immersiveExitTimerRef = useRef<number | null>(null);
  const suppressFontClickRef = useRef(false);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    selection: string;
  } | null>(null);
  const currentPage = document.pages[pageIndex];

  useEffect(() => {
    window.document.documentElement.dataset.readerTheme = readerTheme;
    return () => {
      if (
        window.document.documentElement.dataset.readerTheme === readerTheme
      ) {
        delete window.document.documentElement.dataset.readerTheme;
      }
    };
  }, [readerTheme]);

  useEffect(
    () => () => {
      if (pendingLookupTimerRef.current !== null) {
        window.clearTimeout(pendingLookupTimerRef.current);
      }
      if (pageTurnTimerRef.current !== null) {
        window.clearTimeout(pageTurnTimerRef.current);
      }
      if (fontHoldTimerRef.current !== null) {
        window.clearTimeout(fontHoldTimerRef.current);
      }
      if (immersiveExitTimerRef.current !== null) {
        window.clearTimeout(immersiveExitTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!showQuickFontSlider) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Element &&
        !event.target.closest(".quick-font-size, .font-size-trigger")
      ) {
        setShowQuickFontSlider(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setShowQuickFontSlider(false);
    }

    window.document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showQuickFontSlider]);

  if (!currentPage) {
    return (
      <main className="reader-page">
        <motion.button
          className="back-button"
          onClick={onBack}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
        >
          <ArrowLeft size={18} />
          <span>Library</span>
        </motion.button>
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

  function captureSelectionAfterTouch() {
    clearPendingLookup();
    window.setTimeout(captureSelection, 0);
  }

  function handleCopyTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }

    const touch = event.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      selection: window.getSelection()?.toString() ?? "",
    };
  }

  function handleCopyTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || event.changedTouches.length !== 1) {
      captureSelectionAfterTouch();
      return;
    }

    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    const selectionChanged =
      (window.getSelection()?.toString() ?? "") !== start.selection;
    if (
      !selectionChanged &&
      Math.abs(deltaX) >= 55 &&
      Math.abs(deltaX) > Math.abs(deltaY) * 1.25
    ) {
      event.preventDefault();
      clearPendingLookup();
      changePage(pageIndex + (deltaX < 0 ? 1 : -1));
      return;
    }

    captureSelectionAfterTouch();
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
    if (nextIndex === pageIndex) return;

    setShowQuickFontSlider(false);
    if (pageTurnTimerRef.current !== null) {
      window.clearTimeout(pageTurnTimerRef.current);
    }
    setPageTurnDirection(nextIndex > pageIndex ? "next" : "previous");
    pageTurnTimerRef.current = window.setTimeout(() => {
      setPageTurnDirection(null);
      pageTurnTimerRef.current = null;
    }, 360);
    setPageIndex(nextIndex);
    if (document.source === "pdf") {
      onProgressChange(document.id, nextIndex);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cycleReaderTheme() {
    const currentThemeIndex = readerThemes.findIndex(
      (theme) => theme.id === readerTheme,
    );
    selectReaderTheme(
      readerThemes[(currentThemeIndex + 1) % readerThemes.length].id,
    );
  }

  function cyclePageTheme() {
    const currentThemeIndex = readerThemes.findIndex(
      (theme) => theme.id === pageTheme,
    );
    selectPageTheme(
      readerThemes[(currentThemeIndex + 1) % readerThemes.length].id,
    );
  }

  function selectReaderTheme(theme: ReaderTheme) {
    window.localStorage.setItem(readerThemeStorageKey, theme);
    window.localStorage.setItem(pageThemeStorageKey, theme);
    window.dispatchEvent(new Event(readerThemeChangeEvent));
  }

  function selectPageTheme(theme: ReaderTheme) {
    window.localStorage.setItem(pageThemeStorageKey, theme);
    window.dispatchEvent(new Event(readerThemeChangeEvent));
  }

  function selectReaderFont(font: ReaderFont) {
    window.localStorage.setItem(readerFontStorageKey, font);
    window.dispatchEvent(new Event(readerFontChangeEvent));
  }

  function startFontSizeHold() {
    if (fontHoldTimerRef.current !== null) {
      window.clearTimeout(fontHoldTimerRef.current);
    }
    suppressFontClickRef.current = false;
    fontHoldTimerRef.current = window.setTimeout(() => {
      fontHoldTimerRef.current = null;
      suppressFontClickRef.current = true;
      setShowSettings(false);
      setShowQuickFontSlider(true);
    }, 450);
  }

  function endFontSizeHold() {
    if (fontHoldTimerRef.current !== null) {
      window.clearTimeout(fontHoldTimerRef.current);
      fontHoldTimerRef.current = null;
    }
  }

  function handleFontSizeButtonClick() {
    if (suppressFontClickRef.current) {
      suppressFontClickRef.current = false;
      return;
    }
    setShowQuickFontSlider(false);
    setShowSettings((current) => !current);
  }

  function revealImmersiveExit() {
    setShowImmersiveExit(true);
    if (immersiveExitTimerRef.current !== null) {
      window.clearTimeout(immersiveExitTimerRef.current);
    }
    immersiveExitTimerRef.current = window.setTimeout(() => {
      setShowImmersiveExit(false);
      immersiveExitTimerRef.current = null;
    }, 3000);
  }

  function handlePaperCornerClick(event: MouseEvent<HTMLElement>) {
    if (event.target instanceof Element && event.target.closest("button")) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const nearHorizontalEdge =
      x <= 36 || bounds.width - x <= 36;
    const nearVerticalEdge = y <= 36 || bounds.height - y <= 36;
    if (nearHorizontalEdge && nearVerticalEdge) cyclePageTheme();
  }

  return (
    <main
      className={`reader-page${isImmersive ? " is-immersive" : ""}`}
      data-theme={readerTheme}
    >
      <header className="reader-topbar">
        <motion.button
          className="back-button"
          onClick={onBack}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
        >
          <ArrowLeft size={18} />
          <span>Library</span>
        </motion.button>
        <div className="reader-book-heading">
          <span className="reader-book-title">{document.title}</span>
          <span className="reader-chapter">
            {document.source === "sample"
              ? "A room of her own"
              : `PDF page ${currentPage.pageNumber}`}
          </span>
        </div>
        <div className="reader-tools">
          <motion.button
            className="reader-tool-button mobile-reader-tool"
            aria-label={`Change reading theme. Current theme: ${readerThemes.find((theme) => theme.id === readerTheme)?.label}`}
            onClick={cycleReaderTheme}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
          >
            <Palette size={17} />
          </motion.button>
          <motion.button
            className="reader-tool-button mobile-reader-tool"
            aria-label={
              isImmersive
                ? "Exit full-screen reading"
                : "Enter full-screen reading"
            }
            aria-pressed={isImmersive}
            onClick={() => {
              setShowSettings(false);
              setShowQuickFontSlider(false);
              onToggleImmersive(!isImmersive);
            }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
          >
            {isImmersive ? <Minimize size={17} /> : <Maximize size={17} />}
          </motion.button>
          <motion.button
            className={`reader-tool-button font-size-trigger reader-toolbar-font-button${showSettings ? " is-active" : ""}`}
            aria-label="Reading settings"
            aria-expanded={showSettings}
            onPointerDown={startFontSizeHold}
            onPointerUp={endFontSizeHold}
            onPointerCancel={() => {
              endFontSizeHold();
              suppressFontClickRef.current = false;
            }}
            onClick={handleFontSizeButtonClick}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
          >
            <Type size={18} />
          </motion.button>
        </div>
      </header>

      {showSettings ? (
        <div className="reading-settings" role="group" aria-label="Reading settings">
          <span>Text size</span>
          <motion.button
            aria-label="Decrease text size"
            disabled={fontSize <= 16}
            onClick={() => setFontSize((size) => Math.max(16, size - 1))}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
          >
            <Minus size={15} />
          </motion.button>
          <span className="font-size-value">{fontSize}px</span>
          <motion.button
            aria-label="Increase text size"
            disabled={fontSize >= 32}
            onClick={() => setFontSize((size) => Math.min(32, size + 1))}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
          >
            <Plus size={15} />
          </motion.button>
          <span className="settings-divider" />
          <div className="theme-picker" role="group" aria-label="Reading theme">
            <span>Page</span>
            {readerThemes.map((theme) => (
              <motion.button
                aria-label={theme.label}
                aria-pressed={readerTheme === theme.id}
                className={`theme-swatch${readerTheme === theme.id ? " is-selected" : ""}`}
                key={theme.id}
                onClick={() => selectReaderTheme(theme.id)}
                style={{ "--swatch-color": theme.color } as CSSProperties}
                title={theme.label}
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
              />
            ))}
          </div>
          <span className="settings-divider" />
          <label className="settings-language-control">
            <span>Font</span>
            <select
              className="reader-language-select"
              aria-label="Reader font"
              value={fontFamily}
              onChange={(event) => {
                const font = event.target.value;
                if (isReaderFont(font)) {
                  selectReaderFont(font);
                }
              }}
            >
              {readerFonts.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </select>
          </label>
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

      {showQuickFontSlider ? (
        <motion.div
          className="quick-font-size"
          role="group"
          aria-label="Quick text size"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? { duration: 0.12 } : undefined}
        >
          <Type size={17} aria-hidden="true" />
          <label className="quick-font-size-slider">
            <span className="sr-only">Text size</span>
            <input
              aria-label="Text size"
              type="range"
              min="16"
              max="32"
              step="1"
              value={fontSize}
              onChange={(event) => setFontSize(Number(event.target.value))}
            />
          </label>
          <output className="quick-font-size-value">{fontSize}px</output>
        </motion.div>
      ) : null}

      {isImmersive ? (
        <div
          className={`immersive-corner-control${showImmersiveExit ? " is-visible" : ""}`}
          onPointerEnter={() => setShowImmersiveExit(true)}
          onPointerLeave={(event) => {
            if (event.pointerType !== "touch") setShowImmersiveExit(false);
          }}
          onTouchStart={revealImmersiveExit}
        >
          <motion.button
            className="immersive-exit-button"
            aria-label="Exit full-screen reading"
            onClick={() => {
              setShowImmersiveExit(false);
              onToggleImmersive(false);
            }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
            type="button"
          >
            <Minimize size={18} />
          </motion.button>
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

        <motion.article
          className="reading-paper"
          data-page-theme={pageTheme}
          data-font={fontFamily}
          key={currentPage.pageNumber}
          initial={
            pageTurnDirection && !prefersReducedMotion
              ? {
                  opacity: 0,
                  x: pageTurnDirection === "next" ? 34 : -34,
                  rotateY: pageTurnDirection === "next" ? -2 : 2,
                }
              : { opacity: 0 }
          }
          animate={{ opacity: 1, x: 0, rotateY: 0 }}
          transition={
            prefersReducedMotion
              ? { duration: 0.12 }
              : { type: "spring", stiffness: 380, damping: 34, mass: 0.8 }
          }
          style={{
            transformOrigin:
              pageTurnDirection === "previous" ? "right center" : "left center",
          }}
          onClick={handlePaperCornerClick}
        >
          <motion.button
            className="paper-theme-corner"
            aria-label={`Change page color. Current color: ${readerThemes.find((theme) => theme.id === pageTheme)?.label}`}
            onClick={cyclePageTheme}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
            title="Change page theme"
            type="button"
          >
            <Palette size={14} />
          </motion.button>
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
            onTouchStart={handleCopyTouchStart}
            onTouchEnd={handleCopyTouchEnd}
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
        </motion.article>
      </div>

      <footer className="reader-progress-footer">
        <div className="reader-progress-meta">
          <span>
            {document.source === "sample"
              ? "Sample chapter"
              : `PDF page ${currentPage.pageNumber}`}
          </span>
          <span>
            <motion.span
              className="page-number"
              key={currentPage.pageNumber}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 7 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.12 }
                  : { type: "spring", stiffness: 420, damping: 32 }
              }
            >
              {currentPage.pageNumber}
            </motion.span>{" "}
            / {document.totalPages}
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
          <motion.button
            className="font-size-trigger footer-font-size-trigger"
            aria-label="Text size. Press and hold for quick adjustment."
            onPointerDown={startFontSizeHold}
            onPointerUp={endFontSizeHold}
            onPointerCancel={() => {
              endFontSizeHold();
              suppressFontClickRef.current = false;
            }}
            onClick={handleFontSizeButtonClick}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
          >
            <Type size={17} />
          </motion.button>
          <motion.button
            aria-label="Previous page"
            disabled={pageIndex === 0}
            onClick={() => changePage(pageIndex - 1)}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
          >
            <ChevronLeft size={16} />
          </motion.button>
          <motion.button
            aria-label="Next page"
            disabled={pageIndex >= document.pages.length - 1}
            onClick={() => changePage(pageIndex + 1)}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
          >
            <ChevronRight size={16} />
          </motion.button>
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
