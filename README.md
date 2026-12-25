# SmartReader

SmartReader turns selectable English PDF text into a reflowable reading view
and can translate a selected passage into Hindi or Marathi.

## Run locally

```powershell
npm install
npm run dev
```

Open <http://localhost:3000>.

## Translation

The reader uses Chrome’s built-in Translator API for on-device English to Hindi
and Marathi translation. The PDF and selected text stay on the device; Chrome
may download the language model the first time you translate. There is no API
key or per-character charge. Translation input is checked against the browser’s
device-specific quota and split at sentence or word boundaries when needed;
browsers reporting no quota limit can translate the full selected passage.

Use current Chrome on desktop (version 138 or later), compatible Edge (version
148 or later), or Chrome for Android (version 161 or later on supported
devices). Other browsers or devices may not provide the Translator API;
SmartReader reports this rather than silently sending passages to a cloud
service.

## Deploy to GitHub Pages

The project is configured for a static export. Push to the `main` branch to
build and deploy, or run the **Deploy to GitHub Pages** workflow manually.
In the repository’s **Settings → Pages**, select **GitHub Actions** as the
deployment source.

The workflow derives the required base path from the repository name, so both
project sites (`https://<owner>.github.io/<repository>/`) and user or
organization sites (`https://<owner>.github.io/`) are supported. The static
site is written to `out/`; it does not require a translation server.

## PDF import behavior

- Uploaded PDFs are read and text-extracted in the browser. They are not sent
  to the Next.js server.
- PDF links are fetched directly by the browser. Some hosts disallow this with
  CORS; when that happens, download the PDF and upload it instead.
- Files are limited to 40 MB and 500 pages. Image-only/scanned PDFs require OCR,
  which is not included yet.
- Extracted documents stay in memory for the current session.
