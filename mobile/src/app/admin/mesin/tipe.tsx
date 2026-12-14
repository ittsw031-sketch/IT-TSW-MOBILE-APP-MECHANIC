import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import {
  createMachinePosition,
  deleteMachinePosition,
  fetchMachinePositions,
  updateMachinePosition,
} from "@/api/machine-positions";
import {
  createMachineType,
  deleteMachineType,
  fetchMachineTypes,
  updateMachineType,
} from "@/api/machine-types";
import { useAuth } from "@/auth/AuthContext";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { TextField } from "@/components/ui/TextField";
import { colors, radius, spacing } from "@/theme";
import type {
  MachinePosition,
  MachinePositionInput,
  MachineType,
  MachineTypeInput,
} from "@/types/admin";

type EditorKind = "type" | "position";

type EditorState = {
  kind: EditorKind;
  id: number | null;
  nama: string;
  kode: string;
};

export default function TipePosisiMesinScreen() {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();

  const [types, setTypes] = useState<MachineType[]>([]);
  const [positions, setPositions] = useState<MachinePosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;

    void Promise.all([fetchMachineTypes(token), fetchMachinePositions(token)])
      .then(([typeList, positionList]) => {
        if (!active) {
          return;
        }

        setTypes(typeList);
        setPositions(positionList);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof ApiError
              ? caught.message
              : "Data tipe dan posisi gagal dimuat. Periksa koneksi lalu coba lagi.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [reloadKey, token]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin/mesin");
    }
  };

  const openEditor = (state: EditorState) => {
    setEditorError(null);
    setEditor(state);
  };

  const closeEditor = () => {
    if (saving) {
      return;
    }

    setEditor(null);
    setEditorError(null);
  };

  const handleSave = async () => {
    if (!token || !editor || saving) {
      return;
    }

    const nama = editor.nama.trim();
    const kode = editor.kode.trim().toUpperCase();

    if (!nama) {
      setEditorError(
        editor.kind === "type" ? "Nama tipe wajib diisi." : "Nama posisi wajib diisi.",
      );
      return;
    }

    if (kode && !/^[A-Z0-9]{1,16}$/.test(kode)) {
      setEditorError("Kode 1-16 karakter huruf/angka tanpa spasi.");
      return;
    }

    setSaving(true);
    setEditorError(null);

    try {
      if (editor.kind === "type") {
        const input: MachineTypeInput = {
          namaType: nama,
          ...(kode ? { kodeType: kode } : {}),
        };

        if (editor.id !== null) {
          await updateMachineType(token, editor.id, input);
        } else {
          await createMachineType(token, input);
        }
      } else {
        const input: MachinePositionInput = {
          namaPosition: nama,
          ...(kode ? { kodePosition: kode } : {}),
        };

        if (editor.id !== null) {
          await updateMachinePosition(token, editor.id, input);
        } else {
          await createMachinePosition(token, input);
        }
      }

      setEditor(null);
      setReloadKey((key) => key + 1);
    } catch (caught) {
      setEditorError(
        caught instanceof ApiError
          ? caught.message
          : "Data gagal disimpan. Silakan coba lagi.",
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (kind: EditorKind, id: number, nama: string) => {
    Alert.alert(
      kind === "type" ? "Hapus tipe mesin?" : "Hapus posisi mesin?",
      `${nama} akan dihapus. Data yang masih dipakai unit mesin tidak dapat dihapus.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void handleDelete(kind, id);
          },
        },
      ],
    );
  };

  const handleDelete = async (kind: EditorKind, id: number) => {
    if (!token || deletingKey !== null) {
      return;
    }

    const key = `${kind}-${id}`;
    setDeletingKey(key);

    try {
      if (kind === "type") {
        await deleteMachineType(token, id);
      } else {
        await deleteMachinePosition(token, id);
      }

      setReloadKey((value) => value + 1);
    } catch (caught) {
      Alert.alert(
        "Tidak dapat menghapus",
        caught instanceof ApiError
          ? caught.message
          : "Data gagal dihapus. Silakan coba lagi.",
      );
    } finally {
      setDeletingKey(null);
    }
  };

  const renderList = useCallback(
    (
      kind: EditorKind,
      items: {
        id: number;
        nama: string;
        kode: string;
        count: number;
      }[],
      emptyText: string,
    ) => {
      if (items.length === 0) {
        return (
          <Card style={styles.emptyCard}>
            <AppText variant="caption" color={colors.textMuted} align="center">
              {emptyText}
            </AppText>
          </Card>
        );
      }

      return items.map((item) => {
        const deleting = deletingKey === `${kind}-${item.id}`;

        return (
          <Card key={`${kind}-${item.id}`} style={styles.itemCard}>
            <View style={styles.itemBody}>
              <View style={styles.codeChip}>
                <AppText variant="label" color={colors.primary}>
                  {item.kode}
                </AppText>
              </View>
              <View style={styles.itemText}>
                <AppText variant="bodyStrong" numberOfLines={2}>
                  {item.nama}
                </AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  {item.count} unit mesin
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${item.nama}`}
                hitSlop={6}
                onPress={() =>
                  openEditor({
                    kind,
                    id: item.id,
                    nama: item.nama,
                    kode: item.kode,
                  })
                }
                style={styles.iconButton}
              >
                <Ionicons name="create-outline" size={18} color={colors.primary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Hapus ${item.nama}`}
                disabled={deleting}
                hitSlop={6}
                onPress={() => confirmDelete(kind, item.id, item.nama)}
                style={[styles.iconButton, styles.deleteButton]}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color={colors.danger} />
                ) : (
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                )}
              </Pressable>
            </View>
          </Card>
        );
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deletingKey],
  );

  return (
    <>
      <Screen>
        <PageHeader
          title="Tipe & Posisi"
          subtitle="Kode dipakai untuk menyusun label QR mesin."
          onBack={goBack}
        />

        {error ? (
          <View style={styles.errorBlock}>
            <Banner tone="error" message={error} />
            <Button
              label="Coba lagi"
              icon="refresh-outline"
              variant="secondary"
              onPress={() => {
                setLoading(true);
                setError(null);
                setReloadKey((key) => key + 1);
              }}
            />
          </View>
        ) : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <AppText variant="caption" color={colors.textMuted}>
              Memuat tipe dan posisi...
            </AppText>
          </View>
        ) : (
          <>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitle}>
                <AppText variant="subheading">Tipe Mesin</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  {types.length} tipe terdaftar
                </AppText>
              </View>
              <Button
                label="Tambah"
                icon="add"
                fullWidth={false}
                onPress={() =>
                  openEditor({ kind: "type", id: null, nama: "", kode: "" })
                }
                style={styles.addButton}
              />
            </View>

            <View style={styles.list}>
              {renderList(
                "type",
                types.map((type) => ({
                  id: type.id,
                  nama: type.namaType,
                  kode: type.kodeType,
                  count: type.machineCount,
                })),
                "Belum ada tipe mesin. Tambahkan tipe agar unit dapat dibuat.",
              )}
            </View>

            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitle}>
                <AppText variant="subheading">Posisi Mesin</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  {positions.length} posisi terdaftar
                </AppText>
              </View>
              <Button
                label="Tambah"
                icon="add"
                fullWidth={false}
                onPress={() =>
                  openEditor({ kind: "position", id: null, nama: "", kode: "" })
                }
                style={styles.addButton}
              />
            </View>

            <View style={styles.list}>
              {renderList(
                "position",
                positions.map((position) => ({
                  id: position.id,
                  nama: position.namaPosition,
                  kode: position.kodePosition,
                  count: position.machineCount,
                })),
                "Belum ada posisi mesin. Tambahkan posisi untuk label QR.",
              )}
            </View>

            <Card style={styles.noticeCard}>
              <View style={styles.noticeRow}>
                <Ionicons
                  name="information-circle-outline"
                  size={18}
                  color={colors.primary}
                />
                <AppText
                  variant="caption"
                  color={colors.textMuted}
                  style={styles.flex}
                >
                  Mengubah kode tipe/posisi akan membuat ulang seluruh kode QR
                  mesin terkait. Cetak ulang label setelah perubahan kode.
                </AppText>
              </View>
            </Card>
          </>
        )}
      </Screen>

      <Modal
        visible={editor !== null}
        transparent
        animationType="fade"
        onRequestClose={closeEditor}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityLabel="Tutup form"
            onPress={closeEditor}
            style={styles.backdrop}
          />
          <View
            style={[
              styles.sheet,
              { paddingBottom: insets.bottom + spacing.xl },
            ]}
          >
            <View style={styles.sheetHeader}>
              <AppText variant="subheading">
                {editor?.id !== null && editor !== null ? "Edit" : "Tambah"}{" "}
                {editor?.kind === "type" ? "Tipe Mesin" : "Posisi Mesin"}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup"
                hitSlop={8}
                onPress={closeEditor}
                style={styles.close}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.sheetBody}
            >
              <TextField
                label={editor?.kind === "type" ? "Nama Tipe" : "Nama Posisi"}
                value={editor?.nama ?? ""}
                onChangeText={(value) =>
                  setEditor((current) =>
                    current ? { ...current, nama: value } : current,
                  )
                }
                placeholder={
                  editor?.kind === "type"
                    ? "Contoh: SEWING JARUM"
                    : "Contoh: CUTTING"
                }
                maxLength={160}
              />

              <TextField
                label="Kode (opsional)"
                value={editor?.kode ?? ""}
                onChangeText={(value) =>
                  setEditor((current) =>
                    current
                      ? { ...current, kode: value.toUpperCase() }
                      : current,
                  )
                }
                placeholder="Otomatis dari nama"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={16}
              />

              <AppText variant="caption" color={colors.textMuted}>
                Kode singkat dipakai pada label QR, mis. SC-CAD-001.
              </AppText>

              {editorError ? <Banner tone="error" message={editorError} /> : null}

              <Button
                label="Simpan"
                icon="save-outline"
                loading={saving}
                onPress={() => {
                  void handleSave();
                }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxxl,
  },
  errorBlock: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    flex: 1,
    gap: 1,
  },
  addButton: {
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  list: {
    gap: spacing.sm,
  },
  emptyCard: {
    alignItems: "center",
  },
  itemCard: {
    padding: spacing.md,
  },
  itemBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  codeChip: {
    minWidth: 56,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
  },
  itemText: {
    flex: 1,
    gap: 1,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
  },
  deleteButton: {
    backgroundColor: colors.dangerSoft,
  },
  noticeCard: {
    marginTop: spacing.xxl,
  },
  noticeRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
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
  close: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceMuted,
  },
  sheetBody: {
    gap: spacing.lg,
    paddingBottom: spacing.md,
  },
});
