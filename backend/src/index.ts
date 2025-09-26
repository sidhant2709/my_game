import express from 'express'
import cors from 'cors'
import path from 'path'
import Database from 'better-sqlite3'
import fs from 'fs'
import fetch from 'node-fetch'
import dotenv from 'dotenv'

dotenv.config()

const app = express()
app.use(cors())
app.use(express.json())

const dataDir = path.join(__dirname, '..', 'data')
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir)

const dbFile = path.join(dataDir, 'phra.db')
const db = new Database(dbFile)
const schema = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8')
db.exec(schema)

// --- Lightweight migration: ensure new columns for extended AI responses exist ---
function ensureColumn(table: string, column: string, type: string) {
  try {
    const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((r: any) => r.name === column)
    if (!exists) {
      db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run()
      console.log(`Added column ${column} to ${table}`)
    }
  } catch (e) {
    console.warn(`Could not ensure column ${column} on ${table}:`, (e as Error).message)
  }
}

ensureColumn('scores', 'llm_nudge_text', 'TEXT')
ensureColumn('scores', 'llm_deep_dive_text', 'TEXT')
ensureColumn('scores', 'image_url', 'TEXT')
ensureColumn('scores', 'nudge_image_url', 'TEXT')
ensureColumn('scores', 'deep_dive_image_url', 'TEXT')

// Scoring
function computeScore(age: number, sleepHours: number, exerciseMins: number, smoker: boolean) {
  let score = 0
  score += Math.max(0, (age - 25) * 0.8)
  score += Math.max(0, (8 - sleepHours) * 2)
  score += Math.max(0, (60 - exerciseMins) / 5)
  if (smoker) score += 20
  if (score < 0) score = 0
  return Math.round(score)
}

function scoreLevel(score: number) {
  if (score < 10) return 'Low'
  if (score < 30) return 'Medium'
  return 'High'
}

// Helper: call OpenAI Chat Completions if API key available
async function callOpenAI(prompt: string) {
  const key = process.env.OPENAI_API_KEY
  if (!key) return null
  try {
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 200,
        temperature: 0.7
      })
    })
    const json = await resp.json()
    console.log('OpenAI response', json)
    const content = json?.choices?.[0]?.message?.content
    if (typeof content === 'string') {
      return content.trim()
    }
    return null
  } catch (err) {
    console.error('OpenAI error', err)
    return null
  }
}

// Helper: call OpenAI DALL-E for image generation
async function generateImage(prompt: string) {
  const key = process.env.OPENAI_API_KEY
  if (!key) return null
  try {
    const resp = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
      body: JSON.stringify({
        model: 'dall-e-3',
        prompt: prompt,
        n: 1,
        size: '1024x1024',
        quality: 'standard',
        response_format: 'url'
      })
    })
    const json = await resp.json()
    console.log('DALL-E response', json)
    const url = json?.data?.[0]?.url
    if (typeof url === 'string') {
      return url
    }
    return null
  } catch (err) {
    console.error('DALL-E error', err)
    return null
  }
}

// Helper: generate image prompt based on risk level and health factors
function generateImagePrompt(age: number, sleepHours: number, exerciseMins: number, smoker: boolean, level: string) {
  let activity: string
  let mood: string
  if (level === 'High') {
    if (smoker) activity = 'quitting smoking and breathing fresh air'
    else if (exerciseMins < 30) activity = 'starting gentle exercise like walking'
    else activity = 'stress management and relaxation techniques'
    mood = 'hopeful and supportive'
  } else if (level === 'Medium') {
    if (sleepHours < 7) activity = 'healthy sleep habits and a calming bedtime routine'
    else if (exerciseMins < 150) activity = 'regular moderate exercise like brisk walking'
    else activity = 'balanced lifestyle routines'
    mood = 'motivating and positive'
  } else {
    activity = 'maintaining healthy daily habits'
    mood = 'celebrating and energetic'
  }
  return `A clean, modern illustration showing ${activity}, bright colors, ${mood} mood, minimalist style, no text overlays, health and wellness theme`
}

function generateNudgeImagePrompt(level: string, exerciseMins: number, sleepHours: number) {
  let focus = 'taking a short brisk walk'
  if (sleepHours < 7) focus = 'winding down for better sleep'
  else if (exerciseMins < 60) focus = 'doing light stretching to get moving'
  else if (level === 'Low') focus = 'keeping healthy habits on track'
  return `A cheerful icon showing ${focus}, flat design style, bright positive colors, simple and clean, no text`;
}

function generateDeepDiveImagePrompt() {
  return 'An infographic-style illustration showing healthy lifestyle elements like exercise, sleep, nutrition, stress management, modern design, calming colors, professional healthcare aesthetic, no text overlay';
}

// ---- Prompt builders for different content types ----
function buildExplanationPrompt(age: number, sleepHours: number, exerciseMins: number, smoker: boolean, score: number, level: string) {
  return `System: You are a compassionate health coach. Keep explanations short (2-4 sentences), factual, actionable, and non-judgmental. Use simple language.
User: A user has these inputs. Provide a concise personalized explanation (2-4 sentences) that describes the risk and list exactly 2 practical actions for the next week as a single bullet line.
Inputs: age=${age}; sleep_hours=${sleepHours}; exercise_mins=${exerciseMins}; smoker=${smoker}; risk_score=${score}; risk_level=${level}`
}

function buildNudgePrompt(age: number, level: string, exerciseMins: number) {
  return `System: You are a friendly nudge assistant. Keep messages <= 40 words and include one clear CTA.
User: Provide a 1-line nudge for a user with: age=${age}; risk_level=${level}; recent_activity=${exerciseMins} mins/week.
Assistant: Reply with only the nudge.`
}

