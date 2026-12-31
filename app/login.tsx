import { regionalText } from '../src/config/language';
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  TextInput,
  Modal,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/src/hooks/useAuth';
import { showAlert } from '@/src/components/CustomAlert';
import { AccessControlService } from '@/src/services/accessControlService';
import * as accountVault from '@/src/services/accountVault';
import type { VaultAccount } from '@/src/services/accountVault';
import { removeVaultedAccount } from '@/src/services/pushFanout';
import { getVaultAccountSubtitle } from '@/src/utils/portalRoutes';
import { SCHOOL_ID } from '@/src/constants/school';
import {
  isFingerprintEnabledForAccount,
  issueFingerprintTicket,
  verifyFingerprintForAccount,
} from '@/src/services/biometricService';
import { describeFingerprintFailure, getFingerprintPromptCopy } from '@/src/services/fingerprintGate';

import LogoLoader from '../src/components/LogoLoader';
import { useLoginZoom } from '@/src/components/auth/WelcomeTransition';
import { schoolTheme } from '@/src/constants/schoolConfig';
import { SignInButton } from '@/src/components/auth/LoginShared';
import { EntranceLogin } from '@/src/components/auth/EntranceLogin';
import { EntranceFrame } from '@/src/components/auth/EntranceFrame';
import { useEntranceDesign, type EntranceDesign } from '@/src/components/auth/entranceDesign';

// ─── Unified Login Screen ─────────────────────────────────────────────────────
//
// A single login screen for every role. After a successful authentication the
// user is routed to their preferred dashboard by getHomeRouteForRole() — there
// is NO per-portal gate. Previously-used logins persist in the multi-account
// vault and are offered as one-tap "Continue as" rows (seamless switch, no
// password re-entry). The Accounts-department out-of-hours restriction is
// preserved via the access-request modal.

