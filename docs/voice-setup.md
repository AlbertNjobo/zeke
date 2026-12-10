# Zeke's voice

Zeke has two voices:

| | Who | How | Code |
| --- | --- | --- | --- |
| **Talk** (`/talk`) | The buyer | Live conversation in the browser. Free by default (the browser's own speech); GPT-Live-1 when enabled. The eve agent does the work, approvals can be spoken or clicked. | `apps/web/components/zeke/browser-voice-call.tsx`, `voice-call.tsx`, `voice-transcript.tsx`, `apps/web/lib/zeke/browser-speech.ts`, `voice-*.ts`, `apps/web/app/api/live/client-secret/route.ts` |
| **Phone line** | Suppliers | A Twilio number. Suppliers text it or call and speak; eve transcribes the call. RFQs to suppliers who prefer the phone go out as SMS from it. | `agent/channels/twilio.ts`, `agent/lib/zeke/sms.ts` |

Both are adapted from eve: the browser voice from `eve-voice-template`, the line from eve's Twilio channel.

## Talk (browser voice)

### Free voice (default)

Nothing to set up. `/talk` uses the browser's Web Speech API: speech recognition hears the buyer, `speechSynthesis` reads Zeke's replies. No key and no cost. The same eve agent and the same `VoiceDelegate` do the work, so spoken approvals still go through eve's prompts (say the choice's name, or tap it).

- Works in Chrome, Edge and Safari. Firefox can't listen; the page says so. Chrome sends the audio to Google's speech service.
- Zeke stops listening while it talks, so it doesn't hear itself; tap **Stop** to cut it off. It hears you after you pause for about a second.
- Voices are the device's own: natural on macOS, iOS and Chrome with Google voices, robotic on some Linux setups.

### GPT-Live-1 (paid, optional)

More natural, and you can interrupt mid-sentence. When `ZEKE_VOICE_ENABLED=1`, `/talk` uses it instead; `/talk?voice=free` still opens the free one.

1. The AI Gateway team needs credits: GPT-Live-1 is not on the free tier. Calls bill per second, including silence.
2. Set `ZEKE_VOICE_ENABLED=1` on Vercel and redeploy. On Vercel the token route authenticates to the Gateway with the project's OIDC token; locally set `AI_GATEWAY_API_KEY`.
3. Open `/talk` and press **Start call**. Calls end after 10 minutes.

The demo has no sign-in, so anyone who can open the app can start a billed call. Leave `ZEKE_VOICE_ENABLED` unset when you are not demoing, or add auth and a rate limit first.

## Phone line (Twilio)

1. Create a Twilio account and buy a number with **Voice** and **SMS**. A US or UK number is instant; UAE numbers need regulatory documents.
2. Set on Vercel (the token as a Secret, by hand):

   | Variable | Value |
   | --- | --- |
   | `TWILIO_ACCOUNT_SID` | Account SID (`AC…`) |
   | `TWILIO_AUTH_TOKEN` | Auth token; also verifies Twilio's webhook signatures |
   | `TWILIO_FROM_NUMBER` | Zeke's number, E.164 (`+1…`) |
   | `ZEKE_PHONE_ENABLED` | `1` to send real SMS |

3. In the Twilio console, on the number:
   - **A message comes in** → `https://zeke-six.vercel.app/eve/v1/twilio/messages` (POST)
   - **A call comes in** → `https://zeke-six.vercel.app/eve/v1/twilio/voice` (POST)
4. Give the test supplier a real number with `ZEKE_SUPPLIER_PHONES` (for example `fresh-pack=+263…`; Fresh Pack prefers the phone). Only real directory numbers get through; everyone else is rejected before Zeke sees anything.
5. On a Twilio trial, outbound SMS only reaches verified caller IDs, and calls hear a trial notice first. Verify the tester's number in the console.

### What happens

- An RFQ to a phone-preferred supplier is texted from Zeke's number, after the same buyer approvals as email and WhatsApp. A digest reserved in state stops a retry from texting twice.
- A supplier text, or a call transcript (the caller hears an AI disclosure first), is filed on their open purchase as untrusted data, and that purchase's eve session is told. The supplier never talks to the agent directly, so their words cannot steer it.
- A text or call that matches no open purchase is logged in the audit trail and not filed.

Zeke does not yet place live outbound calls. eve's Twilio channel answers calls and transcribes speech; a two-way phone conversation would need Twilio ConversationRelay or Media Streams with a realtime model.
