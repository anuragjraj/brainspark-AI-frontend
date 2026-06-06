# BrainSpark AI — Complete Setup Guide

## Project structure
```
brainspark/
├── api/
│   └── chat.js              ← Vercel serverless function (Gemini proxy)
├── public/
│   └── favicon.svg
├── src/
│   ├── main.jsx             ← React entry point
│   ├── App.jsx              ← Full application (all screens)
│   ├── supabase.js          ← Supabase client
│   ├── db.js                ← All database helpers
│   └── chapters.js          ← All CBSE chapters Class 1–12
├── index.html
├── package.json
├── vite.config.js
├── vercel.json
├── supabase_setup.sql       ← Run this in Supabase
└── .env                     ← You create this (see below)
```

---

## Step 1 — Create accounts (all free)

1. **Supabase** → https://supabase.com → Sign up → New project
   - Note your Project URL and anon key (Settings → API)

2. **Google Cloud Console** → https://console.cloud.google.com
   - Create new project
   - APIs & Services → Credentials → Create OAuth 2.0 Client ID
   - Application type: Web application
   - Authorized redirect URIs: `https://YOUR_PROJECT.supabase.co/auth/v1/callback`
   - Note Client ID and Client Secret

3. **Google AI Studio** → https://aistudio.google.com
   - Get API Key → Create API key
   - Free tier: 15 req/min, 1500 req/day — enough for testing

4. **Upstash** → https://upstash.com → Sign up → Create Redis database
   - Choose free tier
   - Note REST URL and REST Token

5. **Vercel** → https://vercel.com → Sign up with GitHub

---

## Step 2 — Configure Supabase

### 2a. Run the SQL
- Supabase Dashboard → SQL Editor → New Query
- Paste the entire contents of `supabase_setup.sql`
- Click Run

### 2b. Enable Google OAuth
- Supabase Dashboard → Authentication → Providers → Google
- Toggle Enable
- Paste your Google Client ID and Client Secret
- Click Save

### 2c. Set Site URL
- Supabase Dashboard → Authentication → URL Configuration
- Site URL: `http://localhost:5173` (for dev)
- After deploying to Vercel, add your production URL too

### 2d. Create Storage Bucket
- Supabase Dashboard → Storage → New bucket
- Name: `post-images`
- Toggle Public ON
- Click Save
- Go into the bucket → Policies tab → Add policies:
  - SELECT: allow public (`true`)
  - INSERT: `auth.uid()::text = (storage.foldername(name))[1]`
  - DELETE: `auth.uid()::text = (storage.foldername(name))[1]`

---

## Step 3 — Local setup

```bash
# Clone / create folder and add all the files
cd brainspark

# Create your .env file
cp .env.example .env
# Edit .env with your actual values (see below)

# Install dependencies
npm install

# Run locally
npm run dev
# → http://localhost:5173
```

### .env file (create this yourself)
```
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# These are server-side only (Vercel) — NOT needed in .env for frontend
# But you need them for local API testing with vercel dev
GEMINI_API_KEY=AIzaSy...
UPSTASH_REDIS_REST_URL=https://xxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=xxx
```

### Test the API locally
```bash
# Install Vercel CLI
npm install -g vercel

# Login
vercel login

# Run with serverless functions locally
vercel dev
# → http://localhost:3000  (includes /api/chat)
```

---

## Step 4 — Deploy to Vercel

```bash
# In the brainspark folder
vercel

# Follow prompts:
# Set up and deploy? Y
# Which scope? (your account)
# Link to existing project? N
# Project name: brainspark-ai
# In which directory is your code? ./
# Override settings? N

# For production deploy
vercel --prod
```

### Add environment variables in Vercel

After first deploy, go to:
Vercel Dashboard → Your project → Settings → Environment Variables

Add ALL of these:
```
VITE_SUPABASE_URL          = https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY     = eyJ...
GEMINI_API_KEY             = AIzaSy...
UPSTASH_REDIS_REST_URL     = https://xxx.upstash.io
UPSTASH_REDIS_REST_TOKEN   = xxx
```

Then **redeploy**: Vercel Dashboard → Deployments → Redeploy

---

## Step 5 — Update redirect URIs after deploy

Once you have your Vercel URL (e.g. `https://brainspark-ai.vercel.app`):

1. **Google Console** → APIs & Services → Credentials → your OAuth client
   - Add to Authorized redirect URIs:
     `https://brainspark-ai.vercel.app`  ← your actual Vercel URL
     `https://YOUR_PROJECT.supabase.co/auth/v1/callback`

2. **Supabase** → Authentication → URL Configuration
   - Add to Redirect URLs: `https://brainspark-ai.vercel.app`

---

## Step 6 — Set a billing cap on Gemini (IMPORTANT)

To prevent surprise bills:

1. Go to https://console.cloud.google.com → Billing
2. Budgets & Alerts → Create Budget
3. Set amount: ₹2000 (or $24)
4. Set alerts at 50%, 90%, 100%
5. At 100% you'll get an email — optionally enable auto-disable

---

## Monthly cost summary

| Service         | Free Tier          | Your Usage          | Cost       |
|----------------|-------------------|---------------------|------------|
| Vercel          | Unlimited deploys | Frontend hosting    | ₹0         |
| Supabase        | 500MB DB, 1GB storage | Well within limits | ₹0      |
| Upstash Redis   | 10k commands/day  | Rate limiting       | ₹0         |
| Gemini Flash    | 1500 req/day free | Notes + Doubts      | ₹1200–1800 |
| Gemini Flash-8B | Same free tier    | Feed AI answers     | ₹100–200   |
| **TOTAL**       |                   | ~200 users          | **₹1500–2000** |

---

## How the notes cache works

```
User clicks "Generate Notes"
  ↓
Query Supabase: notes table WHERE user_id=? AND subject=? AND class=? AND chapter=?
  ↓
Row found?  →  YES: Show saved content. Zero API cost. Show "Loaded from saved notes"
            →  NO:  Call Gemini → Save to DB → Show content
```

The UNIQUE constraint `(user_id, subject, class_level, chapter)` ensures
one note per user per chapter. It will never be regenerated.

---

## Troubleshooting

**Google login not working**
→ Check redirect URIs in Google Console match exactly
→ Check Supabase URL Configuration has your site URL

**"GEMINI_API_KEY not configured" error**
→ Add GEMINI_API_KEY in Vercel → Settings → Environment Variables → Redeploy

**Rate limit errors**
→ Free Gemini tier is 15 req/min. If you hit it, wait 60 seconds.
→ Enable billing in Google Cloud for higher limits (~₹0.005/request)

**Images not uploading**
→ Check post-images bucket is set to Public in Supabase Storage
→ Check storage policies allow INSERT for authenticated users

**Notes not saving**
→ Check RLS policies on notes table — should allow all operations for auth.uid() = user_id
→ Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are correct

---

## When you're ready to scale

1. Enable Gemini billing → removes 1500/day limit
2. Upgrade Supabase to Pro ($25/mo) if you exceed 500MB DB
3. That's it — Vercel and Upstash scale automatically on free tier
