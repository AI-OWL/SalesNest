# Call Capture — Twilio Same Number (Option 1)

**Recommended approach when you want customers to keep seeing your existing business number** (e.g. T-Mobile) while SalesNest records, transcribes, and coaches on phone calls — similar to Fireflies, but for PSTN voice.

This document covers **flow, pros/cons, and setup process only**. For engineering details, see [CALL_CAPTURE_ARCHITECTURE.md](./CALL_CAPTURE_ARCHITECTURE.md). For video meetings, see [CALL_CAPTURE_VIDEO_MEETINGS_SETUP.md](./CALL_CAPTURE_VIDEO_MEETINGS_SETUP.md).

---

## Option 1 — Host your number on Twilio (recommended)

### How it works

```text
Customer sees: your T-Mobile / business number (unchanged caller ID)
        ↓
Call routes: Twilio (your ported or hosted number)
        ↓
Twilio TwiML <Stream> → WebSocket ingest gateway → unified session
        ↓
Post-call analysis (LLM coaching) → rep review → /home/call-insights
        ↓
Rep releases → manager can view
```

**Inbound example:**

```text
Customer dials your business number
        ↓
Twilio receives call on your hosted number
        ↓
Twilio hits SalesNest “incoming voice” webhook
        ↓
SalesNest maps number → rep, opens LIVE session, returns Stream TwiML
        ↓
Audio forks to gateway → transcript chunks → call ends → analysis
```

**Outbound example:**

```text
Rep places call through Twilio (click-to-call or Twilio app)
        ↓
Caller ID to customer = your same business number
        ↓
Same Stream → gateway → analysis path as inbound
```

---

## Pros and cons

### Pros

| Benefit | Why it matters |
|---------|----------------|
| **Same number for customers** | No new number to communicate; brand continuity |
| **Reliable recording + transcription path** | Twilio Media Streams are built for real-time audio fork |
| **Fits current SalesNest architecture** | PSTN flows through the same ingest gateway and `unified_sessions` as video bots |
| **Clean “Fireflies for phone calls” model** | One pipeline from call → transcript → coaching → rep release |

### Cons

| Drawback | Mitigation |
|----------|------------|
| **One-time Twilio setup** | Port number or use Twilio host + forwarding from carrier |
| **Calls should go through Twilio** | Use Twilio for outbound, or forward inbound from T-Mobile to Twilio |
| **Not the stock Phone app alone** | Unless unconditional forward is set, native dialer bypasses capture |
| **Live STT from raw audio** | Phase 2 adds Deepgram in gateway; post-call analysis works once transcript exists |

---

## What you need before starting

