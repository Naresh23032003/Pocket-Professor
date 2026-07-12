// Design tokens (spec §9). One accent, two type weights, 4pt grid.

export const palette = {
  light: {
    background: "#FAF9F6", // warm off-white
    surface: "#FFFFFF",
    text: "#1C1B1A", // near-black
    textSecondary: "#6E6A64",
    border: "#E5E2DC", // hairline
    accent: "#0F6E56", // deep teal — primary actions + progress
    accentSoft: "#E3EFEA",
    pip: "#7C6BAE", // soft purple — Pip's identity
    pipSoft: "#EFECF7",
    correct: "#2E7D4F",
    partial: "#B07C1F",
    danger: "#B3442E",
  },
  dark: {
    background: "#141312",
    surface: "#1E1C1A",
    text: "#F2F0EC",
    textSecondary: "#A39E96",
    border: "#2C2A27",
    accent: "#3CA286",
    accentSoft: "#1C2E28",
    pip: "#A493D6",
    pipSoft: "#262133",
    correct: "#5DB47F",
    partial: "#D3A24A",
    danger: "#D3705C",
  },
} as const;

export type Colors = Record<keyof (typeof palette)["light"], string>;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  screen: 20, // screen padding
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  card: 16,
  button: 12,
  chip: 8,
} as const;

// Type scale: 28/semibold titles, 20/semibold questions, 16 body, 13 secondary.
export const type = {
  title: { fontSize: 28, fontWeight: "600" },
  question: { fontSize: 20, fontWeight: "600" },
  body: { fontSize: 16, fontWeight: "400" },
  secondary: { fontSize: 13, fontWeight: "400" },
} as const;

export const touchTarget = 44; // minimum touch target
export const motionMs = { short: 150, standard: 250 } as const; // never longer
