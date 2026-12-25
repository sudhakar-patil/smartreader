"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  FileText,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Sparkles,
  Upload,
} from "lucide-react";
import type { LanguageCode, ReaderDocument } from "@/types/reader";

type LibraryViewProps = {
  language: LanguageCode;
  documents: ReaderDocument[];
  isImporting: boolean;
  importStatus: string;
  onLanguageChange: (language: LanguageCode) => void;
  onOpenReader: (documentId: string) => void;
  onUpload: () => void;
  onAddLink: (url: string) => Promise<void>;
};

export function LibraryView({
  language,
  documents,
  isImporting,
  importStatus,
  onLanguageChange,
  onOpenReader,
  onUpload,
  onAddLink,
}: LibraryViewProps) {
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedLink = link.trim();

    if (!trimmedLink) {
      setLinkError("Paste a PDF link to continue.");
      return;
    }

    try {
      await onAddLink(trimmedLink);
      setLinkError("");
      setLink("");
    } catch (error) {
      setLinkError(
        error instanceof Error
          ? error.message
          : "Could not import this PDF link. Try uploading the file instead.",
      );
    }
  }

  return (
    <main className="library-page">
      <header className="page-topbar">
        <div>
          <span className="eyebrow">YOUR READING SPACE</span>
          <h1>Your library</h1>
        </div>
        <div className="topbar-actions">
          <label className="language-control">
            <span className="language-control-label">Translation language</span>
            <select
              aria-label="Default translation language"
              value={language}
              onChange={(event) =>
                onLanguageChange(event.target.value as LanguageCode)
              }
            >
              <option value="hi">हिन्दी Hindi</option>
              <option value="mr">मराठी Marathi</option>
            </select>
          </label>
          <div className="profile-avatar" aria-label="Reader profile">
            R
          </div>
        </div>
      </header>

      <section className="welcome-banner">
        <div className="welcome-copy">
          <span className="welcome-kicker">
            <Sparkles size={15} strokeWidth={1.8} />
            A calmer way to read
          </span>
          <h2>Make room for a new story.</h2>
          <p>
            Bring an English PDF. Read at your own pace, with Hindi or Marathi
            close at hand.
          </p>
          <div className="welcome-language">
            <span className="language-dot" />
            Your translations are set to{" "}
            <strong>{language === "hi" ? "Hindi" : "Marathi"}</strong>
          </div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-sun" />
          <div className="art-leaf art-leaf-one" />
          <div className="art-leaf art-leaf-two" />
          <div className="art-book">
            <span />
            <span />
            <span />
          </div>
          <div className="art-shadow" />
        </div>
      </section>

      <section className="import-section" aria-labelledby="import-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">GET STARTED</span>
            <h2 id="import-title">Bring your next read</h2>
          </div>
          <span className="private-note">
            <LockKeyhole size={14} />
            Your files stay yours
          </span>
        </div>

        <div className="import-grid">
          <button
            className="import-card upload-card"
            onClick={onUpload}
            disabled={isImporting}
          >
            <span className="import-icon upload-icon">
              {isImporting ? (
                <LoaderCircle className="spin-icon" size={20} />
              ) : (
                <Upload size={20} strokeWidth={1.8} />
              )}
            </span>
            <span className="import-card-copy">
              <strong>Upload a PDF</strong>
              <span>Choose a file from your device</span>
            </span>
            <ArrowRight className="import-arrow" size={18} />
          </button>

          <form
            className="import-card link-card"
            onSubmit={handleSubmit}
            aria-busy={isImporting}
          >
            <span className="import-icon link-icon">
              <Link2 size={20} strokeWidth={1.8} />
            </span>
            <span className="link-input-wrap">
              <label htmlFor="pdf-link">Paste a PDF link</label>
              <span className="link-input-row">
                <input
                  id="pdf-link"
                  type="url"
                  inputMode="url"
                  placeholder="https://example.com/book.pdf"
                  value={link}
                  disabled={isImporting}
                  onChange={(event) => {
                    setLink(event.target.value);
                    if (linkError) setLinkError("");
                  }}
                  aria-describedby={linkError ? "link-error" : undefined}
                />
                <button
                  className="link-submit"
                  type="submit"
                  aria-label="Add PDF link"
                  disabled={isImporting}
                >
                  {isImporting ? (
                    <LoaderCircle className="spin-icon" size={16} />
                  ) : (
                    <ArrowRight size={17} />
                  )}
                </button>
              </span>
              {linkError ? (
                <span className="field-error" id="link-error" role="alert">
                  {linkError}
                </span>
              ) : null}
            </span>
          </form>
        </div>
        {isImporting ? (
          <p className="import-status" role="status" aria-live="polite">
            <LoaderCircle className="spin-icon" size={15} />
            {importStatus}
          </p>
        ) : null}
      </section>

      <section className="continue-section" aria-labelledby="continue-title">
        <div className="section-heading continue-heading">
          <div>
            <span className="eyebrow">PICK UP WHERE YOU LEFT OFF</span>
            <h2 id="continue-title">A little more, at your pace.</h2>
          </div>
          {documents.length > 1 ? (
            <span className="document-count">{documents.length} books</span>
          ) : null}
        </div>

        <div className="document-list">
          {documents.map((document) => {
            const isSample = document.source === "sample";
            return (
              <article className="continue-card" key={document.id}>
                <button
                  className={`book-cover${isSample ? "" : " pdf-cover"}`}
                  onClick={() => onOpenReader(document.id)}
                  aria-label={`Open ${document.title}`}
                >
                  <span className="cover-orbit" />
                  <span className="cover-label">
                    {isSample ? "A SMARTREADER SAMPLE" : "YOUR PDF"}
                  </span>
                  <span className="cover-title">{document.title}</span>
                  <BookOpen size={23} strokeWidth={1.4} className="cover-mark" />
                </button>
                <div className="continue-details">
                  <span className="book-status">
                    <span className="status-dot" />
                    {isSample ? "SAMPLE READING" : `PDF · ${document.totalPages} PAGES`}
                  </span>
                  <h3>{document.title}</h3>
                  <p>{document.subtitle}</p>
                  <div className="reading-progress">
                    <span className="progress-track">
                      <span style={{ width: isSample ? "27%" : "0%" }} />
                    </span>
                    <span>
                      {isSample
                        ? "12 of 48 pages"
                        : `${document.totalPages} pages · Ready to read`}
                    </span>
                  </div>
                </div>
                <button
                  className="continue-button"
                  onClick={() => onOpenReader(document.id)}
                >
                  <span>{isSample ? "Continue reading" : "Open PDF"}</span>
                  <ArrowRight size={17} />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <footer className="library-footer">
        <span>
          <Check size={14} />
          Thoughtful reading, one page at a time
        </span>
        <span className="footer-note">
          <FileText size={14} />
          PDF text is extracted on your device
        </span>
      </footer>
    </main>
  );
}
