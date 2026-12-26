# SmartReader

SmartReader turns selectable English PDF text into a reflowable reading view
and looks up individual English words.

## Run locally

```powershell
npm install
npm run dev
```

Open <http://localhost:3000>.

## Word dictionary

Choose English, Hindi, or Marathi as your dictionary language, then select or
double-click one English word in the reader. Only its meaning appears in a
simple callout, which fades away after five seconds. The language preference is
saved in this browser. English definitions use the Free
Dictionary API (definitions sourced from Wiktionary); Hindi and Marathi
meanings use MyMemory. Lookups require an internet connection; only the
selected word is sent to the service, not the PDF or surrounding passage.
Services are available without an API key, subject to their availability and
free-use limits. MyMemory's [anonymous tier allows 5,000 characters per
day](https://mymemory.translated.net/doc/usagelimits.php).

## Deploy to GitHub Pages

The project is configured for a static export. Push to the `main` branch to
build and deploy, or run the **Deploy to GitHub Pages** workflow manually.
In the repository’s **Settings → Pages**, select **GitHub Actions** as the
deployment source.

The workflow derives the required base path from the repository name, so both
project sites (`https://<owner>.github.io/<repository>/`) and user or
organization sites (`https://<owner>.github.io/`) are supported. The static
site is written to `out/`; dictionary lookups go directly from the browser to
the dictionary services.

## PDF import behavior

- Uploaded PDFs are read and text-extracted in the browser. They are not sent
  to the Next.js server.
- Up to five PDFs, their extracted reading text, and each PDF's current page are
  saved in this browser using IndexedDB. Delete a PDF from the library to remove
  it and free storage. Clearing this site's browser data also removes saved PDFs.
- PDF links are fetched directly by the browser. Some hosts disallow this with
  CORS; when that happens, download the PDF and upload it instead.
- Files are limited to 40 MB and 500 pages. Image-only/scanned PDFs require OCR,
  which is not included yet.
