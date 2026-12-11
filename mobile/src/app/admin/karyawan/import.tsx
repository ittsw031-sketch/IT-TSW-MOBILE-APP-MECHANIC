import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import { confirmUserImport, previewUserImport } from "@/api/users";
import { useAuth } from "@/auth/AuthContext";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { StatusPill, type StatusTone } from "@/components/ui/StatusPill";
import { colors, radius, spacing } from "@/theme";
import type {
  ImportPreview,
  ImportPreviewRow,
  ImportRowStatus,
  PickedExcelFile,
} from "@/types/admin";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const ROW_STATUS: Record<
  ImportRowStatus,
  { label: string; tone: StatusTone }
> = {
  valid: { label: "Valid", tone: "success" },
  duplicate: { label: "Duplikat", tone: "warning" },
  invalid: { label: "Error", tone: "danger" },
};

function formatBytes(size: number | null): string {
  if (size === null) {
    return "Ukuran tidak diketahui";
  }

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function importErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Import gagal diproses. Periksa koneksi lalu coba lagi.";
  }

  if (Array.isArray(error.details) && error.details.length > 0) {
    const rows = error.details
      .map((detail) =>
        typeof detail === "object" &&
        detail !== null &&
        "rowNumber" in detail &&
        typeof (detail as { rowNumber?: unknown }).rowNumber === "number"
          ? `baris ${(detail as { rowNumber: number }).rowNumber}`
          : null,
      )
      .filter((value): value is string => value !== null);

    if (rows.length > 0) {
      return `${error.message} (${[...new Set(rows)].join(", ")})`;
    }
  }

  return error.message;
}

