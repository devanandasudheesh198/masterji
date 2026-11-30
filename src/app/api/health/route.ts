import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// For the host's health check: is the app up and can it reach its database?
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
