# Connecting Zeke's WhatsApp number

Zeke talks to the WhatsApp Business Cloud API directly. Until the steps below are done it simulates every WhatsApp send and the inbound webhook answers `503`. Only you can do these steps, because they need your Meta account.

## 1. Meta app and test number

1. At developers.facebook.com, create an app of type **Business** and add the **WhatsApp** product.
2. In **WhatsApp → API Setup**, note the test **Phone number ID** and generate an access token. For anything past a quick test, create a **System User** in Business Settings and give it a permanent token with `whatsapp_business_messaging` permission.
3. Add up to five recipient numbers to the test number's allowed list. Use only consenting test suppliers.

## 2. The RFQ template

Outside the 24-hour customer-service window, WhatsApp only delivers approved templates. Submit one in **WhatsApp Manager → Message templates**:

- Category: **Utility**
- Name: `zeke_rfq` (or anything; set `WHATSAPP_RFQ_TEMPLATE` to match)
- Language: English (`en`; set `WHATSAPP_TEMPLATE_LANGUAGE` if different)
- Body: `Hello, this is Zeke for {{1}}. {{2}}`

Zeke fills `{{1}}` with the company name and `{{2}}` with the exact RFQ copy the buyer approved on the shortlist. Reminders (`chase_rfq`) are free-form, so they go out only inside the 24-hour window; outside it Zeke chases by email or waits.

## 3. Webhook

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
| `WHATSAPP_TEMPLATE_LANGUAGE` | optional, default `en` |
| `WHATSAPP_ALLOWED_NUMBERS` | optional comma list; when set, only these numbers are filed |

Each supplier's `phone` in the directory must be the real WhatsApp number in international format. Demo placeholders such as `+971 [gulf]` are never contacted.

## If template review is slow

Film email as the outbound RFQ and have the test supplier reply on WhatsApp. Their first message opens the window, and Zeke can answer free-form from then on.
