import type { ReaderDocument } from "@/types/reader";

const DATABASE_NAME = "smartreader-library";
const DATABASE_VERSION = 1;
const DOCUMENT_STORE = "documents";
const PDF_STORE = "pdf-files";

export const MAX_SAVED_PDFS = 5;

type StoredPdfRecord = {
  id: string;
  document: ReaderDocument;
  pageIndex: number;
  updatedAt: number;
};

type StoredPdfFile = {
  id: string;
  file: Blob;
};

export type StoredPdf = Omit<StoredPdfRecord, "id">;

let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.reject(
      new Error("This browser does not support saving PDFs locally."),
    );
  }

  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(DOCUMENT_STORE)) {
        database.createObjectStore(DOCUMENT_STORE, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(PDF_STORE)) {
        database.createObjectStore(PDF_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        databasePromise = undefined;
      };
      resolve(database);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Could not open local PDF storage."));
    };
  });
}

function getDatabase() {
  if (!databasePromise) {
    databasePromise = openDatabase().catch((error: unknown) => {
      databasePromise = undefined;
      throw error;
    });
  }
  return databasePromise;
}

function transactionError(transaction: IDBTransaction, action: string) {
  if (transaction.error?.name === "QuotaExceededError") {
    return new Error(
      "Browser storage is full. Delete a saved PDF and try again.",
    );
  }
  return transaction.error ?? new Error(`${action} failed.`);
}

export async function listStoredPdfs(): Promise<StoredPdf[]> {
  const database = await getDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(DOCUMENT_STORE, "readonly");
    const request = transaction.objectStore(DOCUMENT_STORE).getAll();
    let records: StoredPdfRecord[] = [];

    request.onsuccess = () => {
      records = request.result as StoredPdfRecord[];
    };
    request.onerror = () => reject(request.error ?? transactionError(transaction, "Loading saved PDFs"));
    transaction.oncomplete = () => {
      resolve(
        records
          .sort((left, right) => right.updatedAt - left.updatedAt)
          .map(({ document, pageIndex, updatedAt }) => ({
            document,
            pageIndex,
            updatedAt,
          })),
      );
    };
    transaction.onabort = () =>
      reject(transactionError(transaction, "Loading saved PDFs"));
  });
}

export async function saveImportedPdf(
  document: ReaderDocument,
  file: Blob,
): Promise<void> {
  const database = await getDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(
      [DOCUMENT_STORE, PDF_STORE],
      "readwrite",
    );
    const documents = transaction.objectStore(DOCUMENT_STORE);
    const files = transaction.objectStore(PDF_STORE);
    let explicitError: Error | null = null;

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => {
      reject(explicitError ?? transactionError(transaction, "Saving this PDF"));
    };
    transaction.onabort = () => {
      reject(explicitError ?? transactionError(transaction, "Saving this PDF"));
    };

    const countRequest = documents.count();
    countRequest.onsuccess = () => {
      if (countRequest.result >= MAX_SAVED_PDFS) {
        explicitError = new Error(
          `You can save up to ${MAX_SAVED_PDFS} PDFs in this browser. Delete one to add another.`,
        );
        transaction.abort();
        return;
      }

      const updatedAt = Date.now();
      documents.put({
        id: document.id,
        document,
        pageIndex: 0,
        updatedAt,
      } satisfies StoredPdfRecord);
      files.put({ id: document.id, file } satisfies StoredPdfFile);
    };
  });
}

export async function saveReadingProgress(
  documentId: string,
  pageIndex: number,
): Promise<void> {
  const database = await getDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(DOCUMENT_STORE, "readwrite");
    const documents = transaction.objectStore(DOCUMENT_STORE);
    let explicitError: Error | null = null;

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => {
      reject(
        explicitError ??
          transactionError(transaction, "Saving reading progress"),
      );
    };
    transaction.onabort = () => {
      reject(
        explicitError ??
          transactionError(transaction, "Saving reading progress"),
      );
    };

    const request = documents.get(documentId);
    request.onsuccess = () => {
      const record = request.result as StoredPdfRecord | undefined;
      if (!record) {
        explicitError = new Error("This PDF is no longer saved in your library.");
        transaction.abort();
        return;
      }

      documents.put({ ...record, pageIndex, updatedAt: Date.now() });
    };
  });
}

export async function deleteStoredPdf(documentId: string): Promise<void> {
  const database = await getDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(
      [DOCUMENT_STORE, PDF_STORE],
      "readwrite",
    );
    transaction.objectStore(DOCUMENT_STORE).delete(documentId);
    transaction.objectStore(PDF_STORE).delete(documentId);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transactionError(transaction, "Deleting this PDF"));
    transaction.onabort = () =>
      reject(transactionError(transaction, "Deleting this PDF"));
  });
}
