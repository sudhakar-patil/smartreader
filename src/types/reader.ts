export type DictionaryLanguage = "en" | "hi" | "mr";

export type DictionaryAnchor = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type DictionaryRequest = {
  word: string;
  language: DictionaryLanguage;
  anchor: DictionaryAnchor;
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
