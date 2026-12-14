import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { BrandMark } from "./BrandMark";
import { LiveClock } from "./LiveClock";
import { AppText } from "./ui/AppText";
import { Button } from "./ui/Button";
import { Card } from "./ui/Card";
import { Screen } from "./ui/Screen";
import { useAuth } from "@/auth/AuthContext";
import { formatWibDateTime } from "@/lib/datetime";
import { hasMeaningfulDraft, loadDraft } from "@/lib/report-draft";
import { colors, radius, spacing } from "@/theme";
import type { UserRole } from "@/types/auth";
import type { IoniconName } from "@/types/icon";

type ModuleItem = {
  icon: IoniconName;
  title: string;
  description: string;
  href?: Href;
};

const ADMIN_MODULES: ModuleItem[] = [
  {
    icon: "people-outline",
    title: "Kelola Karyawan",
    description: "Tambah, edit, izin, reset password, dan hapus akun.",
    href: "/admin/karyawan",
  },
  {
    icon: "cloud-upload-outline",
    title: "Import Excel",
    description: "Pratinjau dan pilih baris karyawan sebelum disimpan.",
    href: "/admin/karyawan/import",
  },
  {
    icon: "business-outline",
    title: "Divisi Pegawai",
    description: "Tambah, edit, dan hapus divisi.",
    href: "/admin/divisi",
  },
  {
    icon: "construct-outline",
    title: "Master Mesin",
    description: "Kelola unit, tipe, posisi, foto, dan QR mesin.",
    href: "/admin/mesin",
  },
  {
    icon: "cloud-upload-outline",
    title: "Import Excel Mesin",
    description: "Pratinjau baris Excel lalu buat unit massal.",
    href: "/admin/mesin/import",
  },
  {
    icon: "pricetags-outline",
    title: "Tipe & Posisi Mesin",
    description: "Atur kode tipe dan posisi untuk label QR.",
    href: "/admin/mesin/tipe",
  },
  {
    icon: "print-outline",
    title: "Cetak Label QR",
    description: "Buka halaman label siap cetak di browser.",
    href: "/admin/mesin/label",
  },
  {
    icon: "map-outline",
    title: "Tracking Lokasi",
    description: "Pantau posisi mekanik terbaru di peta.",
    href: "/admin/lokasi",
  },
  {
    icon: "stats-chart-outline",
    title: "Grafik Performa",
    description: "Jumlah pekerjaan selesai dan rata-rata durasi.",
    href: "/admin/performa",
  },
  {
    icon: "document-text-outline",
    title: "Rekapan & Export",
    description: "Rekap mingguan, bulanan, tahunan, dan per karyawan.",
    href: "/admin/rekapan",
  },
];

const MEKANIK_MODULES: ModuleItem[] = [
  {
    icon: "qr-code-outline",
    title: "Scan QR Mesin",
    description: "Pindai label mesin untuk membuka laporan kerja.",
    href: "/mekanik/scan",
  },
  {
    icon: "create-outline",
    title: "Laporan Kerja",
    description: "Timer Start/Finish, foto Before/After, dan lokasi.",
    href: "/mekanik/laporan/baru",
  },
  {
    icon: "time-outline",
    title: "Riwayat Laporan",
    description: "Lihat laporan kerja yang pernah Anda kirim.",
    href: "/mekanik/riwayat",
  },
];

type RoleHomeProps = {
  variant: UserRole;
};

