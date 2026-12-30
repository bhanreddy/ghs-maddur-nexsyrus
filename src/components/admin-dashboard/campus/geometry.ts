export type Place = "classrooms" | "staff" | "office" | "admissions" | "events" | "transport";
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** All coordinates are in layout pixels. Move the wings out on landscape
 * screens and stagger the labels vertically in portrait. No image crops. */
export function campusLayout(w: number, h: number) {
  const narrow = w < 640 || h > w * 0.88;
  const s = Math.min(w / (narrow ? 750 : 980), h / 475);
  const wing = Math.min(w * 0.315, 380 * s);
  const place = (x: number, y: number, scale: number, label: number) => ({
    x,
    y: h * y,
    s: s * scale,
    label: h * label,
  });
  const places = {
    classrooms: place(w / 2 - wing, 0.405, narrow ? 0.85 : 1.1, h < 190 ? 0.03 : narrow ? 0.09 : 0.155),
    staff: place(w / 2 + wing, 0.385, narrow ? 0.85 : 1.05, h < 190 ? 0.03 : narrow ? 0.09 : 0.13),
    office: place(w / 2, 0.555, narrow ? 0.97 : 1.2, narrow ? 0.301 : 0.218),
    admissions: place(w / 2 - wing, 0.732, 0.86, h < 190 ? 0.4 : h < 225 ? 0.48 : narrow ? 0.536 : 0.55),
    events: place(w / 2 + wing, 0.735, 0.97, h < 190 ? 0.4 : h < 225 ? 0.48 : narrow ? 0.536 : 0.515),
    transport: place(w / 2 - wing * 0.93, 0.915, 1, h < 240 ? 1 - 45 / h : 0.775),
  };
  return { w, h, s, wing, narrow, places };
}
export type CampusLayout = ReturnType<typeof campusLayout>;

export function mix(a: string, b: string, weight: number) {
  const expand = (v: string) => (v.length === 4 ? v.replace(/[a-f0-9]/gi, "$&$&") : v);
  const channel = (v: string, n: number) => parseInt(expand(v).slice(n, n + 2), 16);
  return (
    "#" +
    [1, 3, 5]
      .map((n) =>
        Math.round(channel(a, n) * (1 - weight) + channel(b, n) * weight)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function inkFor(color: string) {
  const n = parseInt(mix(color, color, 0).slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) =>
    v <= 10 ? v / 3294.6 : Math.pow((v / 255 + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#101014" : "#FFFFFF";
}
export function campusHeight(width: number, viewport: number, header: number, row: number, dock: number) {
  const space = viewport - header - dock;
  // On very short windows keep a usable map and let the page scroll.
  return width >= 900 && width > viewport && viewport >= 610
    ? clamp(space + dock - 6, 400, Math.min(width * 0.88, 1050))
    : clamp(space - row - 12, 208, Math.min(width * 1.45, 790));
}
