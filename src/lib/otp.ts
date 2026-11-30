import { createHash, randomInt, timingSafeEqual } from "node:crypto";

export const OTP_TTL_MS = 10 * 60 * 1000; // a code works for 10 minutes
export const OTP_MAX_ATTEMPTS = 5; // wrong guesses allowed per code
export const OTP_RESEND_MS = 30 * 1000; // wait between codes for one phone
export const OTP_MAX_PER_HOUR = 5;

export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

// salted with the phone so the same code for two phones hashes differently
export const hashCode = (phone: string, code: string) =>
  createHash("sha256").update(`${phone}:${code}:${process.env.OTP_SECRET ?? "masterji"}`).digest("hex");

export function codeMatches(phone: string, code: string, storedHash: string): boolean {
  const a = Buffer.from(hashCode(phone, code.trim()), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
