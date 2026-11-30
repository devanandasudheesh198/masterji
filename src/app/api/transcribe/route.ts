import { NextResponse } from "next/server";
import { getProfile } from "@/lib/session";
import { limited } from "@/lib/ratelimit";

// Wispr Flow speech-to-text, called from the server so the API key never reaches the browser.
// Docs: https://api-docs.wisprflow.ai/rest_api_transcribe.md
const WISPR_URL = "https://platform-api.wisprflow.ai/api/v1/dash/api";

export async function POST(req: Request) {
  const me = await getProfile();
  if (!me) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  if (limited(`transcribe:${me.id}`, 30, 60_000)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const key = process.env.WISPR_API_KEY;
  if (!key) return NextResponse.json({ error: "Wispr Flow is not set up." }, { status: 501 });

  let body: { audio?: string; dictionary?: string[]; language?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  if (!body.audio || body.audio.length > 30_000_000) {
    return NextResponse.json({ error: "No audio." }, { status: 400 });
  }

  try {
    const res = await fetch(WISPR_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        audio: body.audio,
        language: [...new Set([/^[a-z]{2}$/.test(body.language ?? "") ? body.language! : "en", "en"])], // the shop's language, plus English
        context: {
          app: { type: "other" },
          // customer names and tailoring words help it spell them right
          dictionary_context: (body.dictionary ?? []).slice(0, 200).map(String),
        },
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return NextResponse.json({ error: `Wispr Flow said ${res.status}.` }, { status: 502 });
    const data = (await res.json()) as { text?: string };
    return NextResponse.json({ text: (data.text ?? "").trim() });
  } catch {
    return NextResponse.json({ error: "Could not reach Wispr Flow." }, { status: 502 });
  }
}
