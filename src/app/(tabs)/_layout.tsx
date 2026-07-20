import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import { Platform, type ColorValue } from "react-native";
import { useColors } from "@/hooks/use-colors";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function icon(name: IconName) {
  return ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={name} size={size} color={color} />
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
          // Web has no bottom safe-area inset; without explicit height the
          // labels get clipped.
          ...(Platform.OS === "web" ? { height: 64, paddingBottom: 8, paddingTop: 6 } : null),
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: icon("today-outline") }} />
      <Tabs.Screen name="library" options={{ title: "Library", tabBarIcon: icon("library-outline") }} />
      <Tabs.Screen name="add" options={{ title: "Add", tabBarIcon: icon("add-circle-outline") }} />
      <Tabs.Screen name="stats" options={{ title: "Stats", tabBarIcon: icon("stats-chart-outline") }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon("settings-outline") }} />
    </Tabs>
  );
}
