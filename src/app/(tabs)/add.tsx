// Add content (spec §6): paste URL / pick PDF / browse the curated catalog.
import * as DocumentPicker from "expo-document-picker";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Body, Chip, PPButton, Screen, Surface, Title } from "@/components/ui";
import { useColors } from "@/hooks/use-colors";
import { addSource } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";
import { radius, spacing } from "@/lib/theme";
import type { CatalogItem } from "@/lib/types";

export default function Add() {
  const colors = useColors();
  const { today, userId } = useAppStore();
  const [url, setUrl] = useState("");
  const [trackId, setTrackId] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const tracks = today?.tracks ?? [];
  const activeTrack = trackId ?? tracks[0]?.id ?? null;

  useEffect(() => {
    supabase
      .from("catalog_items")
      .select("*")
      .order("order_rank")
      .then(({ data }) => setCatalog((data ?? []) as CatalogItem[]));
  }, []);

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
      setNotice("Got it — Pip is reading. Check the Library for progress.");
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
      setNotice("Got it — Pip is reading. Check the Library for progress.");
    } catch {
      setNotice("Upload failed. Try again on a steadier connection.");
    } finally {
      setBusy(false);
    }
  }

  async function ingestCatalogItem(item: CatalogItem) {
    if (!userId || !item.url) return;
    const target =
      tracks.find((t) => t.name === item.track_template)?.id ?? activeTrack;
    if (!target) return;
    setBusy(true);
    try {
      await addSource({
        userId,
        trackId: target,
        kind: item.kind === "pdf_link" ? "pdf" : "youtube",
        title: item.title ?? "Untitled",
        url: item.url,
      });
      setNotice(`Added "${item.title}" — Pip is reading.`);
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
          placeholder="Paste a YouTube link"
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
          Curated picks
        </Body>
        {catalog.map((item) => (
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
