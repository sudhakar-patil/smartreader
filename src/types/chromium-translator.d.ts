import type { LanguageCode } from "@/types/reader";

export type ChromiumTranslatorAvailability =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable";

export type ChromiumTranslatorProgressEvent = Event & {
  loaded: number;
};

export type ChromiumTranslatorMonitor = {
  addEventListener(
    type: "downloadprogress",
    listener: (event: ChromiumTranslatorProgressEvent) => void,
  ): void;
};

export type ChromiumTranslatorInstance = {
  readonly inputQuota: number;
  measureInputUsage(text: string): Promise<number>;
  translate(text: string): Promise<string>;
  destroy(): void;
};

export type ChromiumTranslatorOptions = {
  sourceLanguage: "en";
  targetLanguage: LanguageCode;
};

export type ChromiumTranslatorFactory = {
  availability(
    options: ChromiumTranslatorOptions,
  ): Promise<ChromiumTranslatorAvailability>;
  create(
    options: ChromiumTranslatorOptions & {
      monitor?: (monitor: ChromiumTranslatorMonitor) => void;
    },
  ): Promise<ChromiumTranslatorInstance>;
};

declare global {
  interface Window {
    Translator?: ChromiumTranslatorFactory;
  }
}

export {};
