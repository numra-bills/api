# How this API works

The server listens on port `3002`.

A route marked **auth** needs this header:

```text
Authorization: Bearer <Firebase ID token>
```

A success response always has `success` and `data`. `meta` is left out unless that call records a fetch time.

```json
{ "success": true, "data": {} }
```

An error looks like this:

```json
{ "success": false, "error": { "code": "name_required", "message": "Enter your name." } }
```

The screen reads `data`. The examples below are the bodies the server returns.

| What it does | Path |
| --- | --- |
| Saved bill list | `/api/v1/me/bills` |
| One saved bill | `/api/v1/me/bills/:id` |
| Meter numbers the user typed | `/api/v1/me/bills/:id/meter-readings` |

`/api/v1/accounts` and `/readings` are no longer served. `POST /api/v1/{utility}/{provider}/bills` is no longer served. Saving a bill and loading the list still fetch the company inside the server.

`:id` is the saved row's id, such as `"12"`. The app gets it from the list. The reference number printed on the bill is a field on that object, `referenceNo`. The path uses `"12"`, not `20134131900231`.

Database tables stay `saved_accounts` and `bills`. Those names stay inside the server.

## GET, POST, PATCH, DELETE

These words are the action. HTTP has no method named UPDATE.

| Word | Meaning in this app |
| --- | --- |
| GET | Read. Nothing is saved or changed. |
| POST | Add a new row. A new saved bill, or a new meter number. |
| PATCH | Change some fields on a row that already exists. Tag, category, city. |
| DELETE | Remove a row. |

PATCH is the update. The body contains the fields that change. The other fields stay as they are.

PUT is the other HTTP word people mean by "update". PUT means "replace the whole row with this body." This app does not use PUT. The company fills the amount, dates, and readings. The user only edits their own fields, so PATCH is the fit.

Adding a bill is POST, on the list. PATCH on the list does not add a bill.

| Action | Call |
| --- | --- |
| Read every saved bill | `GET /api/v1/me/bills` |
| Add one saved bill | `POST /api/v1/me/bills` |
| Read one saved bill | `GET /api/v1/me/bills/:id` |
| Change one saved bill | `PATCH /api/v1/me/bills/:id` |
| Remove one saved bill | `DELETE /api/v1/me/bills/:id` |
| Read the company's bill page | `GET /api/v1/me/bills/:id/document` |
| Read typed meter numbers | `GET /api/v1/me/bills/:id/meter-readings` |
| Add one typed meter number | `POST /api/v1/me/bills/:id/meter-readings` |

`POST /api/v1/me/bills/12` is not used. The id `12` already exists, so nothing new is created there.

A new meter number is also POST. Each entry is a new row with its own time. PATCH would mean "edit a number already stored." The meter sheet does not edit an old number. It adds the number the user just read.

## What the screens do

One list call carries the written bill for every saved reference. Home shows a few of those fields. The detail screen shows the rest of the same object. The tap does not call the API again.

1. `GET /api/v1/providers` gives the companies and the fields each form needs.
2. The user fills those fields. `POST /api/v1/me/bills` saves the reference. The new card appears on home and on the meter screen, because both screens read the same list.
3. `GET /api/v1/me/bills` returns an array. Each object is one saved reference, with the written bill inside it: amount, status, dates, units, current reading, previous reading, charges, and history.
4. Home shows the short line from that object: company, amount, status. The detail screen maps the same object into the full written layout.
5. Print or share calls `GET /api/v1/me/bills/:id/document`. Electricity details come back from CCMS first. The printable page is stored on that month's `bills` row after the response, in the background. This call reads the stored page.
6. The meter screen shows `bill.meterReading` and `bill.previousReading` from the same list. Those are the company's numbers. When the user types a new number, the app calls `POST /api/v1/me/bills/:id/meter-readings`.

`GET /api/v1/me/bills/:id` returns that same one object. The detail screen opened from home does not need it. Use it when the screen has only the id, for example after the list is no longer in memory.

Electricity's written fields come from the CCMS JSON described at the bottom of this file. That source is not wired yet. The list object is still where those fields will sit. The HTML page stays on `/document`.

`POST /api/v1/{utility}/{provider}/bills` is not served.

## Request and response

`Request` is the JSON body. GET and DELETE have no body.

The saved-bill object below is one item of `GET /api/v1/me/bills`. `GET /api/v1/me/bills/:id`, `POST /api/v1/me/bills`, and `PATCH /api/v1/me/bills/:id` return that same object as `data`, not inside an array.

