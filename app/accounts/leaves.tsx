import { useWindowDimensions, View } from 'react-native';
import { TourTarget } from '@/src/features/app-tour';
import AdminHeader from '../../src/components/AdminHeader';
import { useAccountsWebChrome } from '../../src/contexts/AccountsWebChromeContext';
import ApplyLeave from '../staff/leaves';

export default function AccountsLeaves() {
  const { shellActive, openMobileNav } = useAccountsWebChrome();
  const { width } = useWindowDimensions();
  return <TourTarget id="screen.accounts-leaves.overview" style={{ flex: 1 }}><View style={{ flex: 1 }}>
    {!shellActive && <AdminHeader title="Apply Leave" showBackButton showMenuButton onMenuPress={openMobileNav} minimal={width < 768} />}
    <TourTarget id="screen.accounts-leaves.workspace" style={{ flex: 1 }}><ApplyLeave embedded /></TourTarget>
  </View></TourTarget>;
}
