# Vocabulary PWA

A static, mobile-responsive vocabulary study app designed for GitHub Pages. It uses IndexedDB for private offline storage and can optionally synchronize authenticated user data through Supabase.

## Features

- Signature Navy study card design and 25-card review sessions
- Again, Good, and Easy spaced-repetition scheduling
- Normal-speed US English browser pronunciation with replay
- Reverse cards, searchable library, editing, and progress history
- Individual, bulk text, CSV, Excel, and JSON backup imports with deduplication
- JSON and CSV backups
- Optional email/password Supabase authentication and cross-device sync
- Installable PWA with offline app shell

## Local preview

Serve this folder with any static web server. Opening `index.html` directly is not enough for the service worker.

Example with Python:

```text
python -m http.server 4173
```

Then open `http://localhost:4173/`.

## Private seed vocabulary

The build process places the uploaded vocabulary in `private-data/seed-vocabulary.json`. That folder is ignored by Git and must not be committed to a public repository. Local preview automatically imports it on first launch. A public deployment deliberately starts with an empty local database; import the Excel file in the app, or configure Supabase and privately sync the seed there.

## Supabase setup

1. Create a Supabase project.
2. Run `supabase-schema.sql` in its SQL editor.
3. In Authentication settings, configure the GitHub Pages URL as an allowed site URL.
4. In the app, open Settings and enter the project URL plus the project's publishable or legacy anon key.
5. Create an account, sign in, and choose **Sync now**.

The project URL and browser-safe publishable/anon key are stored only in that browser's local storage. Supabase row-level security is the privacy boundary. Never put the `service_role` key in this app.

## GitHub Pages deployment

Commit the public files in this folder while leaving `private-data/` ignored. In GitHub, enable Pages from the repository's main branch and root folder. The app uses only relative URLs, so it works from a project subpath.

## Enrichment limitations

The app preserves definitions and examples already in imported files. On demand, it uses the free Dictionary API to fill missing definitions, parts of speech, examples, synonyms, and antonyms when that service has them. It does not guarantee complete antonyms or business-specific example sentences; those fields remain editable in the library.
