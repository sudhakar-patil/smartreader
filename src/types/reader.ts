export type LanguageCode = "hi" | "mr";

export type TranslationRequest = {
  selectedText: string;
  context: string;
};

export type ReaderParagraph = {
  id: string;
  text: string;
  pageNumber: number;
};

export type ReaderPage = {
  pageNumber: number;
  paragraphs: ReaderParagraph[];
};

export type ReaderDocument = {
  id: string;
  title: string;
  subtitle: string;
  source: "sample" | "pdf";
  totalPages: number;
  pages: ReaderPage[];
};

export type ReaderNotice = {
  message: string;
  kind?: "success" | "info";
};
