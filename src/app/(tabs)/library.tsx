// Library (spec §6): tracks → sources → cards.
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, SectionList, View } from "react-native";
import { Body, Screen, Surface, Title } from "@/components/ui";
import { useColors } from "@/hooks/use-colors";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";
import { spacing } from "@/lib/theme";
import type { Source } from "@/lib/types";

export default function Library() {
  const colors = useColors();
  const router = useRouter();
  const { today, userId } = useAppStore();
  const [sources, setSources] = useState<Source[]>([]);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from("sources")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    setSources((data ?? []) as Source[]);
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const sections = (today?.tracks ?? []).map((track) => ({
    title: track.name,
    data: sources.filter((s) => s.track_id === track.id),
  }));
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
            <Surface>
              <Body style={{ fontWeight: "600" }} >{item.title ?? "Untitled"}</Body>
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
          <View style={{ paddingTop: spacing.xl }}>
            <Body secondary>Nothing here yet. Add a video or PDF from the + tab.</Body>
          </View>
        }
      />
    </Screen>
  );
}
