# Pocket Professor 🎓

**A voice-first learning companion.** Feed it YouTube videos and PDFs — it turns them into notes and flashcards, schedules reviews with spaced repetition (FSRS), and quizzes you **out loud** in short daily sessions. A professor you talk to, who never lets you forget.

## Why it's different

Turning videos into flashcards is a commodity. Pocket Professor is built around two things the others don't have:

- 🎙️ **A hands-free spoken quiz loop** — Pip (your pocket professor) asks, you answer by voice, an LLM grades the substance of what you said and speaks back one line of feedback. Revise while walking, cooking, commuting.
- 🧘 **A calm, non-nagging personality** — at most one notification per day, no streak fire, no guilt, no "last chance!" Spaced repetition means a missed day costs nothing; the app is designed around that truth.

## Features

- **Ingest anything**: paste a YouTube link or upload a PDF → structured notes + atomic flashcards, ordered foundations-first
- **True spaced repetition**: FSRS scheduling (target retention 0.9) via [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)
- **Voice quiz**: hold-to-talk answering, live transcript, lenient-on-wording / strict-on-substance grading, tap-to-override grades
- **Fully usable muted**: every spoken interaction has a text twin — question on screen, typed answering, written feedback
- **Smart daily queue**: overdue cards first (interleaved across subjects), new cards dripped at your daily limit, sessions capped at ~5 minutes
- **Tracks with priorities**: set a goal and exam date per track; urgency rises automatically as the date nears
- **Gentle consistency**: weekly dots (5/7 is the goal), nothing ever resets, milestones celebrated in-app only
- **Curated catalog**: hand-picked starter sources per track (Karpathy, StatQuest, 3Blue1Brown, MIT OCW, and more)
- **Honest stats**: retention rate, reviews per week, weakest concepts, per-track mastery — no vanity metrics

## Stack

| Layer | Choice |
|---|---|
| App | Expo (React Native, TypeScript) + Expo Router — iOS, Android, web |
| Backend | Supabase — auth, Postgres (RLS on every table), storage, edge functions |
| Scheduling | ts-fsrs, client-side; state persisted to Postgres |
| Card generation | Groq · Llama 3.3 70B (edge function only — no keys on the client) |
| Answer grading | Groq · Llama 3.1 8B (fast, sub-2.5s feedback budget) |
| Speech-to-text | Groq · Whisper large-v3-turbo |
| Text-to-speech | Device TTS via expo-speech (Groq Orpheus planned) |
| Notifications | expo-notifications, local scheduling |

## Project structure

```
src/
  app/                    Screens (Expo Router)
    (tabs)/               Today · Library · Add · Stats · Settings
    quiz.tsx              Voice quiz loop
    source/[id].tsx       Notes + card management
    onboarding.tsx        3-step onboarding
  hooks/
    use-quiz-session.ts   Quiz state machine (ask → listen → grade → feedback)
  lib/
    fsrs.ts               FSRS scheduling wrapper
    queue.ts              Daily queue construction
    notifications.ts      Calm notification rules
    pip.ts                Pip's voice & copy
    theme.ts              Design tokens
supabase/
  migrations/             Schema + row-level security
  seed.sql                Curated starter catalog
  functions/
    ingest-source/        Transcript/PDF → chunks → cards + notes
    grade-answer/         Spoken-answer grading
    transcribe/           Whisper proxy
```

## Getting started

### 1. Supabase

```sh
supabase link --project-ref YOUR_PROJECT_REF
supabase db push                 # apply migrations
supabase db seed                 # load the curated catalog
supabase functions deploy ingest-source grade-answer transcribe
```

- Add your Groq API key to the project (Vault / function secrets) as `GROQ_API_KEY`.
- Create a **private** storage bucket named `uploads` for PDF files.

### 2. App

```sh
cp .env.example .env             # fill in your Supabase URL + anon key
npm install
npx expo start
```

Open in Expo Go, a simulator, or the web.

## Roadmap

- [ ] Whisper transcription fallback for caption-less videos
- [ ] Visual ingestion — read equations & diagrams from lecture slides
- [ ] Hands-free mode with voice-activity auto-submit
- [ ] Pip's own voice (Groq Orpheus TTS)
- [ ] "Teach it back" mode — explain a concept freely, get structured feedback
- [ ] Subscriptions (RevenueCat)

## License

MIT
