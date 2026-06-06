/**
 * api/chat.js  —  Vercel Serverless Function
 *
 * Proxies requests to Google Gemini API.
 * Keeps GEMINI_API_KEY secret on the server.
 * Applies per-IP rate limiting via Upstash Redis.
 *
 * ENV VARS needed in Vercel dashboard:
 *   GEMINI_API_KEY
 *   UPSTASH_REDIS_REST_URL
 *   UPSTASH_REDIS_REST_TOKEN
 */

export default async function handler(req, res) {
  // ── CORS ──────────────────────────────────────────────────
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST')   return res.status(405).json({ error: 'Method not allowed' })

  // ── Rate limiting ─────────────────────────────────────────
  const redisUrl   = process.env.UPSTASH_REDIS_REST_URL
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN

  if (redisUrl && redisToken) {
    try {
      const ip  = (req.headers['x-forwarded-for'] || '127.0.0.1').split(',')[0].trim()
      const key = `rl:${ip}`

      // Increment counter
      const incrRes = await fetch(`${redisUrl}/incr/${key}`, {
        headers: { Authorization: `Bearer ${redisToken}` },
      })
      const { result: count } = await incrRes.json()

      // Set 1-hour expiry on first hit
      if (count === 1) {
        await fetch(`${redisUrl}/expire/${key}/3600`, {
          headers: { Authorization: `Bearer ${redisToken}` },
        })
      }

      // Hard cap: 20 AI calls per IP per hour
      if (count > 20) {
        return res.status(429).json({
          error: 'You have reached the hourly limit (20 requests). Please wait and try again.',
        })
      }
    } catch (e) {
      // Rate limit failure is non-fatal — log and continue
      console.error('[rate-limit error]', e.message)
    }
  }

  // ── Parse body ────────────────────────────────────────────
  const { messages, system, maxTokens = 4000, model = 'gemini-1.5-flash' } = req.body

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages array required' })
  }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY not configured on server' })
  }

  // ── Build Gemini request ──────────────────────────────────
  // Gemini uses "model" role instead of "assistant"
  const contents = messages.map(m => ({
    role:  m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }))

  const body = {
    contents,
    generationConfig: {
      maxOutputTokens: Math.min(maxTokens, 8192),
      temperature:     0.7,
    },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT',        threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_HATE_SPEECH',       threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
    ],
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
  }

  // ── Call Gemini ───────────────────────────────────────────
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`

  try {
    const geminiRes = await fetch(endpoint, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(body),
    })

    const data = await geminiRes.json()

    if (!geminiRes.ok) {
      console.error('[Gemini error]', data)
      return res.status(geminiRes.status).json({
        error: data.error?.message || 'Gemini API error',
      })
    }

    // Extract text from response
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''

    if (!text) {
      // Check if blocked by safety filters
      const reason = data.candidates?.[0]?.finishReason
      if (reason === 'SAFETY') {
        return res.status(400).json({ error: 'Response blocked by safety filters. Please rephrase your question.' })
      }
      return res.status(500).json({ error: 'Empty response from AI' })
    }

    return res.status(200).json({ text })

  } catch (e) {
    console.error('[fetch error]', e.message)
    return res.status(500).json({ error: 'Failed to reach AI service: ' + e.message })
  }
}
