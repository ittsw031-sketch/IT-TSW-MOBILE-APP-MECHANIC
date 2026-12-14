import {
  Platform,
  type TextStyle,
  type ViewStyle,
} from "react-native";

/**
 * Palet warna dasar TSW MECHANIC APP.
 * Semua layar dan komponen mengambil warna dari sini agar konsisten.
 */
export const colors = {
  primary: "#0E3B69",
  primaryDark: "#082741",
  primarySoft: "#E6EFF9",
  accent: "#F59E0B",
  accentSoft: "#FDF1D6",
  background: "#F2F5FA",
  surface: "#FFFFFF",
  surfaceMuted: "#EDF1F7",
  text: "#0F2237",
  textMuted: "#5A6B80",
  border: "#DCE4EE",
  borderStrong: "#B4C1D2",
  danger: "#B42318",
  dangerSoft: "#FEE4E2",
  success: "#067647",
  successSoft: "#D1FADF",
  warning: "#B54708",
  warningSoft: "#FEF0C7",
  white: "#FFFFFF",
  overlay: "rgba(9, 41, 70, 0.08)",
} as const;

/** Skala jarak (spacing) 4-based. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 36,
} as const;

/** Radius sudut yang dipakai komponen. */
export const radius = {
  sm: 8,
  md: 14,
  lg: 20,
  xl: 24,
  full: 999,
} as const;

/** Ukuran font dasar. */
export const fontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 21,
  xxl: 27,
} as const;

export type TypographyVariant =
  | "title"
  | "heading"
  | "subheading"
  | "body"
  | "bodyStrong"
  | "caption"
  | "label";

/** Gaya teks standar per varian. */
export const typography: Record<TypographyVariant, TextStyle> = {
  title: {
    fontSize: fontSize.xxl,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  heading: {
    fontSize: fontSize.xl,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  subheading: {
    fontSize: fontSize.lg,
    fontWeight: "700",
    letterSpacing: -0.1,
  },
  body: {
    fontSize: fontSize.md,
    fontWeight: "400",
    lineHeight: 23,
  },
  bodyStrong: {
    fontSize: fontSize.md,
    fontWeight: "600",
    lineHeight: 23,
  },
  caption: {
    fontSize: fontSize.sm,
    fontWeight: "400",
    lineHeight: 19,
  },
  label: {
    fontSize: fontSize.xs,
    fontWeight: "700",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
};

/** Bayangan kartu yang menyesuaikan platform. */
export const shadows: Record<"card" | "raised", ViewStyle> = {
  card: Platform.select<ViewStyle>({
    ios: {
      shadowColor: "#0B1F33",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.07,
      shadowRadius: 14,
    },
    android: { elevation: 2 },
    default: {},
  }) ?? {},
  raised: Platform.select<ViewStyle>({
    ios: {
      shadowColor: "#0B1F33",
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.14,
      shadowRadius: 20,
    },
    android: { elevation: 6 },
    default: {},
  }) ?? {},
};

export const theme = {
  colors,
  spacing,
  radius,
  fontSize,
  typography,
  shadows,
} as const;

export type Theme = typeof theme;