```json
{
  "id": "12",
  "providerId": "fesco",
  "providerName": "FESCO",
  "kind": "electricity",
  "category": "Home",
  "referenceNo": "20134131900231",
  "fields": [{ "label": "Ref #", "value": "20134131900231" }],
  "tag": "Shop",
  "bill": {
    "billingMonth": "DEC25",
    "issueDate": "01-12-2026",
    "dueDate": "15-12-2026",
    "payableWithinDueDate": 4500,
    "payableAfterDueDate": 4700,
    "status": "pending",
    "currency": "PKR",
    "meterReading": 12000,
    "previousReading": 11800,
    "units": 200,
    "charges": {
      "totalAmount": 4500,
      "amountAfterDueDate": 4700,
      "electricityCharges": 3800,
      "gst": 646,
      "displayAmount": 4500,
      "subsidies": 0,
      "netElectricityCharges": 3800,
      "currentBill": 4500,
      "totalFpa": 54
    },
    "history": [
      { "month": "NOV25", "units": 180, "bill": 4100, "payment": 4100, "status": "paid" }
    ],
    "customer": { "name": "Amina Khan", "address": "Lahore" },
    "meter": {
      "number": "123456",
      "multiplyingFactor": "1",
      "currentReading": "12000",
      "previousReading": "11800"
    },
    "details": {
      "tariff": "A-1a",
      "customerId": null,
      "readingDate": "28-11-2026",
      "referenceNo": "20134131900231",
      "category": "DOMESTIC",
      "tariffCategory": null,
      "subdivision": null,
      "sanctionedLoad": "2",
      "arrears": null,
      "installment": null,
      "adjustments": null,
      "payableTillDate": "15-12-2026",
      "payableTillAmount": 4500,
      "payableAfterLateDate": "16-12-2026",
      "payableAfterLateAmount": 4700
    }
  },
  "meter_reading": { "value": 12150, "enteredAt": "2026-12-03T10:00:00.000Z" }
}
```

Home reads `providerName`, `bill.payableWithinDueDate`, `bill.dueDate`, and `bill.status`. The detail screen maps the rest of this object. The meter screen reads `bill.meterReading` and `bill.previousReading`. Those two are the numbers printed by the company. `meter_reading` is the last number the user typed, or `null`. `status` on the bill is `paid`, `pending`, or `overdue`. A history row status is `paid`, `unpaid`, or `partial`.

### Company list

`GET /api/v1/providers`

No auth. No body.

```json
{
  "success": true,
  "data": [
    {
      "utility": "electricity",
      "code": "fesco",
      "name": "Faisalabad Electric Supply Company",
      "label": "FESCO",
      "implemented": true,
      "account": [{ "label": "Ref #", "required": 1, "min": 10, "max": 14 }]
    },
    {
      "utility": "internet",
      "code": "ptcl",
      "name": "Pakistan Telecommunication Company Limited",
      "label": "PTCL",
      "implemented": false,
      "account": [
        { "label": "Ref #", "required": 0, "min": 13, "max": 13 },
        { "label": "NTN #", "required": 1, "min": 5, "max": 5 }
      ]
    }
  ]
}
```

`utility` is `electricity`, `gas`, `internet`, or `water`. `required` is `1` when the user must fill that field. `min` and `max` are the digit length. The add-bill sheet shows `account` and the user fills only those fields.

### Profile

`GET /api/v1/me`

Auth. No body.

`PATCH /api/v1/me`

Auth. Request:

```json
{ "name": "Jahanzeb", "city": "Lahore" }
```

Both return:

```json
{
  "success": true,
  "data": {
    "uid": "firebase-uid",
    "name": "Jahanzeb",
    "email": "jahanzeb@example.com",
    "city": "Lahore"
  }
}
```

Email comes from the Firebase token. `city` is `null` until the user sets it. Home uses `name` in the greeting.

### All saved bills

`GET /api/v1/me/bills`

Auth. No body. `data` is an array of the saved-bill object above, one object per saved reference. An empty account returns `"data": []`.

```json
{ "success": true, "data": ["<saved-bill object>"] }
```

### One saved bill

`GET /api/v1/me/bills/12`

Auth. No body. `data` is one saved-bill object, not an array. The detail screen opened from home does not need this call.

```json
{ "success": true, "data": "<saved-bill object>" }
```

### Add a saved bill

`POST /api/v1/me/bills`

Auth. Request:

```json
{
  "provider": "fesco",
  "category": "Home",
  "tag": "Shop",
  "fields": [{ "label": "Ref #", "value": "20134131900231" }]
}
```

`category` is `Home`, `Office`, `Shop`, or `Other`. `tag` is optional and at most 16 characters. `fields` match that company's `account` list. The required field is stored as `referenceNo`. A company with one field also accepts `"referenceNo": "20134131900231"` in place of `fields`.

Response:

```json
{ "success": true, "data": "<saved-bill object>" }
```

`bill` is filled from the company. Home and the meter screen both show this card.

### Change a saved bill

`PATCH /api/v1/me/bills/12`

Auth. Request is the same body as add. Response is `{ "success": true, "data": "<saved-bill object>" }`. This does not add a second row.

### Remove a saved bill

