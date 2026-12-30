import { campusLinks } from "./campusLinks";
import { campusHeight, campusLayout, inkFor } from "./geometry";
import { acceptsSchool } from "../../../config/schoolScope";

it("retains the dedicated school check", () => {
  expect(acceptsSchool("17", 17)).toBe(true);
  for (const id of [undefined, null, "", 0, -1, NaN, 18, true, "1.2"])
    expect(acceptsSchool(id, 17)).toBe(false);
});
it("counts individual requests once and keeps critical alerts separate", () => {
  const links = campusLinks(
    { leaves: 5, admissions: 4, access: 0, complaints: 0 },
    () => true,
    () => true,
    [
      {
        title: "Emergency",
        id: "sos",
        description: "",
        severity: "CRITICAL",
        category: "transport",
        count: 10,
      },
    ],
  );
  expect(links.summary).toBe("9 pending");
  expect(links.critical).toHaveLength(1);
  expect(links.groups.office).toHaveLength(4);
});
it("keeps unavailable distinct from zero and excludes hidden destinations", () => {
  expect(
    campusLinks(
      { leaves: 5 },
      () => true,
      () => true,
      [],
    ).summary,
  ).toBe("5+ pending");
  const links = campusLinks(
    { leaves: 5, admissions: 4 },
    (path) => path !== "/admin/reports",
    () => false,
    [{ title: "Restricted", id: "leave", description: "", category: "staff", action_url: "/admin/leaves" }],
  );
  expect(links.groups.office).toEqual([]);
  expect(links.groups.queue).toEqual([]);
  expect(links.groups.transport).toEqual([]);
  expect(links.groups.reports.some((item) => item.route === "/admin/reports")).toBe(false);
  expect(links.known).toBe(0);
});
it.each([
  [320, 568],
  [360, 640],
  [390, 844],
  [768, 1024],
])("reserves the first row at %i x %i", (w, h) => {
  const height = campusHeight(w, h, 56, 145, 78);
  expect(height + 56 + 145 + 78).toBeLessThanOrEqual(h);
  const { places } = campusLayout(w, height - 60);
  expect(places.office.x).toBe(w / 2);
  expect(places.classrooms.x).toBeLessThan(places.office.x);
  expect(places.events.y).toBeGreaterThan(places.staff.y);
});
it("chooses contrasting ink for light and dark school colours", () => {
  expect(inkFor("#F6D77A")).toBe("#101014");
  expect(inkFor("#6B2FA0")).toBe("#FFFFFF");
});
