// Shared primitives. Flat surfaces, hairline borders, no shadows (spec §9).
import type { PropsWithChildren } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "../hooks/use-colors";
import { radius, spacing, touchTarget, type } from "../lib/theme";

/**
 * Screen shell: safe-area aware, and content is capped at a readable width
 * and centered, so the layout adapts from small phones to tablets/web.
 */
export function Screen({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        alignItems: "center",
        paddingTop: insets.top + spacing.md,
        paddingBottom: insets.bottom,
      }}
    >
      <View
        style={[
          {
            flex: 1,
            width: "100%",
            maxWidth: 560,
            paddingHorizontal: spacing.screen,
          },
          style,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

/** Thin, quiet progress bar (quiz header). */
export function ProgressBar({ value }: { value: number }) {
  const colors = useColors();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={{
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.border,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height: "100%",
          width: `${Math.min(100, Math.max(0, value * 100))}%`,
          borderRadius: 2,
          backgroundColor: colors.accent,
        }}
      />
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

// Larger devices (tablets, unfolded foldables) get a touch more body size;
// it reads as cramped otherwise at arm's length.
const LARGE_DEVICE_WIDTH = 768;

export function Body({
  children,
  secondary,
  style,
}: PropsWithChildren<{ secondary?: boolean; style?: StyleProp<TextStyle> }>) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const bodyFontSize = width >= LARGE_DEVICE_WIDTH ? 17 : type.body.fontSize;
  return (
    <Text
      style={[
        secondary ? (type.secondary as TextStyle) : (type.body as TextStyle),
        secondary ? null : { fontSize: bodyFontSize },
        { color: secondary ? colors.textSecondary : colors.text },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** flat: whitespace does the separating instead of a hairline border (spec §9). */
export function Surface({
  children,
  style,
  flat,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle>; flat?: boolean }>) {
  const colors = useColors();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: flat ? 0 : StyleSheet.hairlineWidth,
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
  // Disabled state uses muted colors, not opacity: layered opacity renders
  // as a lighter stripe over the label on react-native-web.
  const background = disabled
    ? variant === "primary"
      ? colors.accentSoft
      : variant === "secondary"
        ? colors.accentSoft
        : "transparent"
    : variant === "primary"
      ? colors.accent
      : variant === "secondary"
        ? colors.accentSoft
        : "transparent";
  const textColor = disabled
    ? colors.textSecondary
    : variant === "primary"
      ? "#FFFFFF"
      : variant === "secondary"
        ? colors.accent
        : colors.textSecondary;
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
        opacity: pressed ? 0.85 : 1,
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
