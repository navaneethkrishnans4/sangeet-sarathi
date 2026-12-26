# Access and deployment

## Before rollout

1. Revoke the Google Sheets private key previously embedded in lib/googleSheets.ts. Treat copies in history, builds and local JSON credentials as exposed. Review service-account activity and replace affected credentials. Removing files from the current tree leaves historical versions intact.
2. Enable Firebase email/password sign-in. Configure Firebase Admin application default credentials for the same project as the existing NEXT_PUBLIC_FIREBASE_* settings. For local development, set GOOGLE_APPLICATION_CREDENTIALS to a protected file outside this repository. The server needs Firebase Auth session creation and user reads, Firestore access, and private object access in NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET.
3. Set APP_ORIGIN to the exact application origin without a trailing slash, including the port for local development. Production requires HTTPS. Store DATABASE_URL, GEMINI_API_KEY, GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_KEY in server-side secrets. The Sheets key accepts escaped newlines. Set MUSIC_MASTER_SHEET_ID, ROCK_POP_MASTER_SHEET_ID and FORM_RESPONSES_SHEET_ID on the server. Export the master IDs for Python jobs too. Supply rotated credentials for standalone Python Sheets jobs. Keep lib/exam-fees.json available alongside data_engine.
4. Using trusted administrator credentials, assign an existing Firebase UID with `node scripts/set-role.mjs UID admin` or `node scripts/set-role.mjs UID staff`. Use `remove` to withdraw access. The command preserves unrelated claims and revokes refresh tokens. Sign in again at /admin/login. Existing Firebase client ID tokens may retain old rules access until expiry.
5. Review the existing project rules and merge any unrelated policies. The provided rules default to deny. Deploy with `firebase deploy --config firebase.rules.json --project PROJECT_ID --only firestore:rules,storage`. Verify that anonymous and staff users cannot read the products collection directly, and that private payment objects have no public bucket grants or download links. Remove any legacy public/uploads/payments copies from hosting and caches after moving them securely. Supply items_temp.xlsx privately at runtime if inventory import is needed.

## Permissions

- Public visitors can browse visible products, submit the enrollment form and attempt sign-in. Apply abuse limits at ingress for public submissions. Origin checks alone cannot prevent scripted submissions.
- Staff can submit manual, Excel and WhatsApp entries. WhatsApp extraction can send submitted text to Gemini.
- Admins also manage products, payment proofs, reconciliation, ledger, database, verification, master uploads and sync. Inventory replacement uses POST. Chat sends the question and grouped grade/payment totals to Gemini.
- Internal APIs check the eight-hour HTTP-only session and revocation on every request. Writes require a matching Origin. Store administration also uses Firebase client authentication and deployed rules.

## Fees and checks

Edit lib/exam-fees.json in INR and redeploy the web and Python jobs together. Explicit amounts on master sheets take precedence over schedule defaults. Existing database rows are unchanged until processed again.

Run `node --test tests/security.cjs`, `npx tsc --noEmit` and `python3 -m compileall -q data_engine`. Before production, check sign-in, sign-out, role changes, proof retrieval, product visibility and Sheets writes against a staging project.
