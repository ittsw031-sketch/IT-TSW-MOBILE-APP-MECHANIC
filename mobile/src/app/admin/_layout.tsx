import { Stack } from "expo-router";

import { colors } from "@/theme";

/** Stack layar admin. Hanya dapat diakses role `admin`. */
export default function AdminLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
