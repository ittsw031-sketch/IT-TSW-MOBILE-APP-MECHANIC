import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type TextInputInstance,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { BrandMark } from "@/components/BrandMark";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/TextField";
import { colors, radius, shadows, spacing } from "@/theme";

export default function LoginScreen() {
  const { signIn, sessionNotice } = useAuth();
  const passwordRef = useRef<TextInputInstance>(null);

  const [nomorKaryawan, setNomorKaryawan] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) {
      return;
    }

    const trimmedNomor = nomorKaryawan.trim();
    const localErrors: Record<string, string> = {};

    if (!trimmedNomor) {
      localErrors.nomorKaryawan = "Nomor karyawan wajib diisi.";
    }

    if (!password) {
      localErrors.password = "Password wajib diisi.";
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setError(null);
      return;
    }

    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      await signIn({
        nomorKaryawan: trimmedNomor,
        password,
      });
      // Root layout mengarahkan ke /admin atau /mekanik setelah status
      // autentikasi berubah (Stack.Protected).
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message);
        setFieldErrors(caught.fieldErrors);
      } else {
        setError("Terjadi kesalahan tak terduga. Silakan coba lagi.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.hero}>
            <BrandMark size={58} tone="soft" />
            <AppText variant="label" color={colors.primarySoft} style={styles.heroLabel}>
              Aplikasi Operasional Mekanik
            </AppText>
            <AppText variant="title" color={colors.white} style={styles.heroTitle}>
              TSW MECHANIC APP
            </AppText>
            <AppText variant="caption" color="#B9CCE2">
              PT THREE SIX WORLD
            </AppText>
          </View>

          <View style={styles.sheet}>
            <Card padded style={styles.card}>
              <AppText variant="heading">Masuk ke akun</AppText>
              <AppText variant="caption" color={colors.textMuted} style={styles.helper}>
                Gunakan Nomor Karyawan dan password yang diberikan Admin
                Mekanik.
              </AppText>

              {sessionNotice ? (
                <Banner tone="info" message={sessionNotice} />
              ) : null}

              {error ? <Banner tone="error" message={error} /> : null}

              <TextField
                label="Nomor Karyawan"
                icon="id-card-outline"
                value={nomorKaryawan}
                onChangeText={(text) => {
                  setNomorKaryawan(text);
                  if (fieldErrors.nomorKaryawan) {
                    setFieldErrors((current) => {
                      const next = { ...current };
                      delete next.nomorKaryawan;
                      return next;
                    });
                  }
                }}
                placeholder="Contoh: MKN001"
                error={fieldErrors.nomorKaryawan}
                returnKeyType="next"
                maxLength={50}
                onSubmitEditing={() => passwordRef.current?.focus()}
              />

              <TextField
                label="Password"
                icon="lock-closed-outline"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (fieldErrors.password) {
                    setFieldErrors((current) => {
                      const next = { ...current };
                      delete next.password;
                      return next;
                    });
                  }
                }}
                placeholder="Masukkan password"
                secureTextEntry
                error={fieldErrors.password}
                returnKeyType="go"
                maxLength={200}
                inputRef={passwordRef}
                onSubmitEditing={() => {
                  void handleSubmit();
                }}
              />

              <Button
                label="Masuk"
                icon="log-in-outline"
                loading={submitting}
                onPress={() => {
                  void handleSubmit();
                }}
                style={styles.submit}
              />
            </Card>

            <AppText
              variant="caption"
              color={colors.textMuted}
              align="center"
              style={styles.footer}
            >
              Belum memiliki akun? Hubungi Admin Mekanik untuk mendapatkan
              Nomor Karyawan dan password.
            </AppText>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.xxxl,
    paddingBottom: spacing.xxxl + spacing.lg,
    gap: spacing.xs,
    backgroundColor: colors.primary,
  },
  heroLabel: {
    marginTop: spacing.lg,
    color: "#8FB4D8",
  },
  heroTitle: {
    fontSize: 30,
    letterSpacing: -0.8,
  },
  sheet: {
    flexGrow: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xxxl,
  },
  card: {
    gap: spacing.lg,
    ...shadows.raised,
  },
  helper: {
    marginTop: -spacing.sm,
  },
  submit: {
    marginTop: spacing.xs,
  },
  footer: {
    marginTop: spacing.xl,
    lineHeight: 18,
    paddingHorizontal: spacing.md,
  },
});
