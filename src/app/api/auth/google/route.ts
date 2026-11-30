import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { googleEnabled, publicUrl, redirectUri } from "@/lib/google";
import { LANGS } from "@/lib/i18n";
import { clientIp, limited } from "@/lib/ratelimit";

// Step 1: send the person to Google's sign-in page.
export async function GET(req: Request) {
  const base = publicUrl(req);
  if (!googleEnabled() || limited(`gstart:${await clientIp()}`, 30, 10 * 60_000)) {
    return NextResponse.redirect(`${base}/welcome?error=googleFail`);
  }
  const lang = new URL(req.url).searchParams.get("lang") ?? "en";
  const state = randomBytes(16).toString("hex");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  }).toString();
  const res = NextResponse.redirect(url);
  // remember the state (to stop forged callbacks) and the language they picked
  res.cookies.set("masterji_gstate", `${state}.${LANGS.some((l) => l.code === lang) ? lang : "en"}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.COOKIE_SECURE === "true", path: "/", maxAge: 600,
  });
  return res;
}