`DELETE /api/v1/me/bills/12`

Auth. No body.

```json
{ "success": true, "data": { "id": "12" } }
```

Typed meter numbers for that row are removed with it.

### Print or share

`GET /api/v1/me/bills/12/document`

Auth. No body. The detail screen calls this only when the user prints or shares.

```json
{
  "success": true,
  "data": {
    "mimeType": "text/html",
    "encoding": "utf-8",
    "baseUrl": "https://bill.pitc.com.pk",
    "content": "<html>...</html>"
  }
}
```

Saving a bill, and the later refresh that stores a new month, writes this page onto that month's `bills` row. The company page for an older month stays on the older row. This call returns the latest stored page. A month that has no stored page yet is loaded once and then saved. A PDF company uses this same URL with `"mimeType": "application/pdf"`. There is no `/pdf` path.

### Meter readings

`GET /api/v1/me/bills/12/meter-readings`

Auth. No body.

```json
{
  "success": true,
  "data": [
    {
      "id": "4",
      "billId": "12",
      "value": 12150,
      "enteredAt": "2026-12-03T10:00:00.000Z"
    }
  ]
}
```

`POST /api/v1/me/bills/12/meter-readings`

Auth. Request:

```json
{ "reading": 12150, "tag": "Home" }
```

`reading` is the number on the physical meter. `tag` is optional and, when sent, updates the saved bill's tag. A number lower than the previous one returns `400` and code `reading_too_low`.

Response:

```json
{
  "success": true,
  "data": {
    "id": "4",
    "billId": "12",
    "value": 12150,
    "enteredAt": "2026-12-03T10:00:00.000Z"
  }
}
```

The company's printed readings stay on `bill.meterReading` and `bill.previousReading`. They are not this list.

### Ask for a company the app does not have

`GET /api/v1/provider-requests`

Auth. No body. `data` is an array of the objects below.

`POST /api/v1/provider-requests`

Auth. Request:

```json
{
  "providerName": "PTCL",
  "utility": "internet",
  "city": "Lahore",
  "notes": "Landline and broadband bill."
}
```

`utility` is `electricity`, `gas`, `water`, `internet`, or `other`. `city` is optional. `notes` is required.

Response:

```json
{
  "success": true,
  "data": {
    "id": "3",
    "providerName": "PTCL",
    "utility": "internet",
    "city": "Lahore",
    "notes": "Landline and broadband bill.",
    "status": "open",
    "createdAt": "2026-12-03T10:00:00.000Z"
  }
}
```

### Server is up

`GET /health` and `GET /`

No auth. No body. The app screens do not use them.

## Company websites

The server reads these while saving a bill, building the written details, or loading the print page. The app does not call them.

### PITC electricity

Used now for the printable page. One page per company code (`hesco`, `lesco`, `fesco`, `iesco`, `mepco`, `gepco`, `pesco`, `qesco`, `sepco`):

```text
GET  https://bill.pitc.com.pk/{code}bill
POST https://bill.pitc.com.pk/{code}bill
```

The POST body is the ASP.NET form: `__VIEWSTATE`, `__VIEWSTATEGENERATOR`, `__EVENTVALIDATION`, `__RequestVerificationToken`, `rbSearchByList=refno`, `searchTextBox={reference}`.

Written details for every PITC electricity company come from one JSON call. The customer name and address are in this response. `/api/details/user` is not called.

```text
GET https://ccms.pitc.com.pk/api/details/bill?reference={reference}
```

The printable page stays `bill.pitc.com.pk` and is stored on that month's bill row. `GET /document` returns that stored page. Gas and the other companies do not use this JSON call.

### SNGPL gas

Used now. The Android client parameter skips the website captcha:

```text
GET https://www.sngpl.com.pk/viewbill?proc=viewbill&consumer={account}&contype=NewCon&client=ANDROID
```

### PTCL duplicate bill

Found, not wired. Each search needs a fresh page and a captcha.

```text
GET  https://dbill.ptcl.net.pk/PTCLSearchInvoice.aspx
POST https://dbill.ptcl.net.pk/PTCLSearchInvoice.aspx
GET  https://dbill.ptcl.net.pk/PTCLDupServiceInvoice.aspx
GET  https://dbill.ptcl.net.pk/PrintDupBill1.aspx?Product=PSTN&mLxqs1={base64 account id}&mLxqs2={base64 phone}
GET  https://dbill.ptcl.net.pk/PTCLSearchInvoiceEVO.aspx
```

The POST fields are `ctl00$ContentPlaceHolder1$txtPhoneNo`, `txtAccountID`, `txtCaptcha`, `btnVerify`, plus `__VIEWSTATE`, `__VIEWSTATEGENERATOR`, and `__EVENTVALIDATION`.

The public quick-bill page, also not wired:

```text
https://ptcl.com.pk/Customer/PublicBill_Payment
```
