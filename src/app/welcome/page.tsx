import { redirect } from "next/navigation";
import { getProfile } from "@/lib/session";
import { WelcomeForm } from "./WelcomeForm";

export const dynamic = "force-dynamic";

// The one-time sign-in page. After this the whole app runs by voice.
export default async function Welcome() {
  if (await getProfile()) redirect("/");
  return <WelcomeForm />;
}
