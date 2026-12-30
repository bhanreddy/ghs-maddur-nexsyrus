import React, { memo, useEffect, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { TourTarget } from '@/src/features/app-tour';
import { StaffService } from '../../src/services/staffService';
import { useStaffPortalConfig } from '../../src/hooks/useStaffPortalConfig';
import { driverDateLocale, translatePayslipMonth, translatePayslipStatus } from '../../src/utils/driverI18n';
import { Empty, Header, Skeleton, useDriverTheme } from '../../src/features/driver/ui';

type Slip = { id: string; month: string; status: string; earnings: string; deductions: string; net: string };

const Payslip = memo(function Payslip({ item }: { item: Slip }) {
  const { c, s } = useDriverTheme();
  const { t } = useTranslation();
  const paid = item.status?.toLowerCase() === 'paid';
  return (
    <View style={s.card}>
      <View style={s.wrap}>
        <Text style={[s.heading, { flexGrow: 1 }]}>{translatePayslipMonth(item.month, t)}</Text>
        <View style={[s.row, { gap: 6 }]}>
          <Ionicons name={paid ? 'checkmark-circle' : 'time'} size={20} color={paid ? c.good : c.warning} />
          <Text style={[s.label, { color: paid ? c.good : c.warning }]}>
            {translatePayslipStatus(item.status || '', t)}
          </Text>
        </View>
      </View>
      <View style={s.divider} />
      <View style={s.row}>
        <View style={s.flex}>
          <Text style={s.sub}>{t('driver_ui.earnings')}</Text>
          <Text style={s.name}>{item.earnings}</Text>
        </View>
        <View style={s.flex}>
          <Text style={s.sub}>{t('driver_ui.deductions')}</Text>
          <Text style={s.name}>{item.deductions}</Text>
        </View>
      </View>
      <View style={[s.inset, s.wrap, { backgroundColor: c.goodSoft, justifyContent: 'space-between' }]}>
        <Text style={[s.label, { color: c.good }]}>{t('driver_ui.net_pay')}</Text>
        <Text style={[s.heading, { color: c.good }]}>{item.net}</Text>
      </View>
    </View>
  );
});

export default function DriverPayslip() {
  const { s } = useDriverTheme();
  const { t, i18n } = useTranslation();
  const { payslipsEnabled, loading } = useStaffPortalConfig();
  const [items, setItems] = useState<Slip[] | null>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (loading || !payslipsEnabled) return;
    let cancelled = false;
    setItems(undefined);
    void StaffService.getMyPayslips()
      .then((result) => {
        if (!cancelled) setItems(result);
      })
      .catch(() => {
        if (!cancelled) setItems(null);
      });
    return () => {
      cancelled = true;
    };
  }, [payslipsEnabled, loading, attempt]);

  const total = (field: 'earnings' | 'deductions') =>
    '₹' +
    (items ?? [])
      .reduce((sum, slip) => sum + (Number(String(slip[field]).replace(/[₹,]/g, '')) || 0), 0)
      .toLocaleString(driverDateLocale(i18n.language));
  return (
    <View style={s.page}>
      <View style={s.column}>
        <TourTarget id="screen.driver-payslip.overview">
          <Header title={t('driver_ui.payslip')} back />
        </TourTarget>
        <TourTarget id="screen.driver-payslip.workspace" style={s.flex}>
          <FlatList
            data={payslipsEnabled ? items : []}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => <Payslip item={item} />}
            contentContainerStyle={s.body}
            windowSize={7}
            ListHeaderComponent={
              payslipsEnabled && items?.length ? (
                <View style={s.inset}>
                  <Text style={s.label}>
                    {t('driver_ui.pay_total')} · {items.length} {t('driver_ui.months')}
                  </Text>
                  <Text style={s.title}>{total('earnings')}</Text>
                  <Text style={s.sub}>
                    {t('driver_ui.deductions')} · {total('deductions')}
                  </Text>
                </View>
              ) : null
            }
            ListEmptyComponent={
              !payslipsEnabled ? (
                <Empty
                  icon="lock-closed"
                  title={t('driver_ui.payslips_unavailable')}
                  hint={t('driver_ui.payslips_disabled_by_admin')}
                />
              ) : loading || items === undefined ? (
                <Skeleton />
              ) : items === null ? (
                <Empty
                  icon="cloud-offline-outline"
                  title={t('driver_ui.load_failed')}
                  onPress={() => setAttempt((a) => a + 1)}
                />
              ) : (
                <Empty
                  icon="receipt-outline"
                  title={t('driver_ui.no_payslips_yet')}
                  hint={t('driver_ui.payslips_appear_after_processing')}
                />
              )
            }
          />
        </TourTarget>
      </View>
    </View>
  );
}
