# 📏 Masterji

**A voice-first measurement notebook for Indian tailors.**

The tailor measures and speaks, like they already do: *"Anitha, blouse, shoulder 14, bust 36, waist 30."* Masterji listens, **reads the numbers back out loud to confirm**, and files them under the customer. Next visit: *"Anitha's blouse measurements"* reads them back. *"Change Anitha's waist to 31"* fixes one number. *"What's pending for Friday?"* lists orders due.

Three screens only: **Record** (one big mic), **Customers**, **Customer card**. Nothing to type after the one-time sign-in.

## Run it

**Docker** (one command): `docker compose up --build`, then open <http://localhost:3000>.

**Without Docker** (Node 20+):

```bash
npm install
cp .env.example .env
npm run db:push && npm run db:seed
npm run dev        # http://localhost:3000
```

First screen is a one-time sign-in: language, phone, name, town, then a **6 digit code sent by SMS**. **Out of the box no real SMS is sent** (that needs an SMS provider account, see below). In this default demo mode the code is shown on the sign-in screen itself (and printed in the server log). With `npm run dev`, the demo phone **9000000000** always accepts **123456** and shows the example customers; on a server (`npm start`, Docker, Fly) demo sign-in works only for numbers in `ALLOWED_PHONES` (see [DEPLOY.md](DEPLOY.md)). Any other number starts an empty shop. `npm test` runs the logic tests.

### Voice needs

- **Chrome (Android or desktop), on `localhost` or `https://`.** Allow the microphone when asked. Over plain `http://192.168…` the browser blocks the mic; use an https tunnel (e.g. `ngrok`) for phone demos. Some embedded preview panes block the mic too.
- **Press Space twice** on any screen to start or stop talking.
- No microphone? The on-screen **Yes / No / choice buttons** work during a conversation, and `window.masterjiHear("Anitha blouse waist 30")` in the browser console simulates speech for demos and tests.

### Language

Pick one of 8 languages when you sign in (English, हिन्दी, मराठी, தமிழ், ಕನ್ನಡ, മലയാളം, తెలుగు, বাংলা). **Everything** is then in that language: every screen, button, error and date, the measurement/garment/weekday names, and the app's spoken replies together with the captions shown for them. No API key is needed for this. Change it any time with the **⚙️ Settings** button at the top of every screen: one tap on a language redraws the whole app. Numbers stay as digits; customer names stay as the tailor said them.

Where it lives: `src/lib/ui.ts` + `ui-more.ts` (screens), `names-more.ts` (measurement/garment/day names), `i18n.ts` + `packs-more.ts` (spoken replies). Tests fail if any language shows English words or is missing a string.

**Please get a native speaker to read each language.** English and Hindi were hand-written; the other six were written by an AI and have not been reviewed, so some wording may sound odd to a tailor. Fixing a word is a one-line change.

**Voices:** the phone speaks replies with its own voice for that language. If the phone has none installed, Chrome may read the text badly: install the language's voice in Android settings.

### Real SMS codes

**Real text messages only start once you add a provider.** Until then nothing arrives on a phone: that is the demo mode, not a fault.

Set `SMS_PROVIDER` in `.env` to `twilio` (also `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`) or `msg91` (`MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`; India requires an approved DLT OTP template), and set `OTP_SECRET` to a long random text. Codes last 10 minutes, work once, allow 5 wrong tries, and a phone can ask for one every 30 seconds, 5 an hour. In production keep `SMS_PROVIDER` set to a real provider: **console mode is for demos only** (it prints codes in the log and has the 123456 demo number).

### Optional keys (put in `.env`)

| Key | What it does | Without it |
|---|---|---|
| `WISPR_API_KEY` | [Wispr Flow](https://api-docs.wisprflow.ai/quickstart.md) does the speech-to-text (approved access only). The key stays on the server. | Browser speech recognition |
| `ANTHROPIC_API_KEY` | Claude converts what was *said* in any language into the keywords the app understands (number words, measurement names in Tamil, Telugu, etc.). It is not needed for anything the app *shows or says*. | Speech is understood only where it has digits or English/Hindi words |

## Deploy

A ready-made Fly.io setup (free `https` URL, database on a disk, Mumbai) is in **[DEPLOY.md](DEPLOY.md)**. A public server needs a real SMS provider; the app refuses demo sign-in there.

## How a conversation goes

1. Tap the mic and say name, garment and measurements. Mixed languages are fine: *"Anitha ki blouse, shoulder fourteen, waist battis"* (English and Hindi number words are built in).
2. If it is a new name, it asks for a phone number (say *skip* to skip). If the name is close to existing customers, it offers up to 3 plus **new**.
3. It **reads the full set back** and asks *Save?* Say yes, or correct one number (*"waist 32"*) and it reads the whole corrected set again. It never saves without a yes.
4. **Noisy shop safety:** the speech engine's alternative guesses are compared. If they disagree on a number, it asks only about that one: *"I heard waist 30 or 36. Which one?"* If the whole sentence is low-confidence it asks you to repeat. (Wispr does not give alternatives, so this check only works with browser speech.)
5. If nothing is heard for 10 seconds it gently asks, then waits for you to tap.
6. Edits (*"change Anitha's waist to 31"*) are applied, the full new set is read back, and *no* undoes it.

Say a delivery day while dictating (*"… delivery Friday"* / *"shukrawar"*) to track pending orders; *"Anitha's blouse delivered"* clears it.

## Where things are

| | |
|---|---|
| Three screens | `src/app/page.tsx`, `customers/page.tsx`, `customers/[id]/page.tsx` |
| The conversation (state machine) | `src/app/VoiceAssistant.tsx` |
| Speech in/out, Wispr recording | `src/lib/voice.ts` |
| Words → fields: numbers, intents, names, dates, noise check | `src/lib/{numbers,parser,intent,match,dates,uncertain}.ts` |
| Spoken wording, all 8 languages | `src/lib/i18n.ts`, `packs-more.ts` |
| Sign-in and per-shop data | `src/lib/session.ts`, `src/middleware.ts`, `prisma/schema.prisma` |
| Claude / Wispr routes | `src/app/api/{normalize,transcribe}` |

Next.js · Prisma · SQLite · plain CSS · Vitest.

## Known limits (prototype)

- **Demo sign-in is blocked in production** unless `ALLOW_DEMO_LOGIN=true`. API routes and sign-in are rate limited (in memory, one server).
- **SMS sending is untested against real providers.** The Twilio and MSG91 calls follow their docs but were not run (no accounts). The code check itself (wrong code rejected, right code signs in) was tested in console mode. Sessions are a random cookie kept for a year; there is no "log out everywhere".
- Built-in number words cover English and Hindi/Marathi up to 60. Other languages rely on digits from the speech engine or on Claude (`ANTHROPIC_API_KEY`).
- Spoken replies and on-screen text in the six non-Hindi languages were written by an AI and have not been reviewed by native speakers.
- Nothing was tested with real audio. All conversation flows were tested with simulated speech, and the Wispr and Claude paths have not been run against the live APIs (no keys were available).
- Measurements are in inches. One garment per dictation. Two customers with the same spelling are told apart by the last digits of the phone number.
- Deploying over an existing database from an earlier version needs a fresh database (`Profile` was added).
