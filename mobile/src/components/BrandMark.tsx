import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";

import { colors, radius } from "@/theme";

type BrandMarkProps = {
  size?: number;
  tone?: "solid" | "soft";
};

/** Ikon merek aplikasi (kunci pas) dengan latar membulat. */
export function BrandMark({ size = 52, tone = "solid" }: BrandMarkProps) {
  const solid = tone === "solid";

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: Math.max(radius.md, size * 0.28),
          backgroundColor: solid ? colors.primary : colors.primarySoft,
        },
      ]}
    >
      <Ionicons
        name="construct"
        size={size * 0.5}
        color={solid ? colors.white : colors.primary}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
  },
});
