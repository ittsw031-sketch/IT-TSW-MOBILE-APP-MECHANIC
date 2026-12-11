import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import MapView, { Marker, type Region } from "react-native-maps";

import { ApiError } from "@/api/client";
import { fetchLocationTracking } from "@/api/location";
import { useAuth } from "@/auth/AuthContext";
import { AppText } from "@/components/ui/AppText";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Screen } from "@/components/ui/Screen";
import { StatusPill } from "@/components/ui/StatusPill";
import { formatWibDateTime } from "@/lib/datetime";
import { colors, radius, spacing } from "@/theme";
import type { TrackedUser } from "@/types/location";

type LoadMode = "initial" | "refresh" | "silent";

const DEFAULT_REGION: Region = {
  latitude: -6.2,
  longitude: 106.816666,
  latitudeDelta: 0.18,
  longitudeDelta: 0.18,
};

type Coordinate = { latitude: number; longitude: number };

function toCoordinate(user: TrackedUser): Coordinate | null {
  const latitude = Number(user.latitude);
  const longitude = Number(user.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

export default function TrackingLokasiScreen() {
  const { token } = useAuth();
  const mapRef = useRef<MapView | null>(null);
  const hasLoadedRef = useRef(false);

  const [locations, setLocations] = useState<TrackedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const load = useCallback(
    async (mode: LoadMode) => {
      if (!token) {
        setError("Sesi login tidak ditemukan. Silakan login kembali.");
        setLoading(false);
        return;
      }

      if (mode !== "silent") {
        setLoading(true);
      }

      setError(null);

      try {
        setLocations(await fetchLocationTracking(token));
      } catch (caught) {
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Posisi karyawan gagal dimuat. Periksa koneksi lalu coba lagi.",
        );
      } finally {
        hasLoadedRef.current = true;
        setLoading(false);
      }
    },
    [token],
  );

  useFocusEffect(
    useCallback(() => {
      void load(hasLoadedRef.current ? "silent" : "initial");
    }, [load]),
  );

  useEffect(() => {
    if (!mapReady || locations.length === 0) {
      return;
    }

    const coordinates = locations
      .map(toCoordinate)
      .filter((coordinate): coordinate is Coordinate => coordinate !== null);

    if (coordinates.length === 0) {
      return;
    }

    if (coordinates.length === 1) {
      mapRef.current?.animateToRegion(
        {
          ...coordinates[0],
          latitudeDelta: 0.02,
          longitudeDelta: 0.02,
        },
        500,
      );
      return;
    }

    mapRef.current?.fitToCoordinates(coordinates, {
      edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
      animated: true,
    });
  }, [locations, mapReady]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/admin");
    }
  };

  const focusUser = (user: TrackedUser) => {
    const coordinate = toCoordinate(user);

    if (!coordinate) {
      return;
    }

    setSelectedId(user.id);
    mapRef.current?.animateToRegion(
      {
        ...coordinate,
        latitudeDelta: 0.012,
        longitudeDelta: 0.012,
      },
      600,
    );
  };

  return (
    <Screen>
      <PageHeader
        title="Tracking Lokasi"
        subtitle={`${locations.length} posisi terakhir karyawan`}
        onBack={goBack}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Muat ulang posisi"
            disabled={loading}
            onPress={() => {
              void load("refresh");
            }}
            style={({ pressed }) => [
              styles.refresh,
              pressed && styles.pressed,
            ]}
          >
            {loading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="refresh" size={19} color={colors.primary} />
            )}
          </Pressable>
        }
      />

      {error ? (
        <View style={styles.notice}>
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

      <View style={styles.mapWrapper}>
        {Platform.OS === "web" ? (
          <View style={styles.mapFallback}>
            <Ionicons name="map-outline" size={30} color={colors.primary} />
            <AppText variant="caption" color={colors.textMuted} align="center">
              Peta interaktif tersedia di aplikasi Android/iOS.
            </AppText>
          </View>
        ) : (
          <MapView
            ref={mapRef}
            style={styles.map}
            initialRegion={DEFAULT_REGION}
            onMapReady={() => setMapReady(true)}
          >
            {locations.map((user) => {
              const coordinate = toCoordinate(user);

              if (!coordinate) {
                return null;
              }

              return (
                <Marker
                  key={user.id}
                  coordinate={coordinate}
                  title={user.nama}
                  description={`Diperbarui ${formatWibDateTime(
                    user.lastLocationAt,
                  )} WIB`}
                  pinColor={
                    selectedId === user.id ? colors.danger : colors.primary
                  }
                  onPress={() => setSelectedId(user.id)}
                />
              );
            })}
          </MapView>
        )}

        <View style={styles.mapBadge}>
          <Ionicons name="location" size={13} color={colors.primary} />
          <AppText variant="label" color={colors.primary}>
            {locations.length} posisi
          </AppText>
        </View>

        {loading && locations.length === 0 ? (
          <View style={styles.mapLoading}>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        ) : null}
      </View>

      <AppText variant="subheading" style={styles.sectionTitle}>
        Posisi Terakhir
      </AppText>

      {!loading && locations.length === 0 ? (
        <EmptyState
          icon="location-outline"
          title="Belum ada posisi tersimpan"
          description="Posisi akan muncul setelah mekanik mengirim laporan dengan izin lokasi aktif."
        />
      ) : (
        locations.map((user) => {
          const coordinate = toCoordinate(user);
          const selected = selectedId === user.id;
          const initials = user.nama
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase() ?? "")
            .join("");

          return (
            <Pressable
              key={user.id}
              accessibilityRole="button"
              accessibilityLabel={`Fokus ke lokasi ${user.nama}`}
              disabled={!coordinate}
              onPress={() => focusUser(user)}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <Card
                style={[styles.userCard, selected && styles.userCardSelected]}
              >
                <View style={styles.userHeader}>
                  <View style={styles.avatar}>
                    <AppText variant="bodyStrong" color={colors.white}>
                      {initials || "?"}
                    </AppText>
                  </View>
                  <View style={styles.userText}>
                    <AppText variant="bodyStrong">{user.nama}</AppText>
                    <AppText variant="caption" color={colors.textMuted}>
                      {user.nomorKaryawan}
                      {user.division
                        ? ` • ${user.division.namaDivisi}`
                        : ""}
                    </AppText>
                  </View>
                  <StatusPill
                    label={user.isActive ? "Aktif" : "Nonaktif"}
                    tone={user.isActive ? "success" : "danger"}
                  />
                </View>

                <View style={styles.metaRow}>
                  <Ionicons
                    name="time-outline"
                    size={15}
                    color={colors.textMuted}
                  />
                  <AppText variant="caption" color={colors.textMuted}>
                    Diperbarui {formatWibDateTime(user.lastLocationAt)} WIB
                  </AppText>
                </View>

                <View style={styles.metaRow}>
                  <Ionicons
                    name="navigate-outline"
                    size={15}
                    color={colors.textMuted}
                  />
                  <AppText variant="caption" color={colors.textMuted}>
                    {coordinate
                      ? `${coordinate.latitude.toFixed(6)}, ${coordinate.longitude.toFixed(6)}`
                      : "Koordinat tidak valid"}
                  </AppText>
                </View>

                {!user.allowLocationTracking ? (
                  <View style={styles.metaRow}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={15}
                      color={colors.warning}
                    />
                    <AppText variant="caption" color={colors.warning}>
                      Izin tracking lokasi saat ini dinonaktifkan Admin.
                    </AppText>
                  </View>
                ) : null}
              </Card>
            </Pressable>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  refresh: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.75,
  },
  notice: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  mapWrapper: {
    height: 280,
    marginTop: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    overflow: "hidden",
  },
  map: {
    flex: 1,
  },
  mapFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    padding: spacing.xl,
  },
  mapBadge: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  mapLoading: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.sm,
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  userCard: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  userCardSelected: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  userHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  userText: {
    flex: 1,
    gap: 1,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
  },
});
