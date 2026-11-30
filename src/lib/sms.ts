// Sends the sign-in code. Pick a provider with SMS_PROVIDER = twilio | msg91 | console.
// "console" (the default) just prints the code in the server log: for demos only.

export type SmsMode = "twilio" | "msg91" | "console";

export function smsMode(): SmsMode {
  const m = (process.env.SMS_PROVIDER ?? "").toLowerCase();
  return m === "twilio" || m === "msg91" ? m : "console";
}

export async function sendCodeBySms(phone: string, code: string): Promise<boolean> {
  const mode = smsMode();
  const e164 = `+91${phone}`;
  try {
    if (mode === "twilio") {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const token = process.env.TWILIO_AUTH_TOKEN;
      const from = process.env.TWILIO_FROM;
      if (!sid || !token || !from) return false;
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ To: e164, From: from, Body: `Your Masterji code is ${code}. It works for 10 minutes.` }),
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok;
    }
    if (mode === "msg91") {
      const key = process.env.MSG91_AUTH_KEY;
      const template = process.env.MSG91_TEMPLATE_ID; // an approved DLT template that contains ##OTP##
      if (!key || !template) return false;
      const url = new URL("https://control.msg91.com/api/v5/otp");
      url.search = new URLSearchParams({ template_id: template, mobile: `91${phone}`, otp: code }).toString();
      const res = await fetch(url, { method: "POST", headers: { authkey: key, "Content-Type": "application/json" }, signal: AbortSignal.timeout(10_000) });
      return res.ok;
    }
    console.log(`[masterji] sign-in code for ${phone}: ${code}`);
    return true;
  } catch {
    return false;
  }
}
