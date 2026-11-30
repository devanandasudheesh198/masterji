import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

export const COOKIE = "masterji_session";

/** The signed-in shop, or null. */
export async function getProfile() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return db.profile.findUnique({ where: { token } });
}

/** For pages: send people who are not signed in to the welcome page. */
export async function requireProfile() {
  const p = await getProfile();
  if (!p) redirect("/welcome");
  return p;
}

/** For server actions: throw (the app shows the welcome page on reload). */
export async function profileOrThrow() {
  const p = await getProfile();
  if (!p) throw new Error("Not signed in");
  return p;
}
