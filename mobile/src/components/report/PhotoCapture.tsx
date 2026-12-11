import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import { AppText } from "../ui/AppText";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { colors, radius, spacing } from "@/theme";
import type { DraftPhoto } from "@/lib/report-draft";

type PhotoCaptureProps = {
  label: string;
  description: string;
  photo: DraftPhoto | null;
  galleryAllowed: boolean;
  busy: boolean;
  error?: string;
  onCamera: () => void;
  onGallery: () => void;
  onRemove: () => void;
};

/** Kartu pengambilan foto Before/After dengan kamera sebagai jalur utama. */
export function PhotoCapture({
  label,
  description,
  photo,
  galleryAllowed,
  busy,
  error,
  onCamera,
  onGallery,
  onRemove,
}: PhotoCaptureProps) {
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <AppText variant="bodyStrong">{label}</AppText>
          <AppText variant="caption" color={colors.textMuted}>
            {description}
          </AppText>
        </View>
        {photo ? (
          <View style={styles.readyBadge}>
            <Ionicons
              name="checkmark-circle"
              size={14}
              color={colors.success}
            />
            <AppText variant="label" color={colors.success}>
              Siap
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.preview}>
        {photo ? (
          <>
            <Image
              source={{ uri: photo.uri }}
              style={styles.image}
              resizeMode="cover"
              accessibilityLabel={label}
            />
            <View style={styles.sourceBadge}>
              <Ionicons
                name={photo.source === "camera" ? "camera" : "images"}
                size={12}
                color={colors.white}
              />
              <AppText variant="label" color={colors.white}>
                {photo.source === "camera" ? "Kamera" : "Galeri"}
              </AppText>
            </View>
          </>
        ) : (
          <View style={styles.empty}>
            <Ionicons
              name="camera-outline"
              size={30}
              color={colors.textMuted}
            />
            <AppText variant="caption" color={colors.textMuted} align="center">
              Belum ada foto. Ambil langsung dari kamera.
            </AppText>
          </View>
        )}

        {busy ? (
          <View style={styles.busyOverlay}>
            <ActivityIndicator size="small" color={colors.primary} />
            <AppText variant="caption" color={colors.textMuted}>
              Memproses foto...
            </AppText>
          </View>
        ) : null}
      </View>

      {error ? (
        <AppText variant="caption" color={colors.danger}>
          {error}
        </AppText>
      ) : null}

      <View style={styles.actions}>
        <Button
          label="Kamera"
          icon="camera-outline"
          fullWidth={false}
          disabled={busy}
          onPress={onCamera}
          style={styles.actionButton}
        />
        <Button
          label="Galeri"
          icon={galleryAllowed ? "images-outline" : "lock-closed-outline"}
          variant="secondary"
          fullWidth={false}
          disabled={busy || !galleryAllowed}
          onPress={onGallery}
          style={styles.actionButton}
        />
        {photo ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Hapus ${label}`}
            disabled={busy}
            hitSlop={6}
            onPress={onRemove}
            style={({ pressed }) => [
              styles.remove,
              pressed && styles.pressed,
              busy && styles.disabled,
            ]}
          >
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
          </Pressable>
        ) : null}
      </View>

      {!galleryAllowed ? (
        <AppText variant="caption" color={colors.textMuted}>
          Upload dari galeri dinonaktifkan Admin. Gunakan kamera langsung.
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  readyBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.successSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  preview: {
    height: 170,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.xl,
  },
  sourceBadge: {
    position: "absolute",
    left: spacing.sm,
    bottom: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(9, 41, 70, 0.82)",
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  busyOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255, 255, 255, 0.78)",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  actionButton: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: spacing.md,
  },
  remove: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.5,
  },
});
