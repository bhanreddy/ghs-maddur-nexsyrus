import type { ClassInfo } from '../../../services/classService';
import type { FeeRecoveryOverview } from '../../../services/feeRecoveryService';

export type ClassDue = { id: string; label: string; amount: number | null; count: number | null };
export const perMap = 5;
export const money = (value: number) => '₹' + value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const classLabel = (name: string) =>
  /^\d+[A-Za-z]?$/.test(name.trim()) ? 'Class ' + name.trim() : name.trim();

// The recovery query omits classes with zero dues. A failed request is never
// interpreted as a zero balance. Enrolments without a class have no class_id.
export function buildClasses(directory: ClassInfo[], overview: FeeRecoveryOverview | null) {
  const byId = new Map<string, ClassDue>();
  for (const cls of directory) {
    if (!cls.id || !cls.name) continue;
    byId.set(cls.id, {
      id: cls.id,
      label: classLabel(cls.name),
      amount: overview ? 0 : null,
      count: overview ? 0 : null,
    });
  }
  for (const row of overview?.class_breakdown ?? []) {
    if (!row.class_id) continue;
    byId.set(row.class_id, {
      id: row.class_id,
      label: classLabel(row.class_name),
      amount: row.outstanding_amount,
      count: row.defaulters_count,
    });
  }
  return Array.from(byId.values());
}

// Keep the first class in the foreground and preserve the school's class order.
export function mapPage(classes: ClassDue[], selected: string | undefined) {
  const index = Math.max(
    0,
    classes.findIndex((c) => c.id === selected),
  );
  const start = index - (index % perMap);
  const page = classes.slice(start, start + perMap);
  const slots = [3, 0, 1, 2, 4];
  return {
    index,
    start,
    page: page.map((item, i) => ({ item, slot: slots[i] })),
    active: classes[index],
    slot: page.length ? slots[index - start] : -1,
  };
}

export const campusColors = (dark: boolean) =>
  dark
    ? {
        paper: '#191b20',
        map: '#282b30',
        ink: '#faf9f6',
        faint: '#b9bdc5',
        border: '#40444a',
        tint: '#352928',
        accent: '#ff856e',
      }
    : {
        paper: '#fff',
        map: '#f1ede9',
        ink: '#141416',
        faint: '#5b5b60',
        border: '#dddad7',
        tint: '#fff2ec',
        accent: '#c9331d',
      };
export type Colors = ReturnType<typeof campusColors>;
