// Shared primitives. Flat surfaces, hairline borders, no shadows (spec §9).
import type { PropsWithChildren } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "../hooks/use-colors";
import { radius, spacing, touchTarget, type } from "../lib/theme";

export function Screen({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        {
          flex: 1,
          backgroundColor: colors.background,
          paddingHorizontal: spacing.screen,
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Title({ children }: PropsWithChildren) {
  const colors = useColors();
  return (
    <Text
      accessibilityRole="header"
      style={[type.title as TextStyle, { color: colors.text, marginBottom: spacing.lg }]}
    >
      {children}
    </Text>
  );
}

export function Body({
  children,
  secondary,
  style,
}: PropsWithChildren<{ secondary?: boolean; style?: StyleProp<TextStyle> }>) {
  const colors = useColors();
  return (
    <Text
      style={[
        secondary ? (type.secondary as TextStyle) : (type.body as TextStyle),
        { color: secondary ? colors.textSecondary : colors.text },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Surface({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const colors = useColors();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: radius.card,
          padding: spacing.lg,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function PPButton({
  label,
  onPress,
  variant = "primary",
  disabled,
  loading,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "quiet";
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
}) {
  const colors = useColors();
  const background =
    variant === "primary" ? colors.accent : variant === "secondary" ? colors.accentSoft : "transparent";
  const textColor =
    variant === "primary" ? "#FFFFFF" : variant === "secondary" ? colors.accent : colors.textSecondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: touchTarget,
        borderRadius: radius.button,
        backgroundColor: background,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={[type.body as TextStyle, { color: textColor, fontWeight: "600" }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  color,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
}) {
  const colors = useColors();
  const tint = color ?? colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={{
        minHeight: 32,
        borderRadius: radius.chip,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: selected ? tint : colors.border,
        backgroundColor: selected ? `${tint}22` : "transparent",
        paddingHorizontal: spacing.md,
        justifyContent: "center",
      }}
    >
      <Text style={[type.secondary as TextStyle, { color: selected ? tint : colors.textSecondary }]}>
        {label}
      </Text>
    </Pressable>
  );
}
