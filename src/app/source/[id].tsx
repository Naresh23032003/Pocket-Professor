// Source detail (spec §6): markdown notes + "quiz me on just this" + card
// list with edit/suspend/delete. This is also the post-ingestion trim step —
// cards never enter the queue silently (spec §3.7)… they enter as `new`, and
// this screen is where you prune before they surface.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Alert, FlatList, Pressable, View } from "react-native";
import { Body, PPButton, Screen, Surface, Title } from "@/components/ui";
import { useColors } from "@/hooks/use-colors";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";
import { spacing } from "@/lib/theme";
import type { Card, Source } from "@/lib/types";

export default function SourceDetail() {
  const colors = useColors();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { refresh } = useAppStore();
  const [source, setSource] = useState<Source | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [showNotes, setShowNotes] = useState(false);

  const load = useCallback(async () => {
    const [srcRes, cardRes] = await Promise.all([
      supabase.from("sources").select("*").eq("id", id).single(),
      supabase.from("cards").select("*").eq("source_id", id).order("prereq_rank"),
    ]);
    setSource(srcRes.data as Source);
    setCards((cardRes.data ?? []) as Card[]);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function toggleSuspend(card: Card) {
    const next = card.state === "suspended" ? "new" : "suspended";
    await supabase.from("cards").update({ state: next }).eq("id", card.id);
    load();
    refresh();
  }

  function remove(card: Card) {
    Alert.alert("Delete this card?", card.question, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await supabase.from("cards").delete().eq("id", card.id);
          load();
          refresh();
        },
      },
    ]);
  }

  if (!source) return <Screen />;

  return (
    <Screen>
      <Pressable onPress={() => router.back()} style={{ minHeight: 44, justifyContent: "center" }}>
        <Body secondary>‹ Library</Body>
      </Pressable>
      <Title>{source.title ?? "Untitled"}</Title>

      <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.lg }}>
        <View style={{ flex: 1 }}>
          <PPButton
            label="Quiz me on just this"
            onPress={() => router.push(`/quiz?mode=source&sourceId=${source.id}`)}
            disabled={cards.length === 0}
          />
        </View>
        <View style={{ flex: 1 }}>
          <PPButton
            label={showNotes ? "Show cards" : "Show notes"}
            variant="secondary"
            onPress={() => setShowNotes((v) => !v)}
          />
        </View>
      </View>

      {showNotes ? (
        <FlatList
          data={[source.summary_md ?? "No notes for this source."]}
          keyExtractor={(_, i) => String(i)}
          renderItem={({ item }) => (
            <Surface>
              <Body>{item}</Body>
            </Surface>
          )}
          contentContainerStyle={{ paddingBottom: spacing.xxl }}
        />
      ) : (
        <FlatList
          data={cards}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.xxl }}
          ListHeaderComponent={
            <Body secondary style={{ marginBottom: spacing.sm }}>
              {cards.length} cards · tap suspend to keep one out of the queue
            </Body>
          }
          renderItem={({ item }) => (
            <Surface style={{ gap: spacing.xs, opacity: item.state === "suspended" ? 0.5 : 1 }}>
              <Body style={{ fontWeight: "600" }}>{item.question}</Body>
              <Body secondary>{item.answer}</Body>
              <View style={{ flexDirection: "row", gap: spacing.lg, marginTop: spacing.xs }}>
                <Pressable onPress={() => toggleSuspend(item)} style={{ minHeight: 32, justifyContent: "center" }}>
                  <Body secondary style={{ color: colors.accent }}>
                    {item.state === "suspended" ? "Unsuspend" : "Suspend"}
                  </Body>
                </Pressable>
                <Pressable onPress={() => remove(item)} style={{ minHeight: 32, justifyContent: "center" }}>
                  <Body secondary style={{ color: colors.danger }}>Delete</Body>
                </Pressable>
              </View>
            </Surface>
          )}
        />
      )}
    </Screen>
  );
}
