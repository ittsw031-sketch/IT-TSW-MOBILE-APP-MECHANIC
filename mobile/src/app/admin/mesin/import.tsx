import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import {
  confirmMachineImport,
  previewMachineImport,
} from "@/api/machines";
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
  ImportRowStatus,
  MachineImportPreview,
  MachineImportRow,
  PickedExcelFile,
} from "@/types/admin";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const ROW_STATUS: Record<
  ImportRowStatus,
  { label: string; tone: StatusTone }
> = {
  valid: { label: "Siap", tone: "success" },
  duplicate: { label: "Sudah ada", tone: "warning" },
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

  return error.message;
}

export default function ImportMesinScreen() {
  const { token } = useAuth();

  const [file, setFile] = useState<PickedExcelFile | null>(null);
  const [preview, setPreview] = useState<MachineImportPreview | null>(null);
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [picking, setPicking] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin/mesin");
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
      const result = await previewMachineImport(token, file);
      setPreview(result);
      setSelectedRows(
        [
          ...new Set(
            result.rows
              .filter((row) => row.status === "valid" && row.remainingUnits > 0)
              .map((row) => row.rowNumber),
          ),
        ],
      );
    } catch (caught) {
      setError(importErrorMessage(caught));
    } finally {
      setPreviewing(false);
    }
  };

  const readyRows =
    preview?.rows.filter(
      (row) => row.status === "valid" && row.remainingUnits > 0,
    ) ?? [];
  const allReadySelected =
    readyRows.length > 0 &&
    readyRows.every((row) => selectedRows.includes(row.rowNumber));
  const selectedUnits = readyRows
    .filter((row) => selectedRows.includes(row.rowNumber))
    .reduce((total, row) => total + row.remainingUnits, 0);

  const toggleAllReady = () => {
    setSelectedRows(
      allReadySelected
        ? []
        : [...new Set(readyRows.map((row) => row.rowNumber))],
    );
  };

  const toggleRow = (row: MachineImportRow) => {
    if (row.status !== "valid" || row.remainingUnits <= 0) {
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
      const result = await confirmMachineImport(token, file, selectedRows);

      setPreview(null);
      setSelectedRows([]);
      setFile(null);

      Alert.alert(
        "Import berhasil",
        `${result.importedUnits} unit mesin ditambahkan (${result.skippedUnits} dilewati). ${result.typesCreated} tipe dan ${result.positionsCreated} posisi baru dibuat.`,
        [
          {
            text: "Lihat Daftar",
            onPress: () => router.replace("/admin/mesin"),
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
        title="Import Mesin"
        subtitle="Pratinjau baris Excel sebelum membuat unit."
        onBack={goBack}
      />

      <Card style={styles.fileCard}>
        <View style={styles.fileIcon}>
          <Ionicons
            name="document-attach-outline"
            size={24}
            color={colors.primary}
          />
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
          <AppText variant="bodyStrong">Format sheet mesin</AppText>
          <Instruction text="Header berisi NO, POSITION, MACHINE TYPE, TOTAL QTY, dan REMARK." />
          <Instruction text="File boleh memakai dua blok kolom berdampingan (kiri dan kanan)." />
          <Instruction text="POSITION boleh digabung (merge); nilai diteruskan ke baris di bawahnya." />
          <Instruction text="TOTAL QTY adalah jumlah unit; kode QR dibuat otomatis hingga nomor unit terakhir." />
          <Instruction text="Baris dengan tipe/posisi kosong atau TOTAL akan diabaikan." />
          <Instruction text="Unit yang sudah ada (tipe + posisi + nomor sama) dilewati, sehingga import aman diulang." />
        </Card>
      ) : (
        <>
          <View style={styles.summaryGrid}>
            <Summary label="Baris" value={preview.totalRows} tone="muted" />
            <Summary
              label="Siap"
              value={preview.validCount}
              tone="success"
            />
            <Summary
              label="Sebagian"
              value={preview.duplicateCount}
              tone="warning"
            />
            <Summary label="Error" value={preview.invalidCount} tone="danger" />
          </View>

          <Card style={styles.summaryCard}>
            <AppText variant="caption" color={colors.textMuted}>
              Sheet {preview.sheetName} • header baris {preview.headerRow}
            </AppText>
            <AppText variant="bodyStrong">
              {preview.totalUnits.toLocaleString("id-ID")} unit pada file
            </AppText>
          </Card>

          <View style={styles.previewHeader}>
            <View style={styles.previewTitle}>
              <AppText variant="bodyStrong">Pilih Baris</AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {selectedRows.length} baris • {selectedUnits} unit baru dipilih
              </AppText>
            </View>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel="Pilih semua baris siap"
              accessibilityState={{ checked: allReadySelected }}
              disabled={readyRows.length === 0}
              onPress={toggleAllReady}
              style={({ pressed }) => [
                styles.selectAll,
                pressed && styles.pressed,
                readyRows.length === 0 && styles.disabled,
              ]}
            >
              <Ionicons
                name={allReadySelected ? "checkbox" : "square-outline"}
                size={20}
                color={allReadySelected ? colors.primary : colors.borderStrong}
              />
              <AppText variant="caption" color={colors.primary}>
                Pilih semua siap
              </AppText>
            </Pressable>
          </View>

          <View style={styles.rows}>
            {preview.rows.map((row) => {
              const status = ROW_STATUS[row.status];
              const selected = selectedRows.includes(row.rowNumber);
              const selectable =
                row.status === "valid" && row.remainingUnits > 0;

              return (
                <View
                  key={row.rowKey}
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
                        Baris {row.rowNumber} • {row.barcodePrefix}
                      </AppText>
                      <StatusPill label={status.label} tone={status.tone} />
                    </View>

                    <AppText variant="bodyStrong" numberOfLines={2}>
                      {row.machineTypeName || "(tipe kosong)"}
                    </AppText>
                    <AppText variant="caption" color={colors.textMuted}>
                      {row.positionName || "(posisi kosong)"} • {row.totalUnits}{" "}
                      unit
                      {row.existingUnits > 0
                        ? ` • ${row.existingUnits} sudah ada`
                        : ""}
                    </AppText>

                    {row.remark ? (
                      <AppText variant="caption" color={colors.textMuted}>
                        Catatan: {row.remark}
                      </AppText>
                    ) : null}

                    {row.remainingUnits > 0 && row.status !== "invalid" ? (
                      <AppText variant="caption" color={colors.primary}>
                        {row.remainingUnits} unit baru akan dibuat.
                      </AppText>
                    ) : null}

                    {row.errors.map((rowError, index) => (
                      <AppText
                        key={`${row.rowKey}-${index}`}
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
              label={`Import ${selectedUnits} Unit`}
              icon="download-outline"
              loading={importing}
              disabled={selectedRows.length === 0}
              onPress={() => {
                void handleConfirm();
              }}
            />
            <AppText variant="caption" color={colors.textMuted} align="center">
              Hanya baris terpilih yang diproses. Tipe dan posisi baru dibuat
              otomatis, sedangkan unit yang sudah ada dilewati.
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
      <Ionicons
        name="checkmark-circle-outline"
        size={15}
        color={colors.primary}
      />
      <AppText
        variant="caption"
        color={colors.textMuted}
        style={styles.instructionText}
      >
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
    <View style={styles.summaryTile}>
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
  summaryTile: {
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
  summaryCard: {
    marginTop: spacing.sm,
    gap: 2,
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
