// Weekly consistency, not daily fire (spec §8): seven dots, filled per study
// day. Goal defaults to 5/7 so a missed day is normal, not a catastrophe.
import { Text, View } from "react-native";
import { useColors } from "../hooks/use-colors";
import { spacing } from "../lib/theme";

export function WeekDots({ studyDays }: { studyDays: Set<string> }) {
  const colors = useColors();
  const days: { iso: string; label: string; isToday: boolean }[] = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86_400_000);
    days.push({
      iso: d.toISOString().slice(0, 10),
      label: "SMTWTFS"[d.getDay()],
      isToday: i === 0,
    });
  }
  const filled = days.filter((d) => studyDays.has(d.iso)).length;

  const caption =
    filled === 0
      ? "A quiet week so far."
      : `You showed up ${filled} day${filled === 1 ? "" : "s"} this week. That's enough.`;

  return (
    <View accessibilityLabel={caption} style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        {days.map((d) => (
          <View key={d.iso} style={{ alignItems: "center", gap: 4 }}>
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: studyDays.has(d.iso) ? colors.accent : colors.border,
                borderWidth: d.isToday ? 1.5 : 0,
                borderColor: colors.accent,
              }}
            />
            <Text style={{ fontSize: 10, color: colors.textSecondary }}>{d.label}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 13, color: colors.textSecondary }}>{caption}</Text>
    </View>
  );
}
