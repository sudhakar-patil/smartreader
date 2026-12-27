"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { DictionaryLookup } from "@/types/dictionary";
import type { DictionaryRequest } from "@/types/reader";

type DictionaryCalloutProps = {
  request: DictionaryRequest;
  status: "loading" | "ready" | "error";
  result?: DictionaryLookup;
  error?: string;
  onClose: () => void;
};

export function DictionaryCallout({
  request,
  status,
  result,
  error,
  onClose,
}: DictionaryCalloutProps) {
  const calloutRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const prefersReducedMotion = useReducedMotion();
  let meaning: string | null = null;
  if (status === "error") {
    meaning = error || "Lookup failed.";
  } else if (status === "ready" && result) {
    meaning =
      result.language === "en"
        ? result.entry.senses[0]?.definition || "No definition found."
        : result.meaning;
  }

  useLayoutEffect(() => {
    const callout = calloutRef.current;
    if (!callout || !meaning) return;

    const bounds = callout.getBoundingClientRect();
    const margin = 12;
    const maxLeft = Math.max(margin, window.innerWidth - bounds.width - margin);
    const anchorCenter =
      request.anchor.left +
      (request.anchor.right - request.anchor.left) / 2;
    const left = Math.min(
      Math.max(margin, anchorCenter - bounds.width / 2),
      maxLeft,
    );
    const below = request.anchor.bottom + 9;
    const preferredTop =
      below + bounds.height <= window.innerHeight - margin
        ? below
        : request.anchor.top - bounds.height - 9;
    const maxTop = Math.max(margin, window.innerHeight - bounds.height - margin);
    const top = Math.min(Math.max(margin, preferredTop), maxTop);

    setPosition({ top, left });
  }, [meaning, request.anchor]);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !calloutRef.current?.contains(event.target)
      ) {
        onClose();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", onClose);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", onClose);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  if (!meaning || status === "loading") return null;

  return (
    <motion.div
      ref={calloutRef}
      className={`dictionary-callout${status === "error" ? " is-error" : ""}`}
      style={{ top: position.top, left: position.left }}
      role={status === "error" ? "alert" : "status"}
      aria-live="polite"
      initial={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: 8, scale: 0.96 }
      }
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: -6, scale: 0.98 }
      }
      transition={
        prefersReducedMotion
          ? { duration: 0.12 }
          : { type: "spring", stiffness: 420, damping: 32 }
      }
    >
      <span
        className="dictionary-callout-meaning"
        lang={
          request.language === "en"
            ? "en"
            : request.language === "hi"
              ? "hi"
              : "mr"
        }
      >
        {meaning}
      </span>
    </motion.div>
  );
}
