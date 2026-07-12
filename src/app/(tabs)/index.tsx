// Today (spec §6): one hero card, one Start button, week dots below.
// No infinite feeds, nothing else demanding attention.
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { Body, PPButton, Screen, Surface, Title } from "@/components/ui";
import { WeekDots } from "@/components/week-dots";
import { consumeAutoQuietedNotice } from "@/lib/notifications";
import { pip } from "@/lib/pip";
import { useAppStore } from "@/lib/store";
import { spacing } from "@/lib/theme";

export default function Today() {
  const router = useRouter();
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
  const greeting = today?.profile.display_name
    ? `Hi, ${today.profile.display_name}`
    : "Today";

  return (
    <Screen>
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
        contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }}
        showsVerticalScrollIndicator={false}
      >
        <Title>{greeting}</Title>

        {quietNotice ? (
          <Surface>
            <Body secondary>{pip.autoQuietedNotice}</Body>
          </Surface>
        ) : null}

        <Surface style={{ gap: spacing.md }}>
          {hasWork ? (
            <>
              <Body style={{ fontSize: 28, fontWeight: "600" }}>
                {queue!.cards.length} card{queue!.cards.length === 1 ? "" : "s"} today
              </Body>
              <Body secondary>
                {queue!.dueCount} review{queue!.dueCount === 1 ? "" : "s"} ·{" "}
                {queue!.newCount} new · about {queue!.estimatedMinutes} min
              </Body>
              {queue!.overflow > 0 ? (
                <Body secondary>and {queue!.overflow} more if you're feeling it</Body>
              ) : null}
              <PPButton label="Start" onPress={() => router.push("/quiz?mode=daily")} />
            </>
          ) : (
            <>
              <Body style={{ fontSize: 20, fontWeight: "600" }}>{pip.allClear}</Body>
              {sessionDoneToday ? (
                <View style={{ gap: spacing.sm }}>
                  <PPButton
                    label={pip.learnMoreLabel}
                    variant="secondary"
                    onPress={() => router.push("/quiz?mode=ahead")}
                  />
                  <PPButton
                    label={`${pip.freePracticeLabel} · ${pip.freePracticeNote}`}
                    variant="quiet"
                    onPress={() => router.push("/quiz?mode=free")}
                  />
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
            <Surface key={track.id}>
              <Body style={{ fontWeight: "600" }}>{track.name}</Body>
              <Body secondary>
                {trackCards.length === 0
                  ? "No cards yet — add a source"
                  : `${mastered}/${trackCards.length} in long-term review · ${pct}%`}
              </Body>
            </Surface>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
