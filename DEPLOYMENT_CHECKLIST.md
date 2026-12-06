# Deployment checklist

## GitHub Pages

1. Create a repository for the application.
2. Upload the public files from this package. Do not add `private-data/` or the original workbook.
3. Confirm `.gitignore` is present.
4. Enable GitHub Pages from the main branch and repository root.
5. Open the published URL and confirm the study screen appears.

## Supabase

1. Create a Supabase project.
2. Run `supabase-schema.sql` in the Supabase SQL editor.
3. Enable email/password authentication and set the published GitHub Pages URL as an allowed site URL.
4. Copy the project URL and browser-safe publishable key into the app's Settings screen.
5. Create the user account, sign in, import the private workbook, and choose **Sync now**.
6. Sign in from a second device and verify the vocabulary and progress appear.

Never place the Supabase `service_role` key, passwords, the source workbook, or exported vocabulary backups in the public repository.

## Final device checks

- Install from Safari's **Add to Home Screen** on iPhone.
- Confirm manual pronunciation replay works. Automatic speech may require the first user interaction on iOS.
- Turn on reverse cards and complete an Again, Good, and Easy review.
- Download a JSON backup and keep it somewhere private.
