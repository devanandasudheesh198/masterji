import type { CustomerDTO } from "./actions";
import { VoiceAssistant } from "./VoiceAssistant";

// Server wrapper: decides whether Wispr Flow is available, so the key never leaves the server.
export function Assistant({ customer, showLangs }: { customer?: CustomerDTO; showLangs?: boolean }) {
  return <VoiceAssistant customer={customer} showLangs={showLangs} useWispr={!!process.env.WISPR_API_KEY} />;
}
