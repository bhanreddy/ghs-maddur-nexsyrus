import { Redirect } from 'expo-router';

/** Keep portal-root URLs deterministic when Chrome restores an old entry. */
export default function AccountsIndex() {
  return <Redirect href="/accounts/dashboard" />;
}
