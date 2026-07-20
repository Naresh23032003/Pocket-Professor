// Library (spec §6): tracks → sources → cards.
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, SectionList, View } from "react-native";
import { PipMascot } from "@/components/pip-mascot";
import { Body, Screen, Surface, Title } from "@/components/ui";
import { useColors } from "@/hooks/use-colors";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";
import { spacing } from "@/lib/theme";
import type { Source } from "@/lib/types";

const RECENT_LIMIT = 3;

export default function Library() {
  const colors = useColors();
  const router = useRouter();
  const { today, userId, refresh } = useAppStore();
  const [sources, setSources] = useState<Source[]>([]);
  const [recentSourceIds, setRecentSourceIds] = useState<string[]>([]);

  // This screen can be the first one loaded (deep link, web reload); it
  // can't rely on the Today screen having populated the store.
  useEffect(() => {
    if (userId && !today) refresh();
  }, [userId, today, refresh]);

  const load = useCallback(async () => {
    if (!userId) return;
    const [sourcesRes, reviewsRes] = await Promise.all([
      supabase
        .from("sources")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("reviews")
        .select("reviewed_at, cards!inner(source_id)")
        .eq("user_id", userId)
        .order("reviewed_at", { ascending: false })
        .limit(50),
    ]);
    setSources((sourcesRes.data ?? []) as Source[]);

    // Most recently reviewed sources first, deduped, newest occurrence wins.
    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const row of (reviewsRes.data ?? []) as unknown as {
      cards: { source_id: string | null };
    }[]) {
      const sourceId = row.cards?.source_id;
      if (!sourceId || seen.has(sourceId)) continue;
      seen.add(sourceId);
      ordered.push(sourceId);
      if (ordered.length >= RECENT_LIMIT) break;
    }
    setRecentSourceIds(ordered);
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const recentlyLearned = recentSourceIds
    .map((id) => sources.find((s) => s.id === id))
    .filter((s): s is Source => !!s);

  const sections = recentlyLearned.length
    ? [{ title: "Recently learned", data: recentlyLearned }]
    : [];
  for (const track of today?.tracks ?? []) {
    sections.push({
      title: track.name,
      data: sources.filter((s) => s.track_id === track.id),
    });
  }
  const orphans = sources.filter((s) => !today?.tracks.some((t) => t.id === s.track_id));
  if (orphans.length) sections.push({ title: "Other", data: orphans });

  function statusLine(s: Source): string {
    const count = today?.cards.filter((c) => c.source_id === s.id).length ?? 0;
    switch (s.status) {
      case "ready":
        return `${count} cards`;
      case "failed":
        return s.failure_reason ?? "Processing failed";
      case "processing":
        return "Pip is reading this…";
      default:
        return "Waiting to process";
    }
  }

  return (
    <Screen>
      <Title>Library</Title>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.xxl }}
        renderSectionHeader={({ section }) => (
          <Body secondary style={{ marginTop: spacing.lg, fontWeight: "600" }}>
            {section.title}
          </Body>
        )}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/source/${item.id}`)}
            disabled={item.status !== "ready"}
          >
            <Surface flat>
              <Body style={{ fontWeight: "600" }}>{item.title ?? "Untitled"}</Body>
              <Body
                secondary
                style={item.status === "failed" ? { color: colors.danger } : undefined}
              >
                {statusLine(item)}
              </Body>
            </Surface>
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={{ paddingTop: spacing.xl, gap: spacing.md }}>
            <PipMascot pose="allClear" size={48} />
            <Body secondary>Nothing here yet. Add a video or PDF from the + tab.</Body>
          </View>
        }
      />
    </Screen>
  );
}