const UnifiedLoginScreen: React.FC = () => {
  const d = useEntranceDesign();
  const { c, dark } = d;
  const styles = React.useMemo(() => getStyles(c, dark), [c, dark]);
  const router = useRouter();

  const { t } = useTranslation();
  const { user, loading: authLoading, signIn, switchAccount } = useAuth();
  const zoom = useLoginZoom(useReducedMotion());
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // ── Saved logins (multi-account vault) ─────────────────────────────────────
  const [savedAccounts, setSavedAccounts] = useState<VaultAccount[]>([]);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  // userIds of saved accounts that have fingerprint enabled on THIS device.
  // Only those rows get the fingerprint action — never a global "last user".
  const [fingerprintAccountIds, setFingerprintAccountIds] = useState<Set<string>>(() => new Set());

  // ── Accounts-department out-of-hours access request ────────────────────────
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [accessReason, setAccessReason] = useState('');
  const [requestingAccess, setRequestingAccess] = useState(false);
  const [restrictedUserId, setRestrictedUserId] = useState<string | null>(null);

  // ── Load saved logins from the vault ───────────────────────────────────────
  const loadSavedAccounts = useCallback(async () => {
    try {
      const accts = await accountVault.listAccounts();
      // Empty vaults are common on first launch. Avoid rendering the form
      // twice more during the zoom when nothing has changed.
      setSavedAccounts((current) => (current.length || accts.length ? accts : current));
      if (!accts.length) {
        setFingerprintAccountIds((current) => (current.size ? new Set() : current));
        return;
      }

      // isFingerprintEnabledForAccount re-checks platform and role, so an
      // ineligible saved login can never light up the fingerprint action.
      const enabled = await Promise.all(
        accts.map(async (acct) =>
          (await isFingerprintEnabledForAccount({
            schoolId: Number(acct.validatedUser?.schoolId) || SCHOOL_ID,
            userId: acct.userId,
            roleCode: acct.validatedUser?.role?.code,
          }))
            ? acct.userId
            : null,
        ),
      );
      setFingerprintAccountIds(new Set(enabled.filter((id): id is string => !!id)));
    } catch {
      // Vault read failures must never block the login form.
      setSavedAccounts([]);
      setFingerprintAccountIds(new Set());
    }
  }, []);

  useEffect(() => {
    loadSavedAccounts();
  }, [loadSavedAccounts]);

  // If a session is already live (or being restored), never show the form —
  // useAuthGuard routes the user to their dashboard.
  if (authLoading || user || !d.ready) {
    return (
      <View style={styles.loadingScreen}>
        <LogoLoader size={56} color={c.link} />
      </View>
    );
  }

  // useAuthGuard owns successful login navigation, including pending book scans.
  // ── Restore a saved login (seamless, no password) ──────────────────────────
  // switchAccount applies the fingerprint gate itself, so a protected account
  // tapped through the normal row is still challenged before it is restored.
  const restoreSavedAccount = async (acct: VaultAccount) => {
    try {
      const res = await switchAccount(acct.userId);
      if (res.error || !res.session) {
        showAlert({
          type: 'error',
          title: 'Could not continue',
          message: res.error || 'This saved login could not be restored. Please sign in again below.',
        });
        return;
      }
    } catch (err: any) {
      showAlert({
        type: 'error',
        title: 'Could not continue',
        message: err?.message || 'Please sign in again below.',
      });
    }
  };

  // ── One-tap continue with a saved login ────────────────────────────────────
  const handleContinueAs = async (acct: VaultAccount) => {
    if (switchingId || loading) return;
    setSwitchingId(acct.userId);
    try {
      await restoreSavedAccount(acct);
    } finally {
      setSwitchingId(null);
    }
  };

  // ── Fingerprint sign-in for one specific saved login ───────────────────────
  // Scoped entirely to `acct`: the scan is verified against that account's own
  // opt-in record, and success restores that account and no other.
  const handleFingerprintContinue = async (acct: VaultAccount) => {
    if (switchingId || loading) return;
    setSwitchingId(acct.userId);
    try {
      const result = await verifyFingerprintForAccount(
        {
          schoolId: Number(acct.validatedUser?.schoolId) || SCHOOL_ID,
          userId: acct.userId,
          roleCode: acct.validatedUser?.role?.code,
        },
        getFingerprintPromptCopy(),
      );
      if (!result.success) {
        // A cancelled or failed scan changes nothing: the saved logins stay,
        // and the password form below remains available.
        showAlert({
          type: 'error',
          title: t('fingerprint.login'),
          message: describeFingerprintFailure(result.reason),
        });
        await loadSavedAccounts();
        return;
      }
      // Hand the gate inside switchAccount a single-use pass so the user is
      // not asked to scan twice for the same tap.
      issueFingerprintTicket(acct.userId);
      await restoreSavedAccount(acct);
    } finally {
      setSwitchingId(null);
    }
  };

  // ── Remove a saved login from this device ──────────────────────────────────
  const handleRemoveSaved = async (acct: VaultAccount) => {
    if (switchingId || loading) return;
    try {
      await removeVaultedAccount(acct.userId);
    } catch {
      // best-effort — reload the list regardless
    }
    await loadSavedAccounts();
  };

  // ── Out-of-hours access request (Accounts department) ──────────────────────
  const handleRequestAccess = async () => {
    if (!restrictedUserId) return;
    setRequestingAccess(true);
    try {
      await AccessControlService.requestOutOfHoursAccess(restrictedUserId, 'accounts', accessReason);
      showAlert({
        type: 'success',
        title: 'Request Sent',
        message: 'Your request has been sent to the Admin for approval.',
      });
      setShowAccessModal(false);
      setAccessReason('');
    } catch (error: any) {
      showAlert({ type: 'error', title: 'Error', message: error.message || 'Failed to submit request' });
    } finally {
      setRequestingAccess(false);
    }
  };

  // ── Validate & sign in (any role) ──────────────────────────────────────────
  const handleLogin = async () => {
    if (loading || switchingId) return;
    let hasErr = false;
    if (!email) {
      setEmailError(d.local ? regionalText('Email is required') : 'Email is required');
      hasErr = true;
    }
    if (!password) {
      setPasswordError(d.local ? regionalText('Password is required') : 'Password is required');
      hasErr = true;
    }
    if (hasErr) return;

    setLoading(true);
    try {
      const response = await signIn(email, password);

      if (response.error || !response.session) {
        showAlert({ type: 'error', title: 'Login Failed', message: response.error || 'Invalid credentials' });
        return;
      }
    } catch (err: any) {
      // Accounts department outside school hours — offer the access-request flow.
      if (err?.code === 'OUT_OF_HOURS_NO_ACCESS' && err.userId) {
        setRestrictedUserId(err.userId);
        setShowAccessModal(true);
      } else {
        showAlert({ type: 'error', title: 'Login Failed', message: err?.message || 'Invalid credentials' });
      }
    } finally {
      setLoading(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <Animated.View style={[{ flex: 1 }, zoom.surface]} onLayout={zoom.onLayout}>
      <EntranceFrame
        d={d}
        progress={zoom.progress}
        sharesCampus={zoom.sharesCampus}
        back={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
      >
        <EntranceLogin
          d={d}
          progress={zoom.progress}
          email={email}
          password={password}
          emailError={emailError}
          passwordError={passwordError}
          onEmail={(value) => {
            setEmail(value);
            setEmailError('');
          }}
          onPassword={(value) => {
            setPassword(value);
            setPasswordError('');
          }}
          onLogin={handleLogin}
          onForgot={() => router.push('/forgot-password')}
          onScan={() => router.push('/qr-login')}
          busy={loading || !!switchingId}
          loading={loading}
          saved={
            savedAccounts.length > 0 && (
              <View style={styles.savedCard}>
                <Text style={styles.savedTitle}>{d.local ? regionalText('Continue as') : 'Continue as'}</Text>
                {savedAccounts.map((acct, idx) => {
                  const busy = switchingId === acct.userId;
                  return (
                    <View key={acct.userId}>
                      {idx > 0 && <View style={styles.savedDivider} />}
                      <TouchableOpacity
                        style={styles.savedRow}
                        activeOpacity={0.7}
                        disabled={!!switchingId || loading}
                        onPress={() => handleContinueAs(acct)}
                      >
                        <View style={styles.savedAvatarRing}>
                          {acct.photoUrl ? (
                            <Image source={{ uri: acct.photoUrl }} style={styles.savedAvatar} />
                          ) : (
                            <Ionicons name="person-outline" size={22} color={c.link} />
                          )}
                        </View>
                        <View style={styles.savedMeta}>
                          <Text style={styles.savedName} numberOfLines={1}>
                            {acct.displayName || 'Account'}
                          </Text>
                          <Text style={styles.savedSub} numberOfLines={1}>
                            {getVaultAccountSubtitle(acct)}
                          </Text>
                        </View>
                        {busy ? (
                          <ActivityIndicator size="small" color={c.link} />
                        ) : (
                          <View style={styles.savedRight}>
                            {fingerprintAccountIds.has(acct.userId) && (
                              <TouchableOpacity
                                style={styles.savedFingerprintBtn}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                disabled={!!switchingId || loading}
                                onPress={() => handleFingerprintContinue(acct)}
                                accessibilityRole="button"
                                accessibilityLabel={t('fingerprint.signInWith')}
                              >
                                <Ionicons name="finger-print" size={17} color={c.link} />
                              </TouchableOpacity>
                            )}
                            <Ionicons name="chevron-forward" size={18} color={c.hint} />
                            <TouchableOpacity
                              style={styles.savedRemoveBtn}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              disabled={!!switchingId || loading}
                              accessibilityRole="button"
                              accessibilityLabel={'Remove ' + acct.displayName}
                              onPress={() => handleRemoveSaved(acct)}
                            >
                              <Ionicons name="close" size={15} color={c.hint} />
                            </TouchableOpacity>
                          </View>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            )
          }
        />
      </EntranceFrame>
      {/* Access Restricted Modal (Accounts department, out of hours) */}
      <Modal
        visible={showAccessModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAccessModal(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            onPress={() => setShowAccessModal(false)}
            activeOpacity={1}
          />
          <Animated.View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.iconCircle}>
                <Ionicons name="lock-closed" size={32} color={c.error} />
              </View>
              <Text style={styles.modalTitle}>Access Restricted</Text>
              <Text style={styles.modalSubtitle}>
                The Accounts portal is restricted to school hours. You need administrator approval to log in.
              </Text>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.inputLabel}>Reason for access (optional)</Text>
              <TextInput
                style={[styles.reasonInput, { color: c.ink }]}
                placeholder="Why do you need access outside hours?"
                placeholderTextColor={c.text}
                value={accessReason}
                onChangeText={setAccessReason}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAccessModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <SignInButton
                colors={c.button}
                onPress={handleRequestAccess}
                loading={requestingAccess}
                label="Request Access"
              />
            </View>
          </Animated.View>
        </View>
      </Modal>
    </Animated.View>
  );
};

export default UnifiedLoginScreen;

// ─── Stylesheet ───────────────────────────────────────────────────────────────

const getStyles = (c: EntranceDesign['c'], dark: boolean) =>
  StyleSheet.create({
    loadingScreen: {
      flex: 1,
      backgroundColor: c.base,
      justifyContent: 'center',
      alignItems: 'center',
    },
    savedCard: {
      backgroundColor: c.field,
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 8,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: c.line,
      ...schoolTheme[dark ? 'dark' : 'light'].shadows.md,
      shadowColor: c.shadow,
      ...Platform.select({
        web: {
          boxShadow: (dark ? '0 16px 34px ' : '0 12px 30px ') + (dark ? c.shade : c.softShadow),
        } as any,
      }),
    },
    savedTitle: {
      fontSize: 11,
      fontWeight: '800',
      color: c.text,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      marginTop: 8,
      marginBottom: 4,
    },
    savedDivider: {
      height: 1,
      backgroundColor: c.line,
      opacity: 0.7,
    },
    savedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
    },
    savedAvatarRing: {
      width: 46,
      height: 46,
      borderRadius: 23,
      marginRight: 12,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: c.qr[1],
    },
    savedAvatar: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: c.line,
    },
    savedMeta: {
      flex: 1,
    },
    savedName: {
      fontSize: 15,
      fontWeight: '700',
      color: c.ink,
    },
    savedSub: {
      fontSize: 12.5,
      color: c.text,
      fontWeight: '500',
      marginTop: 2,
    },
    savedRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    savedRemoveBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: c.qr[0],
    },
    savedFingerprintBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: c.qrLine,
      backgroundColor: c.qr[0],
    },

    modalOverlay: { flex: 1, backgroundColor: c.backdrop, justifyContent: 'flex-end' },
    modalBackdrop: { ...StyleSheet.absoluteFillObject },
    modalContent: {
      backgroundColor: c.field,
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
      padding: 24,
      paddingBottom: Platform.OS === 'ios' ? 40 : 24,
    },
    modalHeader: { alignItems: 'center', marginBottom: 24 },
    iconCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: c.focus,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
    },
    modalTitle: { fontSize: 22, fontWeight: '800', color: c.ink, marginBottom: 8 },
    modalSubtitle: { fontSize: 14, color: c.text, textAlign: 'center', lineHeight: 20, paddingHorizontal: 16 },
    modalBody: { marginBottom: 24 },
    inputLabel: { fontSize: 13, fontWeight: '600', color: c.ink, marginBottom: 8 },
    reasonInput: {
      backgroundColor: c.qr[1],
      borderWidth: 1,
      borderColor: c.line,
      borderRadius: 16,
      padding: 16,
      fontSize: 15,
      color: c.ink,
      minHeight: 100,
    },
    modalFooter: { flexDirection: 'row', alignItems: 'center' },
    cancelBtn: {
      flex: 1,
      paddingVertical: 16,
      borderRadius: 16,
      backgroundColor: c.qr[1],
      alignItems: 'center',
      marginRight: 12,
    },
    cancelBtnText: { color: c.text, fontSize: 15, fontWeight: '600' },
  });
