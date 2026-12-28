# Vocabulary PWA

A static, mobile-responsive vocabulary study app designed for GitHub Pages. It uses IndexedDB for private offline storage and can optionally synchronize authenticated user data through Supabase.

## Features

- Signature Navy study card design and 25-card review sessions
- Again, Good, and Easy spaced-repetition scheduling
- Normal-speed US English browser pronunciation with replay
- Reverse cards, searchable library, editing, and progress history
- Individual, bulk text, CSV, Excel, and JSON backup imports with deduplication
- JSON and CSV backups
- Optional passwordless email-code authentication and cross-device sync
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
4. Configure the project's URL and publishable key in the application source before deployment.
5. In Supabase Authentication > Email Templates, configure the Magic link or OTP template to include the verification code (`{{ .Token }}`) rather than a one-time link. The app uses existing authorized accounts only.
6. In Settings, request a six-digit email code, enter the newest code, and select **Verify and load words**. Your vocabulary loads automatically; use **Sync now** to retry or synchronize subsequent changes.

The deployed application uses its preconfigured project URL and browser-safe publishable key, ignoring obsolete browser-specific overrides. Supabase row-level security is the privacy boundary. Never put the `service_role` key in this app.

## GitHub Pages deployment

Commit the public files in this folder while leaving `private-data/` ignored. In GitHub, enable Pages from the repository's main branch and root folder. The app uses only relative URLs, so it works from a project subpath.

## Enrichment limitations

The app preserves definitions and examples already in imported files. On demand, it uses the free Dictionary API to fill missing definitions, parts of speech, examples, synonyms, and antonyms when that service has them. It does not guarantee complete antonyms or business-specific example sentences; those fields remain editable in the library.
