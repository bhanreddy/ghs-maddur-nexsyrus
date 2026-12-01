import { Redirect } from 'expo-router';

/** Browser history can restore the portal root without a nested screen. */
export default function AdminIndex() {
  return <Redirect href="/admin/dashboard" />;
}
