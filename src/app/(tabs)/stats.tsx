// Stats (spec §6): retention, reviews/week, weakest concepts, per-track
// mastery. Honest numbers, no vanity metrics. The long-run counter lives
// here, informational only (spec §8).
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, View } from "react-native";
import { Body, Screen, Surface, Title } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";
import { spacing } from "@/lib/theme";

interface ReviewRow {
  card_id: string;
  rating: number;
  reviewed_at: string;
}

export default function Stats() {
  const { today, userId } = useAppStore();
  const [reviews, setReviews] = useState<ReviewRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      const since = new Date(Date.now() - 50 * 86_400_000).toISOString();
      supabase
        .from("reviews")
        .select("card_id, rating, reviewed_at")
        .eq("user_id", userId)
        .gte("reviewed_at", since)
        .then(({ data }) => setReviews((data ?? []) as ReviewRow[]));
    }, [userId]),
  );

  const total = reviews.length;
  const correct = reviews.filter((r) => r.rating >= 3).length;
  const retention = total ? Math.round((correct / total) * 100) : null;

  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const thisWeek = reviews.filter((r) => r.reviewed_at >= weekAgo).length;

  const studyDays = new Set(reviews.map((r) => r.reviewed_at.slice(0, 10))).size;

  // Weakest concepts: lowest average rating, min 3 reviews.
  const byConcept = new Map<string, { sum: number; n: number }>();
  for (const r of reviews) {
    const card = today?.cards.find((c) => c.id === r.card_id);
    const concept = card?.concept;
    if (!concept) continue;
    const agg = byConcept.get(concept) ?? { sum: 0, n: 0 };
    agg.sum += r.rating;
    agg.n += 1;
    byConcept.set(concept, agg);
  }
  const weakest = [...byConcept.entries()]
    .filter(([, v]) => v.n >= 3)
    .map(([concept, v]) => ({ concept, avg: v.sum / v.n }))
    .sort((a, b) => a.avg - b.avg)
    .slice(0, 5);

  return (
    <Screen>
      <Title>Stats</Title>
      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <Surface style={{ flex: 1 }}>
            <Body style={{ fontSize: 28, fontWeight: "600" }}>
              {retention === null ? "N/A" : `${retention}%`}
            </Body>
            <Body secondary>retention (50 days)</Body>
          </Surface>
          <Surface style={{ flex: 1 }}>
            <Body style={{ fontSize: 28, fontWeight: "600" }}>{thisWeek}</Body>
            <Body secondary>reviews this week</Body>
          </Surface>
        </View>

        <Surface>
          <Body>Studied {studyDays} of the last 50 days</Body>
        </Surface>

        <Surface style={{ gap: spacing.sm }}>
          <Body style={{ fontWeight: "600" }}>Weakest concepts</Body>
          {weakest.length === 0 ? (
            <Body secondary>Not enough reviews yet to tell.</Body>
          ) : (
            weakest.map((w) => (
              <Body key={w.concept} secondary>
                {w.concept} · avg {w.avg.toFixed(1)}/4
              </Body>
            ))
          )}
        </Surface>

        <Surface style={{ gap: spacing.sm }}>
          <Body style={{ fontWeight: "600" }}>Per-track mastery</Body>
          {(today?.tracks ?? []).map((t) => {
            const cards = today!.cards.filter((c) => c.track_id === t.id);
            const mastered = cards.filter((c) => c.state === "review").length;
            return (
              <Body key={t.id} secondary>
                {t.name}: {mastered}/{cards.length} in long-term review
              </Body>
            );
          })}
        </Surface>
      </ScrollView>
    </Screen>
  );
}
