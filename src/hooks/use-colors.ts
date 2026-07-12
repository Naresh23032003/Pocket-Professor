import { useColorScheme } from "react-native";
import { palette, type Colors } from "../lib/theme";

/** Full dark mode from day one (spec §9). */
export function useColors(): Colors {
  return useColorScheme() === "dark" ? palette.dark : palette.light;
}
