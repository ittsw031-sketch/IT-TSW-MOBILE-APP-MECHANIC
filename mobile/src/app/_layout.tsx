import { SplashScreen, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "@/auth/AuthContext";
import { colors } from "@/theme";

// Tahan splash screen sampai status sesi selesai dipulihkan.
void SplashScreen.preventAutoHideAsync().catch(() => {
  // Abaikan bila splash sudah tersembunyi (mis. saat fast refresh).
});

function RootNavigator() {
  const { status, user } = useAuth();

  useEffect(() => {
    if (status !== "loading") {
      SplashScreen.hide();
    }
  }, [status]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" />

        <Stack.Protected guard={status === "unauthenticated"}>
          <Stack.Screen name="login" />
        </Stack.Protected>

        <Stack.Protected
          guard={status === "authenticated" && user?.role === "mekanik"}
        >
          <Stack.Screen name="mekanik" />
        </Stack.Protected>

        <Stack.Protected
          guard={status === "authenticated" && user?.role === "admin"}
        >
          <Stack.Screen name="admin" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
