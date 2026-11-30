import { redirect } from "next/navigation";
import { getProfile } from "@/lib/session";
import { WelcomeForm } from "./WelcomeForm";

export const dynamic = "force-dynamic";

// The one-time sign-in page. After this the whole app runs by voice.
export default async function Welcome() {
  if (await getProfile()) redirect("/");
  return (
    <div className="stack">
      <h1 style={{ marginBottom: 0 }}>Welcome to Masterji</h1>
      <p className="muted" style={{ margin: 0 }}>Tell us about your shop once. After this, you only need to speak.</p>
      <WelcomeForm />
    </div>
  );
}
