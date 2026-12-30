import { canAccessSelfAttendance } from '../utils/selfAttendanceEligibility';
import {consumePendingMedia} from '../features/media/client';
import { useEffect, useRef } from 'react';
import { useRouter, useSegments, useRootNavigationState, useGlobalSearchParams } from 'expo-router';
import { useAuth } from './useAuth';
import { AuthService } from '../services/authService';
import { isStudentRole, isStaffPortalRole } from '../utils/roleHelpers';
import { getHomeRouteForRole } from '../utils/portalRoutes';
import { getStaffPortalSession } from '../services/staffPortalSession';

// List of public routes that don't require authentication.
// 'welcome' is the branded landing; 'login' is the single unified login screen.
const PUBLIC_ROUTES = ['welcome', 'login', 'qr-login', 'signup', 'tc-qa'];

export function useAuthGuard() {
  const pendingRedirect=useRef(false);
  const { user, loading } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();
  const searchParams = useGlobalSearchParams<{ mode?: string | string[] }>();

  useEffect(() => {
    if (!rootNavigationState?.key) return; // Wait until router is ready

    if (__DEV__) {}
    if (loading) return;

    const currentSegment = segments[0] as string || 'index';
    if(currentSegment!=='login')pendingRedirect.current=false;

    // Check if we are in a public route group
    const inAuthGroup = PUBLIC_ROUTES.includes(currentSegment);

    const inTabsGroup = segments[0] === '(tabs)';
    const inAdminGroup = segments[0] === 'admin';
    const inStaffGroup = segments[0] === 'staff';
    const inAccountsGroup = segments[0] === 'accounts';
    const inDriverGroup = segments[0] === 'driver';
    const inLibraryGroup = currentSegment === 'library';
    const inAdmissionPublic = segments[0] === 'admission' && (segments[1] === 'login' || segments[1] === 'enquiry');
    const inAdmissionProtected = segments[0] === 'admission' && segments[1] === 'dashboard';

    // Shared personal attendance lives outside role-specific portal navigators.
    if (currentSegment === 'my-attendance') {
      if (!user) router.replace('/welcome');
      else if (!canAccessSelfAttendance(user)) router.replace(getHomeRouteForRole(user.role?.code));
      return;
    }

    // 1. User IS logged in
    if (user) {
      const roleCode = typeof user.role === 'object' && user.role !== null ? (user.role as any).code : user.role;
      // Strictly prevent loop if already on the correct dashboard
      const homeRoute = getHomeRouteForRole(roleCode);
      const normalizedHome = homeRoute.replace(/^\//, '');

      // Check if current route matches home route to avoid infinite replacement
      const currentRoute = segments.join('/');

      // debug logs
      if (__DEV__) {}

      // If they are on a route matching their home dashboard strictly, we're fine.
      if (currentRoute === normalizedHome) {
        return;
      }

      // If logged-in applicant tries to access other portals or admission public forms, send to dashboard
      if (roleCode === 'applicant') {
        if (!inAdmissionProtected) {
          router.replace(homeRoute);
          return;
        }
      } else if (inAdmissionPublic) {
        // Any other logged-in user on admission public pages
        router.replace(homeRoute);
        return;
      }

      // Strict Segment Guarding for Role Based Access
      const viewingStaffAsAdmin = Boolean(getStaffPortalSession().actorUserId);
      if (inAdminGroup && !['admin', 'principal'].includes(roleCode) && !viewingStaffAsAdmin) {
        router.replace(homeRoute);
        return;
      }

      // `admin` is intentionally NOT a staff-portal role (their home is /admin),
      // but admins ARE allowed into /staff/* to view a staff member's portal
      // through server-validated read/write staff-portal access from Manage Staff. This mirrors the staff layout's
      // own useRequireRole('staff','teacher','admin'). Note: we must not add
      // admin to isStaffPortalRole() itself — that gate also drives the
      // /no-profile redirect below, which would wrongly fire for admins.
      if (inStaffGroup && !isStaffPortalRole(roleCode) && roleCode !== 'admin') {
        router.replace(homeRoute);
        return;
      }

      if (inAccountsGroup && roleCode !== 'accountant') {
        router.replace(homeRoute);
        return;
      }

      if (inLibraryGroup && !['librarian', 'admin', 'principal'].includes(roleCode)) {
        router.replace(homeRoute);
        return;
      }

      if (inDriverGroup && roleCode !== 'driver') {
        router.replace(homeRoute);
        return;
      }

      if (inTabsGroup && !isStudentRole(roleCode)) {
        router.replace(homeRoute);
        return;
      }

      // We do NOT want to force the user to `homeRoute` if they are deeper in a valid protected group.
      // That breaks deep linking from notifications.

      // Only redirect to home if they are explicitly sitting on an auth/public screen
      // We ignore `currentRoute === ''` to allow AnimatedSplash to finish animating.
      if (inAuthGroup) {
        if(currentSegment==='qr-login') return; // QR login also owns account-add navigation.
        if(currentSegment==='login'){
          if ((isStudentRole(roleCode) && user.has_student_profile===false) ||
              (isStaffPortalRole(roleCode) && user.has_staff_profile===false)) {
            router.replace('/no-profile'); return;
          }
          if(pendingRedirect.current)return;
          pendingRedirect.current=true;
          void consumePendingMedia().then(token=>{if(token)router.replace({pathname:'/q/[token]',params:{token}} as never);else router.replace(homeRoute);}).catch(()=>{pendingRedirect.current=false;router.replace(homeRoute);});
          return;
        }
        if (__DEV__) {}
        router.replace(homeRoute);
      }

      // CHECK FOR MISSING PROFILES (Safety Net)
      // If user is stuck in a role that requires a profile they don't have
      if (roleCode === 'student' && user.has_student_profile === false) {
        router.replace('/no-profile');
      } else if (isStaffPortalRole(roleCode) && user.has_staff_profile === false) {
        router.replace('/no-profile');
      }

    } else {
      // 2. User is NOT logged in
      if (inAdmissionProtected) {
        router.replace('/admission/login');
        return;
      }
      // If trying to access protected areas, redirect to login
      if (inTabsGroup || inAdminGroup || inStaffGroup || inAccountsGroup || inDriverGroup || inLibraryGroup) {
        if (__DEV__) {}
        // Before redirecting to /welcome, check if a student session exists in storage.
        // Students should NEVER be redirected to welcome — their sessions persist forever.
        AuthService.getSession().then((storedSession) => {
          const storedRole = storedSession?.validatedUser?.role?.code;
          if (isStudentRole(storedRole)) {
            if (__DEV__) console.log('[useAuthGuard] Student session found in storage — auto-navigating to student dashboard');
            router.replace('/(tabs)/home');
          } else {
            router.replace('/welcome');
          }
        }).catch(() => {
          // If storage read fails, fall back to welcome
          router.replace('/welcome');
        });
      } else {
        if (__DEV__) {}
      }
    }

  }, [user, loading, segments, rootNavigationState?.key, searchParams.mode, router]);
}
