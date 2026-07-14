// Quiz screen (spec §5, §6): the voice loop with a text twin for everything.
// No timer pressure, no hearts, no lives.
import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { MicButton } from "@/components/mic-button";
import { Body, Chip, PPButton, ProgressBar, Screen, Surface } from "@/components/ui";
import { useColors } from "@/hooks/use-colors";
import { useQuizSession } from "@/hooks/use-quiz-session";
import {
  onSessionCompleted,
  requestPermissionInContext,
  rescheduleReminder,
} from "@/lib/notifications";
import { pip } from "@/lib/pip";
import { pickFreePractice, type QueueCard } from "@/lib/queue";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";
import { radius, spacing } from "@/lib/theme";
import type { Rating } from "@/lib/types";

const RATING_LABELS: Record<Rating, string> = {
  1: "Again",
  2: "Hard",
  3: "Good",
  4: "Easy",
};

export default function Quiz() {
  // Gate before any session hooks run: `today` must exist below.
  const { today } = useAppStore();
  if (!today) return <Screen />;
  return <QuizInner />;
}

function QuizInner() {
  const colors = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; sourceId?: string }>();
  const mode = params.mode ?? "daily";
  const { today, queue, markSessionDone, refresh } = useAppStore();
  const [typedMode, setTypedMode] = useState(false);
  const [typedText, setTypedText] = useState("");
  const [offerReminder, setOfferReminder] = useState(false);

  const affectsSchedule = mode === "daily" || mode === "ahead";

  const sessionQueue: QueueCard[] = useMemo(() => {
    if (!today) return [];
    if (mode === "daily") return queue?.cards ?? [];
    if (mode === "ahead") {
      // Pull forward tomorrow's new-card ration (learning ahead is fine, §4).
      const inQueue = new Set((queue?.cards ?? []).map((q) => q.card.id));
      return today.cards
        .filter((c) => c.state === "new" && !inQueue.has(c.id))
        .sort((a, b) => (a.prereq_rank ?? 0) - (b.prereq_rank ?? 0))
        .slice(0, today.profile.daily_new_card_limit)
        .map((card) => ({ card, state: today.states.get(card.id) ?? null, isNew: true }));
    }
    // Free practice: random, never touches the schedule (§4).
    const pool =
      mode === "source" && params.sourceId
        ? today.cards.filter((c) => c.source_id === params.sourceId)
        : today.cards;
    return pickFreePractice(pool).map((card) => ({
      card,
      state: today.states.get(card.id) ?? null,
      isNew: false,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today?.profile.id, mode, params.sourceId]);

  const session = useQuizSession(sessionQueue, {
    profile: today!.profile,
    affectsSchedule,
    onSessionEnd: async () => {
      if (!affectsSchedule || !today) return;
      markSessionDone();
      await onSessionCompleted();
      await rescheduleReminder(today.profile, 0, 0, true);
      // Offer the reminder in context, after the FIRST completed session (§7.2).
      if (!today.profile.notification_time) setOfferReminder(true);
      refresh();
    },
  });

  async function acceptReminder() {
    if (!today) return;
    const granted = await requestPermissionInContext();
    if (granted) {
      await supabase
        .from("profiles")
        .update({ notification_time: "09:00:00", notification_mode: "daily" })
        .eq("id", today.profile.id);
    }
    setOfferReminder(false);
  }

  if (!today) return <Screen />; // gate above guarantees this; narrows the type

  // ---------- Done ----------
  if (session.phase === "done") {
    return (
      <Screen style={{ justifyContent: "center", gap: spacing.lg }}>
        <Body style={{ fontSize: 28, fontWeight: "600" }}>{session.signoff}</Body>
        {session.results.length > 0 ? (
          <Body secondary>
            {session.results.filter((r) => r >= 3).length} of {session.results.length} solid.
          </Body>
        ) : null}
        {offerReminder ? (
          <Surface style={{ gap: spacing.sm }}>
            <Body>{pip.notificationOffer}</Body>
            <PPButton label="Yes, remind me at 9:00" variant="secondary" onPress={acceptReminder} />
            <PPButton label="No thanks" variant="quiet" onPress={() => setOfferReminder(false)} />
          </Surface>
        ) : null}
        {affectsSchedule ? (
          <View style={{ gap: spacing.sm }}>
            <PPButton
              label={pip.learnMoreLabel}
              variant="secondary"
              onPress={() => router.replace("/quiz?mode=ahead")}
            />
            <PPButton
              label={`${pip.freePracticeLabel} · ${pip.freePracticeNote}`}
              variant="quiet"
              onPress={() => router.replace("/quiz?mode=free")}
            />
          </View>
        ) : null}
        <PPButton label="Back to Today" onPress={() => router.dismissTo("/")} />
      </Screen>
    );
  }

  const track = today.tracks.find((t) => t.id === session.current?.card.track_id);
  const fb = session.feedback;

  return (
    <Screen>
      {/* Header: track name, position, quiet progress. No timers (spec §6). */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.sm }}>
        <Body secondary>{track?.name ?? "Mixed"}</Body>
        <Body secondary>
          {session.index + 1} of {session.total}
          {!affectsSchedule ? ` · ${pip.freePracticeNote.toLowerCase()}` : ""}
        </Body>
      </View>
      <View style={{ marginBottom: spacing.lg }}>
        <ProgressBar value={session.total ? session.index / session.total : 0} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
      <ScrollView contentContainerStyle={{ gap: spacing.lg, flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        {/* Question: always on screen, spoken or not (spec §5). */}
        <Surface>
          <Body style={{ fontSize: 20, fontWeight: "600" }}>
            {session.current?.card.question}
          </Body>
        </Surface>

        {/* Live transcript / typed answer */}
        {session.liveTranscript && !fb ? (
          <Body secondary>“{session.liveTranscript}”</Body>
        ) : null}
        {session.sttNotice ? <Body secondary>{session.sttNotice}</Body> : null}
        {session.error ? <Body secondary>{session.error}</Body> : null}

        {/* Feedback (spec §5): model answer, what was right/missing, grade chip. */}
        {fb ? (
          <Surface
            style={{
              gap: spacing.sm,
              borderLeftWidth: 3,
              borderLeftColor: fb.grade.rating >= 3 ? colors.correct : colors.partial,
            }}
          >
            {/* Icon + color together, never color alone (spec §9). */}
            <View style={{ flexDirection: "row", gap: spacing.xs, alignItems: "flex-start" }}>
              <Ionicons
                name={fb.grade.rating >= 3 ? "checkmark-circle" : fb.grade.rating === 2 ? "contrast" : "close-circle"}
                size={18}
                color={fb.grade.rating >= 3 ? colors.correct : colors.partial}
                style={{ marginTop: 2 }}
              />
              <Body style={{ flex: 1, color: fb.grade.rating >= 3 ? colors.correct : colors.partial, fontWeight: "600" }}>
                {fb.grade.feedback_spoken}
              </Body>
            </View>
            <Body>Answer: {session.current?.card.answer}</Body>
            {fb.grade.missing ? <Body secondary>Missed: {fb.grade.missing}</Body> : null}
            {fb.nextIntervalLabel ? (
              <Body secondary>next review in {fb.nextIntervalLabel}</Body>
            ) : null}
            <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
              {([1, 2, 3, 4] as Rating[]).map((r) => (
                <Chip
                  key={r}
                  label={RATING_LABELS[r]}
                  selected={fb.grade.rating === r}
                  onPress={() => session.overrideGrade(r)}
                />
              ))}
            </View>
            <PPButton label="Next" onPress={session.next} />
          </Surface>
        ) : null}

        <View style={{ flex: 1 }} />

        {/* Answer input: mic first, keyboard always one tap away (spec §5). */}
        {!fb ? (
          typedMode ? (
            <View style={{ gap: spacing.sm }}>
              <TextInput
                style={{
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                  borderRadius: radius.button,
                  backgroundColor: colors.surface,
                  color: colors.text,
                  padding: spacing.md,
                  fontSize: 16,
                  minHeight: 44,
                }}
                placeholder="Type your answer"
                placeholderTextColor={colors.textSecondary}
                value={typedText}
                onChangeText={setTypedText}
                multiline
                accessibilityLabel="Typed answer"
              />
              <PPButton
                label="Submit"
                onPress={() => {
                  session.submitTyped(typedText);
                  setTypedText("");
                }}
                disabled={!typedText.trim() || session.phase === "grading"}
                loading={session.phase === "grading"}
              />
              <PPButton label="Use the mic instead" variant="quiet" onPress={() => setTypedMode(false)} />
            </View>
          ) : (
            <View style={{ alignItems: "center", gap: spacing.md, paddingBottom: spacing.lg }}>
              <MicButton
                state={
                  session.phase === "recording"
                    ? "held"
                    : session.phase === "grading"
                      ? "processing"
                      : session.phase === "asking"
                        ? "disabled"
                        : "idle"
                }
                onPressIn={session.startRecording}
                onPressOut={session.stopAndSubmit}
              />
              <PPButton label="⌨ Type instead" variant="quiet" onPress={() => setTypedMode(true)} />
            </View>
          )
        ) : null}
      </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
