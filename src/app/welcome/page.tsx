import { redirect } from "next/navigation";
import { getProfile } from "@/lib/session";
import { googleEnabled } from "@/lib/google";
import { WelcomeForm } from "./WelcomeForm";

export const dynamic = "force-dynamic";

// The one-time sign-in page. After this the whole app runs by voice.
export default async function Welcome({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getProfile()) redirect("/");
  const { error } = await searchParams;
  return <WelcomeForm google={googleEnabled()} initialError={error ?? ""} />;
}