/** Layar beranda sesuai role, dengan identitas dan jam WIB real-time. */
export function RoleHome({ variant }: RoleHomeProps) {
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);

  const userId = user?.id ?? null;
  const isMekanik = variant === "mekanik";

  // Segarkan indikator draft setiap kali beranda kembali ditampilkan.
  useFocusEffect(
    useCallback(() => {
      let active = true;

      if (!userId || !isMekanik) {
        setHasDraft(false);
        setDraftSavedAt(null);
        return () => {
          active = false;
        };
      }

      void loadDraft(userId)
        .then((draft) => {
          if (!active) {
            return;
          }

          const meaningful = hasMeaningfulDraft(draft, user?.nama);
          setHasDraft(meaningful);
          setDraftSavedAt(meaningful ? (draft?.savedAt ?? null) : null);
        })
        .catch(() => {
          if (active) {
            setHasDraft(false);
            setDraftSavedAt(null);
          }
        });

      return () => {
        active = false;
      };
    }, [isMekanik, userId, user?.nama]),
  );

  if (!user) {
    return null;
  }

  const isAdmin = variant === "admin";
  const modules = isAdmin ? ADMIN_MODULES : MEKANIK_MODULES;
  const initials = user.nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const handleSignOut = async () => {
    if (signingOut) {
      return;
    }

    setSigningOut(true);

    try {
      await signOut();
      // Stack.Protected pada root layout akan mengarahkan ke /login.
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Screen>
      <View style={styles.brandRow}>
        <BrandMark size={44} tone="soft" />
        <View style={styles.brandText}>
          <AppText variant="label" color={colors.textMuted}>
            TSW MECHANIC APP
          </AppText>
          <AppText variant="caption" color={colors.textMuted}>
            PT THREE SIX WORLD
          </AppText>
        </View>
        <View
          style={[
            styles.roleBadge,
            isAdmin ? styles.roleBadgeAdmin : styles.roleBadgeMekanik,
          ]}
        >
          <AppText
            variant="label"
            color={isAdmin ? colors.primary : colors.success}
          >
            {isAdmin ? "Admin" : "Mekanik"}
          </AppText>
        </View>
      </View>

      <View style={styles.greeting}>
        <AppText variant="caption" color={colors.textMuted}>
          Selamat datang,
        </AppText>
        <AppText variant="title" numberOfLines={2}>
          {user.nama}
        </AppText>
      </View>

      <View style={styles.clock}>
        <LiveClock />
      </View>

      <Card style={styles.card}>
        <View style={styles.identityRow}>
          <View style={styles.avatar}>
            <AppText variant="subheading" color={colors.white}>
              {initials || "?"}
            </AppText>
          </View>
          <View style={styles.identityText}>
            <AppText variant="bodyStrong">{user.nama}</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {user.nomorKaryawan}
            </AppText>
          </View>
        </View>

        <View style={styles.divider} />

        <InfoRow
          icon="business-outline"
          label="Divisi"
          value={user.division?.namaDivisi ?? "Belum ditentukan"}
        />
        <InfoRow
          icon="shield-checkmark-outline"
          label="Status akun"
          value={user.isActive ? "Aktif" : "Nonaktif"}
        />
      </Card>

      {isMekanik && hasDraft ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Lanjutkan draft laporan"
          onPress={() => router.push("/mekanik/laporan/baru")}
          style={({ pressed }) => [
            styles.draftCard,
            pressed && styles.menuRowPressed,
          ]}
        >
          <View style={styles.draftIcon}>
            <Ionicons
              name="document-text-outline"
              size={20}
              color={colors.warning}
            />
          </View>
          <View style={styles.draftText}>
            <AppText variant="bodyStrong">Draft laporan tersimpan</AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {draftSavedAt
                ? `Terakhir disimpan ${formatWibDateTime(draftSavedAt)}. `
                : ""}
              Ketuk untuk melanjutkan.
            </AppText>
          </View>
          <Ionicons
            name="chevron-forward"
            size={18}
            color={colors.textMuted}
          />
        </Pressable>
      ) : null}

      <AppText variant="subheading" style={styles.sectionTitle}>
        Izin dari Admin
      </AppText>

      <View style={styles.chipRow}>
        <PermissionChip
          icon="images-outline"
          label="Upload galeri"
          allowed={user.allowGalleryUpload}
        />
        <PermissionChip
          icon="location-outline"
          label="Tracking lokasi"
          allowed={user.allowLocationTracking}
        />
        <PermissionChip
          icon="shield-checkmark-outline"
          label="Laporan tanpa scan"
          allowed={user.allowDirectReport}
        />
      </View>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Menu {isAdmin ? "Admin" : "Mekanik"}
      </AppText>

      <Card padded={false} style={styles.card}>
        {modules.map((module, index) => {
          const href = module.href;

          const content = (
            <>
              <View style={styles.menuIcon}>
                <Ionicons
                  name={module.icon}
                  size={20}
                  color={colors.primary}
                />
              </View>
              <View style={styles.menuText}>
                <AppText variant="bodyStrong">{module.title}</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  {module.description}
                </AppText>
              </View>
              {href ? (
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.textMuted}
                />
              ) : (
                <View style={styles.soonBadge}>
                  <AppText variant="label" color={colors.warning}>
                    Segera
                  </AppText>
                </View>
              )}
            </>
          );

          return (
            <View key={module.title}>
              {index > 0 ? <View style={styles.menuDivider} /> : null}
              {href ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={module.title}
                  onPress={() => router.push(href)}
                  style={({ pressed }) => [
                    styles.menuRow,
                    pressed && styles.menuRowPressed,
                  ]}
                >
                  {content}
                </Pressable>
              ) : (
                <View style={styles.menuRow}>{content}</View>
              )}
            </View>
          );
        })}
      </Card>

      <AppText
        variant="caption"
        color={colors.textMuted}
        align="center"
        style={styles.footerNote}
      >
        {isAdmin
          ? "Seluruh modul admin sudah aktif: karyawan, import Excel, divisi, mesin, tracking lokasi, performa, serta rekapan & export."
          : "Laporan kerja, timer, foto Before/After, draft lokal, dan riwayat laporan sudah aktif."}
      </AppText>

      <Button
        label="Keluar"
        variant="secondary"
        icon="log-out-outline"
        loading={signingOut}
        onPress={handleSignOut}
      />
    </Screen>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: IoniconName;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={18} color={colors.textMuted} />
      <AppText variant="caption" color={colors.textMuted} style={styles.infoLabel}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" style={styles.infoValue} numberOfLines={2}>
        {value}
      </AppText>
    </View>
  );
}

