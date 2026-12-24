# ARAS Desktop — Free Cloudflare Worker AI Proxy

Deploy this lightweight Worker once (free tier: **100,000 requests/day**) so schools never have to type API keys on individual PCs or tablets.

When a student asks Emma a question, the Worker automatically fails over across whichever free-tier provider keys you store as encrypted Cloudflare secrets:

1. **Groq Free Tier** (`GROQ_API_KEY` — default `openai/gpt-oss-20b`, with automatic model discovery)
2. **Google Gemini Free Tier** (`GEMINI_API_KEY` — default `gemini-3.5-flash-lite`)
3. **OpenRouter `:free` Tier** (`OPENROUTER_API_KEY` — default `openrouter/free`)
4. **Cloudflare Workers AI** *(optional — uncomment `[ai]` in `wrangler.toml` for 10,000 free neurons/day)*

## 5-Minute Deployment

From `aras-desktop/cloudflare-worker/` (use `npx.cmd` on Windows PowerShell):

```powershell
# 1. Log in to your free Cloudflare account (one-time)
npx.cmd wrangler login

# 2. Deploy the Worker first so Cloudflare creates it
npx.cmd wrangler deploy

# 3. Add one or more free-tier API keys as encrypted secrets
npx.cmd wrangler secret put GROQ_API_KEY
npx.cmd wrangler secret put GEMINI_API_KEY
npx.cmd wrangler secret put OPENROUTER_API_KEY

# Optional: protect the proxy with a shared app token
# npx.cmd wrangler secret put ARAS_SHARED_TOKEN
```

Wrangler prints your live Worker URL, for example:
`https://aras-ai-proxy.<your-subdomain>.workers.dev`

Verify configured providers at `/health` and test each backend independently at `/diagnose`.

## Connect ARAS Desktop

- **Quick test in the app:** Open **Ask ARAS → ⚙ Settings**, choose **ARAS School Proxy (Cloudflare Worker)**, paste `https://aras-ai-proxy.<your-subdomain>.workers.dev/chat`, and click **Test Cloud AI**.
- **Zero-config school build:** Create `aras-desktop/.env.local` (not committed to git) with:
  ```dotenv
  VITE_ARAS_AI_PROXY_URL=https://aras-ai-proxy.<your-subdomain>.workers.dev/chat
  ```
  Then run `npm.cmd run build` / Tauri build — every installed school PC or tablet will automatically connect to your Worker with zero setup!
