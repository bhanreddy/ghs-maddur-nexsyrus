/* eslint-disable import/first */
jest.mock("../constants/brand.json", () => ({ mode: "mana", schoolSource: "account" }));
jest.mock("../components/CustomAlert", () => ({ showAlert: jest.fn() }));
jest.mock("@react-native-community/netinfo", () => ({ fetch: jest.fn() }));
jest.mock("./supabaseConfig", () => ({ supabase: { auth: { getSession: jest.fn() } } }));
jest.mock("./deviceId", () => ({ getOrCreateDeviceId: jest.fn(async () => "device") }));
jest.mock("./activeContextStore", () => ({ getActiveContextId: jest.fn(async () => null) }));
jest.mock("./staffBiometricService", () => ({
  staffBiometricService: { getStoredRegistration: jest.fn(async () => null) },
}));

import { api } from "./apiClient";
import { bindVerifiedSchool, activeScope } from "../config/schoolScope";
import { SCHOOL_ID } from "../constants/school";
import { supabase } from "./supabaseConfig";

const fetchMock = global.fetch as jest.Mock;
const account = (schoolId: number) => ({ userId: "user-" + schoolId, schoolId });
const response = (schoolId: number) => ({
  ok: true,
  status: 200,
  headers: { get: () => null },
  json: async () => ({ success: true, school_id: schoolId, data: account(schoolId) }),
});

beforeEach(() => {
  bindVerifiedSchool(null);
  fetchMock.mockReset();
  (supabase.auth.getSession as jest.Mock).mockImplementation(async () => ({
    data: {
      session: {
        access_token: "token",
        expires_at: Date.now() / 1000 + 3600,
        user: { id: activeScope.userId },
      },
    },
  }));
});

it("does not read private data before a verified school or after sign-out", async () => {
  expect(() => bindVerifiedSchool({ userId: "a", schoolId: 0 })).toThrow();
  await expect(api.get("/school-settings")).rejects.toMatchObject({ statusCode: 403 });
  bindVerifiedSchool(account(12));
  expect(SCHOOL_ID).toBe(12);
  bindVerifiedSchool(null);
  expect(SCHOOL_ID).toBe(0);
  await expect(api.get("/school-settings")).rejects.toMatchObject({ statusCode: 403 });
  expect(fetchMock).not.toHaveBeenCalled();
});

it("validates the new session without attaching the outgoing school", async () => {
  bindVerifiedSchool(account(12));
  fetchMock.mockResolvedValue(response(17));
  await expect(
    api.post(
      "/auth/validate-school-user",
      {},
      { omitAuth: true, headers: { Authorization: "Bearer target" } },
    ),
  ).resolves.toEqual(account(17));
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty("school_id");
  expect(SCHOOL_ID).toBe(12);
});

it("rejects a delayed A response after B signs in and isolates the second GET", async () => {
  let release!: (v: ReturnType<typeof response>) => void;
  let started!: () => void;
  const first = new Promise<void>((resolve) => {
    started = resolve;
  });
  fetchMock
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
          started();
        }),
    )
    .mockResolvedValueOnce(response(17));
  bindVerifiedSchool(account(12));
  const slow = api.get("/school-settings");
  await first;
  bindVerifiedSchool(account(17));
  await expect(api.get("/school-settings")).resolves.toEqual(account(17));
  expect(fetchMock.mock.calls.map(([url]) => url.split("?")[1])).toEqual(["school_id=12", "school_id=17"]);
  release(response(12));
  await expect(slow).rejects.toMatchObject({ statusCode: 409 });
  expect(SCHOOL_ID).toBe(17);
});

it("refuses mismatched school envelopes and a live token for a different account", async () => {
  bindVerifiedSchool(account(17));
  fetchMock.mockResolvedValue(response(12));
  await expect(api.get("/school-settings")).rejects.toMatchObject({ statusCode: 403 });
  (supabase.auth.getSession as jest.Mock).mockResolvedValueOnce({
    data: { session: { user: { id: "wrong" }, expires_at: Date.now() / 1000 + 3600 } },
  });
  await expect(api.put("/school-settings", { campus_design: "heritage" })).rejects.toMatchObject({
    statusCode: 409,
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
