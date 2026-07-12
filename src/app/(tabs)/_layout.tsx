import { Tabs } from "expo-router";
import { Text } from "react-native";
import { useColors } from "@/hooks/use-colors";

function icon(glyph: string) {
  return ({ focused }: { focused: boolean }) => (
    <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.45 }}>{glyph}</Text>
  );
}

export default function TabsLayout() {
  const colors = useColors();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: icon("📖") }} />
      <Tabs.Screen name="library" options={{ title: "Library", tabBarIcon: icon("🗂️") }} />
      <Tabs.Screen name="add" options={{ title: "Add", tabBarIcon: icon("＋") }} />
      <Tabs.Screen name="stats" options={{ title: "Stats", tabBarIcon: icon("📈") }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon("⚙️") }} />
    </Tabs>
  );
}
