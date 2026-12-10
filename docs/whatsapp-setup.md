# Connecting Zeke's WhatsApp number

Zeke talks to the WhatsApp Business Cloud API directly. Until the steps below are done it simulates every WhatsApp send and the inbound webhook answers `503`. Only you can do these steps, because they need your Meta account.

## 1. Meta app and test number

1. Complete the business portfolio's profile first at business.facebook.com → **Settings → Business info**. WhatsApp checks it before the business may message anyone, so a number added under an incomplete profile never gets to send.
2. At developers.facebook.com, click **Create app**. The wizard is use-case based now (there is no "type Business" to pick):
   - **App details**: name it (e.g. `Zeke`) and give a contact email.
   - **Use cases**: tick **Connect with customers through WhatsApp**.
   - **Business**: link the business portfolio from step 1. The app must be connected to that portfolio, or nothing below can add, register or send from a number.
   - Finish the wizard, then open **Use cases → Connect with customers through WhatsApp → Customize** and accept the WhatsApp Cloud API terms when asked.
3. In **WhatsApp → API Setup**, note the test **Phone number ID**. The temporary token there lasts 24 hours; for anything past a quick test, create a **System User** in Business Settings → **Users → System users**, assign it the app and the WhatsApp account, and generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`.
4. Add up to five recipient numbers to the test number's allowed list on the same API Setup page. Use only consenting test suppliers. The test number reaches nobody else.

**Optional shortcut.** If Claude Code has the `whatsapp-business-tools` MCP server connected, it can list your businesses, WhatsApp accounts and numbers, show the onboarding checklist, create the `zeke_rfq` template, configure the webhook and subscribe the account, and hand you the System User token page. It asks before every change and never sees or stores tokens. It cannot create the Meta app itself, and it does not list or send from the public test number.

### Demo on the test number (free)

The test number is enough to film the whole flow: it sends to, and receives from, up to five allow-listed numbers.

1. On **WhatsApp → API Setup**, add the test supplier's phone (your second phone, or a consenting tester) to the **To** list and confirm the code WhatsApp sends it.
2. Copy the test number's **Phone number ID** into `WHATSAPP_PHONE_NUMBER_ID`.
3. Give the seeded WhatsApp supplier that number: `ZEKE_SUPPLIER_PHONES=al-noor=+9715XXXXXXXX`. Pairs are comma-separated `supplierId=phone`; it is read at runtime, so no number goes in the repo. Set `WHATSAPP_ALLOWED_NUMBERS` to the same number(s) so inbound accepts nothing else.
4. Create the `zeke_rfq` template on the test account by hand in **WhatsApp Manager → Message templates** (the `whatsapp-business-tools` MCP server does not see test accounts). Until it is approved, have the tester message the test number first: that opens the 24-hour window and Zeke replies free-form without a template.
5. The API Setup token lasts 24 hours. For more than one day of testing, use a System User token (role **Employee**, the zeke app assigned with full control).

## 2. The RFQ template

Outside the 24-hour customer-service window, WhatsApp only delivers approved templates. Submit one in **WhatsApp Manager → Message templates**:

- Category: **Utility**
- Name: `zeke_rfq` (or anything; set `WHATSAPP_RFQ_TEMPLATE` to match)
- Language: English (`en`; set `WHATSAPP_TEMPLATE_LANGUAGE` if different)
- Body: `Hello, this is Zeke for {{1}}. {{2}}`

Zeke fills `{{1}}` with the company name and `{{2}}` with the exact RFQ copy the buyer approved on the shortlist.

### Optional: the structured quote request (`zeke_quote`)

A nicer first message, with a header and two tap-to-answer buttons. Create it in **WhatsApp Manager → Message templates → Create template**:

- Category: **Utility**, name `zeke_quote`, language English (`en`)
- Header (Text): `📦 Quote request`
- Body:

  ```
  Hello, this is Zeke, the purchasing assistant for *{{1}}*.

  We'd like a quote for *{{2}}*, delivered by *{{3}}* to {{4}}.

  Please reply with your price per unit, delivery date and payment terms. A PDF quote is welcome too.
  ```

  Sample values for review: `Oasis Clinics`, `120 rolls of Masking tape`, `Tue, 15 Dec 2026`, `Dubai Healthcare City`.
- Footer: `Reply here or tap a button`
- Buttons → **Quick reply**: `Send my quote`, `Can't supply`

Then set `WHATSAPP_QUOTE_TEMPLATE=zeke_quote`. Zeke uses it for quote requests outside the 24-hour window and keeps `zeke_rfq` for everything else. A button tap comes back as a normal supplier reply ("Send my quote" or "Can't supply") on the purchase.

Inside the window no template is needed: quote requests and purchase orders go out as interactive messages with a header (`Quote request`, `Purchase order PO-0142`), the approved text, a footer and reply buttons (`Send my quote` / `Can't supply`, or `Confirm order` / `I have a question`). Reminders (`chase_rfq`) are free-form, so they go out only inside the 24-hour window; outside it Zeke chases by email or waits.

## 3. Webhook

Meta calls the URL with a GET challenge the moment you save it, so the deployment must already serve `/api/whatsapp-inbound` and have `WHATSAPP_VERIFY_TOKEN` set before this step.

1. In **WhatsApp → Configuration**, set the callback URL to `https://<your-deployment>/api/whatsapp-inbound` and pick any verify token.
2. Subscribe to the **messages** field.

The route checks Meta's `X-Hub-Signature-256` with your app secret, files only messages from numbers in the supplier directory, dedupes on the WhatsApp message id, stores documents and images, and tells Zeke. Supplier words and files are untrusted data.

## 4. Environment variables

Set these on the Vercel project (then `vercel env pull` for local runs):

| Variable | Value |
| --- | --- |
| `ZEKE_WHATSAPP_ENABLED` | `1` to send for real |
| `WHATSAPP_ACCESS_TOKEN` | the System User token |
| `WHATSAPP_PHONE_NUMBER_ID` | from API Setup |
| `WHATSAPP_APP_SECRET` | App settings → Basic → App secret |
| `WHATSAPP_VERIFY_TOKEN` | the verify token you chose |
| `WHATSAPP_RFQ_TEMPLATE` | the approved template name |
| `WHATSAPP_QUOTE_TEMPLATE` | optional, the structured `zeke_quote` template |
| `WHATSAPP_TEMPLATE_LANGUAGE` | optional, default `en` |
| `WHATSAPP_ALLOWED_NUMBERS` | optional comma list; when set, only these numbers are filed |
| `ZEKE_SUPPLIER_PHONES` | optional `supplierId=phone` pairs that replace directory numbers at runtime, for test suppliers |

Each supplier's `phone` in the directory must be the real WhatsApp number in international format. Demo placeholders such as `+971 [gulf]` are never contacted.

## If template review is slow

Film email as the outbound RFQ and have the test supplier reply on WhatsApp. Their first message opens the window, and Zeke can answer free-form from then on.
