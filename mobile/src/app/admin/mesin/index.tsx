import { Ionicons } from "@expo/vector-icons";
import { FlashList } from "@shopify/flash-list";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";

import { ApiError } from "@/api/client";
import { deleteMachine, fetchMachines } from "@/api/machines";
import { useAuth } from "@/auth/AuthContext";
import { MachineCard } from "@/components/admin/MachineCard";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { TextField } from "@/components/ui/TextField";
import { colors, radius, spacing } from "@/theme";
import type { IoniconName } from "@/types/icon";
import type { Machine } from "@/types/report";

const PAGE_SIZE = 25;

type LoadMode = "initial" | "refresh" | "silent" | "search";

function deleteErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Mesin gagal dihapus. Silakan coba lagi.";
  }

  if (typeof error.details === "object" && error.details !== null) {
    const reports = (error.details as { reports?: unknown }).reports;

    if (typeof reports === "number") {
      return `${error.message} (${reports} laporan)`;
    }
  }

  return error.message;
}

export default function MesinScreen() {
  const { token } = useAuth();
  const [machines, setMachines] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const requestRef = useRef(0);
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(
    async (mode: LoadMode) => {
      if (!token) {
        setError("Sesi login tidak ditemukan. Silakan login kembali.");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const requestId = requestRef.current + 1;
      requestRef.current = requestId;

      if (mode === "initial") {
        setLoading(true);
      }

      if (mode === "refresh") {
        setRefreshing(true);
      }

      setError(null);

      try {
        const list = await fetchMachines(token, {
          search: debounced,
          limit: PAGE_SIZE,
          offset: 0,
        });

        if (requestRef.current !== requestId) {
          return;
        }

        setMachines(list);
        setHasMore(list.length === PAGE_SIZE);
      } catch (caught) {
        if (requestRef.current !== requestId) {
          return;
        }

        setError(
          caught instanceof ApiError
            ? caught.message
            : "Daftar mesin gagal dimuat. Periksa koneksi lalu coba lagi.",
        );
      } finally {
        if (requestRef.current === requestId) {
          hasLoadedRef.current = true;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [debounced, token],
  );

  useFocusEffect(
    useCallback(() => {
      void load(hasLoadedRef.current ? "silent" : "initial");
    }, [load]),
  );

  const loadMore = () => {
    if (!token || loading || loadingMore || !hasMore) {
      return;
    }

    setLoadingMore(true);

    void fetchMachines(token, {
      search: debounced,
      limit: PAGE_SIZE,
      offset: machines.length,
    })
      .then((list) => {
        setMachines((current) => {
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

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin");
    }
  };

  const confirmDelete = (machine: Machine) => {
    Alert.alert(
      "Hapus mesin?",
      `${machine.machineType?.namaType ?? machine.namaMesin} (${
        machine.barcodeCode ?? machine.kodeMesin
      }) akan dihapus permanen. Mesin yang sudah dipakai pada laporan kerja tidak dapat dihapus.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void handleDelete(machine);
          },
        },
      ],
    );
  };

  const handleDelete = async (machine: Machine) => {
    if (!token || deletingId !== null) {
      return;
    }

    setDeletingId(machine.id);

    try {
      await deleteMachine(token, machine.id);
      setMachines((current) =>
        current.filter((item) => item.id !== machine.id),
      );
      Alert.alert("Mesin dihapus", "Unit mesin telah dihapus.");
    } catch (caught) {
      Alert.alert("Tidak dapat menghapus", deleteErrorMessage(caught));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Screen scroll={false} padded={false}>
      <View style={styles.header}>
        <PageHeader
          title="Master Mesin"
          subtitle={`${machines.length} unit dimuat${
            debounced ? ` • pencarian "${debounced}"` : ""
          }`}
          onBack={goBack}
        />

        <View style={styles.actions}>
          <Button
            label="Tambah"
            icon="add"
            fullWidth={false}
            onPress={() => router.push("/admin/mesin/baru")}
            style={styles.flex}
          />
          <Button
            label="Bulk Unit"
            icon="layers-outline"
            variant="secondary"
            fullWidth={false}
            onPress={() => router.push("/admin/mesin/bulk")}
            style={styles.flex}
          />
        </View>

        <View style={styles.actions}>
          <QuickAction
            icon="cloud-upload-outline"
            label="Import"
            onPress={() => router.push("/admin/mesin/import")}
          />
          <QuickAction
            icon="pricetags-outline"
            label="Tipe & Posisi"
            onPress={() => router.push("/admin/mesin/tipe")}
          />
          <QuickAction
            icon="print-outline"
            label="Label QR"
            onPress={() => router.push("/admin/mesin/label")}
          />
        </View>

        <TextField
          label="Cari"
          icon="search-outline"
          value={search}
          onChangeText={setSearch}
          placeholder="Tipe, posisi, kode QR, atau merk"
          autoCapitalize="none"
          style={styles.search}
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
            Memuat daftar mesin...
          </AppText>
        </View>
      ) : error && machines.length === 0 ? null : (
        <FlashList
          style={styles.flex}
          data={machines}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <MachineCard
              machine={item}
              deleting={deletingId === item.id}
              onPress={() =>
                router.push({
                  pathname: "/admin/mesin/[id]",
                  params: { id: String(item.id) },
                })
              }
              onDelete={() => confirmDelete(item)}
            />
          )}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          contentContainerStyle={styles.list}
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
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                size="small"
                color={colors.primary}
                style={styles.footer}
              />
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.listEmpty}>
              <EmptyState
                icon={debounced ? "search-outline" : "construct-outline"}
                title={debounced ? "Mesin tidak ditemukan" : "Belum ada mesin"}
                description={
                  debounced
                    ? "Coba kata kunci lain atau hapus filter pencarian."
                    : "Tambahkan mesin manual, tambah unit massal, atau import dari Excel."
                }
                actionLabel={debounced ? "Hapus Pencarian" : "Import Excel"}
                onAction={() => {
                  if (debounced) {
                    setSearch("");
                  } else {
                    router.push("/admin/mesin/import");
                  }
                }}
              />
            </View>
          }
        />
      )}
    </Screen>
  );
}

function QuickAction({
  icon,
  label,
  onPress,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.quick, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={18} color={colors.primary} />
      <AppText variant="caption" color={colors.primary} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  quick: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs + 2,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  pressed: {
    opacity: 0.7,
  },
  search: {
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
  list: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  listEmpty: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: spacing.xxxl,
  },
  footer: {
    paddingVertical: spacing.lg,
  },
});
