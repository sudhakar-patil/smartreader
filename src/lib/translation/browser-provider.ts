import type { LanguageCode } from "@/types/reader";
import type {
  ChromiumTranslatorAvailability,
  ChromiumTranslatorInstance,
} from "@/types/chromium-translator";

const MAX_TRANSLATION_CHARACTERS = 5000;

type StatusListener = (message: string) => void;

function abortError() {
  return new DOMException("Translation was cancelled.", "AbortError");
}

function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw abortError();
}

function waitForAbort<T>(promise: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }

    const onAbort = () => {
      signal.removeEventListener("abort", onAbort);
      reject(abortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function languageName(language: LanguageCode) {
  return language === "hi" ? "Hindi" : "Marathi";
}

function errorName(error: unknown) {
  return typeof error === "object" && error !== null && "name" in error
    ? error.name
    : undefined;
}

function creationErrorMessage(error: unknown, language: LanguageCode) {
  switch (errorName(error)) {
    case "NotAllowedError":
      return "Chrome needs your Translate button click to prepare the model. Please try again.";
    case "NotSupportedError":
      return `This device cannot run the on-device ${languageName(language)} translator.`;
    default:
      return `Could not prepare the ${languageName(language)} translation model. Check your connection and available device storage, then try again.`;
  }
}

async function inputUsage(
  translator: ChromiumTranslatorInstance,
  text: string,
) {
  const usage = await translator.measureInputUsage(text);
  if (!Number.isFinite(usage) || usage < 0) {
    throw new Error("The browser returned an invalid translation input quota.");
  }
  return usage;
}

async function splitToInputQuota(
  text: string,
  translator: ChromiumTranslatorInstance,
  signal: AbortSignal,
) {
  const quota = translator.inputQuota;
  if (quota === Infinity) return [text];
  if (!Number.isFinite(quota) || quota <= 0) {
    throw new Error("This browser did not provide a usable translation input quota.");
  }

  if ((await inputUsage(translator, text)) <= quota) return [text];

  const sentenceSegmenter = new Intl.Segmenter("en", {
    granularity: "sentence",
  });
  const wordSegmenter = new Intl.Segmenter("en", { granularity: "word" });
  const chunks: string[] = [];
  let current = "";

  async function appendWords(sentence: string) {
    for (const { segment } of wordSegmenter.segment(sentence)) {
      throwIfAborted(signal);
      const candidate = current + segment;
      if ((await inputUsage(translator, candidate)) <= quota) {
        current = candidate;
        continue;
      }

      if (!current) {
        throw new Error(
          "A word in this selection exceeds the browser’s translation input limit.",
        );
      }

      chunks.push(current);
      current = segment;
      if ((await inputUsage(translator, current)) > quota) {
        throw new Error(
          "A word in this selection exceeds the browser’s translation input limit.",
        );
      }
    }
  }

  for (const { segment } of sentenceSegmenter.segment(text)) {
    throwIfAborted(signal);
    if ((await inputUsage(translator, current + segment)) <= quota) {
      current += segment;
      continue;
    }

    if (current) {
      chunks.push(current);
      current = "";
    }

    if ((await inputUsage(translator, segment)) <= quota) {
      current = segment;
    } else {
      await appendWords(segment);
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

function joinTranslations(parts: string[]) {
  return parts.reduce((result, part) => {
    const next = part.trim();
    if (!result) return next;
    return `${result}${/\s$/u.test(result) || /^\s/u.test(next) ? "" : " "}${next}`;
  }, "");
}

export async function translateOnDevice(
  text: string,
  language: LanguageCode,
  signal: AbortSignal,
  onStatus: StatusListener,
) {
  const normalizedText = text.trim();
  if (!normalizedText) {
    throw new Error("Select some English text before translating.");
  }
  if (normalizedText.length > MAX_TRANSLATION_CHARACTERS) {
    throw new Error(
      `Select a shorter passage (up to ${MAX_TRANSLATION_CHARACTERS} characters).`,
    );
  }

  const factory = window.Translator;
  if (!factory) {
    throw new Error(
      "On-device translation is not supported in this browser. Open SmartReader in a current Chrome or compatible Edge browser to translate into Hindi or Marathi.",
    );
  }

  throwIfAborted(signal);
  onStatus("Checking on-device translation support…");
  const availabilityTimeout = AbortSignal.timeout(15_000);
  let availability: ChromiumTranslatorAvailability;
  try {
    availability = await waitForAbort(
      factory.availability({
        sourceLanguage: "en",
        targetLanguage: language,
      }),
      AbortSignal.any([signal, availabilityTimeout]),
    );
  } catch {
    if (signal.aborted) throw abortError();
    if (availabilityTimeout.aborted) {
      throw new Error(
        "Chrome’s on-device translator did not respond. Check your browser and try again.",
      );
    }
    throw new Error(
      "Chrome could not check translation support. Update your browser and try again.",
    );
  }
  throwIfAborted(signal);

  if (availability === "unavailable") {
    throw new Error(
      `This browser or device cannot provide on-device ${languageName(language)} translation.`,
    );
  }

  if (availability === "downloadable" || availability === "downloading") {
    onStatus(`Preparing the ${languageName(language)} model on this device…`);
  }

  const creation = factory.create({
    sourceLanguage: "en",
    targetLanguage: language,
    monitor: (monitor) => {
      monitor.addEventListener("downloadprogress", (event) => {
        const percent = Math.round(event.loaded * 100);
        onStatus(
          `Downloading the ${languageName(language)} model… ${percent}%`,
        );
      });
    },
  });

  let translator: ChromiumTranslatorInstance;
  try {
    translator = await waitForAbort(creation, signal);
  } catch (error) {
    if (signal.aborted) {
      void creation.then(
        (instance) => instance.destroy(),
        () => undefined,
      );
      throw abortError();
    }
    throw new Error(creationErrorMessage(error, language));
  }

  const destroyOnAbort = () => translator.destroy();
  signal.addEventListener("abort", destroyOnAbort, { once: true });

  try {
    throwIfAborted(signal);
    const chunks = await splitToInputQuota(normalizedText, translator, signal);
    const translations: string[] = [];

    for (const [index, chunk] of chunks.entries()) {
      throwIfAborted(signal);
      onStatus(
        chunks.length > 1
          ? `Translating passage (${index + 1} of ${chunks.length})…`
          : "Translating on this device…",
      );
      const translated = await translator.translate(chunk);
      if (!translated.trim()) {
        throw new Error("The on-device translator returned no translated text.");
      }
      translations.push(translated);
    }

    return joinTranslations(translations);
  } finally {
    signal.removeEventListener("abort", destroyOnAbort);
    translator.destroy();
  }
}
