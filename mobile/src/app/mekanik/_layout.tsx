import { Stack } from "expo-router";

import { colors } from "@/theme";

/** Stack layar mekanik. Hanya dapat diakses role `mekanik`. */
export default function MekanikLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
