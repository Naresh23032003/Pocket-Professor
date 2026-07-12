import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { useColorScheme } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colors = useColors();
  const scheme = useColorScheme();
  const router = useRouter();
  const segments = useSegments();
  const { userId, setUserId } = useAppStore();
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user.id ?? null);
      setAuthChecked(true);
      SplashScreen.hideAsync();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [setUserId]);

  // Auth gate: signed out → /sign-in; signed in on sign-in → tabs.
  useEffect(() => {
    if (!authChecked) return;
    const onAuthScreen = segments[0] === "sign-in";
    if (!userId && !onAuthScreen) router.replace("/sign-in");
    else if (userId && onAuthScreen) router.replace("/");
  }, [authChecked, userId, segments, router]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        statusBarStyle: scheme === "dark" ? "light" : "dark",
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="quiz" options={{ gestureEnabled: false }} />
      <Stack.Screen name="source/[id]" />
    </Stack>
  );
}
