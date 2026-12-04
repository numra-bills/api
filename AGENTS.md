# Utility Bill API

Read this file before opening source files. Do not scan the tree or re-read files to recover context that is written here. Open a file only when the task changes it, or when this note is not enough.

This repo is the API only. The Expo app is a separate repo. Commit only when asked, one commit per piece of work, and never push unless asked. Do not change git config.

## Run

```bash
pnpm install
pnpm start
```

`pnpm start` and `pnpm dev` run `tsx server.js`. `pnpm typecheck` runs `tsc --noEmit` on `src/providers/index.ts` only. Nothing is compiled to disk.

Default port is `3002`. `PORT` overrides it. `PROXY_URL` is passed to the PITC and SNGPL requests.

The package is ESM (`"type": "module"`). Use `import` and `export`. A relative import must include the real extension: `.js` for JavaScript, `.ts` for `src/providers/index.ts`. Node does not guess an extension for `import`. `pnpm-workspace.yaml` allows the esbuild build so `tsx` can install.

Node 22 can run `node server.js`. Node 20 cannot load the TypeScript provider list, so use `pnpm start`.

Do not start or restart the server unless asked.

## API

Routes, in `src/routes/v1.js`:

- `GET /api/v1/providers`
- `GET /api/v1/me` and `PATCH /api/v1/me` require `Authorization: Bearer <Firebase ID token>`. Firebase Admin verifies it. The profile row is in `users`, keyed by the Firebase uid. The response data is `{ uid, name, email, city }`. `GET` creates the row when it is missing. `PATCH` body is `{ name, city }`. Email is taken from the token, not from the body. Set `GOOGLE_CLOUD_PROJECT` or `GOOGLE_APPLICATION_CREDENTIALS`. If neither is set the response is `503` `auth_unavailable`. A missing or bad token is `401` `unauthorized`. `GET /providers` stays public.
- `GET /api/v1/me/bills`, `POST /api/v1/me/bills`, `GET /api/v1/me/bills/:id`, `PATCH /api/v1/me/bills/:id`, and `DELETE /api/v1/me/bills/:id` require the same bearer token. These are the signed-in user's saved bills. The table stays `saved_accounts`. The uid comes from the token. The unique key is `(uid, provider, reference_no)`. `POST` and `PATCH` body is `{ provider, referenceNo, fields, category, tag }`. `fields` is `[{ label, value }]`. `reference_no` is the first `required: 1` field, or the first filled field when every field is optional. Extra filled fields are stored in `saved_accounts.fields` jsonb. A repeat of that key is `409` `duplicate_account`. A missing required field is `400` `field_required`. A missing `DATABASE_URL` is `503` `database_unavailable`. Each saved bill includes `bill`, the latest shared snapshot for that provider and reference, and `meter_reading`, the latest meter reading that user typed. `bill` includes `units`, `charges`, `history`, `customer`, `meter`, `details`, `meterReading` (`last_reading`), and `previousReading` (`previous_reading`). `GET /api/v1/me/bills/:id` returns that one object. The home screen and bill details read the list. `GET /api/v1/me/bills/:id/document` returns the stored provider HTML, `{ mimeType, encoding, baseUrl, content }`. Electricity details return from CCMS without waiting for the printable page. That page is stored on the month's `bills` row in the background, so an older month keeps its own page. The list does not include this HTML. A month with no stored page is fetched once when this route is called. `GET /api/v1/me/bills/:id/meter-readings` lists that user's typed numbers as `{ id, billId, value, enteredAt }`. `POST` with `{ reading, tag }` stores a new `meter_readings` row. `billId` is the saved bill id. A reading lower than the higher of the user's last reading and last month's `previous_reading` (or the provider `last_reading` when neither exists) is `400` `reading_too_low`. Deleting the saved bill deletes its readings. `/api/v1/accounts` and `/readings` are not served.
- `bills` stores one shared row per `(provider, reference_no, billing_month)`. `GET`, `POST`, and `PATCH` on `/me/bills` call the provider only when that reference has no fresh snapshot. Fresh means `checked_at` within 12 hours. The same month updates the existing row. A new billing month inserts another row. A provider failure leaves the saved bill in the response with `bill: null`, or with the older row when one exists.
- `GET /api/v1/provider-requests` and `POST /api/v1/provider-requests` require the same bearer token. Each send of the request-a-provider form inserts one `provider_requests` row for that uid. `POST` body is `{ providerName, utility, city, notes }`. `utility` is `electricity`, `gas`, `water`, `internet`, or `other`. The name must contain at least two letters. Notes are required. `status` starts as `open`. The same user can send the same name again. `GET` returns only that uid's rows.

