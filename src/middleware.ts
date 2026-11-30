import { NextResponse, type NextRequest } from "next/server";

// Everything except the welcome page and API routes needs a session cookie.
// (The pages themselves check the cookie is a real, current one.)
export function middleware(req: NextRequest) {
  if (!req.cookies.get("masterji_session")) {
    return NextResponse.redirect(new URL("/welcome", req.url));
  }
}

export const config = { matcher: ["/((?!welcome|api|_next|favicon.ico).*)"] };
