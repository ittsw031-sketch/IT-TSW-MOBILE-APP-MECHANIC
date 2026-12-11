import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

/** Nama ikon Ionicons yang valid, dipakai lintas komponen. */
export type IoniconName = ComponentProps<typeof Ionicons>["name"];
