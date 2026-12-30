import config from "../constants/brand.json";

export const brand = config as {
  mode: string;
  schoolSource: string;
  name?: string;
  tagline?: string;
  defaultLanguage?: string;
  palette?: { brick: string; deepRed: string; gold: string };
};
export const sharedApp =
  (brand.mode === "mana" || brand.mode === "namma") && brand.schoolSource === "account";
export let SCHOOL_ID = sharedApp ? 0 : Number(process.env.EXPO_PUBLIC_SCHOOL_ID);

export function acceptsSchool(id: unknown, fixedId: number) {
  return (
    (typeof id === "string" || typeof id === "number") &&
    /^[1-9]\d*$/.test(String(id)) &&
    Number.isSafeInteger(Number(id)) &&
    (sharedApp || Number(id) === fixedId)
  );
}

// A new object per transition also invalidates requests after an A → B → A switch.
export let activeScope = { userId: "", schoolId: SCHOOL_ID, revision: 0 };
export function bindVerifiedSchool(user?: { userId: string; schoolId: unknown } | null) {
  if (!sharedApp) return false;
  const userId = user?.userId ?? "";
  const schoolId = user ? Number(user.schoolId) : 0;
  if (user && (!userId || !acceptsSchool(user.schoolId, SCHOOL_ID))) {
    throw new Error("Missing verified school identity");
  }
  if (userId === activeScope.userId && schoolId === SCHOOL_ID) return false;
  SCHOOL_ID = schoolId;
  activeScope = { userId, schoolId, revision: activeScope.revision + 1 };
  return true;
}
