// Add content (spec §6): paste URL / pick PDF / browse the curated catalog.
import * as DocumentPicker from "expo-document-picker";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Body, Chip, PPButton, Screen, Surface, Title } from "@/components/ui";
import { useColors } from "@/hooks/use-colors";
import { addCatalogSource, addSource } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";
import { radius, spacing } from "@/lib/theme";
import type { CatalogItem } from "@/lib/types";

export default function Add() {
  const colors = useColors();
  const { today, userId, refresh } = useAppStore();
  const [url, setUrl] = useState("");
  const [trackId, setTrackId] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const tracks = today?.tracks ?? [];
  const activeTrack = trackId ?? tracks[0]?.id ?? null;

  // This screen can be the first one loaded (deep link, web reload); it
  // can't rely on the Today screen having populated the store.
  useEffect(() => {
    if (userId && !today) refresh();
  }, [userId, today, refresh]);

  useEffect(() => {
    // Explicit columns: summary_md holds full precomputed course notes and
    // would bloat this list fetch.
    supabase
      .from("catalog_items")
      .select("id,track_template,title,author,url,kind,blurb,order_rank")
      .order("order_rank")
      .then(({ data }) => setCatalog((data ?? []) as CatalogItem[]));
  }, []);

  // Show picks for the streams the user actually chose, in their track
  // order; fall back to everything for users with custom tracks only.
  const trackNames = new Set(tracks.map((t) => t.name));
  const relevantCatalog = catalog.filter((c) => trackNames.has(c.track_template));
  const visibleCatalog = relevantCatalog.length > 0 ? relevantCatalog : catalog;

  async function submitUrl() {
    if (!userId || !activeTrack || !url.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      await addSource({
        userId,
        trackId: activeTrack,
        kind: url.includes("youtu") ? "youtube" : "pdf",
        title: url.trim(),
        url: url.trim(),
      });
      setUrl("");
      setNotice("Got it. Pip is reading. Check the Library for progress.");
    } catch {
      setNotice("That didn't go through. Check the link and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function pickPdf() {
    if (!userId || !activeTrack) return;
    const result = await DocumentPicker.getDocumentAsync({ type: "application/pdf" });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setBusy(true);
    setNotice(null);
    try {
      const path = `${userId}/${Date.now()}-${asset.name}`;
      const file = await fetch(asset.uri).then((r) => r.arrayBuffer());
      const { error } = await supabase.storage.from("uploads").upload(path, file, {
        contentType: "application/pdf",
      });
      if (error) throw error;
      await addSource({
        userId,
        trackId: activeTrack,
        kind: "pdf",
        title: asset.name,
        url: path,
      });
      setNotice("Got it. Pip is reading. Check the Library for progress.");
    } catch {
      setNotice("Upload failed. Try again on a steadier connection.");
    } finally {
      setBusy(false);
    }
  }

  async function ingestCatalogItem(item: CatalogItem) {
    if (!userId || !item.url) return;
    setBusy(true);
    setNotice(null);
    try {
      // Resolve the target track from the freshest store state, loading it
      // first if this screen was opened before the Today data arrived.
      let currentTracks = useAppStore.getState().today?.tracks ?? [];
      if (currentTracks.length === 0) {
        await refresh();
        currentTracks = useAppStore.getState().today?.tracks ?? [];
      }
      let target =
        currentTracks.find((t) => t.name === item.track_template)?.id ??
        trackId ??
        currentTracks[0]?.id;
      if (!target) {
        // No tracks at all (e.g. onboarding was abandoned): a curated pick
        // implies its stream, so create that track on the spot.
        const { data, error } = await supabase
          .from("tracks")
          .insert({ user_id: userId, name: item.track_template })
          .select()
          .single();
        if (error || !data) {
          setNotice("Couldn't set up your track. Check your connection and try again.");
          return;
        }
        target = data.id as string;
      }
      const { instant } = await addCatalogSource({ userId, trackId: target, item });
      await refresh();
      setNotice(
        instant
          ? `Added "${item.title}". Cards are ready in your Library.`
          : `Added "${item.title}". Pip is reading.`,
      );
    } catch {
      setNotice(`Couldn't add "${item.title}". Check your connection and try again.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Title>Add content</Title>
      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {tracks.map((t) => (
            <Chip
              key={t.id}
              label={t.name}
              selected={t.id === activeTrack}
              onPress={() => setTrackId(t.id)}
            />
          ))}
        </View>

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
          placeholder="Paste a YouTube or PDF link"
          placeholderTextColor={colors.textSecondary}
          autoCapitalize="none"
          value={url}
          onChangeText={setUrl}
          accessibilityLabel="Source URL"
        />
        <PPButton label="Ingest link" onPress={submitUrl} disabled={!url.trim() || !activeTrack} loading={busy} />
        <PPButton label="Pick a PDF" variant="secondary" onPress={pickPdf} disabled={!activeTrack || busy} />
        {notice ? <Body secondary>{notice}</Body> : null}

        <Body secondary style={{ marginTop: spacing.md, fontWeight: "600" }}>
          Curated picks for your streams
        </Body>
        {visibleCatalog.map((item) => (
          <Pressable key={item.id} onPress={() => ingestCatalogItem(item)} disabled={busy}>
            <Surface>
              <Body style={{ fontWeight: "600" }}>{item.title}</Body>
              <Body secondary>
                {item.author} · {item.track_template}
              </Body>
              {item.blurb ? <Body secondary>{item.blurb}</Body> : null}
            </Surface>
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}
