import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fetchMachines } from "@/api/machines";
import { ApiError } from "@/api/client";
import { AppText } from "@/components/ui/AppText";
import { TextField } from "@/components/ui/TextField";
import { colors, radius, spacing } from "@/theme";
import type { Machine } from "@/types/report";

const PAGE_SIZE = 30;

/** Nilai tampilan mesin terpilih (bisa berasal dari draft lokal). */
export type MachinePickerValue = {
  id: number;
  title: string;
  subtitle: string;
  hasBarcode: boolean;
};

type MachinePickerProps = {
  token: string;
  value: MachinePickerValue | null;
  onChange: (machine: Machine) => void;
  label?: string;
  error?: string;
  disabled?: boolean;
};

function machineTitle(machine: Machine): string {
  return (
    machine.machineType?.namaType ??
    machine.namaMesin ??
    machine.kodeMesin
  );
}

function machineSubtitle(machine: Machine): string {
  const parts = [
    machine.position?.namaPosition,
    machine.noMesin !== null ? `Unit ${machine.noMesin}` : null,
    machine.barcodeCode,
  ].filter(Boolean);

  return parts.join(" • ") || machine.kodeMesin;
}

/**
 * Pemilih mesin dengan pencarian server + FlashList.
 * Dipakai karena master mesin dapat berisi lebih dari 1.000 unit.
 */
