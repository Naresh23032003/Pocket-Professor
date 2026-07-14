// The mic is the largest element on the quiz screen (spec §9).
// States: idle (solid accent), held (pulsing ring), processing (spinner).
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  Text,
  View,
} from "react-native";
import { useColors } from "../hooks/use-colors";
import { motionMs } from "../lib/theme";

const SIZE = 96;

export function MicButton({
  state,
  onPressIn,
  onPressOut,
}: {
  state: "idle" | "held" | "processing" | "disabled";
  onPressIn: () => void;
  onPressOut: () => void;
}) {
  const colors = useColors();
  const pulse = useRef(new Animated.Value(1)).current;
  const reduceMotion = useRef(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      reduceMotion.current = v;
    });
  }, []);

  useEffect(() => {
    if (state === "held" && !reduceMotion.current) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 1.15,
            duration: motionMs.standard * 2,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulse, {
            toValue: 1,
            duration: motionMs.standard * 2,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }
    pulse.setValue(1);
  }, [state, pulse]);

  return (
    <View style={{ alignItems: "center", gap: 8 }}>
      <Animated.View
        style={{
          transform: [{ scale: pulse }],
          borderRadius: SIZE,
          borderWidth: state === "held" ? 3 : 0,
          borderColor: colors.accent,
          padding: state === "held" ? 6 : 9,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hold to answer"
          accessibilityHint="Press and hold while speaking; release to submit"
          disabled={state === "processing" || state === "disabled"}
          onPressIn={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            onPressIn();
          }}
          onPressOut={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onPressOut();
          }}
          style={{
            width: SIZE,
            height: SIZE,
            borderRadius: SIZE / 2,
            backgroundColor:
              state === "disabled" ? colors.border : colors.accent,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {state === "processing" ? (
            <ActivityIndicator color="#FFFFFF" size="large" />
          ) : (
            <Ionicons name="mic" size={40} color="#FFFFFF" />
          )}
        </Pressable>
      </Animated.View>
      <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
        {state === "held"
          ? "Listening, release to submit"
          : state === "processing"
            ? "Thinking…"
            : "Hold to answer"}
      </Text>
    </View>
  );
}
