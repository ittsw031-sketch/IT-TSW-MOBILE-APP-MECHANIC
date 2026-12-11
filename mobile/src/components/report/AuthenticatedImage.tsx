import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { AppText } from "../ui/AppText";
import { colors } from "@/theme";

type AuthenticatedImageProps = {
  uri: string | null;
  token: string | null;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  resizeMode?: "cover" | "contain";
};

/**
 * Foto laporan dilindungi JWT. React Native mengizinkan header otorisasi
 * pada source Image, sehingga foto tetap dapat ditampilkan tanpa membuka
 * endpoint file ke publik.
 */
export function AuthenticatedImage({
  uri,
  token,
  style,
  accessibilityLabel = "Foto laporan",
  resizeMode = "cover",
}: AuthenticatedImageProps) {
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const sourceKey = uri ? `${uri}|${token ?? "anonymous"}` : null;
  const failed = sourceKey !== null && failedKey === sourceKey;

  if (!uri || failed) {
    return (
      <View style={[styles.placeholder, style]}>
        <Ionicons
          name={failed ? "alert-circle-outline" : "image-outline"}
          size={28}
          color={colors.textMuted}
        />
        <AppText variant="caption" color={colors.textMuted} align="center">
          {failed ? "Foto gagal dimuat." : "Foto tidak tersedia."}
        </AppText>
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <Image
        source={{
          uri,
          ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
        }}
        resizeMode={resizeMode}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        onError={() => {
          setFailedKey(sourceKey);
          setLoading(false);
        }}
        accessibilityLabel={accessibilityLabel}
        style={styles.image}
      />
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surfaceMuted,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  image: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  placeholder: {
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: 12,
  },
  loading: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.55)",
  },
});
