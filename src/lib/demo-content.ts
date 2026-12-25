import type { LanguageCode, ReaderDocument } from "@/types/reader";

export const DEMO_BOOK = {
  title: "The quiet art of beginning",
  subtitle: "A short story about making space for a new day",
  author: "SmartReader sample",
  chapter: "A room of her own",
  page: 12,
  totalPages: 48,
};

export const DEMO_PARAGRAPHS = [
  {
    id: "morning",
    text: "At first light, Anaya opened the old window and let the morning air drift into the room. The street below was beginning to stir, but the house remained quiet.",
  },
  {
    id: "stillness",
    text: "For a moment, she did nothing at all. She listened to a kettle warming in the kitchen and watched a small patch of sunlight move slowly across the floor.",
  },
  {
    id: "beginning",
    text: "She had spent months waiting for the perfect time to begin. That morning, she understood that a beginning did not need to be grand. It only needed to be hers.",
  },
  {
    id: "notebook",
    text: "Anaya found a blank notebook on the shelf. On its first page she wrote one sentence, then another. Outside, the city was fully awake; inside, her day had just begun.",
  },
] as const;

export const DEMO_DOCUMENT: ReaderDocument = {
  id: "sample-story",
  title: DEMO_BOOK.title,
  subtitle: DEMO_BOOK.subtitle,
  source: "sample",
  totalPages: DEMO_BOOK.totalPages,
  pages: [
    {
      pageNumber: DEMO_BOOK.page,
      paragraphs: DEMO_PARAGRAPHS.map((paragraph) => ({
        ...paragraph,
        pageNumber: DEMO_BOOK.page,
      })),
    },
  ],
};

export function getLanguageName(language: LanguageCode) {
  return language === "hi" ? "Hindi" : "Marathi";
}
