# 📏 Masterji

**A voice-first measurement notebook for tailors.**

Tailors call out measurements and write them in paper notebooks. Notebooks get lost, pages get messy, and finding an old customer means digging through months of pages. Masterji replaces the notebook with one big mic button: say *"Ramesh, shirt, shoulder 16, chest 38, length 28, slim fit"* and it is written down, filed under Ramesh, and findable in seconds.

This is a working prototype, built for someone who has only ever used WhatsApp: big buttons, big text, no settings, no jargon, phone-first.

## What it does

1. **Speak** – tap the big mic (or, on a computer, **press Space twice** from any screen) and talk naturally, in English or Hinglish (`kandha 16, chhaati 38, lambai 28`).
2. **Check** – Masterji shows what it understood (name, garment, measurements). Anything wrong can be fixed with one tap. Nothing is saved until you press **Save**.
3. **Find** – the home screen lists every customer, newest first, with their latest numbers. Type a few letters to search.
4. **Look back** – each customer page shows every measurement set by date and garment, with a **Latest** sticker on the newest one for each garment.

Measurements are in inches and shown the way tailors write them (`38½`, not `38.5`).

## Run it

### With Docker (one command)

```bash
docker compose up --build
```

Open <http://localhost:3000>. Three example customers are already in the book. The database lives in a Docker volume, so it survives restarts.

### Without Docker

Needs Node 20+.

```bash
npm install
npm run db:push     # creates the SQLite database (prisma/dev.db)
npm run db:seed     # adds 3 example customers (skips if the book is not empty)
npm run dev         # http://localhost:3000
```

Run the parser tests with `npm test`.

### Voice

- **Press Space twice** anywhere in the app to start talking; press it twice again (or tap the mic) when done. On a customer page it records for that customer.
- **Default engine:** the browser's built-in Web Speech API. Works in Chrome (Android and desktop) and Edge, only on `localhost` or `https://`. From a phone over plain `http://192.168…` the browser blocks the microphone, so use an https tunnel (e.g. `ngrok`) for phone demos.
- **Better engine, optional: [Wispr Flow](https://api-docs.wisprflow.ai/quickstart.md).** Put your key in `.env` (or the `environment:` section of `docker-compose.yml`) and restart:

  ```
  WISPR_API_KEY="your-key"
  ```

  The browser records, the app's server sends the audio to Wispr Flow (English + Hindi, with customer and tailoring words as hints), and the key never reaches the browser. Wispr's API is by approval only (see their quickstart); without a key the app silently uses the browser engine. Audio then goes to Wispr instead of the browser vendor.
- The type-it-in box always works.

## Demo flow

1. Open the home screen. Show the three seeded customers and search for "sun".
2. Tap **Ramesh Kumar** → see his shirt and pant sets, and the older shirt from months ago.
3. Go back, tap **Speak a new measurement**, tap the mic and say:
   *"Vijay, kurta, shoulder 17, chest 40 and a half, waist 36, length 42, loose fit"*
   (or type it into the box).
4. On **Is this right?**, fix anything that was misheard, then **Save**.
5. Vijay is now on the home screen as a new customer. Try Hinglish for another one:
   *"Imran Sheikh ke kurta, kandha 18, chhaati 42, kamar 38, lambai 44"* — he is added to Imran's existing page.

## How it works

| Piece | Where |
|---|---|
| Screens (home, record, customer) | `src/app/` |
| Speech → structured fields (rules-based) | `src/lib/parser.ts`, tests in `src/lib/parser.test.ts` |
| Saving and deleting (server actions) | `src/app/actions.ts` |
| Database schema (Customer → MeasurementSet → Measurement) | `prisma/schema.prisma` |
| Demo data | `prisma/seed.ts` |

**The parser** looks for a measurement word (`shoulder`, `chest`, `waist`, `length`, `sleeve`, `hip`, `neck` … plus Hinglish and Devanagari spellings) and takes the number next to it. It understands `16 and a half`, `16 1/2`, `16 point 5`, filler like `is` / `hai`, and either order (`chest 38` or `38 chest`). The customer name is whatever comes before the garment. If the tailor repeats a measurement, the later one wins. It never fails — what it cannot understand is left blank for the tailor to fill in on the check screen.

## Known limits (prototype)

- Customers are matched by exact name (ignoring capital letters), so two different "Ramesh" would share a page. A phone number field would fix this.
- Numbers must be spoken as digits ("sixteen" or "solah" are not understood). The speech engine usually writes digits anyway.
- One garment per recording.
- No login — anyone who can open the app sees the notebook. Fine for a single shop's device, not for the open internet.
- Speech recognition quality depends on the engine; audio is processed by the browser vendor (default) or Wispr Flow (if a key is set).
- The Wispr Flow path is written to its documentation but has not been run against the live API (no key was available).

## Tech

Next.js (App Router) · Prisma · SQLite · plain CSS · Vitest.
