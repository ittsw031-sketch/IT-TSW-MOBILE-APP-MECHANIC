import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useAuth } from "@/auth/AuthContext";
import { colors } from "@/theme";

/**
 * Titik masuk aplikasi: arahkan ke login atau beranda sesuai role.
 * Status sesi dibaca dari SecureStore lalu diverifikasi ke /api/auth/me.
 */
export default function IndexScreen() {
  const { status, user } = useAuth();

  if (status === "loading") {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (status === "unauthenticated" || !user) {
    return <Redirect href="/login" />;
  }

  return <Redirect href={user.role === "admin" ? "/admin" : "/mekanik"} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
});