export function MachinePicker({
  token,
  value,
  onChange,
  label = "Mesin",
  error,
  disabled = false,
}: MachinePickerProps) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [items, setItems] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search.trim());
      setLoading(true);
      setLoadError(null);
      setHasMore(true);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!open) {
      return;
    }

    let active = true;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    void fetchMachines(token, {
      search: debounced,
      limit: PAGE_SIZE,
      offset: 0,
    })
      .then((list) => {
        if (!active || requestIdRef.current !== requestId) {
          return;
        }

        setItems(list);
        setHasMore(list.length === PAGE_SIZE);
      })
      .catch((caught: unknown) => {
        if (!active || requestIdRef.current !== requestId) {
          return;
        }

        setLoadError(
          caught instanceof ApiError
            ? caught.message
            : "Daftar mesin gagal dimuat. Periksa koneksi lalu coba lagi.",
        );
      })
      .finally(() => {
        if (active && requestIdRef.current === requestId) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [debounced, open, token, reloadKey]);

  const loadMore = () => {
    if (loading || loadingMore || !hasMore) {
      return;
    }

    setLoadingMore(true);

    void fetchMachines(token, {
      search: debounced,
      limit: PAGE_SIZE,
      offset: items.length,
    })
      .then((list) => {
        setItems((current) => {
          const seen = new Set(current.map((item) => item.id));
          return [...current, ...list.filter((item) => !seen.has(item.id))];
        });
        setHasMore(list.length === PAGE_SIZE);
      })
      .catch(() => {
        setHasMore(false);
      })
      .finally(() => setLoadingMore(false));
  };

  const selectedLabel = useMemo(() => {
    if (!value) {
      return null;
    }

    return {
      title: value.title,
      subtitle: value.subtitle,
    };
  }, [value]);

  return (
    <View>
      <AppText variant="bodyStrong" style={styles.label}>
        {label}
      </AppText>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selectedLabel?.title ?? "Pilih mesin"}`}
        disabled={disabled}
        onPress={() => {
          setSearch("");
          setDebounced("");
          setLoading(true);
          setLoadError(null);
          setHasMore(true);
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.field,
          error ? styles.fieldError : null,
          disabled && styles.fieldDisabled,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.fieldIcon}>
          <Ionicons
            name={value?.hasBarcode ? "qr-code-outline" : "construct-outline"}
            size={18}
            color={colors.primary}
          />
        </View>
        <View style={styles.fieldText}>
          <AppText
            variant="body"
            color={selectedLabel ? colors.text : colors.textMuted}
            numberOfLines={1}
          >
            {selectedLabel?.title ?? "Pilih mesin yang dikerjakan"}
          </AppText>
          {selectedLabel ? (
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {selectedLabel.subtitle}
            </AppText>
          ) : null}
        </View>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>

      {error ? (
        <AppText variant="caption" color={colors.danger} style={styles.message}>
          {error}
        </AppText>
      ) : null}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityLabel="Tutup pilihan mesin"
            onPress={() => setOpen(false)}
            style={styles.backdrop}
          />
          <View
            style={[
              styles.sheet,
              { paddingBottom: insets.bottom + spacing.md },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitle}>
                <AppText variant="subheading">Pilih Mesin</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  Cari nama, kode, tipe, posisi, atau kode QR.
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tutup"
                hitSlop={8}
                onPress={() => setOpen(false)}
                style={styles.close}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>

            <TextField
              label="Pencarian"
              icon="search-outline"
              value={search}
              onChangeText={setSearch}
              placeholder="Contoh: JARUM 1 atau SC-CAD-001"
              autoCapitalize="characters"
              style={styles.search}
            />

            {loadError ? (
              <View style={styles.errorBlock}>
                <AppText variant="caption" color={colors.danger}>
                  {loadError}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setLoading(true);
                    setLoadError(null);
                    setReloadKey((key) => key + 1);
                  }}
                >
                  <AppText variant="caption" color={colors.primary}>
                    Coba lagi
                  </AppText>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.listWrap}>
              {loading ? (
                <View style={styles.center}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <AppText variant="caption" color={colors.textMuted}>
                    Memuat mesin...
                  </AppText>
                </View>
              ) : (
                <FlashList
                  data={items}
                  keyExtractor={(item) => String(item.id)}
                  onEndReached={loadMore}
                  onEndReachedThreshold={0.4}
                  keyboardShouldPersistTaps="handled"
                  renderItem={({ item }) => {
                    const active = item.id === value?.id;

                    return (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          onChange(item);
                          setOpen(false);
                        }}
                        style={({ pressed }) => [
                          styles.option,
                          active && styles.optionActive,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.optionText}>
                          <AppText variant="bodyStrong" numberOfLines={2}>
                            {machineTitle(item)}
                          </AppText>
                          <AppText
                            variant="caption"
                            color={colors.textMuted}
                            numberOfLines={2}
                          >
                            {machineSubtitle(item)}
                          </AppText>
                        </View>
                        {active ? (
                          <Ionicons
                            name="checkmark-circle"
                            size={22}
                            color={colors.primary}
                          />
                        ) : (
                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={colors.borderStrong}
                          />
                        )}
                      </Pressable>
                    );
                  }}
                  ListEmptyComponent={
                    <View style={styles.center}>
                      <AppText
                        variant="caption"
                        color={colors.textMuted}
                        align="center"
                      >
                        Mesin tidak ditemukan. Coba kata kunci lain atau
                        lengkapi master mesin.
                      </AppText>
                    </View>
                  }
                  ListFooterComponent={
                    loadingMore ? (
                      <ActivityIndicator
                        size="small"
                        color={colors.primary}
                        style={styles.footer}
                      />
                    ) : null
                  }
                />
              )}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    marginBottom: spacing.xs + 2,
  },
  field: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  fieldError: {
    borderColor: colors.danger,
  },
  fieldDisabled: {
    opacity: 0.55,
  },
  fieldIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  fieldText: {
    flex: 1,
    gap: 1,
  },
  pressed: {
    opacity: 0.75,
  },
  message: {
    marginTop: spacing.xs + 2,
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
    borderCurve: "continuous",
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    height: "86%",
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
  search: {
    marginBottom: spacing.sm,
  },
  errorBlock: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  listWrap: {
    flex: 1,
    marginTop: spacing.xs,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  optionActive: {
    backgroundColor: colors.primarySoft,
    borderBottomColor: colors.primarySoft,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  center: {
    flex: 1,
    minHeight: 160,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    padding: spacing.lg,
  },
  footer: {
    paddingVertical: spacing.md,
  },
});
