// Row types mirroring supabase/migrations/0001_init.sql.

export type NotificationMode = "daily" | "weekly_digest" | "off";
export type AnswerMode = "hold_to_talk" | "hands_free" | "typed";
export type SourceKind = "youtube" | "pdf" | "catalog";
export type SourceStatus = "pending" | "processing" | "ready" | "failed";
export type CardLifecycle = "new" | "learning" | "review" | "suspended";
export type Rating = 1 | 2 | 3 | 4; // again | hard | good | easy

export interface Profile {
  id: string;
  display_name: string | null;
  daily_new_card_limit: number;
  session_target_minutes: number;
  notification_time: string | null; // "HH:MM:SS", null = off
  notification_mode: NotificationMode;
  voice_id: string;
  answer_mode: AnswerMode;
  visual_ingestion: boolean;
  tts_speed: number;
  created_at: string;
}

export interface Track {
  id: string;
  user_id: string;
  name: string;
  goal: string | null;
  exam_date: string | null; // ISO date
  priority: number; // 1..3
  color: string | null;
  created_at: string;
}

export interface Source {
  id: string;
  user_id: string;
  track_id: string | null;
  kind: SourceKind;
  title: string | null;
  url: string | null;
  status: SourceStatus;
  failure_reason: string | null;
  raw_text: string | null;
  summary_md: string | null;
  duration_minutes: number | null;
  created_at: string;
}

export interface Card {
  id: string;
  user_id: string;
  source_id: string | null;
  track_id: string | null;
  question: string;
  answer: string;
  concept: string | null;
  depth: number;
  prereq_rank: number | null;
  state: CardLifecycle;
  created_at: string;
}

export interface CardState {
  card_id: string;
  user_id: string;
  stability: number | null;
  difficulty: number | null;
  due: string | null;
  reps: number;
  lapses: number;
  last_review: string | null;
}

export interface Review {
  id: number;
  user_id: string;
  card_id: string;
  rating: Rating;
  mode: "voice" | "text";
  answer_transcript: string | null;
  grader_feedback: string | null;
  reviewed_at: string;
}

export interface CatalogItem {
  id: string;
  track_template: string;
  title: string | null;
  author: string | null;
  url: string | null;
  kind: "youtube" | "playlist" | "pdf_link" | null;
  blurb: string | null;
  order_rank: number | null;
}

export interface GradeResult {
  rating: Rating;
  feedback_spoken: string;
  missing: string;
}
