import { schoolFeaturesForRoute } from './schoolFeatureRoutes';

it('keeps existing attendance reachable while gating the new profile completion workflow', () => {
  expect(schoolFeaturesForRoute('/my-attendance?source=dashboard')).toEqual([]);
  expect(schoolFeaturesForRoute('/staff/attendance')).toEqual([]);
  expect(schoolFeaturesForRoute('/admin/attendance-profiles')).toEqual(['attendance_self_service']);
});
