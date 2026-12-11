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
  primary: "#0F3D6E",
  primaryDark: "#092946",
  primarySoft: "#E4EDF7",
  accent: "#F59E0B",
  accentSoft: "#FEF3C7",
  background: "#F4F6FA",
  surface: "#FFFFFF",
  surfaceMuted: "#EEF2F7",
  text: "#10233B",
  textMuted: "#5B6B7F",
  border: "#D8E0EA",
  borderStrong: "#B6C2D2",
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
  md: 12,
  lg: 18,
  xl: 26,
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
    letterSpacing: -0.5,
  },
  heading: {
    fontSize: fontSize.xl,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  subheading: {
    fontSize: fontSize.lg,
    fontWeight: "700",
  },
  body: {
    fontSize: fontSize.md,
    fontWeight: "400",
    lineHeight: 22,
  },
  bodyStrong: {
    fontSize: fontSize.md,
    fontWeight: "600",
    lineHeight: 22,
  },
  caption: {
    fontSize: fontSize.sm,
    fontWeight: "400",
    lineHeight: 18,
  },
  label: {
    fontSize: fontSize.xs,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
};

/** Bayangan kartu yang menyesuaikan platform. */
export const shadows: Record<"card" | "raised", ViewStyle> = {
  card: Platform.select<ViewStyle>({
    ios: {
      shadowColor: "#0B1F33",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 10,
    },
    android: { elevation: 2 },
    default: {},
  }) ?? {},
  raised: Platform.select<ViewStyle>({
    ios: {
      shadowColor: "#0B1F33",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.16,
      shadowRadius: 18,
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
