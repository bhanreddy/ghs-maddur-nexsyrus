import { useCallback, useMemo, useState } from 'react';
import { useApiQuery } from '../../../hooks/useApiQuery';
import { useFeatures } from '../../../hooks/useFeatures';
import { usePermissions } from '../../../hooks/usePermissions';
import type { FeeRecoveryOverview } from '../../../services/feeRecoveryService';
import type { ClassInfo } from '../../../services/classService';
import { buildClasses } from './model';

export function useCampusDues(userId: string | null, schoolId: number | null, showDues: boolean) {
  const { hasPermission } = usePermissions();
  const { loading, isEnabled } = useFeatures();
  const canView = hasPermission('fees.view');
  const canCollect = hasPermission('fees.collect');
  const allowed = canView && !loading && isEnabled('nav.fees');
  const enabled = allowed && showDues;
  const classes = useApiQuery<ClassInfo[]>('/academics/classes', 'campus-classes', 300_000, userId, {
    enabled: canView || canCollect,
    silent: true,
  });
  const recovery = useApiQuery<FeeRecoveryOverview>(
    '/fees/recovery/overview',
    'campus-recovery',
    30_000,
    userId,
    { enabled, revalidateOnMount: true, silent: true },
  );
  const [revision, bump] = useState(0);
  const { refetch: refreshClasses } = classes,
    { refetch: refreshDues } = recovery;
  const refresh = useCallback(async () => {
    bump((i) => i + 1);
    await Promise.all([refreshClasses(), refreshDues()]);
  }, [refreshClasses, refreshDues]);
  const result = enabled ? recovery.data : null;
  const overview =
    result &&
    (!schoolId || String(result.school_id) === String(schoolId)) &&
    Array.isArray(result.class_breakdown) &&
    Number.isFinite(result.summary?.total_outstanding) &&
    result.class_breakdown.every(
      (row) =>
        row &&
        typeof row.class_name === 'string' &&
        Number.isFinite(row.outstanding_amount) &&
        Number.isInteger(row.defaulters_count),
    )
      ? result
      : null;
  const items = useMemo(
    () => buildClasses((canView || canCollect) && Array.isArray(classes.data) ? classes.data : [], overview),
    [classes.data, overview, canView, canCollect],
  );
  return {
    items,
    revision,
    refresh,
    canCollect,
    canView,
    canBrowseStudents: canView && hasPermission('students.view'),
    canRemind: allowed && hasPermission('fees.manage'),
    loading: (enabled && recovery.loading) || (!items.length && classes.loading),
    failed: !!(enabled && (recovery.error || (result && !overview))) || !!(classes.error && !items.length),
    total: overview?.summary.total_outstanding,
    unassigned: overview?.class_breakdown.find((r) => !r.class_id),
    userId,
  };
}
export type CampusDues = ReturnType<typeof useCampusDues>;
