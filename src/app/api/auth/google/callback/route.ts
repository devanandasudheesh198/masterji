import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { googleEnabled, publicUrl, redirectUri } from "@/lib/google";
import { COOKIE } from "@/lib/session";
import { smsMode } from "@/lib/sms";

// Step 2: Google sends the person back with a one-time code. Swap it for who they are, then sign them in.
export async function GET(req: Request) {
  const base = publicUrl(req);
  const fail = (key = "googleFail") => {
    const r = NextResponse.redirect(`${base}/welcome?error=${key}`);
    r.cookies.delete("masterji_gstate");
    return r;
  };
  if (!googleEnabled()) return fail();

  const params = new URL(req.url).searchParams;
  const code = params.get("code");
  const state = params.get("state");
  const saved = req.headers.get("cookie")?.match(/masterji_gstate=([^;]+)/)?.[1];
  if (!code || !state || !saved) return fail();
  const [savedState, lang = "en"] = decodeURIComponent(saved).split(".");
  if (savedState !== state) return fail();

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri(req),
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!tokenRes.ok) return fail();
    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    if (!access_token) return fail();

    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${access_token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!infoRes.ok) return fail();
    const info = (await infoRes.json()) as { sub?: string; email?: string; email_verified?: boolean; name?: string };
    if (!info.sub || !info.email || info.email_verified !== true) return fail();
    const email = info.email.toLowerCase();

    // known by Google id, or by the same verified email
    let me = await db.profile.findFirst({ where: { OR: [{ googleSub: info.sub }, { email }] } });
    if (!me) {
      // closed demo on a server: new accounts count against the same limit as phone sign-ins
      const demo = smsMode() === "console" && process.env.NODE_ENV === "production";
      if (demo) {
        const max = Math.max(0, Number(process.env.MAX_DEMO_USERS ?? 0) || 0);
        if (process.env.ALLOW_DEMO_LOGIN !== "true" || (await db.profile.count()) >= max) return fail("notallowed");
      }
      me = await db.profile.create({
        data: { name: (info.name ?? email.split("@")[0]).slice(0, 80), email, googleSub: info.sub, language: lang },
      });
    } else if (!me.googleSub || !me.email) {
      me = await db.profile.update({ where: { id: me.id }, data: { googleSub: info.sub, email } });
    }

    const res = NextResponse.redirect(`${base}/`);
    res.cookies.delete("masterji_gstate");
    res.cookies.set(COOKIE, me.token, {
      httpOnly: true, sameSite: "lax", secure: process.env.COOKIE_SECURE === "true", path: "/", maxAge: 60 * 60 * 24 * 365,
    });
    return res;
  } catch {
    return fail();
  }
}
