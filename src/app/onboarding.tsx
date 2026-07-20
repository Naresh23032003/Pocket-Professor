// Onboarding (spec §6): 3 steps max: tracks, goal/exam, first content.
// Notification permission is deliberately NOT requested here (spec §7.2).
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Body, Chip, PPButton, Screen, Surface, Title } from "@/components/ui";
import { useColors } from "@/hooks/use-colors";
import { addCatalogSource, addSource } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";
import { radius, spacing } from "@/lib/theme";
import type { CatalogItem } from "@/lib/types";

const SEED_TRACKS = ["Machine learning", "Data science", "Data engineering"];

export default function Onboarding() {
  const colors = useColors();
  const router = useRouter();
  const { userId, refresh } = useAppStore();
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [customTrack, setCustomTrack] = useState("");
  const [goal, setGoal] = useState("");
  const [trackIds, setTrackIds] = useState<Record<string, string>>({});
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [pastedUrl, setPastedUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    // Explicit columns: summary_md holds full precomputed course notes and
    // would bloat this list fetch.
    supabase
      .from("catalog_items")
      .select("id,track_template,title,author,url,kind,blurb,order_rank")
      .order("order_rank")
      .then(({ data }) => setCatalog((data ?? []) as CatalogItem[]));
  }, []);

  function toggle(name: string) {
    setSelected((s) => (s.includes(name) ? s.filter((n) => n !== name) : [...s, name]));
  }

  async function saveTracks() {
    if (!userId) return;
    setBusy(true);
    setNotice(null);
    try {
      const names = [...selected];
      if (customTrack.trim()) names.push(customTrack.trim());
      const { data, error } = await supabase
        .from("tracks")
        .insert(names.map((name) => ({ user_id: userId, name, goal: goal || null })))
        .select();
      if (error) throw error;
      const ids: Record<string, string> = {};
      for (const t of data ?? []) ids[t.name] = t.id;
      setTrackIds(ids);
      setStep(2);
    } catch {
      setNotice("Couldn't save your tracks. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function ingestCatalogItem(item: CatalogItem) {
    if (!userId || !item.url) return;
    const trackId = trackIds[item.track_template] ?? Object.values(trackIds)[0];
    if (!trackId) return;
    setBusy(true);
    try {
      await addCatalogSource({ userId, trackId, item });
      await refresh();
      router.replace("/");
    } finally {
      setBusy(false);
    }
  }

  async function ingestPastedUrl() {
    if (!userId || !pastedUrl.trim()) return;
    const trackId = Object.values(trackIds)[0];
    if (!trackId) return;
    setBusy(true);
    try {
      await addSource({
        userId,
        trackId,
        kind: pastedUrl.includes("youtu") ? "youtube" : "pdf",
        title: pastedUrl,
        url: pastedUrl.trim(),
      });
      await refresh();
      router.replace("/");
    } finally {
      setBusy(false);
    }
  }

  const relevantCatalog = catalog.filter(
    (c) => selected.includes(c.track_template) || customTrack,
  );

  const inputStyle = {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.button,
    backgroundColor: colors.surface,
    color: colors.text,
    padding: spacing.md,
    fontSize: 16,
    minHeight: 44,
  } as const;

  if (step === 0) {
    return (
      <Screen>
        <Title>What are you learning?</Title>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {SEED_TRACKS.map((name) => (
            <Chip key={name} label={name} selected={selected.includes(name)} onPress={() => toggle(name)} />
          ))}
        </View>
        <View style={{ height: spacing.lg }} />
        <TextInput
          style={inputStyle}
          placeholder="Or add your own track"
          placeholderTextColor={colors.textSecondary}
          value={customTrack}
          onChangeText={setCustomTrack}
        />
        <View style={{ flex: 1 }} />
        <PPButton
          label="Continue"
          onPress={() => setStep(1)}
          disabled={selected.length === 0 && !customTrack.trim()}
        />
      </Screen>
    );
  }

  if (step === 1) {
    return (
      <Screen>
        <Title>Why? (optional)</Title>
        <Body secondary>A goal helps Pip prioritize. Skip if you like.</Body>
        <View style={{ height: spacing.lg }} />
        <TextInput
          style={inputStyle}
          placeholder='e.g. "crack ML interviews"'
          placeholderTextColor={colors.textSecondary}
          value={goal}
          onChangeText={setGoal}
        />
        <View style={{ flex: 1 }} />
        {notice ? <Body secondary>{notice}</Body> : null}
        <PPButton label="Continue" onPress={saveTracks} loading={busy} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>Add your first source</Title>
      <TextInput
        style={inputStyle}
        placeholder="Paste a YouTube or PDF link"
        placeholderTextColor={colors.textSecondary}
        autoCapitalize="none"
        value={pastedUrl}
        onChangeText={setPastedUrl}
      />
      <View style={{ height: spacing.sm }} />
      {pastedUrl.trim() ? (
        <PPButton label="Ingest it" onPress={ingestPastedUrl} loading={busy} />
      ) : null}
      <View style={{ height: spacing.lg }} />
      <Body secondary>Or start from a curated pick:</Body>
      <FlatList
        data={relevantCatalog}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.md }}
        renderItem={({ item }) => (
          <Pressable onPress={() => ingestCatalogItem(item)} disabled={busy}>
            <Surface>
              <Body style={{ fontWeight: "600" }}>{item.title}</Body>
              <Body secondary>{item.author}</Body>
              {item.blurb ? <Body secondary>{item.blurb}</Body> : null}
            </Surface>
          </Pressable>
        )}
      />
    </Screen>
  );
}
