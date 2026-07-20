// Today (spec §6): one hero card, one Start button, week dots below.
// No infinite feeds, nothing else demanding attention.
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { PipMascot } from "@/components/pip-mascot";
import { Body, PPButton, Screen, Surface, Title } from "@/components/ui";
import { useColors } from "@/hooks/use-colors";
import { WeekDots } from "@/components/week-dots";
import { consumeAutoQuietedNotice } from "@/lib/notifications";
import { pip } from "@/lib/pip";
import { useAppStore } from "@/lib/store";
import { spacing } from "@/lib/theme";

export default function Today() {
  const router = useRouter();
  const colors = useColors();
  const { today, queue, loading, refresh, sessionDoneToday } = useAppStore();
  const [quietNotice, setQuietNotice] = useState(false);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  useEffect(() => {
    consumeAutoQuietedNotice().then(setQuietNotice);
  }, []);

  const hasWork = (queue?.cards.length ?? 0) > 0;
  const greeting = hasWork
    ? pip.ready
    : today?.profile.display_name
      ? `Hi, ${today.profile.display_name}`
      : "Today";
  const topics = today
    ? [...new Set(
        queue?.cards
          .map((c) => today.tracks.find((t) => t.id === c.card.track_id)?.name)
          .filter((n): n is string => !!n),
      )]
    : [];

  return (
    <Screen>
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
        contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }}
        showsVerticalScrollIndicator={false}
      >
        <PipMascot pose={hasWork ? "greeting" : sessionDoneToday ? "allClear" : "greeting"} size={56} />
        <Title>{greeting}</Title>

        {quietNotice ? (
          <Surface flat>
            <Body secondary>{pip.autoQuietedNotice}</Body>
          </Surface>
        ) : null}

        <Surface style={{ gap: spacing.md }}>
          {hasWork ? (
            <>
              <Body style={{ fontSize: 20, fontWeight: "600" }}>
                You'll revisit:{" "}
                {topics.length
                  ? topics.join(", ")
                  : `${queue!.cards.length} card${queue!.cards.length === 1 ? "" : "s"}`}
              </Body>
              <Body secondary>about {queue!.estimatedMinutes} min</Body>
              <PPButton label={pip.letsBegin} onPress={() => router.push("/quiz?mode=daily")} />
            </>
          ) : (
            <>
              <Body style={{ fontSize: 20, fontWeight: "600" }}>{pip.allClear}</Body>
              {sessionDoneToday ? (
                <View style={{ flexDirection: "row", gap: spacing.xl }}>
                  <Pressable onPress={() => router.push("/quiz?mode=ahead")} style={{ minHeight: 32 }}>
                    <Body secondary style={{ color: colors.accent }}>{pip.learnMoreLabel}</Body>
                  </Pressable>
                  <Pressable onPress={() => router.push("/quiz?mode=free")} style={{ minHeight: 32 }}>
                    <Body secondary style={{ color: colors.accent }}>{pip.freePracticeLabel}</Body>
                  </Pressable>
                </View>
              ) : (
                <PPButton
                  label="Add something to learn"
                  variant="secondary"
                  onPress={() => router.push("/add")}
                />
              )}
            </>
          )}
        </Surface>

        {today ? <WeekDots studyDays={today.studyDaysThisWeek} /> : null}

        {today?.tracks.map((track) => {
          const trackCards = today.cards.filter((c) => c.track_id === track.id);
          const mastered = trackCards.filter((c) => c.state === "review").length;
          const pct = trackCards.length
            ? Math.round((mastered / trackCards.length) * 100)
            : 0;
          return (
            <Surface key={track.id} flat>
              <Body style={{ fontWeight: "600" }}>{track.name}</Body>
              <Body secondary>
                {trackCards.length === 0
                  ? "No cards yet. Add a source"
                  : `${mastered}/${trackCards.length} in long-term review · ${pct}%`}
              </Body>
            </Surface>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
