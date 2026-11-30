// Minimal Claude call (server only). Returns null when no key is set or the call fails,
// so every caller has a plain fallback and the app never breaks.
const MODEL = "claude-haiku-5-5"; // fast and cheap: used for short translations

export const claudeReady = () => !!process.env.ANTHROPIC_API_KEY;

export async function claude(system: string, user: string, maxTokens = 400): Promise<string | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: maxTokens,
        temperature: 0,
        system,
        messages: [{ role: "user", content: user }],
      }),
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = data.content?.filter((c) => c.type === "text").map((c) => c.text).join("").trim();
    return text || null;
  } catch {
    return null;
  }
}
