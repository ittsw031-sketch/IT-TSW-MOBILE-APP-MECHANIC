import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import {
  createDivision,
  deleteDivision,
  fetchDivisions,
  updateDivision,
} from "@/api/divisions";
import { useAuth } from "@/auth/AuthContext";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { TextField } from "@/components/ui/TextField";
import { colors, radius, spacing } from "@/theme";
import type { Division } from "@/types/admin";

type LoadMode = "initial" | "refresh" | "silent";

function deleteErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Divisi gagal dihapus. Silakan coba lagi.";
  }

  if (typeof error.details === "object" && error.details !== null) {
    const details = error.details as { users?: unknown; machines?: unknown };

    if (
      typeof details.users === "number" ||
      typeof details.machines === "number"
    ) {
      return `${error.message} (${details.users ?? 0} karyawan, ${
        details.machines ?? 0
      } mesin)`;
    }
  }

  return error.message;
}

export default function DivisiScreen() {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();

  const [divisions, setDivisions] = useState<Division[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const hasLoadedRef = useRef(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Division | null>(null);
  const [namaDivisi, setNamaDivisi] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    async (mode: LoadMode) => {
      if (!token) {
        setError("Sesi login tidak ditemukan. Silakan login kembali.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (mode === "initial") {
        setLoading(true);
      }

      if (mode === "refresh") {
        setRefreshing(true);
      }

      setError(null);

      try {
        setDivisions(await fetchDivisions(token));
      } catch (caught) {
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Daftar divisi gagal dimuat. Periksa koneksi lalu coba lagi.",
        );
      } finally {
        hasLoadedRef.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token],
  );

  useFocusEffect(
    useCallback(() => {
      void load(hasLoadedRef.current ? "silent" : "initial");
    }, [load]),
  );

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin");
    }
  };

  const openCreate = () => {
    setEditing(null);
    setNamaDivisi("");
    setKeterangan("");
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (division: Division) => {
    setEditing(division);
    setNamaDivisi(division.namaDivisi);
    setKeterangan(division.keterangan ?? "");
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (!saving) {
      setFormOpen(false);
    }
  };

  const handleSave = async () => {
    if (!token || saving) {
      return;
    }

    const trimmedName = namaDivisi.trim();

    if (!trimmedName) {
      setFormError("Nama divisi wajib diisi.");
      return;
    }

    if (trimmedName.length > 100) {
      setFormError("Nama divisi maksimal 100 karakter.");
      return;
    }

    if (keterangan.trim().length > 5000) {
      setFormError("Keterangan maksimal 5000 karakter.");
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      if (editing) {
        await updateDivision(token, editing.id, {
          namaDivisi: trimmedName,
          keterangan: keterangan.trim() || null,
        });
        Alert.alert("Divisi diperbarui", "Perubahan divisi berhasil disimpan.");
      } else {
        await createDivision(token, {
          namaDivisi: trimmedName,
          keterangan: keterangan.trim() || null,
        });
        Alert.alert("Divisi ditambahkan", "Divisi baru berhasil dibuat.");
      }

      setFormOpen(false);
      void load("silent");
    } catch (caught) {
      setFormError(
        caught instanceof ApiError
          ? caught.message
          : "Divisi gagal disimpan. Silakan coba lagi.",
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (division: Division) => {
    Alert.alert(
      "Hapus divisi?",
      `Divisi "${division.namaDivisi}" akan dihapus. Divisi yang masih dipakai karyawan atau mesin tidak dapat dihapus.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void handleDelete(division);
          },
        },
      ],
    );
  };

  const handleDelete = async (division: Division) => {
    if (!token || deletingId !== null) {
      return;
    }

    setDeletingId(division.id);

    try {
      await deleteDivision(token, division.id);
      setDivisions((current) =>
        current.filter((item) => item.id !== division.id),
      );
      Alert.alert("Divisi dihapus", `Divisi ${division.namaDivisi} telah dihapus.`);
    } catch (caught) {
      Alert.alert("Tidak dapat menghapus", deleteErrorMessage(caught));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <Screen scroll={false} padded={false}>
        <View style={styles.header}>
          <PageHeader
            title="Divisi Pegawai"
            subtitle={`${divisions.length} divisi terdaftar`}
            onBack={goBack}
          />
          <Button
            label="Tambah Divisi"
            icon="add"
            onPress={openCreate}
            style={styles.addButton}
          />
        </View>

        {error ? (
          <View style={styles.errorBlock}>
            <Banner tone="error" message={error} />
            <Button
              label="Coba lagi"
              icon="refresh-outline"
              variant="secondary"
              onPress={() => {
                void load("initial");
              }}
            />
          </View>
        ) : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <AppText variant="caption" color={colors.textMuted}>
              Memuat daftar divisi...
            </AppText>
          </View>
        ) : error && divisions.length === 0 ? null : (
          <FlatList
            style={styles.flex}
            data={divisions}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => (
              <Card style={styles.card}>
                <View style={styles.cardBody}>
                  <View style={styles.icon}>
                    <Ionicons
                      name="business-outline"
                      size={20}
                      color={colors.primary}
                    />
                  </View>
                  <View style={styles.text}>
                    <AppText variant="bodyStrong">{item.namaDivisi}</AppText>
                    <AppText
                      variant="caption"
                      color={colors.textMuted}
                      numberOfLines={3}
                    >
                      {item.keterangan ?? "Tanpa keterangan"}
                    </AppText>
                  </View>
                </View>

                <View style={styles.footer}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Edit divisi ${item.namaDivisi}`}
                    onPress={() => openEdit(item)}
                    style={({ pressed }) => [
                      styles.edit,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name="create-outline"
                      size={16}
                      color={colors.primary}
                    />
                    <AppText variant="caption" color={colors.primary}>
                      Edit
                    </AppText>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus divisi ${item.namaDivisi}`}
                    disabled={deletingId !== null}
                    hitSlop={6}
                    onPress={() => confirmDelete(item)}
                    style={({ pressed }) => [
                      styles.delete,
                      pressed && styles.pressed,
                      deletingId !== null && styles.disabled,
                    ]}
                  >
                    {deletingId === item.id ? (
                      <ActivityIndicator size="small" color={colors.danger} />
                    ) : (
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={colors.danger}
                      />
                    )}
                  </Pressable>
                </View>
              </Card>
            )}
            contentContainerStyle={[
              styles.list,
              divisions.length === 0 && styles.listEmpty,
            ]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  void load("refresh");
                }}
                colors={[colors.primary]}
                tintColor={colors.primary}
              />
            }
            ListEmptyComponent={
              <EmptyState
                icon="business-outline"
                title="Belum ada divisi"
                description="Tambahkan divisi agar karyawan dan mesin dapat dikelompokkan."
                actionLabel="Tambah Divisi"
                onAction={openCreate}
              />
            }
          />
        )}
      </Screen>

      <Modal
        visible={formOpen}
        transparent
        animationType="fade"
        onRequestClose={closeForm}
      >
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            accessibilityLabel="Tutup form divisi"
            onPress={closeForm}
            style={styles.backdrop}
          />

          <View
            style={[
              styles.sheet,
              { paddingBottom: insets.bottom + spacing.xl },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitle}>
                <AppText variant="subheading">
                  {editing ? "Edit Divisi" : "Tambah Divisi"}
                </AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  Nama divisi harus unik.
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup"
                disabled={saving}
                hitSlop={8}
                onPress={closeForm}
                style={styles.close}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              {formError ? <Banner tone="error" message={formError} /> : null}

              <TextField
                label="Nama Divisi"
                icon="business-outline"
                value={namaDivisi}
                onChangeText={(value) => {
                  setNamaDivisi(value);
                  setFormError(null);
                }}
                placeholder="Contoh: Maintenance"
                maxLength={100}
              />

              <TextField
                label="Keterangan (opsional)"
                value={keterangan}
                onChangeText={setKeterangan}
                placeholder="Deskripsi singkat divisi"
                multiline
                numberOfLines={3}
                maxLength={5000}
                style={styles.keterangan}
              />

              <Button
                label={editing ? "Simpan Perubahan" : "Tambah Divisi"}
                icon="save-outline"
                loading={saving}
                onPress={() => {
                  void handleSave();
                }}
                style={styles.sheetAction}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },
  addButton: {
    marginTop: spacing.md,
  },
  errorBlock: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  list: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  listEmpty: {
    flexGrow: 1,
    justifyContent: "center",
  },
  card: {
    padding: 0,
    overflow: "hidden",
    marginBottom: spacing.md,
  },
  cardBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
    gap: 2,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  edit: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  delete: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.75,
  },
  disabled: {
    opacity: 0.5,
  },
  modalRoot: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(9, 41, 70, 0.45)",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    maxHeight: "86%",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  sheetTitle: {
    flex: 1,
    gap: 2,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceMuted,
  },
  keterangan: {
    marginTop: spacing.lg,
  },
  sheetAction: {
    marginTop: spacing.lg,
  },
});