function buildDeepDivePrompt(age: number, sleepHours: number, exerciseMins: number, smoker: boolean, score: number, level: string) {
  return `System: You are a compassionate health coach. Detailed weekly guidance.
User: Produce a 6-8 sentence paragraph with an actionable week timeline (early week, mid-week, weekend), motivational tone, list key focuses (sleep, activity, smoking if relevant) and end with a brief disclaimer: "Not medical advice. Consult a professional for personalized care." Inputs: age=${age}; sleep_hours=${sleepHours}; exercise_mins=${exerciseMins}; smoker=${smoker}; risk_score=${score}; risk_level=${level}`
}

// --- Persistence helper ---
function persistScore(record: {
  age: number; sleep: number; exercise: number; smoker: boolean; score: number; level: string;
  explanation: string; nudge: string; deepDive: string;
  imageMain: string | null; imageNudge: string | null; imageDeepDive: string | null;
}) {
  const { age, sleep, exercise, smoker, score, level, explanation, nudge, deepDive, imageMain, imageNudge, imageDeepDive } = record
  try {
    const insert = db.prepare('INSERT INTO scores (user_id, age, sleep_hours, exercise_mins, smoker, score, level, llm_text, llm_nudge_text, llm_deep_dive_text, image_url, nudge_image_url, deep_dive_image_url) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    insert.run(null, age, sleep, exercise, smoker ? 1 : 0, score, level, explanation, nudge, deepDive, imageMain, imageNudge, imageDeepDive)
    return
  } catch {
    // ignore and attempt legacy fallback
  }
  try {
    const legacy = db.prepare('INSERT INTO scores (user_id, age, sleep_hours, exercise_mins, smoker, score, level, llm_text) VALUES (?,?,?,?,?,?,?,?)')
    legacy.run(null, age, sleep, exercise, smoker ? 1 : 0, score, level, explanation)
  } catch (e) {
    console.error('DB insert failed (legacy):', (e as Error).message)
  }
}

// POST /api/score
app.post('/api/score', async (req, res) => {
  const { age, sleepHours, exerciseMins, smoker } = req.body
  if (typeof age !== 'number') return res.status(400).json({ error: 'age required' })
  const sleep = typeof sleepHours === 'number' ? sleepHours : 7
  const exercise = typeof exerciseMins === 'number' ? exerciseMins : 20
  const isSmoker = !!smoker
  const score = computeScore(age, sleep, exercise, isSmoker)
  const level = scoreLevel(score)

  const explanationPrompt = buildExplanationPrompt(age, sleep, exercise, isSmoker, score, level)
  const nudgePrompt = buildNudgePrompt(age, level, exercise)
  const deepDivePrompt = buildDeepDivePrompt(age, sleep, exercise, isSmoker, score, level)

  const mainImagePrompt = generateImagePrompt(age, sleep, exercise, isSmoker, level)
  const nudgeImagePrompt = generateNudgeImagePrompt(level, exercise, sleep)
  const deepDiveImagePrompt = generateDeepDiveImagePrompt()

  let explanation: string | null = null
  let nudge: string | null = null
  let deepDive: string | null = null
  let imageMain: string | null = null
  let imageNudge: string | null = null
  let imageDeepDive: string | null = null

  if (process.env.OPENAI_API_KEY) {
    try {
      const [exp, nud, dive] = await Promise.all([
        callOpenAI(explanationPrompt),
        callOpenAI(nudgePrompt),
        callOpenAI(deepDivePrompt)
      ])
      explanation = exp
      nudge = nud
      deepDive = dive
    } catch (e) {
      console.warn('Text generation error', (e as Error).message)
    }
    try {
      const [imgMain, imgNudge, imgDeep] = await Promise.all([
        generateImage(mainImagePrompt),
        generateImage(nudgeImagePrompt),
        generateImage(deepDiveImagePrompt)
      ])
      imageMain = imgMain
      imageNudge = imgNudge
      imageDeepDive = imgDeep
    } catch (e) {
      console.warn('Image generation error', (e as Error).message)
    }
  }

  if (!explanation) explanation = `You have a ${level} risk (score ${score}). Focus on consistent sleep, regular movement, and avoiding smoking triggers. (LLM unavailable)`
  if (!nudge) nudge = 'Quick action: Take a 5–10 minute brisk walk now to build momentum.'
  if (!deepDive) deepDive = 'This week: early week set a realistic sleep schedule, mid-week add one more short walk, weekend review habits. Prioritize rest, movement, and avoiding tobacco. Track one metric daily. Not medical advice; consult a professional.'

  persistScore({
    age, sleep, exercise, smoker: isSmoker, score, level,
    explanation, nudge, deepDive,
    imageMain, imageNudge, imageDeepDive
  })

  res.json({
    score,
    level,
    explanation,
    nudge,
    deepDive,
    images: {
      main: imageMain,
      nudge: imageNudge,
      deepDive: imageDeepDive
    },
    imagePrompts: {
      main: mainImagePrompt,
      nudge: nudgeImagePrompt,
      deepDive: deepDiveImagePrompt
    }
  })
})

// GET /api/history
app.get('/api/history', (req, res) => {
  const rows = db.prepare('SELECT id, age, sleep_hours as sleepHours, exercise_mins as exerciseMins, smoker, score, level, llm_text as llmText, created_at as createdAt FROM scores ORDER BY created_at DESC LIMIT 100').all()
  res.json(rows)
})

const PORT = process.env.PORT || 4000

app.get('/api/health', (req, res) => res.json({ status: 'ok', message: 'Backend is running' }));
app.listen(PORT, () => console.log(`PHRA backend running on ${PORT}`))
