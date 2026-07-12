import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from "react-native";
import { Body, PPButton, Screen, Title } from "@/components/ui";
import { useColors } from "@/hooks/use-colors";
import { supabase } from "@/lib/supabase";
import { radius, spacing } from "@/lib/theme";

export default function SignIn() {
  const colors = useColors();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"sign_in" | "sign_up">("sign_in");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      const { error } =
        mode === "sign_in"
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({ email, password });
      if (error) setMessage(error.message);
      else if (mode === "sign_up") router.replace("/onboarding");
    } finally {
      setBusy(false);
    }
  }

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

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1, justifyContent: "center", gap: spacing.md }}
      >
        <Title>Pocket Professor</Title>
        <Body secondary>
          A professor you talk to, who never lets you forget.
        </Body>
        <View style={{ height: spacing.lg }} />
        <TextInput
          style={inputStyle}
          placeholder="Email"
          placeholderTextColor={colors.textSecondary}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          accessibilityLabel="Email"
        />
        <TextInput
          style={inputStyle}
          placeholder="Password"
          placeholderTextColor={colors.textSecondary}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          accessibilityLabel="Password"
        />
        {message ? <Body secondary>{message}</Body> : null}
        <PPButton
          label={mode === "sign_in" ? "Sign in" : "Create account"}
          onPress={submit}
          loading={busy}
          disabled={!email || password.length < 6}
        />
        <PPButton
          label={mode === "sign_in" ? "New here? Create an account" : "Have an account? Sign in"}
          variant="quiet"
          onPress={() => setMode(mode === "sign_in" ? "sign_up" : "sign_in")}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}
