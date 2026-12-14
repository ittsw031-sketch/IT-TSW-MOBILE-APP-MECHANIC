import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { scanMachine } from "@/api/machines";
import { useAuth } from "@/auth/AuthContext";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/TextField";
import { colors, radius, spacing } from "@/theme";

const DUPLICATE_WINDOW_MS = 1500;

/**
 * Pemindai QR mesin. QR hanya berisi kode statis `TYPE-POS-NO`; sesi 30 menit
 * dibuat dan divalidasi sepenuhnya di server lewat `POST /api/machines/scan`.
 */
export default function ScanMesinScreen() {
  const { token } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualCode, setManualCode] = useState("");

  const lastScanRef = useRef<{ code: string; at: number } | null>(null);
  const busyRef = useRef(false);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/mekanik");
    }
  };

  const submitCode = useCallback(
    (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();

      if (!code || busyRef.current) {
        return;
      }

      if (!token) {
        setError("Sesi login tidak ditemukan. Silakan login kembali.");
        return;
      }

      busyRef.current = true;
      setBusy(true);
      setError(null);

      void scanMachine(token, code)
        .then((result) => {
          router.replace({
            pathname: "/mekanik/scan-result/[id]",
            params: { id: String(result.scan.id) },
          });
        })
        .catch((caught: unknown) => {
          setError(
            caught instanceof ApiError
              ? caught.message
              : "QR gagal diverifikasi. Periksa koneksi lalu coba lagi.",
          );
        })
        .finally(() => {
          busyRef.current = false;
          setBusy(false);
        });
    },
    [token],
  );

  const handleBarcodeScanned = useCallback(
    (data: string) => {
      if (busyRef.current) {
        return;
      }

      const code = data.trim().toUpperCase();
      const last = lastScanRef.current;
      const now = Date.now();

      if (last && last.code === code && now - last.at < DUPLICATE_WINDOW_MS) {
        return;
      }

      lastScanRef.current = { code, at: now };
      submitCode(code);
    },
    [submitCode],
  );

  return (
    <View style={styles.root}>
      {permission?.granted ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={busy ? undefined : (result) => {
            handleBarcodeScanned(result.data);
          }}
        />
      ) : (
        <View style={styles.permissionBackground} />
      )}

      <View style={styles.scrim} pointerEvents="none" />

      <SafeAreaView style={styles.safe} edges={["top", "bottom", "left", "right"]}>
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tutup pemindai"
            hitSlop={8}
            onPress={goBack}
            style={styles.topButton}
          >
            <Ionicons name="close" size={22} color={colors.white} />
          </Pressable>

          <View style={styles.topTitle}>
            <AppText variant="label" color={colors.white}>
              Pindai QR Mesin
            </AppText>
            <AppText variant="caption" color="rgba(255,255,255,0.78)">
              Arahkan kamera ke label QR TSW
            </AppText>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              torch ? "Matikan lampu kamera" : "Nyalakan lampu kamera"
            }
            accessibilityState={{ selected: torch }}
            hitSlop={8}
            onPress={() => setTorch((current) => !current)}
            style={[styles.topButton, torch && styles.topButtonActive]}
          >
            <Ionicons
              name={torch ? "flash" : "flash-outline"}
              size={20}
              color={torch ? colors.warning : colors.white}
            />
          </Pressable>
        </View>

        <View style={styles.scannerArea}>
          {permission?.granted ? (
            <View style={styles.frame}>
              <Corner style={styles.cornerTopLeft} />
              <Corner style={styles.cornerTopRight} />
              <Corner style={styles.cornerBottomLeft} />
              <Corner style={styles.cornerBottomRight} />

              <View style={styles.frameLine} />

              {busy ? (
                <View style={styles.busyOverlay}>
                  <ActivityIndicator size="large" color={colors.white} />
                  <AppText variant="caption" color={colors.white}>
                    Memverifikasi QR...
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : (
            <Card style={styles.permissionCard}>
              <View style={styles.permissionIcon}>
                <Ionicons
                  name="camera-outline"
                  size={26}
                  color={colors.primary}
                />
              </View>
              <AppText variant="bodyStrong" align="center">
                Izin kamera diperlukan
              </AppText>
              <AppText variant="caption" color={colors.textMuted} align="center">
                {permission
                  ? "Aktifkan izin kamera agar QR mesin dapat dipindai."
                  : "Memeriksa izin kamera..."}
              </AppText>
              <Button
                label="Izinkan Kamera"
                icon="camera-outline"
                loading={!permission}
                onPress={() => {
                  void requestPermission();
                }}
              />
              {permission && !permission.canAskAgain ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void Linking.openSettings();
                  }}
                >
                  <AppText variant="caption" color={colors.primary} align="center">
                    Buka Pengaturan
                  </AppText>
                </Pressable>
              ) : null}
            </Card>
          )}
        </View>

        <View style={styles.bottomPanel}>
          {error ? <Banner tone="error" message={error} /> : null}

          <AppText variant="caption" color="rgba(255,255,255,0.78)" align="center">
            Kode QR berisi TYPE-POS-NO. Sesi scan berlaku 30 menit dan hanya
            dapat dipakai untuk satu laporan.
          </AppText>

          {manualOpen ? (
            <Card style={styles.manualCard}>
              <TextField
                label="Kode Mesin"
                icon="keypad-outline"
                value={manualCode}
                onChangeText={setManualCode}
                placeholder="Contoh: SC-CAD-001"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={64}
              />
              <Button
                label="Gunakan Kode"
                icon="arrow-forward"
                loading={busy}
                disabled={!manualCode.trim()}
                onPress={() => {
                  submitCode(manualCode);
                }}
              />
            </Card>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => setManualOpen(true)}
              style={({ pressed }) => [
                styles.manualButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="keypad-outline" size={18} color={colors.white} />
              <AppText variant="caption" color={colors.white}>
                Kamera bermasalah? Masukkan kode manual
              </AppText>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

function Corner({ style }: { style: object }) {
  return <View style={[styles.corner, style]} />;
}

const FRAME_SIZE = 260;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#04121F",
  },
  safe: {
    flex: 1,
    justifyContent: "space-between",
  },
  permissionBackground: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#04121F",
  },
  scrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(3, 14, 26, 0.35)",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  topButton: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.22)",
  },
  topButtonActive: {
    backgroundColor: "rgba(245, 158, 11, 0.24)",
    borderColor: colors.warning,
  },
  topTitle: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  scannerArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
  },
  frame: {
    width: FRAME_SIZE,
    height: FRAME_SIZE,
    borderRadius: radius.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  corner: {
    position: "absolute",
    width: 42,
    height: 42,
    borderColor: colors.white,
  },
  cornerTopLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: radius.lg,
  },
  cornerTopRight: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: radius.lg,
  },
  cornerBottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: radius.lg,
  },
  cornerBottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: radius.lg,
  },
  frameLine: {
    width: "82%",
    height: 2,
    backgroundColor: "rgba(245, 158, 11, 0.85)",
    borderRadius: radius.full,
  },
  busyOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderRadius: radius.xl,
    backgroundColor: "rgba(4, 18, 31, 0.55)",
  },
  permissionCard: {
    width: "100%",
    gap: spacing.md,
    alignItems: "stretch",
  },
  permissionIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  bottomPanel: {
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
  },
  manualButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.22)",
  },
  manualCard: {
    gap: spacing.md,
  },
  pressed: {
    opacity: 0.75,
  },
});
