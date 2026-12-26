import type {
  DictionaryLookup,
  DictionarySense,
  EnglishDictionaryEntry,
} from "@/types/dictionary";
import type { DictionaryLanguage } from "@/types/reader";

type JsonObject = Record<string, unknown>;

const dictionaryCache = new Map<string, DictionaryLookup>();

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeSelectedWord(text: string) {
  const word = text
    .trim()
    .replace(/^[^A-Za-z]+|[^A-Za-z]+$/gu, "");
  return /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/u.test(word) ? word : null;
}

function parseDictionaryEntry(payload: unknown): EnglishDictionaryEntry {
  if (!Array.isArray(payload)) {
    throw new Error("The English dictionary returned an invalid response.");
  }

  let phonetic: string | undefined;
  const senses: DictionarySense[] = [];

  for (const entry of payload) {
    if (!isObject(entry)) continue;

    if (!phonetic && typeof entry.phonetic === "string") {
      phonetic = entry.phonetic;
    }

    if (!phonetic && Array.isArray(entry.phonetics)) {
      for (const pronunciation of entry.phonetics) {
        if (isObject(pronunciation) && typeof pronunciation.text === "string") {
          phonetic = pronunciation.text;
          break;
        }
      }
    }

    if (!Array.isArray(entry.meanings)) continue;
    for (const meaning of entry.meanings) {
      if (!isObject(meaning) || !Array.isArray(meaning.definitions)) continue;
      const partOfSpeech =
        typeof meaning.partOfSpeech === "string"
          ? meaning.partOfSpeech
          : "Meaning";

      for (const definition of meaning.definitions) {
        if (
          !isObject(definition) ||
          typeof definition.definition !== "string" ||
          !definition.definition.trim()
        ) {
          continue;
        }

        senses.push({
          partOfSpeech,
          definition: definition.definition,
          ...(typeof definition.example === "string"
            ? { example: definition.example }
            : {}),
        });
      }
    }
  }

  return { phonetic, senses: senses.slice(0, 5) };
}

async function fetchDefinition(word: string, signal: AbortSignal) {
  const response = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    { signal },
  );

  if (response.status === 404) {
    return { senses: [] } satisfies EnglishDictionaryEntry;
  }
  if (!response.ok) {
    throw new Error(
      `The English dictionary request failed (HTTP ${response.status}).`,
    );
  }

  return parseDictionaryEntry(await response.json());
}

async function fetchWordMeaning(
  word: string,
  language: "hi" | "mr",
  signal: AbortSignal,
) {
  const url = new URL("https://api.mymemory.translated.net/get");
  url.searchParams.set("q", word);
  url.searchParams.set("langpair", `en|${language}`);

  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(
      `The ${language === "hi" ? "Hindi" : "Marathi"} meaning request failed ` +
        `(HTTP ${response.status}).`,
    );
  }

  const payload: unknown = await response.json();
  if (!isObject(payload) || !isObject(payload.responseData)) {
    throw new Error("The word-meaning service returned an invalid response.");
  }

  if (payload.responseStatus !== 200 && payload.responseStatus !== "200") {
    const details =
      typeof payload.responseDetails === "string"
        ? payload.responseDetails
        : "";
    throw new Error(
      details || "The word-meaning service could not find a result.",
    );
  }

  const translatedText = payload.responseData.translatedText;
  if (typeof translatedText !== "string" || !translatedText.trim()) {
    throw new Error("The word-meaning service returned an empty result.");
  }

  return translatedText;
}

export async function lookupWord(
  word: string,
  language: DictionaryLanguage,
  signal: AbortSignal,
): Promise<DictionaryLookup> {
  if (signal.aborted) {
    throw new DOMException("Lookup was cancelled.", "AbortError");
  }

  const normalizedWord = normalizeSelectedWord(word);
  if (!normalizedWord || normalizedWord.length > 80) {
    throw new Error("Select one English word to look up its meaning.");
  }

  const cacheKey = `${language}:${normalizedWord.toLowerCase()}`;
  const cached = dictionaryCache.get(cacheKey);
  if (cached) return { ...cached, word: normalizedWord };

  const timeout = AbortSignal.timeout(12_000);
  const requestSignal = AbortSignal.any([signal, timeout]);

  try {
    const result: DictionaryLookup =
      language === "en"
        ? {
            word: normalizedWord,
            language,
            entry: await fetchDefinition(normalizedWord, requestSignal),
          }
        : {
            word: normalizedWord,
            language,
            meaning: await fetchWordMeaning(
              normalizedWord,
              language,
              requestSignal,
            ),
          };

    if (signal.aborted) {
      throw new DOMException("Lookup was cancelled.", "AbortError");
    }
    dictionaryCache.set(cacheKey, result);
    return result;
  } catch (error) {
    if (signal.aborted) {
      throw new DOMException("Lookup was cancelled.", "AbortError");
    }
    if (timeout.aborted) {
      throw new Error(
        "Word lookup took too long. Check your connection and try again.",
      );
    }
    if (error instanceof TypeError) {
      throw new Error(
        "Could not connect to the dictionary service. Check your internet connection and try again.",
      );
    }
    throw error;
  }
}