export default function ImportKaryawanScreen() {
  const { token } = useAuth();

  const [file, setFile] = useState<PickedExcelFile | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [picking, setPicking] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin/karyawan");
    }
  };

  const handlePickFile = async () => {
    if (picking) {
      return;
    }

    setPicking(true);
    setError(null);

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [XLSX_MIME],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];

      if (!/\.xlsx$/i.test(asset.name)) {
        setError("File harus berformat .xlsx.");
        return;
      }

      setFile({
        uri: asset.uri,
        name: asset.name,
        size: asset.size ?? null,
        mimeType: asset.mimeType ?? XLSX_MIME,
      });
      setPreview(null);
      setSelectedRows([]);
    } catch {
      setError("File Excel gagal dipilih. Silakan coba lagi.");
    } finally {
      setPicking(false);
    }
  };

  const handlePreview = async () => {
    if (!token || !file || previewing) {
      return;
    }

    setPreviewing(true);
    setError(null);

    try {
      const result = await previewUserImport(token, file);
      setPreview(result);
      setSelectedRows(
        result.rows
          .filter((row) => row.status === "valid")
          .map((row) => row.rowNumber),
      );
    } catch (caught) {
      setError(importErrorMessage(caught));
    } finally {
      setPreviewing(false);
    }
  };

  const validRows = preview?.rows.filter((row) => row.status === "valid") ?? [];
  const allValidSelected =
    validRows.length > 0 &&
    validRows.every((row) => selectedRows.includes(row.rowNumber));

  const toggleAllValid = () => {
    if (allValidSelected) {
      setSelectedRows([]);
    } else {
      setSelectedRows(validRows.map((row) => row.rowNumber));
    }
  };

  const toggleRow = (row: ImportPreviewRow) => {
    if (row.status !== "valid") {
      return;
    }

    setSelectedRows((current) =>
      current.includes(row.rowNumber)
        ? current.filter((value) => value !== row.rowNumber)
        : [...current, row.rowNumber],
    );
  };

  const handleConfirm = async () => {
    if (!token || !file || selectedRows.length === 0 || importing) {
      return;
    }

    setImporting(true);
    setError(null);

    try {
      const result = await confirmUserImport(token, file, selectedRows);

      setPreview(null);
      setSelectedRows([]);
      setFile(null);

      Alert.alert(
        "Import berhasil",
        `${result.importedCount} karyawan berhasil ditambahkan ke database.`,
        [
          {
            text: "Lihat Daftar",
            onPress: () => router.replace("/admin/karyawan"),
          },
        ],
      );
    } catch (caught) {
      setError(importErrorMessage(caught));
    } finally {
      setImporting(false);
    }
  };

  return (
    <Screen>
      <PageHeader
        title="Import Karyawan"
        subtitle="Pilih baris valid dari file Excel."
        onBack={goBack}
      />

      <Card style={styles.fileCard}>
        <View style={styles.fileIcon}>
          <Ionicons name="document-attach-outline" size={24} color={colors.primary} />
        </View>
        <View style={styles.fileText}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {file ? file.name : "Belum ada file dipilih"}
          </AppText>
          <AppText variant="caption" color={colors.textMuted}>
            {file ? formatBytes(file.size) : "Format .xlsx, maksimal 10 MB"}
          </AppText>
        </View>
        <Button
          label={file ? "Ganti" : "Pilih File"}
          icon="folder-open-outline"
          variant="secondary"
          fullWidth={false}
          loading={picking}
          onPress={() => {
            void handlePickFile();
          }}
          style={styles.pickButton}
        />
      </Card>

      {file ? (
        <Button
          label={preview ? "Pratinjau Ulang" : "Pratinjau File"}
          icon="eye-outline"
          variant={preview ? "secondary" : "primary"}
          loading={previewing}
          onPress={() => {
            void handlePreview();
          }}
          style={styles.previewButton}
        />
      ) : null}

      {error ? (
        <View style={styles.errorBlock}>
          <Banner tone="error" message={error} />
        </View>
      ) : null}

      {!preview ? (
        <Card style={styles.guideCard}>
          <AppText variant="bodyStrong">Format kolom Excel</AppText>
          <Instruction text="Wajib: nomor_karyawan, nama, divisi." />
          <Instruction text="Opsional: role (admin/mekanik), password (minimal 6 karakter)." />
          <Instruction text="Bila password kosong, password default memakai nomor karyawan." />
          <Instruction text="Nama divisi harus sudah terdaftar. Baris dengan divisi tidak dikenal akan ditandai error." />
          <Instruction text="Header boleh berada di baris 1 sampai 10." />
        </Card>
      ) : (
        <>
          <View style={styles.summaryGrid}>
            <Summary label="Total" value={preview.totalRows} tone="muted" />
            <Summary
              label="Valid"
              value={preview.validCount}
              tone="success"
            />
            <Summary
              label="Duplikat"
              value={preview.duplicateCount}
              tone="warning"
            />
            <Summary label="Error" value={preview.invalidCount} tone="danger" />
          </View>

          <View style={styles.previewHeader}>
            <View style={styles.previewTitle}>
              <AppText variant="bodyStrong">Pilih Karyawan</AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {selectedRows.length} dari {validRows.length} baris valid dipilih
              </AppText>
            </View>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel="Pilih semua baris valid"
              accessibilityState={{ checked: allValidSelected }}
              disabled={validRows.length === 0}
              onPress={toggleAllValid}
              style={({ pressed }) => [
                styles.selectAll,
                pressed && styles.pressed,
                validRows.length === 0 && styles.disabled,
              ]}
            >
              <Ionicons
                name={allValidSelected ? "checkbox" : "square-outline"}
                size={20}
                color={
                  allValidSelected ? colors.primary : colors.borderStrong
                }
              />
              <AppText variant="caption" color={colors.primary}>
                Pilih semua valid
              </AppText>
            </Pressable>
          </View>

          <View style={styles.rows}>
            {preview.rows.map((row) => {
              const status = ROW_STATUS[row.status];
              const selected = selectedRows.includes(row.rowNumber);
              const selectable = row.status === "valid";

              return (
                <View
                  key={row.rowNumber}
                  style={[
                    styles.rowCard,
                    selected && styles.rowSelected,
                    !selectable && styles.rowDisabled,
                  ]}
                >
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Pilih baris ${row.rowNumber}`}
                    accessibilityState={{
                      checked: selected,
                      disabled: !selectable,
                    }}
                    disabled={!selectable}
                    hitSlop={6}
                    onPress={() => toggleRow(row)}
                    style={styles.checkbox}
                  >
                    <Ionicons
                      name={selected ? "checkbox" : "square-outline"}
                      size={23}
                      color={
                        selected
                          ? colors.primary
                          : selectable
                            ? colors.borderStrong
                            : colors.border
                      }
                    />
                  </Pressable>

                  <View style={styles.rowBody}>
                    <View style={styles.rowTop}>
                      <AppText variant="caption" color={colors.textMuted}>
                        Baris {row.rowNumber}
                      </AppText>
                      <StatusPill label={status.label} tone={status.tone} />
                    </View>

                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {row.nama || "(nama kosong)"}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted}>
                      {row.nomorKaryawan || "(nomor kosong)"} •{" "}
                      {row.divisi || "(divisi kosong)"} • {row.role}
                    </AppText>

                    {row.useDefaultPassword ? (
                      <AppText variant="caption" color={colors.primary}>
                        Password default: nomor karyawan
                      </AppText>
                    ) : null}

                    {row.errors.map((rowError, index) => (
                      <AppText
                        key={`${row.rowNumber}-${index}`}
                        variant="caption"
                        color={colors.danger}
                      >
                        • {rowError.message}
                      </AppText>
                    ))}
                  </View>
                </View>
              );
            })}
          </View>

          <View style={styles.confirmSection}>
            <Button
              label={`Import ${selectedRows.length} Karyawan`}
              icon="download-outline"
              loading={importing}
              disabled={selectedRows.length === 0}
              onPress={() => {
                void handleConfirm();
              }}
            />
            <AppText variant="caption" color={colors.textMuted} align="center">
              Hanya baris valid yang dipilih yang akan disimpan. Import bersifat
              atomik: satu baris gagal, seluruh proses dibatalkan.
            </AppText>
          </View>
        </>
      )}
    </Screen>
  );
}

function Instruction({ text }: { text: string }) {
  return (
    <View style={styles.instruction}>
      <Ionicons name="checkmark-circle-outline" size={15} color={colors.primary} />
      <AppText variant="caption" color={colors.textMuted} style={styles.instructionText}>
        {text}
      </AppText>
    </View>
  );
}

function Summary({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: StatusTone;
}) {
  return (
    <View style={styles.summaryCard}>
      <StatusPill label={label} tone={tone} />
      <AppText variant="heading">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  fileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.md,
    padding: spacing.lg,
  },
  fileIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  fileText: {
    flex: 1,
    gap: 2,
  },
  pickButton: {
    paddingHorizontal: spacing.md,
  },
  previewButton: {
    marginTop: spacing.md,
  },
  errorBlock: {
    marginTop: spacing.md,
  },
  guideCard: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  instruction: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  instructionText: {
    flex: 1,
    lineHeight: 18,
  },
  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  summaryCard: {
    flexGrow: 1,
    flexBasis: "22%",
    minWidth: 72,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  previewHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  previewTitle: {
    flex: 1,
    gap: 1,
  },
  selectAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.5,
  },
  rows: {
    gap: spacing.sm,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  rowDisabled: {
    backgroundColor: colors.surfaceMuted,
  },
  checkbox: {
    paddingTop: 1,
  },
  rowBody: {
    flex: 1,
    gap: 3,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  confirmSection: {
    marginTop: spacing.xl,
    gap: spacing.md,
  },
});