`POST /api/v1/:utility/:provider/bills` is not mounted. `src/controllers/billsController.js` still has that handler and is unused by the router. Saving a bill fetches the company through `src/bills/ensure.js`. `GOOGLE_APPLICATION_CREDENTIALS` points at the Firebase service-account JSON. Do not commit that file or `backend/.env`. `DATABASE_URL` lives in `backend/.env`. Local database name is `pitc_bills`.

A known provider with `implemented: false` is skipped by the saved-bill fetch and the stored row is returned. A short or non-digit reference is `400` and does not call upstream.

Success body: `{ success, data, meta }`. `meta` is `{ fetchedAt, source }`. Error body: `{ success: false, error: { code, message } }`.

`GET /providers` returns `{ success, data: [{ utility, code, name, label, implemented, account }] }`. `label` is the short name, such as `FESCO`. `account` is an array of `{ label, required, min, max }`. `required` is `1` or `0`. It omits `fetch`. The add-bill sheet reads this list and draws one input per field. A one-number company uses `[{ label: "Ref #", required: 1, min, max }]`. PTCL is `Ref #` (`required: 0`, 13 digits) and `NTN #` (`required: 1`, 5 digits). Saved bills check every field in `src/providers/fields.js`.

## Providers

`src/providers/index.ts` is the only company list. Add a row there. There is no registry, no `FETCHERS` map, and no `byKey`.

Saved-bill create and update check every field in `src/providers/fields.js`, then `src/bills/ensure.js` calls `provider.fetch`. `billsController.js` is the old unsaved lookup and is not mounted.

- `implemented: true` must have `fetch`.
- `implemented: false` has no `fetch` and returns 501 after a valid account.

PITC companies share `src/providers/electricity/pitc.js`. Written details come from `src/providers/electricity/ccms.js`, `GET https://ccms.pitc.com.pk/api/details/bill?reference=`. Do not call `/api/details/user`. The printable page stays `https://bill.pitc.com.pk/{code}bill` and `parsePitcHtml.js`. If CCMS fails and that page was loaded, the HTML parser fills the snapshot. `pitcBill.js` is gone.

Live PITC codes, account length 10 to 14: `hesco`, `lesco`, `fesco`, `iesco`, `mepco`, `gepco`, `pesco`, `qesco`, `sepco`.

Rows added as not implemented: `tesco`, `hazeco`, `ajk`, `sundar` (14 digits) and `k-electric` (13 digits). Do not implement them unless asked. K-Electric has its own site. When it is implemented it gets its own file and its own `fetch`, plus the existing row. Do not put it inside `pitc.js`.

SNGPL is `src/providers/gas/sngpl.js` plus `parseSngplHtml.js`. The request is the official app URL with `client=ANDROID`. No captcha. Account length is 10 or 11.

SSGC is a row with `implemented: false` and account length 10 to 12. There is no `ssgc.js`.

## Bill response

There is no schema function. `buildSnapshot` in `src/domain/snapshot.js` builds `data` and `meta`. `sendSuccess` wraps them.

Shared `data` keys: `utility`, `provider` (`code`, `name`), `account`, `billingMonth`, `issueDate`, `dueDate`, `currency` (`PKR`), `payableWithinDueDate`, `payableAfterDueDate`, `status`, `lastReading`, `previousReading`, `units`, `charges`, `meter`, `history`, `customer` (`name`, `address`), `details`, `document`.

`charges`, `meter`, `history`, and `details` come from the provider mapper. Electricity keys are mapped in `ccms.js`. The HTML parser remains the document fallback. Gas keys are mapped in `sngpl.js`. A missing value is `null`. Add a new optional key in the mapper. Do not rename a key or change its type. Do not store the CNIC fields from CCMS.

The saved-bill fetch passes `includeDocument: true` and stores `{ mimeType: "text/html", encoding: "utf-8", baseUrl, content }` on that month's `bills` row. The list response does not include this HTML. Do not return PDF base64.

`status` is computed in `snapshot.js` at request time, in Asia/Karachi: payable `<= 0` is `paid`; payable `> 0` after the due date is `overdue`; on or before the due date, or an unparseable due date, is `pending`. The due date itself is still pending.

## Where to edit

| Change | File |
| --- | --- |
| Add or hide a company | `src/providers/index.ts` |
| PITC request or fallback table parse | `src/providers/electricity/pitc.js` |
| PITC written details | `src/providers/electricity/ccms.js` |
| PITC HTML fallback and document | `src/providers/electricity/parsePitcHtml.js` |
| SNGPL request | `src/providers/gas/sngpl.js` |
| SNGPL fields | `src/providers/gas/parseSngplHtml.js` |
| Shared response keys or status | `src/domain/snapshot.js` |
| Saved bill routes and response | `src/controllers/accountsController.js` |
| Account field check | `src/providers/fields.js` |
| Public provider list | `src/controllers/providersController.js` |

Do not add a provider unless asked. Authenticated routes are `GET /api/v1/me`, `/api/v1/me/bills`, and `/api/v1/provider-requests`.
