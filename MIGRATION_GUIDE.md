# Migration Guide — Dopamine Loading Protocol
**From: Emergent platform → Self-hosted (Vercel + Railway + MongoDB Atlas)**

This guide takes ~45–60 minutes total. After this, your app runs forever on free tiers and you fully own it.

---

## 0. Prerequisites
- A GitHub account
- A Google account (for Vercel, Railway, MongoDB Atlas, and Google OAuth)
- A credit card on file with Railway (free tier requires it but won't be charged within $5/mo limits)

---

## 1. Export your data first (5 min)
**Do this BEFORE you cancel Emergent subscription.**

1. Open your app → `/history` → click `↓ EXPORT MY DATA (.JSON)` button
2. Save the downloaded file: `dopamine-protocol-backup-YYYY-MM-DD.json`
3. (Optional but recommended) From this same Emergent pod, also dump full Mongo:
   ```bash
   mongodump --uri="mongodb://localhost:27017" --db=test_database --out=/tmp/db_backup
   tar -czf db_backup.tgz -C /tmp db_backup
   ```
   Then download `db_backup.tgz` via the Emergent file UI.

---

## 2. Push code to GitHub (5 min)
On Emergent, click the **"Save to GitHub"** button (top-right). Pick a new repo name like `dopamine-protocol`.

After it's pushed, clone locally:
```bash
git clone https://github.com/<you>/dopamine-protocol.git
cd dopamine-protocol
```

---

## 3. MongoDB Atlas — free 512 MB cluster (10 min)
1. Sign up at <https://www.mongodb.com/cloud/atlas/register>
2. Create a free **M0 Cluster** (any region close to you)
3. **Database Access** → Add user (`dopamine_app` / strong password)
4. **Network Access** → Add IP `0.0.0.0/0` (allow all — needed for Railway)
5. **Connect → Drivers** → copy the connection string. It looks like:
   ```
   mongodb+srv://dopamine_app:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```
6. **Restore your data** (if you used `mongodump` in step 1):
   ```bash
   tar -xzf db_backup.tgz
   mongorestore --uri="<your-atlas-uri>" --db=dopamine_protocol /tmp/db_backup/test_database
   ```

---

## 4. Backend → Railway (15 min)
1. Sign up at <https://railway.app> with GitHub
2. **New Project → Deploy from GitHub repo** → pick `dopamine-protocol`
3. Set **Root Directory**: `backend`
4. Set **Start Command**: `uvicorn server:app --host 0.0.0.0 --port $PORT`
5. **Variables** (add these in Railway dashboard):
   ```
   MONGO_URL=mongodb+srv://dopamine_app:<pwd>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   DB_NAME=dopamine_protocol
   CORS_ORIGINS=https://your-frontend.vercel.app
   EMERGENT_LLM_KEY=<get your own from emergent OR replace with direct Anthropic key — see step 6>
   ```
6. **Generate Public Domain** in the Railway service settings → copy URL e.g. `https://dopamine-api.up.railway.app`

---

## 5. Frontend → Vercel (10 min)
1. Sign up at <https://vercel.com> with GitHub
2. **Import Project** → pick `dopamine-protocol`
3. **Root Directory**: `frontend`
4. **Framework Preset**: Create React App
5. **Environment Variables**:
   ```
   REACT_APP_BACKEND_URL=https://dopamine-api.up.railway.app
   ```
6. Deploy. Copy the URL (e.g. `https://dopamine-protocol.vercel.app`).
7. Go back to Railway → update `CORS_ORIGINS` to include this Vercel URL → redeploy backend.

---

## 6. Replace Claude AI key (5 min)
The `EMERGENT_LLM_KEY` only works inside Emergent. Swap to a direct Anthropic key:

1. Sign up at <https://console.anthropic.com/> → add $5 credit
2. **API Keys** → create one
3. Replace usage in `backend/server.py`:
   ```python
   # OLD:
   from emergentintegrations.llm.chat import LlmChat, UserMessage
   chat = LlmChat(api_key=EMERGENT_LLM_KEY, ...).with_model("anthropic", "claude-sonnet-4-5-20250929")

   # NEW: use anthropic SDK directly
   from anthropic import AsyncAnthropic
   client = AsyncAnthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
   resp = await client.messages.create(
       model="claude-sonnet-4-5-20250929",
       max_tokens=200,
       system=SYSTEM_MSG,
       messages=[{"role": "user", "content": user_text}],
   )
   text = resp.content[0].text
   ```
4. `pip install anthropic` and update `requirements.txt`. Remove `emergentintegrations`.
5. Set `ANTHROPIC_API_KEY` in Railway variables.

---

## 7. Replace Emergent Google Auth (15 min)
The Emergent OAuth (`auth.emergentagent.com`) only works inside Emergent. Switch to direct Google OAuth:

1. Google Cloud Console → <https://console.cloud.google.com/> → Create Project
2. **APIs & Services → OAuth Consent Screen** → External → fill in app name, your email
3. **Credentials → Create OAuth Client ID** → Web application
   - Authorized JS origins: `https://dopamine-protocol.vercel.app`
   - Authorized redirect URIs: `https://dopamine-protocol.vercel.app/auth/callback`
4. Copy Client ID + Secret
5. Backend: replace the `/api/auth/session` flow to verify Google ID token instead. Use:
   ```bash
   pip install google-auth httpx
   ```
   ```python
   from google.oauth2 import id_token
   from google.auth.transport import requests as g_requests

   @api_router.post("/auth/google")
   async def google_login(req: Request):
       body = await req.json()
       token = body["credential"]
       info = id_token.verify_oauth2_token(token, g_requests.Request(), GOOGLE_CLIENT_ID)
       email, name, picture = info["email"], info["name"], info.get("picture")
       # ... your existing user upsert + session_token issuance ...
   ```
6. Frontend: use `@react-oauth/google` package — replace the redirect-style login in `Login.jsx` with a `<GoogleLogin onSuccess={...} />` button that posts the credential to `/api/auth/google`.

---

## 8. Verify
- Visit your Vercel URL
- Sign in with Google
- Plan a day, commit, run through phases — confirm streak count and history match your backup
- Click `EXPORT MY DATA` again → diff with original backup to confirm parity

---

## 9. Now you can safely cancel Emergent
Your app:
- Lives on Vercel (frontend) — free forever within Vercel hobby tier
- Lives on Railway (backend) — free $5/mo credit, this app uses ~$1/mo
- Data on MongoDB Atlas — free 512 MB forever
- Auth on your own Google OAuth — free
- AI on direct Anthropic — pay-per-use (~$0.003 per priming = nearly free)

**Total ongoing cost: ~$0–$5 / month depending on usage.**

---

## Cost ceiling guard (optional)
- In Anthropic console → Settings → set a $10/mo spending cap
- In Railway → Project settings → set usage alert at $4

---

## File checklist before you cancel Emergent
- [ ] `dopamine-protocol-backup-YYYY-MM-DD.json` saved to your computer
- [ ] `db_backup.tgz` (full MongoDB dump) saved to your computer
- [ ] Code pushed to your GitHub
- [ ] Vercel deploy live and working
- [ ] Railway deploy live and working
- [ ] Logged into Google with your migrated app and verified streak/history
- [ ] Tested the Export button on the new deployment