| Item | Purpose |
|------|---------|
| **Twilio account** | [twilio.com](https://www.twilio.com/) |
| **Phone number on Twilio** | Port existing number **or** buy/host on Twilio |
| **SalesNest API (public HTTPS)** | Webhooks from Twilio must reach your server |
| **Ingest gateway (public WSS)** | Receives audio stream from Twilio |
| **Per-rep mapping in SalesNest** | Links Twilio number → sales rep for session ownership |

**Server environment variables:**

| Variable | Description |
|----------|-------------|
| `TWILIO_ACCOUNT_SID` | Twilio account identifier |
| `TWILIO_AUTH_TOKEN` | Twilio auth token (keep secret) |
| `TWILIO_VOICE_NUMBER` | Default org number (optional if each rep has their own) |
| `CALL_INGEST_GATEWAY_URL` | Public WebSocket base (e.g. `wss://ingest.yourdomain.com`) |
| `CALL_INGEST_GATEWAY_SECRET` | Shared secret for gateway ↔ API |
| `OPENAI_API_KEY` | Post-call coaching analysis |
| `FRONTEND_URL` | Rep UI for Call Connect and Call insights |

---

## Setup process (end to end)

### Phase A — Twilio account and number

**Choose one path:**

#### A1. Port your existing number (best long-term)

1. In Twilio Console → **Phone Numbers** → **Port & Host** → start port request.
2. Provide current carrier (e.g. T-Mobile Business) account info and LOA.
3. Wait for port completion (often 1–2 weeks).
4. Number lives on Twilio; all voice config is in Twilio Console.

#### A2. Host with forwarding (faster pilot)

1. Buy a Twilio number (or use a new Twilio-hosted copy of your range if available).
2. On T-Mobile (or your carrier), set **unconditional call forwarding** to the Twilio number.
3. Customers still dial your published number; calls land on Twilio for capture.
4. For outbound caller ID, configure Twilio outbound to present your business number (verified caller ID).

---

### Phase B — Twilio voice configuration

For each Twilio number used for capture:

| Setting | Value |
|---------|--------|
| **Voice → A call comes in** | Webhook, **HTTP POST** |
| **URL** | `{API_URL}/api/call-capture/webhooks/twilio/voice/incoming` |
| **Status callback** (optional) | Same base URL or Twilio status URL for debugging |

What happens on inbound call:

1. Twilio POSTs `To`, `From`, `CallSid` to the incoming webhook.
2. SalesNest finds the rep whose **provisioned Twilio number** matches `To`.
3. SalesNest creates a **LIVE** `unified_sessions` row for that rep.
4. Response is TwiML that starts a **Media Stream** to the ingest gateway and plays a short recording disclosure (configurable in product policy).

For **outbound** calls where a session already exists:

- Voice URL can be `{API_URL}/api/call-capture/webhooks/twilio/voice/{session_id}` when using click-to-call or programmatic dial with a pre-created session.

---

### Phase C — SalesNest server and gateway

1. Deploy the **API** with a public URL (e.g. `https://api.yourdomain.com`).
2. Deploy the **ingest gateway** with public WebSocket URL.
3. Set all env vars listed above.
4. Confirm gateway health endpoint responds.
5. Confirm API can receive Twilio webhooks (no auth header required on Twilio routes — Twilio signature validation can be added for production hardening).

---

### Phase D — Rep provisioning in Call Connect

Each rep who uses phone capture:

1. Open **Call Connect** (`/home/call-connect`).
2. Select **Mobile & landline** (Twilio voice).
3. **Provision** by entering their **Twilio E.164 number** (e.g. `+15551234567`) — the same number configured in Twilio Console.
4. Status should show **Connected** / **Ready**.

This step stores the mapping: **Twilio number → rep** so inbound calls create sessions under the correct owner.

---

### Phase E — How reps should place and receive calls

| Direction | Recommended behavior |
|-----------|----------------------|
| **Inbound** | Customer calls your business number → Twilio → capture (with forwarding or ported number) |
| **Outbound** | Place calls via Twilio (Twilio mobile app, browser click-to-call, or CRM click-to-dial integrated with Twilio) so audio enters the Stream |
| **Avoid** | Rep using only the native Phone app without forwarding — those calls **will not** be captured |

Optional pilot: forward mobile to Twilio only during business hours.

---

### Phase F — After the call (rep workflow)

```text
Call ends (WebSocket disconnect)
        ↓
Session → PROCESSING → post-call worker
        ↓
LLM: transcript correction + sales coaching analysis
        ↓
PENDING_REP_REVIEW — rep gets notification
        ↓
Rep opens /home/call-insights/{session}
        ↓
Reviews tactical corrections, adds notes
        ↓
Release to admin → RELEASED_TO_ADMIN
```

Managers do **not** see the session during rep review.

---

## Compliance and disclosure

- Many jurisdictions require **two-party consent** for call recording. Work with legal on scripts and policies.
- SalesNest plays a short **“This call is being recorded for coaching purposes”** message at stream start (TwiML). Adjust wording to match your counsel’s guidance.
- Document internally which numbers and reps are in scope for capture.

---

## Comparison with other mobile options

| Option | Same customer-facing number? | Capture reliability | Setup effort |
|--------|------------------------------|---------------------|--------------|
| **Option 1 — Twilio host/port (this doc)** | Yes | High | Medium (port or forward) |
| Option 2 — Forward only, no port | Yes (inbound) | Medium | Low; outbound caller ID trickier |
| Option 3 — On-device SDK (future) | Yes | Variable | Not shipped; bypasses Twilio |

**Option 1 is recommended** when keeping one number matters and you want the same architecture as your video bot pipeline.

---

## Setup checklist

### Twilio / IT

- [ ] Twilio account created
- [ ] Number ported **or** forwarding from T-Mobile/carrier configured
- [ ] Voice webhook → `{API_URL}/api/call-capture/webhooks/twilio/voice/incoming`
- [ ] `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN` in API env
- [ ] Outbound caller ID verified if placing calls through Twilio

### Platform

- [ ] API deployed (HTTPS)
- [ ] Ingest gateway deployed (`wss://`)
- [ ] `CALL_INGEST_GATEWAY_URL` and `CALL_INGEST_GATEWAY_SECRET` set
- [ ] `OPENAI_API_KEY` set for post-call analysis

### Per rep

- [ ] Provision Twilio number in Call Connect
- [ ] Test inbound: call the number, confirm session appears
- [ ] Test outbound via Twilio path (when enabled)
- [ ] Review test call in Call insights and release

---

## Troubleshooting

| Symptom | What to check |
|---------|----------------|
| “Number not configured” message on call | Rep has not provisioned that E.164 in Call Connect, or `To` does not match stored number |
| No session created | Twilio webhook URL wrong or API unreachable |
| No transcript | Gateway not public; `CALL_INGEST_GATEWAY_URL` wrong; Deepgram live STT is Phase 2 for raw audio |
| No coaching insights | Call ended without gateway completion signal; check gateway logs and `OPENAI_API_KEY` |
| Customer sees wrong caller ID | Twilio outbound caller ID / verified number settings |

---

## Summary

**Option 1** keeps your **same business number** visible to customers while routing voice through **Twilio Media Streams** into SalesNest’s **unified session** pipeline — the same path that powers post-call analysis and rep-controlled release to managers at **Call insights**.

For Google Meet, Zoom, and Webex (calendar + meeting bot), see [CALL_CAPTURE_VIDEO_MEETINGS_SETUP.md](./CALL_CAPTURE_VIDEO_MEETINGS_SETUP.md).
