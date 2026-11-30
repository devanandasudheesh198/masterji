# Deploying Masterji on Fly.io

You get a free `https://<name>.fly.dev` address. The database lives on a Fly disk in Singapore, so one server only (that is fine for SQLite).

## Before you start (you need these)

1. A Fly.io account (<https://fly.io>, needs a card for verification) and the `flyctl` tool: `brew install flyctl`, then `fly auth login`.
2. **An SMS provider**, because a public site must not use demo sign-in:
   - **Twilio**: account SID, auth token, and a sending number. A trial account only texts numbers you have verified.
   - **MSG91** (better for India): auth key and an approved **DLT OTP template** (the template text must contain `##OTP##`).
3. Optional: `ANTHROPIC_API_KEY` (regional-language speech) and `WISPR_API_KEY`. The app works without both.

## Option B: closed demo without SMS keys

No SMS account yet? You can still put it online for a few trusted people. Only the phone numbers you list can sign in, and the sign-in code is shown on the screen (nothing is texted). Anyone who knows a listed number could get in, so share the URL carefully and move to real SMS before real customers use it.

```bash
fly secrets set ALLOW_DEMO_LOGIN=true ALLOWED_PHONES="9876543210,9123456789"
```

Skip the SMS `fly secrets set` line below in this case.

## Deploy

```bash
# 1. create the app and the disk (pick your own unique name)
fly launch --no-deploy --copy-config --name <your-app-name> --region sin
fly volumes create masterji_data --region sin --size 1

# 2. secrets (never put these in git). Twilio shown; for MSG91 use SMS_PROVIDER=msg91 plus MSG91_AUTH_KEY and MSG91_TEMPLATE_ID
fly secrets set SMS_PROVIDER=twilio TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=... TWILIO_FROM=+1... OTP_SECRET="$(openssl rand -hex 32)"
# optional
fly secrets set ANTHROPIC_API_KEY=... 

# 3. ship it
fly deploy
fly open
```

The app **refuses to run demo sign-in** on a server (it shows "Sign-in is not set up on this server yet") unless `SMS_PROVIDER` is `twilio` or `msg91`.

## After deploying

- Open the URL on an Android phone in Chrome, sign in with your own number, and say a measurement. https makes the microphone work.
- Logs: `fly logs`. Health: `https://<your-app-name>.fly.dev/api/health`.
- Update later: `git pull && fly deploy`. The disk keeps your data.
- Back up the database: `fly ssh sftp get /data/masterji.db` (do this before risky changes).
