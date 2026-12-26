export type DictionarySense = {
  partOfSpeech: string;
  definition: string;
  example?: string;
};

export type EnglishDictionaryEntry = {
  phonetic?: string;
  senses: DictionarySense[];
};

export type DictionaryLookup =
  | {
      word: string;
      language: "en";
      entry: EnglishDictionaryEntry;
    }
  | {
      word: string;
      language: "hi" | "mr";
      meaning: string;
    };
