// Voice quiz loop (spec §5): ASKING → LISTENING → GRADING → FEEDBACK → NEXT.
// Every voice interaction has a visible text twin; typed answering is always
// available; the whole loop works muted.
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import * as Haptics from "expo-haptics";
import * as Speech from "expo-speech";
import { useCallback, useEffect, useRef, useState } from "react";
import { commitReview, gradeAnswer, transcribeAudio } from "../lib/api";
import { pip, sessionSignoff } from "../lib/pip";
import type { QueueCard } from "../lib/queue";
import type { GradeResult, Profile, Rating } from "../lib/types";

export type QuizPhase =
  | "asking"
  | "listening"
  | "recording"
  | "grading"
  | "feedback"
  | "done";

export interface FeedbackInfo {
  grade: GradeResult;
  transcript: string;
  nextIntervalLabel: string | null; // null in free practice
  mode: "voice" | "text";
}

export interface QuizSessionOptions {
  profile: Profile;
  /** false = free practice: no FSRS update, no review row (spec §4). */
  affectsSchedule: boolean;
  onSessionEnd?: (reviewed: number, correct: number) => void;
}

export function useQuizSession(queue: QueueCard[], opts: QuizSessionOptions) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<QuizPhase>("asking");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [feedback, setFeedback] = useState<FeedbackInfo | null>(null);
  const [sttNotice, setSttNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Rating[]>([]);
  const lowConfidenceStreak = useRef(0);
  const suggestedHoldToTalk = useRef(false);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const current = queue[index] as QueueCard | undefined;
  const muted = opts.profile.voice_id === "muted";

  // ASKING: Pip speaks the question; text is always on screen regardless.
  const ask = useCallback(
    (question: string) => {
      setPhase("asking");
      setLiveTranscript("");
      setFeedback(null);
      setError(null);
      if (muted) {
        setPhase("listening");
        return;
      }
      Speech.stop();
      Speech.speak(question, {
        rate: opts.profile.tts_speed,
        onDone: () => setPhase("listening"),
        onError: () => setPhase("listening"),
      });
    },
    [muted, opts.profile.tts_speed],
  );

  useEffect(() => {
    if (current) ask(current.card.question);
    else setPhase("done");
    return () => {
      Speech.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // LISTENING → RECORDING (hold-to-talk: press = start, release = submit).
  const startRecording = useCallback(async () => {
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setSttNotice("Microphone is off for this app. You can type instead.");
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    Speech.stop();
    await recorder.prepareToRecordAsync();
    recorder.record();
    setPhase("recording");
  }, [recorder]);

  const gradeAndFinish = useCallback(
    async (transcript: string, mode: "voice" | "text") => {
      if (!current) return;
      setPhase("grading");
      try {
        const grade = await gradeAnswer(
          current.card.question,
          current.card.answer,
          transcript,
        );
        await presentFeedback(grade, transcript, mode);
      } catch {
        // Grading unavailable; fail soft to self-grading (spec §5).
        await presentFeedback(
          { rating: 2, feedback_spoken: pip.gradeFail, missing: "" },
          transcript,
          mode,
        );
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current, opts.affectsSchedule],
  );

  const presentFeedback = useCallback(
    async (grade: GradeResult, transcript: string, mode: "voice" | "text") => {
      if (!current) return;
      let nextIntervalLabel: string | null = null;
      if (opts.affectsSchedule) {
        try {
          nextIntervalLabel = await commitReview({
            card: current.card,
            state: current.state,
            rating: grade.rating,
            mode,
            transcript,
            graderFeedback: grade.feedback_spoken,
          });
        } catch {
          setError("Saved locally failed. This review may not sync.");
        }
      }
      // A small conversational beat before the verdict lands, rather than a
      // jump-cut from "grading" straight to feedback.
      await new Promise((resolve) => setTimeout(resolve, 300));
      setFeedback({ grade, transcript, nextIntervalLabel, mode });
      setResults((r) => [...r, grade.rating]);
      setPhase("feedback");
      Haptics.notificationAsync(
        grade.rating >= 3
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning,
      ).catch(() => {});
      if (!muted && grade.feedback_spoken) {
        Speech.speak(grade.feedback_spoken, { rate: opts.profile.tts_speed });
      }
    },
    [current, muted, opts.affectsSchedule, opts.profile.tts_speed],
  );

  // Release mic → stop, transcribe, grade.
  const stopAndSubmit = useCallback(async () => {
    if (phase !== "recording") return;
    setPhase("grading");
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) throw new Error("no recording");
      const text = await transcribeAudio(uri);
      setLiveTranscript(text);

      // STT confidence check: garbage/near-empty transcript (spec §5).
      if (text.trim().length < 2) {
        lowConfidenceStreak.current++;
        if (lowConfidenceStreak.current === 1) {
          setSttNotice(pip.sttUnclearOnce); // said once, then typed input offered
        } else if (
          opts.profile.answer_mode === "hands_free" &&
          !suggestedHoldToTalk.current
        ) {
          suggestedHoldToTalk.current = true; // suggest once, never auto-switch
          setSttNotice(pip.suggestHoldToTalk);
        }
        setPhase("listening");
        return;
      }
      lowConfidenceStreak.current = 0;
      setSttNotice(null);
      await gradeAndFinish(text, "voice");
    } catch {
      setSttNotice(pip.sttUnclearOnce);
      setPhase("listening");
    }
  }, [phase, recorder, gradeAndFinish, opts.profile.answer_mode]);

  const submitTyped = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      setLiveTranscript(text);
      await gradeAndFinish(text.trim(), "text");
    },
    [gradeAndFinish],
  );

  // Grade override chip row: Again / Hard / Good / Easy (spec §5 FEEDBACK).
  // Rewrites card_state from the pre-review snapshot is out of scope for v1;
  // instead we re-apply on top only when the user changes the grade before
  // advancing; acceptable because override happens within seconds.
  const overrideGrade = useCallback(
    async (rating: Rating) => {
      if (!current || !feedback || feedback.grade.rating === rating) return;
      let nextIntervalLabel = feedback.nextIntervalLabel;
      if (opts.affectsSchedule) {
        try {
          nextIntervalLabel = await commitReview({
            card: current.card,
            state: current.state,
            rating,
            mode: feedback.mode,
            transcript: feedback.transcript,
            graderFeedback: `[override] ${feedback.grade.feedback_spoken}`,
          });
        } catch {
          setError("Couldn't save the new grade.");
        }
      }
      setFeedback({ ...feedback, grade: { ...feedback.grade, rating }, nextIntervalLabel });
      setResults((r) => [...r.slice(0, -1), rating]);
    },
    [current, feedback, opts.affectsSchedule],
  );

  const next = useCallback(() => {
    Speech.stop();
    if (index + 1 >= queue.length) {
      setPhase("done");
      const correct = results.filter((r) => r >= 3).length;
      opts.onSessionEnd?.(results.length, correct);
      if (!muted) {
        Speech.speak(sessionSignoff(results.length, correct), {
          rate: opts.profile.tts_speed,
        });
      }
    } else {
      setIndex((i) => i + 1);
    }
  }, [index, queue.length, results, muted, opts]);

  return {
    current,
    index,
    total: queue.length,
    phase,
    liveTranscript,
    feedback,
    sttNotice,
    error,
    results,
    startRecording,
    stopAndSubmit,
    submitTyped,
    overrideGrade,
    next,
    signoff: sessionSignoff(results.length, results.filter((r) => r >= 3).length),
  };
}
