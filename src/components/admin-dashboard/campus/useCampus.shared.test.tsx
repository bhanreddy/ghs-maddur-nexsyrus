/* eslint-disable @typescript-eslint/no-require-imports */
import React from "react";
import { SchoolSettingsService } from "../../../services/schoolSettingsService";
import { useCampus, Campus } from "./useCampus";
import { usePermissions } from "../../../hooks/usePermissions";
const { create, act } = require("react-test-renderer");

jest.mock("../../../constants/brand.json", () => ({
  mode: "namma",
  schoolSource: "account",
  name: "Namma School",
  palette: { brick: "#B52E35", gold: "#F6D77A", deepRed: "#94232D" },
}));
jest.mock("../../../hooks/useAuth", () => ({ useAuth: () => mockIdentity }));
jest.mock("../../../hooks/useTheme", () => ({ useTheme: () => ({ isDark: false }) }));
jest.mock("../../../services/schoolSettingsService", () => ({
  SchoolSettingsService: { getSettings: jest.fn(), updateSettings: jest.fn() },
}));
jest.mock("expo-router", () => ({
  useFocusEffect: (callback: () => void) => require("react").useEffect(callback, [callback]),
}));
const mockStorage = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: async (key: string) => mockStorage.get(key),
  setItem: async (key: string, data: string) => mockStorage.set(key, data),
}));
let mockIdentity = { schoolId: 12, user: { userId: "a", permissions: ["admin.manage"] } };
let current: Campus;
let canManage = false;
function Home() {
  current = useCampus();
  canManage = usePermissions().hasPermission("admin.manage");
  return null;
}
it("switches identity, permissions and appearance together, drops old results and restores only this account offline", async () => {
  const get = SchoolSettingsService.getSettings as jest.Mock;
  const first = { school_name: "School A", primary_color: "#317235", campus_design: "courtyard" };
  const second = { school_name: "School B", primary_color: "#983760", campus_design: "heritage" };
  get.mockResolvedValueOnce(first);
  let tree: any;
  await act(async () => {
    tree = create(<Home />);
  });
  expect(current).toMatchObject({ name: "School A", primary: "#317235", design: "courtyard" });
  expect(canManage).toBe(true);
  let release!: (value: unknown) => void;
  get.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  const pending = current.refresh();
  mockIdentity = { schoolId: 17, user: { userId: "b", permissions: [] } };
  get.mockResolvedValueOnce(second);
  await act(async () => tree.update(<Home />));
  await act(async () => {
    release(first);
    await pending;
  });
  expect(current).toMatchObject({ name: "School B", primary: "#983760", design: "heritage" });
  expect(canManage).toBe(false);
  await act(async () => tree.unmount());
  get.mockRejectedValueOnce(new Error("No connection"));
  await act(async () => {
    tree = create(<Home />);
  });
  expect(current).toMatchObject({ name: "School B", primary: "#983760", design: "heritage", offline: true });
  mockIdentity = { schoolId: 20, user: { userId: "c", permissions: [] } };
  get.mockResolvedValueOnce({ school_name: "School C", primary_color: "invalid" });
  await act(async () => tree.update(<Home />));
  expect(current).toMatchObject({ name: "School C", primary: "#B52E35", design: "modern" });
  await act(async () => tree.unmount());
});
