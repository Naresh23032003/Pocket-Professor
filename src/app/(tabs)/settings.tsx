// Settings (spec §6): limits, session length, voice + speed, notifications,
// answer mode. Subscription (RevenueCat) is post-MVP — placeholder row only.
import { useState } from "react";
import { ScrollView, Switch, View } from "react-native";
import { Body, Chip, PPButton, Screen, Surface, Title } from "@/components/ui";
import { useColors } from "@/hooks/use-colors";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";
import { spacing } from "@/lib/theme";
import type { AnswerMode, NotificationMode, Profile } from "@/lib/types";

export default function Settings() {
  const colors = useColors();
  const { today, refresh } = useAppStore();
  const [saving, setSaving] = useState(false);
  const profile = today?.profile;

  async function update(patch: Partial<Profile>) {
    if (!profile) return;
    setSaving(true);
    try {
      await supabase.from("profiles").update(patch).eq("id", profile.id);
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  if (!profile) return <Screen><Title>Settings</Title></Screen>;

  return (
    <Screen>
      <Title>Settings</Title>
      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <Surface style={{ gap: spacing.sm }}>
          <Body style={{ fontWeight: "600" }}>New cards per day</Body>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {[5, 10, 15, 25].map((n) => (
              <Chip
                key={n}
                label={String(n)}
                selected={profile.daily_new_card_limit === n}
                onPress={() => update({ daily_new_card_limit: n })}
              />
            ))}
          </View>
        </Surface>

        <Surface style={{ gap: spacing.sm }}>
          <Body style={{ fontWeight: "600" }}>Session length</Body>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {[3, 5, 10, 15].map((n) => (
              <Chip
                key={n}
                label={`${n} min`}
                selected={profile.session_target_minutes === n}
                onPress={() => update({ session_target_minutes: n })}
              />
            ))}
          </View>
        </Surface>

        <Surface style={{ gap: spacing.sm }}>
          <Body style={{ fontWeight: "600" }}>Answer mode</Body>
          <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
            {(
              [
                ["hold_to_talk", "Hold to talk"],
                ["hands_free", "Hands-free"],
                ["typed", "Typed"],
              ] as [AnswerMode, string][]
            ).map(([value, label]) => (
              <Chip
                key={value}
                label={label}
                selected={profile.answer_mode === value}
                onPress={() => update({ answer_mode: value })}
              />
            ))}
          </View>
        </Surface>

        <Surface style={{ gap: spacing.sm }}>
          <Body style={{ fontWeight: "600" }}>Voice speed</Body>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {[1.0, 1.25, 1.5].map((n) => (
              <Chip
                key={n}
                label={`${n}x`}
                selected={Math.abs(profile.tts_speed - n) < 0.01}
                onPress={() => update({ tts_speed: n })}
              />
            ))}
          </View>
        </Surface>

        <Surface style={{ gap: spacing.sm }}>
          <Body style={{ fontWeight: "600" }}>Daily reminder</Body>
          <Body secondary>One per day at most. Never more.</Body>
          <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
            {(
              [
                ["daily", "Daily"],
                ["weekly_digest", "Weekly digest"],
                ["off", "Off"],
              ] as [NotificationMode, string][]
            ).map(([value, label]) => (
              <Chip
                key={value}
                label={label}
                selected={profile.notification_mode === value}
                onPress={() =>
                  update({
                    notification_mode: value,
                    notification_time:
                      value === "off" ? null : (profile.notification_time ?? "09:00:00"),
                  })
                }
              />
            ))}
          </View>
          {profile.notification_mode !== "off" ? (
            <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
              {["08:00:00", "09:00:00", "12:30:00", "18:00:00", "21:00:00"].map((t) => (
                <Chip
                  key={t}
                  label={t.slice(0, 5)}
                  selected={profile.notification_time === t}
                  onPress={() => update({ notification_time: t })}
                />
              ))}
            </View>
          ) : null}
        </Surface>

        <Surface style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ flex: 1, paddingRight: spacing.md }}>
              <Body style={{ fontWeight: "600" }}>Read slides & diagrams</Body>
              <Body secondary>
                Extract equations and diagrams from video frames during ingestion.
              </Body>
            </View>
            <Switch
              value={profile.visual_ingestion}
              onValueChange={(v) => update({ visual_ingestion: v })}
              trackColor={{ true: colors.accent }}
            />
          </View>
        </Surface>

        <Surface>
          <Body style={{ fontWeight: "600" }}>Subscription</Body>
          <Body secondary>Free plan. Pro (Pip's voice, teach-it-back) is coming.</Body>
        </Surface>

        <PPButton
          label="Sign out"
          variant="quiet"
          onPress={() => supabase.auth.signOut()}
          disabled={saving}
        />
      </ScrollView>
    </Screen>
  );
}
