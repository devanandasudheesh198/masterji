import type { CustomerDTO } from "./actions";
import { VoiceAssistant } from "./VoiceAssistant";

// Server wrapper: decides whether Wispr Flow is available, so the key never leaves the server.
export function Assistant({ customer, showLangs, language }: { customer?: CustomerDTO; showLangs?: boolean; language: string }) {
  return <VoiceAssistant
      customer={customer}
      showLangs={showLangs}
      language={language}
      useWispr={!!process.env.WISPR_API_KEY}
      useClaude={!!process.env.ANTHROPIC_API_KEY}
    />;
}
