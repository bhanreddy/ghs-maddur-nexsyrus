import { createContext, useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SCHOOL_CONFIG, schoolTheme } from "../../../constants/schoolConfig";
import { brand, sharedApp } from "../../../config/schoolScope";
import { SchoolSettingsService, SchoolSettings, CampusDesign } from "../../../services/schoolSettingsService";
import { useAuth } from "../../../hooks/useAuth";
import { useTheme } from "../../../hooks/useTheme";

export const CampusColors = createContext<{
  primary: string;
  accent: string;
  name: string;
  logo: typeof SCHOOL_CONFIG.logo | null;
} | null>(null);
export const designs: CampusDesign[] = ["modern", "courtyard", "heritage"];
type Appearance = Pick<SchoolSettings, "campus_design" | "school_name" | "primary_color" | "school_logo_url">;

export function campusIdentity(data: Partial<Appearance> | null, dark: boolean) {
  const theme = schoolTheme[dark ? "dark" : "light"].colors;
  const design = designs.find((key) => key === data?.campus_design) ?? "modern";
  const name = sharedApp ? data?.school_name?.trim() || brand.name || "" : SCHOOL_CONFIG.name;
  const logo = sharedApp
    ? data?.school_logo_url
      ? { uri: data.school_logo_url }
      : null
    : SCHOOL_CONFIG.logo;
  const color = data?.primary_color;
  const primary = sharedApp
    ? color && /^#[a-f0-9]{6}$/i.test(color)
      ? color
      : brand.palette!.brick
    : theme.primary;
  const accent = sharedApp ? brand.palette!.gold : theme.secondary;
  return { name, logo, primary, accent, design };
}

export function useCampus() {
  const { schoolId, user } = useAuth();
  const { isDark } = useTheme();
  const key = schoolId && user ? `campus:v1:${schoolId}:${user.userId}` : null;
  const [confirmed, setConfirmed] = useState<{ key: string; data: Appearance }>();
  const [policies, setPolicies] = useState<{
    key: string;
    ranking: SchoolSettings["result_ranking_method"];
    allowPhoto: boolean;
  }>();
  const [offline, setOffline] = useState(false);
  const generation = useRef(0);
  const lastNetworkResult = useRef(0);
  const remember = useCallback(
    (settings: SchoolSettings, version: number) => {
      if (!key || version !== generation.current) return;
      const { campus_design, school_name, school_logo_url, primary_color } = settings;
      const data = { campus_design, school_name, school_logo_url, primary_color };
      lastNetworkResult.current = version;
      setConfirmed({ key, data });
      setOffline(false);
      void AsyncStorage.setItem(key, JSON.stringify(data)).catch(() => {});
    },
    [key],
  );
  const refresh = useCallback(async () => {
    if (!key) return;
    const version = ++generation.current;
    try {
      const settings = await SchoolSettingsService.getSettings();
      if (version !== generation.current) return;
      setPolicies({
        key,
        ranking: settings.result_ranking_method,
        allowPhoto: settings.allow_parent_profile_photo_upload === "true",
      });
      remember(settings, version);
    } catch {
      if (version === generation.current) setOffline(true);
    }
  }, [key, remember]);
  useFocusEffect(
    useCallback(() => {
      if (!key) return;
      let current = true;
      const before = lastNetworkResult.current;
      void AsyncStorage.getItem(key)
        .then((raw) => {
          if (!current || !raw || lastNetworkResult.current !== before) return;
          const data = JSON.parse(raw);
          if (data && typeof data.school_name === "string") setConfirmed({ key, data });
        })
        .catch(() => {});
      void refresh();
      return () => {
        current = false;
        generation.current++;
      };
    }, [key, refresh]),
  );
  const save = async (design: CampusDesign) => {
    if (!key) throw new Error("School unavailable");
    const version = ++generation.current;
    const result = await SchoolSettingsService.updateSettings({ campus_design: design });
    if (result?.campus_design !== design || version !== generation.current)
      throw new Error("Campus change was not confirmed");
    remember(result, version);
  };
  return {
    ...campusIdentity(confirmed?.key === key ? (confirmed?.data ?? null) : null, isDark),
    refresh,
    save,
    offline,
    policies: policies?.key === key ? policies : undefined,
    dark: isDark,
  };
}
export type Campus = ReturnType<typeof useCampus>;