function PermissionChip({
  icon,
  label,
  allowed,
}: {
  icon: IoniconName;
  label: string;
  allowed: boolean;
}) {
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: allowed ? colors.successSoft : colors.dangerSoft,
          borderColor: allowed ? colors.success : colors.danger,
        },
      ]}
    >
      <Ionicons name={icon} size={16} color={allowed ? colors.success : colors.danger} />
      <AppText
        variant="caption"
        color={allowed ? colors.success : colors.danger}
        style={styles.chipLabel}
      >
        {label}
      </AppText>
      <Ionicons
        name={allowed ? "checkmark-circle" : "close-circle"}
        size={16}
        color={allowed ? colors.success : colors.danger}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  brandText: {
    flex: 1,
    gap: 2,
  },
  roleBadge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderWidth: 1,
  },
  roleBadgeAdmin: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  roleBadgeMekanik: {
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
  },
  greeting: {
    marginTop: spacing.xxl,
    gap: spacing.xs,
  },
  clock: {
    marginTop: spacing.lg,
  },
  card: {
    marginTop: spacing.lg,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  identityText: {
    flex: 1,
    gap: 2,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.lg,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs + 2,
  },
  infoLabel: {
    width: 96,
  },
  infoValue: {
    flex: 1,
    textAlign: "right",
  },
  draftCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.warningSoft,
  },
  draftIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  draftText: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chipLabel: {
    fontWeight: "600",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  menuRowPressed: {
    backgroundColor: colors.primarySoft,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  menuText: {
    flex: 1,
    gap: 2,
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: spacing.lg + 52,
  },
  soonBadge: {
    backgroundColor: colors.warningSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  footerNote: {
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
    lineHeight: 18,
  },
});
