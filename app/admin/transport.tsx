import { TourTarget, TourScrollView } from '@/src/features/app-tour';
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Modal,
  TextInput,
  Pressable,
  RefreshControl,
  Platform,
  useWindowDimensions,
  Switch,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useRouter } from 'expo-router';
import { alertCompat } from '../../src/utils/crossPlatformAlert';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import AdminHeader from '../../src/components/AdminHeader';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { TransportService, BusItem } from '../../src/services/commonServices';
import { api } from '../../src/services/apiClient';
import { useTheme } from '../../src/hooks/useTheme';
import { Theme } from '../../src/theme/themes';
import { LinearGradient } from 'expo-linear-gradient';

type LiveRouteRow = {
  route_id: string;
  route_name: string;
  trip_id: string | null;
  status: string | null;
  driver_name: string | null;
  last_stop_name: string | null;
};

type RouteRow = {
  id: string;
  name: string;
  direction?: string | null;
  stop_count?: number | string;
  student_count?: number | string;
  route_driver_name?: string | null;
  bus_id?: string | null;
  bus_no?: string | null;
};

type BusFilter = 'all' | 'needs' | 'no_driver' | 'no_route' | 'inactive';
type TransportTab = 'buses' | 'routes' | 'live' | 'safety' | 'settings';

const TABS: { key: TransportTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'buses', label: 'Buses', icon: 'bus-outline' },
  { key: 'routes', label: 'Routes', icon: 'map-outline' },
  { key: 'live', label: 'Live Today', icon: 'navigate-outline' },
  { key: 'safety', label: 'Safety', icon: 'shield-checkmark-outline' },
  { key: 'settings', label: 'Settings', icon: 'settings-outline' },
];

const TAB_TITLES: Record<TransportTab, string> = {
  buses: 'Buses', routes: 'Routes', live: 'Today’s trips', safety: 'Safety', settings: 'Settings',
};

const transportPalette = (dark: boolean) => ({
  primary: { ink: dark ? '#C7D5FF' : '#273F7C', fill: dark ? '#23365A' : '#EDF2FC', edge: dark ? '#415780' : '#CDD9F1' },
  ready: { ink: dark ? '#88E2C2' : '#11664F', fill: dark ? '#173D35' : '#E6F5EF', edge: dark ? '#326657' : '#B9DFCE' },
  attention: { ink: dark ? '#FFD38A' : '#945408', fill: dark ? '#44321C' : '#FFF3DB', edge: dark ? '#7D5A2D' : '#ECCE91' },
  inactive: { ink: dark ? '#AFBED1' : '#5C6B7F', fill: dark ? '#253244' : '#EDF1F6', edge: dark ? '#45536A' : '#D2DBE7' },
  live: { ink: dark ? '#91D9FF' : '#12608F', fill: dark ? '#17384D' : '#E6F3FB', edge: dark ? '#355E78' : '#B8D9ED' },
});

const DIR_LABEL: Record<string, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  both: 'Both',
};

const BUS_FILTERS: { key: BusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'needs', label: 'Needs setup' },
  { key: 'no_driver', label: 'No driver' },
  { key: 'no_route', label: 'No route' },
  { key: 'inactive', label: 'Inactive' },
];

export default function AdminTransport() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(theme), [theme]);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;
  const hasSidebar = width >= 1180;
  const useGrid = width >= 1580;
  const palette = React.useMemo(() => transportPalette(isDark), [isDark]);

  const [tab, setTab] = useState<TransportTab>('buses');
  const activeTab = React.useRef(tab);
  activeTab.current = tab;
  const [transportData, setTransportData] = useState<BusItem[]>([]);
  const [busesLoaded, setBusesLoaded] = useState(false);
  const [routesLoaded, setRoutesLoaded] = useState(false);
  const [liveLoaded, setLiveLoaded] = useState(false);
  const [routeRows, setRouteRows] = useState<RouteRow[]>([]);
  const [liveRows, setLiveRows] = useState<LiveRouteRow[]>([]);
  const [routeCount, setRouteCount] = useState(0);
  const [liveCount, setLiveCount] = useState(0);
  const [busAttendanceEnabled, setBusAttendanceEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [safetyDashboard, setSafetyDashboard] = useState<{
    activeSosCount: number;
    unresolvedIncidentsCount: number;
    overspeedTodayCount: number;
    recentIncidents: any[];
  } | null>(null);
  const [safetyIncidents, setSafetyIncidents] = useState<any[]>([]);
  const [reconciling, setReconciling] = useState(false);

  const [busQuery, setBusQuery] = useState('');
  const [busFilter, setBusFilter] = useState<BusFilter>('all');
  const [routeQuery, setRouteQuery] = useState('');
  const [routeDirection, setRouteDirection] = useState('all');
  const [sortDescending, setSortDescending] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDirection, setNewDirection] = useState<'morning' | 'afternoon' | 'evening' | 'both'>('morning');
  const [creating, setCreating] = useState(false);

  // Bus Management State
  const [addBusOpen, setAddBusOpen] = useState(false);
  const [newBusNo, setNewBusNo] = useState('');
  const [newBusReg, setNewBusReg] = useState('');
  const [newBusCap, setNewBusCap] = useState('40');

  const [editBusOpen, setEditBusOpen] = useState(false);
  const [editBusId, setEditBusId] = useState<string | null>(null);
  const [editBusNo, setEditBusNo] = useState('');
  const [editBusReg, setEditBusReg] = useState('');
  const [editBusCap, setEditBusCap] = useState('');
  const [editBusActive, setEditBusActive] = useState(true);

  const [editRouteOpen, setEditRouteOpen] = useState(false);
  const [editRouteId, setEditRouteId] = useState<string | null>(null);
  const [editRouteName, setEditRouteName] = useState('');
  const [editRouteDirection, setEditRouteDirection] = useState<'morning' | 'afternoon' | 'evening' | 'both'>('morning');

  // Bus Assignment State — omit field to leave unchanged; null clears
  const [assignBusOpen, setAssignBusOpen] = useState(false);
  const [assignBusId, setAssignBusId] = useState<string | null>(null);
  const [assignBusLabel, setAssignBusLabel] = useState('');
  const [assignDriverId, setAssignDriverId] = useState<string | null>(null);
  const [assignRouteId, setAssignRouteId] = useState<string | null>(null);
  const [initialDriverId, setInitialDriverId] = useState<string | null>(null);
  const [initialRouteId, setInitialRouteId] = useState<string | null>(null);
  const [assignPickerQuery, setAssignPickerQuery] = useState('');
  const [assignFocus, setAssignFocus] = useState<'driver' | 'route'>('driver');
  const [drivers, setDrivers] = useState<any[]>([]);
  const [assignRoutes, setAssignRoutes] = useState<RouteRow[]>([]);

  const fetchTransportData = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const data = await TransportService.getAllBuses();
      setTransportData(data);
      setBusesLoaded(true);
    } catch {
      if (activeTab.current === 'buses') setLoadError('We couldn’t load your buses. Please try again.');
    } finally {
      if (activeTab.current === 'buses') setLoading(false);
    }
  }, []);

  const fetchRoutes = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      if (!opts?.silent) { setLoading(true); setLoadError(null); }
      const data = await api.get<RouteRow[]>('/transport/routes');
      const rows = Array.isArray(data) ? data : [];
      setRouteRows(rows);
      setRoutesLoaded(true);
      setRouteCount(rows.length);
      return rows;
    } catch {
      if (!opts?.silent && activeTab.current === 'routes') setLoadError('We couldn’t load your routes. Please try again.');
      return [] as RouteRow[];
    } finally {
      if (!opts?.silent && activeTab.current === 'routes') setLoading(false);
    }
  }, []);

  const fetchLive = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      if (!opts?.silent) { setLoading(true); setLoadError(null); }
      const data = await api.get<LiveRouteRow[]>('/transport/live-today');
      const rows = Array.isArray(data) ? data : [];
      setLiveRows(rows);
      setLiveLoaded(true);
      setLiveCount(rows.filter((r) => r.trip_id && (r.status === 'in_progress' || r.status === 'active')).length);
      return rows;
    } catch {
      if (!opts?.silent && activeTab.current === 'live') setLoadError('We couldn’t load today’s trips. Please try again.');
      return [] as LiveRouteRow[];
    } finally {
      if (!opts?.silent && activeTab.current === 'live') setLoading(false);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const res = await api.get<any>('/school-settings');
      setBusAttendanceEnabled(res?.enable_driver_bus_attendance === 'true');
    } catch {
      if (activeTab.current === 'settings') setLoadError('We couldn’t load transport settings. Please try again.');
    } finally {
      if (activeTab.current === 'settings') setLoading(false);
    }
  }, []);

  const refreshSummaryCounts = useCallback(async () => {
    try {
      const [routes, live] = await Promise.all([
        api.get<RouteRow[]>('/transport/routes').catch(() => null),
        api.get<LiveRouteRow[]>('/transport/live-today').catch(() => null),
      ]);
      if (Array.isArray(routes)) {
        setRouteCount(routes.length);
        setRouteRows(routes);
        setRoutesLoaded(true);
      }
      if (Array.isArray(live)) {
        setLiveLoaded(true);
        setLiveCount(live.filter((r) => r.trip_id && (r.status === 'in_progress' || r.status === 'active')).length);
      }
    } catch {
      // non-blocking summary
    }
  }, []);

  const toggleBusAttendance = async (value: boolean) => {
    setBusAttendanceEnabled(value);
    try {
      await api.put('/school-settings', { enable_driver_bus_attendance: value ? 'true' : 'false' });
    } catch (e: any) {
      setBusAttendanceEnabled(!value);
      alertCompat('Error', e?.message || 'Failed to update setting');
    }
  };

  const fetchSafetyData = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [dashRes, incRes] = await Promise.all([
        api.get<any>('/transport/safety/dashboard'),
        api.get<any>('/transport/safety/incidents'),
      ]);
      setSafetyDashboard(dashRes?.data || dashRes || null);
      setSafetyIncidents(Array.isArray(incRes?.data) ? incRes.data : Array.isArray(incRes) ? incRes : []);
    } catch {
      if (activeTab.current === 'safety') setLoadError('We couldn’t load safety incidents. Please try again.');
    } finally {
      if (activeTab.current === 'safety') setLoading(false);
    }
  }, []);

  const handleAcknowledge = async (id: string) => {
    try {
      await api.patch(`/transport/safety/incidents/${id}/acknowledge`);
      fetchSafetyData();
      alertCompat('Success', 'Incident acknowledged');
    } catch (e: any) {
      alertCompat('Error', e?.message || 'Failed to acknowledge incident');
    }
  };

  const handleResolve = async (id: string) => {
    try {
      await api.patch(`/transport/safety/incidents/${id}/resolve`, { resolutionNotes: 'Resolved by Admin' });
      fetchSafetyData();
      alertCompat('Success', 'Incident marked as resolved');
    } catch (e: any) {
      alertCompat('Error', e?.message || 'Failed to resolve incident');
    }
  };

  const handleReconcile = async () => {
    try {
      setReconciling(true);
      const res = await api.post<any>('/transport/safety/reconcile');
      alertCompat('Safeguarding Reconciled', `Processed ${res?.count ?? 0} safeguarding checks.`);
      fetchSafetyData();
    } catch (e: any) {
      alertCompat('Reconciliation Error', e?.message || 'Failed to run safeguarding reconciliation');
    } finally {
      setReconciling(false);
    }
  };

  useEffect(() => {
    if (tab === 'buses') fetchTransportData();
    else if (tab === 'routes') fetchRoutes();
    else if (tab === 'live') fetchLive();
    else if (tab === 'safety') fetchSafetyData();
    else fetchSettings();
  }, [tab, fetchTransportData, fetchRoutes, fetchLive, fetchSafetyData, fetchSettings]);

  useEffect(() => {
    refreshSummaryCounts();
  }, [refreshSummaryCounts]);

  useEffect(() => {
    if (tab !== 'live') return undefined;
    const id = setInterval(() => fetchLive({ silent: true }), 30000);
    return () => clearInterval(id);
  }, [tab, fetchLive]);

  const createRoute = async () => {
    const name = newName.trim();
    if (!name) {
      alertCompat('Validation', 'Route name is required');
      return;
    }
    try {
      setCreating(true);
      await api.post('/transport/routes', {
        name,
        direction: newDirection,
      });
      setAddOpen(false);
      setNewName('');
      await fetchRoutes();
      await refreshSummaryCounts();
      alertCompat('Done', 'Route created');
    } catch (e: any) {
      alertCompat('Error', e?.message || 'Could not create route');
    } finally {
      setCreating(false);
    }
  };

  const createBus = async () => {
    const capacity = Number(newBusCap);
    if (!newBusNo.trim() || !newBusReg.trim() || !newBusCap.trim()) {
      alertCompat('Validation', 'Please fill all bus details');
      return;
    }
    if (!Number.isInteger(capacity) || capacity <= 0) {
      alertCompat('Validation', 'Capacity must be a whole number greater than zero');
      return;
    }
    try {
      setCreating(true);
      await api.post('/transport/buses', {
        bus_no: newBusNo.trim(),
        registration_no: newBusReg.trim(),
        capacity,
      });
      setAddBusOpen(false);
      setNewBusNo('');
      setNewBusReg('');
      setNewBusCap('40');
      await fetchTransportData();
      alertCompat('Done', 'Bus created');
    } catch (e: any) {
      alertCompat('Error', e?.message || 'Could not create bus');
    } finally {
      setCreating(false);
    }
  };

  const openEditBusModal = (bus: BusItem) => {
    setEditBusId(bus.id);
    setEditBusNo(bus.bus_no || '');
    setEditBusReg(bus.registration_no || '');
    setEditBusCap(String(bus.capacity ?? 40));
    setEditBusActive(bus.is_active !== false);
    setEditBusOpen(true);
  };

  const saveEditBus = async () => {
    const capacity = Number(editBusCap);
    if (!editBusId || !editBusNo.trim() || !editBusReg.trim() || !editBusCap) {
      alertCompat('Validation', 'Please fill all bus details');
      return;
    }
    if (!Number.isInteger(capacity) || capacity <= 0) {
      alertCompat('Validation', 'Capacity must be a whole number greater than zero');
      return;
    }
    try {
      setCreating(true);
      await TransportService.updateBus(editBusId, {
        bus_no: editBusNo.trim(),
        registration_no: editBusReg.trim(),
        capacity,
        is_active: editBusActive,
      });
      setEditBusOpen(false);
      await fetchTransportData();
      alertCompat('Done', 'Bus updated');
    } catch (e: any) {
      alertCompat('Error', e?.message || 'Could not update bus');
    } finally {
      setCreating(false);
    }
  };

  const openEditRouteModal = (route: RouteRow) => {
    setEditRouteId(route.id);
    setEditRouteName(route.name || '');
    const dir = (route.direction || 'morning') as typeof editRouteDirection;
    setEditRouteDirection(['morning', 'afternoon', 'evening', 'both'].includes(dir) ? dir : 'morning');
    setEditRouteOpen(true);
  };

  const saveEditRoute = async () => {
    if (!editRouteId || !editRouteName.trim()) {
      alertCompat('Validation', 'Route name is required');
      return;
    }
    try {
      setCreating(true);
      await api.put(`/transport/routes/${editRouteId}`, {
        name: editRouteName.trim(),
        direction: editRouteDirection,
      });
      setEditRouteOpen(false);
      await fetchRoutes();
      alertCompat('Done', 'Route updated');
    } catch (e: any) {
      alertCompat('Error', e?.message || 'Could not update route');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteRoute = (route: RouteRow) => {
    alertCompat(
      'Delete Route',
      `Delete "${route.name}"? All stops and student assignments on this route will be removed. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setCreating(true);
              await api.delete(`/transport/routes/${route.id}`);
              await fetchRoutes();
              alertCompat('Done', 'Route deleted');
            } catch (e: any) {
              alertCompat('Error', e?.message || 'Could not delete route');
            } finally {
              setCreating(false);
            }
          },
        },
      ],
    );
  };

  const openAssignModal = async (bus: BusItem, focus: 'driver' | 'route' = 'driver') => {
    setAssignBusId(bus.id);
    setAssignBusLabel(bus.bus_no || bus.registration_no || 'Bus');
    setAssignDriverId(bus.driver_id || null);
    setAssignRouteId(bus.route_id || null);
    setInitialDriverId(bus.driver_id || null);
    setInitialRouteId(bus.route_id || null);
    setAssignPickerQuery('');
    setAssignFocus(focus);
    try {
      const [drvs, routes] = await Promise.all([
        api.get<any[]>('/transport/drivers'),
        routeRows.length ? Promise.resolve(routeRows) : fetchRoutes({ silent: true }),
      ]);
      setDrivers(Array.isArray(drvs) ? drvs : []);
      setAssignRoutes(Array.isArray(routes) ? routes : routeRows);
      setAssignBusOpen(true);
    } catch {
      alertCompat('Error', 'Could not fetch assignment dependencies');
    }
  };

  const handleDeleteBus = (bus: BusItem) => {
    const label = bus.bus_no || bus.registration_no || 'this bus';
    alertCompat(
      'Delete Bus',
      `Delete "${label}"? It will be removed from any assigned routes.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setCreating(true);
              await TransportService.deleteBus(bus.id);
              await fetchTransportData();
              await refreshSummaryCounts();
              alertCompat('Done', 'Bus deleted');
            } catch (e: any) {
              alertCompat('Error', e?.message || 'Could not delete bus');
            } finally {
              setCreating(false);
            }
          },
        },
      ]
    );
  };

  const confirmBusAssignment = async () => {
    if (!assignBusId) return;

    const driverChanged = assignDriverId !== initialDriverId;
    const routeChanged = assignRouteId !== initialRouteId;

    if (!driverChanged && !routeChanged) {
      setAssignBusOpen(false);
      return;
    }

    try {
      setCreating(true);
      const payload: { driver_id?: string | null; route_id?: string | null } = {};
      if (driverChanged) payload.driver_id = assignDriverId;
      if (routeChanged) payload.route_id = assignRouteId;

      await TransportService.assignBus(assignBusId, payload);
      setAssignBusOpen(false);
      await Promise.all([fetchTransportData(), refreshSummaryCounts()]);
      alertCompat('Success', 'Assignment saved');
    } catch (e: any) {
      alertCompat('Error', e?.message || 'Assignment failed');
    } finally {
      setCreating(false);
    }
  };

  const filteredBuses = React.useMemo(() => {
    const q = busQuery.trim().toLowerCase();
    return transportData.filter((b) => {
      const hasDriver = Boolean(b.driver_id || b.driver_name);
      const hasRoute = Boolean(b.route_id || b.route_name);
      if (busFilter === 'needs' && hasDriver && hasRoute) return false;
      if (busFilter === 'no_driver' && hasDriver) return false;
      if (busFilter === 'no_route' && hasRoute) return false;
      if (busFilter === 'inactive' && b.is_active !== false) return false;
      if (!q) return true;
      const hay = [b.bus_no, b.registration_no, b.driver_name, b.route_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    }).sort((a, b) => (a.bus_no || a.registration_no || '').localeCompare(b.bus_no || b.registration_no || '', undefined, { numeric: true, sensitivity: 'base' }) * (sortDescending ? -1 : 1));
  }, [transportData, busQuery, busFilter, sortDescending]);

  const filteredRoutes = React.useMemo(() => {
    const q = routeQuery.trim().toLowerCase();
    return routeRows.filter((r) => {
      if (routeDirection !== 'all' && (r.direction || 'morning') !== routeDirection) return false;
      if (!q) return true;
      const hay = [r.name, r.bus_no, r.route_driver_name, r.direction]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) * (sortDescending ? -1 : 1));
  }, [routeRows, routeQuery, routeDirection, sortDescending]);

  const busFilterCounts: Record<BusFilter, number> = React.useMemo(() => ({
    all: transportData.length,
    needs: transportData.filter((b) => !(b.driver_id || b.driver_name) || !(b.route_id || b.route_name)).length,
    no_driver: transportData.filter((b) => !(b.driver_id || b.driver_name)).length,
    no_route: transportData.filter((b) => !(b.route_id || b.route_name)).length,
    inactive: transportData.filter((b) => b.is_active === false).length,
  }), [transportData]);

  const clearFilters = () => {
    setBusQuery('');
    setBusFilter('all');
    setRouteQuery('');
    setRouteDirection('all');
  };

  const filteredAssignDrivers = React.useMemo(() => {
    const q = assignPickerQuery.trim().toLowerCase();
    if (!q || assignFocus !== 'driver') return drivers;
    return drivers.filter((d) => String(d.display_name || '').toLowerCase().includes(q));
  }, [drivers, assignPickerQuery, assignFocus]);

  const filteredAssignRoutes = React.useMemo(() => {
    const q = assignPickerQuery.trim().toLowerCase();
    if (!q || assignFocus !== 'route') return assignRoutes;
    return assignRoutes.filter((r) => String(r.name || '').toLowerCase().includes(q));
  }, [assignRoutes, assignPickerQuery, assignFocus]);

  const selectedDriverName = React.useMemo(() => {
    if (!assignDriverId) return null;
    return drivers.find((d) => d.id === assignDriverId)?.display_name || 'Selected driver';
  }, [assignDriverId, drivers]);

  const selectedRoute = React.useMemo(() => {
    if (!assignRouteId) return null;
    return assignRoutes.find((r) => r.id === assignRouteId) || null;
  }, [assignRouteId, assignRoutes]);

  const routeConflict = React.useMemo(() => {
    if (!selectedRoute?.bus_id || selectedRoute.bus_id === assignBusId) return null;
    return selectedRoute.bus_no || 'another bus';
  }, [selectedRoute, assignBusId]);

  const assignDirty =
    assignDriverId !== initialDriverId || assignRouteId !== initialRouteId;

  const needsSetupCount = busFilterCounts.needs;
  const readyCount = transportData.filter((b) => b.is_active !== false && (b.driver_id || b.driver_name) && (b.route_id || b.route_name)).length;
  const activeSetupCount = transportData.length - readyCount - busFilterCounts.inactive;
  const totalStops = routeRows.reduce((total, route) => total + Number(route.stop_count || 0), 0);
  const routesWithBus = routeRows.filter((route) => route.bus_id || route.bus_no).length;

  const renderFleetSidebar = () => (
    <View style={styles.fleetSidebar}>
      <View style={styles.insightCard}>
        <View style={styles.insightHeading}><Ionicons name="shield-checkmark-outline" size={18} color={palette.ready.ink} /><Text style={styles.insightTitle}>Fleet readiness</Text></View>
        <View style={styles.readinessValueRow}>
          <Text style={styles.readinessValue}>{busesLoaded ? readyCount : '—'}<Text style={styles.readinessDenominator}> / {busesLoaded ? transportData.length : '—'}</Text></Text>
          <View style={[styles.percentBadge, { backgroundColor: palette.ready.fill }]}><Text style={[styles.percentText, { color: palette.ready.ink }]}>{busesLoaded && transportData.length ? `${Math.round(readyCount / transportData.length * 100)}%` : '—'}</Text></View>
        </View>
        <Text style={styles.insightCaption}>Active buses with a driver and route</Text>
        <View style={styles.readinessTrack} accessibilityRole="progressbar" accessibilityLabel="Fleet assignments" accessibilityValue={{ min: 0, max: transportData.length || 1, now: readyCount, text: busesLoaded ? `${readyCount} of ${transportData.length} buses have a driver and route` : 'Loading assignments' }}>
          {busesLoaded && transportData.length > 0 && [
            { count: readyCount, color: '#259779' },
            { count: activeSetupCount, color: '#E5A53E' },
            { count: busFilterCounts.inactive, color: '#95A3B7' },
          ].filter((part) => part.count > 0).map((part) => <View key={part.color} style={{ width: `${part.count / transportData.length * 100}%`, height: '100%', backgroundColor: part.color }} />)}
        </View>
        <View style={styles.readinessLegend}>
          {[{ label: 'Assigned', count: readyCount, color: '#259779' }, { label: 'Setup', count: activeSetupCount, color: '#E5A53E' }, { label: 'Inactive', count: busFilterCounts.inactive, color: '#95A3B7' }].map((part) => <View key={part.label} style={styles.legendItem}><View style={[styles.statusDot, { backgroundColor: part.color }]} /><Text style={styles.legendLabel}>{part.label}</Text><Text style={styles.legendCount}>{busesLoaded ? part.count : '—'}</Text></View>)}
        </View>
        <View style={styles.sidebarDivider} />
        {([{ label: 'Missing driver', count: busFilterCounts.no_driver, filter: 'no_driver', icon: 'person-outline' }, { label: 'Missing route', count: busFilterCounts.no_route, filter: 'no_route', icon: 'map-outline' }] as const).map((issue) => (
          <TouchableOpacity key={issue.filter} style={styles.issueRow} accessibilityRole="button" accessibilityLabel={`Show buses ${issue.filter === 'no_driver' ? 'without drivers' : 'without routes'}`} onPress={() => { setTab('buses'); setBusQuery(''); setBusFilter(issue.filter); }}>
            <View style={[styles.issueIcon, { backgroundColor: issue.count ? palette.attention.fill : palette.inactive.fill }]}><Ionicons name={issue.icon} size={15} color={issue.count ? palette.attention.ink : palette.inactive.ink} /></View>
            <Text style={styles.issueLabel}>{issue.label}</Text>
            <Text style={[styles.issueCount, { color: issue.count ? palette.attention.ink : palette.inactive.ink }]}>{busesLoaded ? issue.count : '—'}</Text>
            <Ionicons name="chevron-forward" size={14} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.insightCard}>
        <View style={styles.insightHeading}><Ionicons name="map-outline" size={18} color={palette.primary.ink} /><Text style={styles.insightTitle}>Route coverage</Text></View>
        <View style={styles.coverageStats}>
          <View style={styles.coverageMetric}><Text style={styles.coverageValue}>{routesLoaded ? routesWithBus : '—'}<Text style={styles.coverageDenominator}> / {routesLoaded ? routeRows.length : '—'}</Text></Text><Text style={styles.insightCaption}>Bus assigned</Text></View>
          <View style={styles.coverageMetric}><Text style={styles.coverageValue}>{routesLoaded ? totalStops : '—'}</Text><Text style={styles.insightCaption}>Stops</Text></View>
        </View>
        <View style={styles.sidebarDivider} />
        {Object.entries(DIR_LABEL).map(([direction, label]) => {
          const count = routeRows.filter((route) => (route.direction || 'morning') === direction).length;
          const icon = direction === 'morning' ? 'sunny-outline' : direction === 'evening' ? 'moon-outline' : direction === 'afternoon' ? 'partly-sunny-outline' : 'swap-horizontal-outline';
          return <TouchableOpacity key={direction} style={styles.directionRow} accessibilityRole="button" accessibilityLabel={`View ${label.toLowerCase()} routes`} onPress={() => { setTab('routes'); setRouteQuery(''); setRouteDirection(direction); }}><Ionicons name={icon} size={16} color={palette.primary.ink} /><Text style={styles.directionLabel}>{label}</Text><View style={styles.directionTrack}><View style={[styles.directionFill, { width: `${routeRows.length ? count / routeRows.length * 100 : 0}%` }]} /></View><Text style={styles.directionCount}>{routesLoaded ? count : '—'}</Text></TouchableOpacity>;
        })}
      </View>
    </View>
  );

  const renderBusItem = ({ item }: { item: BusItem; index: number }) => {
    const hasDriver = Boolean(item.driver_id || item.driver_name);
    const hasRoute = Boolean(item.route_id || item.route_name);
    const inactive = item.is_active === false;
    const tone = inactive ? palette.inactive : !hasDriver || !hasRoute ? palette.attention : palette.ready;
    const status = inactive ? 'Inactive' : !hasDriver || !hasRoute ? 'Needs setup' : 'Assigned';
    const statusIcon = inactive ? 'pause-circle' : !hasDriver || !hasRoute ? 'alert-circle' : 'checkmark-circle';

    return (
      <View style={[styles.card, { borderLeftColor: tone.ink }]}>
        <View style={styles.cardHeader}>
          <View style={[styles.routeContainer, styles.cardIdentity]}>
            <View style={[styles.vehicleIcon, { backgroundColor: tone.fill }]}>
              <Ionicons name="bus" size={23} color={tone.ink} />
            </View>
            <View style={styles.identityText}>
              <Text style={styles.routeTitle} numberOfLines={1}>{item.bus_no || 'Untitled bus'}</Text>
              <Text style={styles.vehicleText} numberOfLines={1}>{item.registration_no || 'No registration'}</Text>
            </View>
          </View>
          <View style={styles.cardUtilities}>
            <View style={[styles.statusBadge, { backgroundColor: tone.fill }]} accessibilityLabel={`${item.bus_no}: ${status}`}>
              <Ionicons name={statusIcon} size={13} color={tone.ink} />
              <Text style={[styles.statusText, { color: tone.ink }]}>{status}</Text>
            </View>
            <TouchableOpacity style={styles.iconAction} onPress={() => openEditBusModal(item)} accessibilityRole="button" accessibilityLabel={`Edit bus ${item.bus_no}`} disabled={creating}>
              <Ionicons name="create-outline" size={19} color={palette.primary.ink} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconAction} onPress={() => handleDeleteBus(item)} accessibilityRole="button" accessibilityLabel={`Delete bus ${item.bus_no}`} disabled={creating}>
              <Ionicons name="trash-outline" size={17} color={theme.dark ? '#EE9FA7' : '#AB4652'} />
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.busAssignments}>
          {([
            { key: 'route', icon: 'map-outline', label: 'ROUTE', value: item.route_name || (hasRoute ? 'Route assigned' : 'Assign route'), assigned: hasRoute },
            { key: 'driver', icon: 'person-outline', label: 'DRIVER', value: item.driver_name || (hasDriver ? 'Driver assigned' : 'Assign driver'), assigned: hasDriver },
          ] as const).map((field) => (
            <TouchableOpacity key={field.key} style={[styles.assignmentField, !field.assigned && { backgroundColor: palette.attention.fill, borderColor: palette.attention.edge }]} onPress={() => openAssignModal(item, field.key)} accessibilityRole="button" accessibilityLabel={`Change ${field.key} for bus ${item.bus_no}`}>
              <Ionicons name={field.icon} size={18} color={field.assigned ? palette.ready.ink : palette.attention.ink} />
              <View style={styles.assignmentText}>
                <Text style={styles.fieldLabel}>{field.label}</Text>
                <Text style={[styles.fieldValue, !field.assigned && { color: palette.attention.ink }]} numberOfLines={1}>{field.value}</Text>
              </View>
              <Ionicons name={field.assigned ? 'chevron-down' : 'add-circle-outline'} size={16} color={field.assigned ? theme.colors.textSecondary : palette.attention.ink} />
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.cardFootnote}>
          <View style={styles.inlineDetail}><Ionicons name="people-outline" size={14} color={theme.colors.textSecondary} /><Text style={styles.capacityText}>{item.capacity ?? '—'} seats</Text></View>
          {!inactive && (!hasDriver || !hasRoute) ? <Text style={[styles.capacityText, { color: palette.attention.ink }]}>{!hasDriver && !hasRoute ? 'Driver + route needed' : !hasDriver ? 'Driver needed' : 'Route needed'}</Text> : <View style={styles.inlineDetail}><View style={[styles.statusDot, { backgroundColor: tone.ink }]} /><Text style={styles.capacityText}>{inactive ? 'Not in service' : 'Driver + route assigned'}</Text></View>}
        </View>
      </View>
    );
  };

  const renderRouteItem = ({ item }: { item: RouteRow; index: number }) => {
    const dir = item.direction || 'morning';
    const assigned = Boolean(item.bus_id || item.bus_no);
    const tone = assigned ? palette.ready : palette.attention;
    const directionIcon = dir === 'morning' ? 'sunny-outline' : dir === 'evening' ? 'moon-outline' : dir === 'afternoon' ? 'partly-sunny-outline' : 'swap-horizontal-outline';
    const openRoute = () => router.push({ pathname: '/admin/routeDetail', params: { routeId: item.id, routeName: encodeURIComponent(item.name) } });
    return (
      <View style={[styles.card, { borderLeftColor: tone.ink }]}>
        <View style={styles.cardHeader}>
          <TouchableOpacity style={[styles.routeContainer, styles.cardIdentity]} accessibilityRole="button" accessibilityLabel={`Open route ${item.name}`} onPress={openRoute}>
            <View style={[styles.vehicleIcon, { backgroundColor: palette.primary.fill }]}><Ionicons name="map-outline" size={23} color={palette.primary.ink} /></View>
            <View style={styles.identityText}><Text style={styles.routeTitle} numberOfLines={2}>{item.name}</Text><View style={styles.inlineDetail}><Ionicons name={directionIcon} size={13} color={theme.colors.textSecondary} /><Text style={styles.vehicleText}>{DIR_LABEL[dir] || dir}</Text></View></View>
          </TouchableOpacity>
          <View style={styles.cardUtilities}>
            <TouchableOpacity style={styles.iconAction} onPress={() => openEditRouteModal(item)} accessibilityRole="button" accessibilityLabel={`Edit route ${item.name}`} disabled={creating}><Ionicons name="create-outline" size={19} color={palette.primary.ink} /></TouchableOpacity>
            <TouchableOpacity style={styles.iconAction} onPress={() => handleDeleteRoute(item)} accessibilityRole="button" accessibilityLabel={`Delete route ${item.name}`} disabled={creating}><Ionicons name="trash-outline" size={17} color={theme.dark ? '#EE9FA7' : '#AB4652'} /></TouchableOpacity>
          </View>
        </View>
        <View style={styles.routeMetrics}>
          <View style={styles.routeMetric}><Ionicons name="location-outline" size={17} color={palette.primary.ink} /><Text style={styles.routeMetricValue}>{Number(item.stop_count ?? 0)}</Text><Text style={styles.vehicleText}>stops</Text></View>
          <View style={styles.routeMetric}><Ionicons name="people-outline" size={17} color={palette.primary.ink} /><Text style={styles.routeMetricValue}>{Number(item.student_count ?? 0)}</Text><Text style={styles.vehicleText}>students</Text></View>
          <View style={[styles.statusBadge, { backgroundColor: tone.fill }]}><Ionicons name={assigned ? 'checkmark-circle' : 'alert-circle'} size={13} color={tone.ink} /><Text style={[styles.statusText, { color: tone.ink }]}>{assigned ? 'Bus assigned' : 'Bus needed'}</Text></View>
        </View>
        <View style={styles.routeAssignmentLine}>
          <View style={styles.inlineDetail}><Ionicons name="bus-outline" size={15} color={assigned ? palette.ready.ink : palette.attention.ink} /><Text style={styles.fieldValue} numberOfLines={1}>{item.bus_no || (item.bus_id ? 'Bus assigned' : 'No bus')}</Text></View>
          <View style={[styles.inlineDetail, styles.driverSummary]}><Ionicons name="person-outline" size={15} color={item.route_driver_name ? palette.ready.ink : palette.attention.ink} /><Text style={styles.vehicleText} numberOfLines={1}>{item.route_driver_name || 'No driver'}</Text></View>
        </View>
        <View style={styles.routeActionRow}>
          <TouchableOpacity style={styles.routeSmallAction} accessibilityRole="button" accessibilityLabel={`Calibrate route ${item.name}`} onPress={() => router.push({ pathname: '/admin/route-calibration' as any, params: { routeId: item.id, routeName: encodeURIComponent(item.name) } })}><Ionicons name="analytics-outline" size={15} color={theme.colors.textSecondary} /><Text style={styles.capacityText}>Calibration</Text></TouchableOpacity>
          <TouchableOpacity style={styles.routeSmallAction} accessibilityRole="button" accessibilityLabel={`Manage stops for ${item.name}`} onPress={openRoute}><Text style={styles.linkText}>Manage stops</Text><Ionicons name="arrow-forward" size={15} color={palette.primary.ink} /></TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderLiveRow = ({ item, index }: { item: LiveRouteRow; index: number }) => {
    const badge =
      item.status === 'completed' ? 'Completed' :
        item.status === 'in_progress' || item.status === 'active' ? 'Live' :
          item.status === 'scheduled' ? 'Scheduled' : item.trip_id ? item.status : 'No trip';
    return (
      <Animated.View entering={index < 10 ? FadeInDown.delay(index * 40).duration(280) : undefined}>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.routeContainer}>
              <LinearGradient
                colors={['#0284C7', '#0EA5E9']}
                style={styles.iconBox}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="navigate" size={22} color="#fff" />
              </LinearGradient>
              <View>
                <Text style={styles.routeTitle}>{item.route_name}</Text>
                <Text style={styles.vehicleText}>
                  {item.driver_name || '—'} · last: {item.last_stop_name || '—'}
                </Text>
              </View>
            </View>
            <View style={[styles.statusBadge, styles.statusArrived]}>
              <Text style={[styles.statusText, { color: '#0369A1' }]}>{badge}</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.trackButton}
            activeOpacity={0.8}
            onPress={() => router.push({
              pathname: '/admin/live-bus-tracking' as any,
              params: { routeId: item.route_id },
            })}
          >
            <Text style={styles.trackButtonText}>Track Live Bus</Text>
            <MaterialIcons name="arrow-forward-ios" size={14} color="#0EA5E9" />
          </TouchableOpacity>
        </View>
      </Animated.View>
    );
  };

  const onRefresh = () => {
    if (tab === 'buses') {
      fetchTransportData();
      refreshSummaryCounts();
    } else if (tab === 'routes') fetchRoutes();
    else if (tab === 'live') fetchLive();
    else if (tab === 'safety') fetchSafetyData();
    else fetchSettings();
  };

  const EmptyState = ({
    message,
    icon,
    description,
    actionLabel,
    onAction,
  }: {
    message: string;
    icon: keyof typeof Ionicons.glyphMap;
    description?: string;
    actionLabel?: string;
    onAction?: () => void;
  }) => (
    <Animated.View entering={FadeInUp.duration(500)} style={styles.emptyContainer}>
      <View style={styles.emptyIconWrapper}>
        <Ionicons name={icon} size={32} color={palette.primary.ink} />
      </View>
      <Text style={styles.emptyTitle}>{message}</Text>
      <Text style={styles.emptySub}>
        {description || (actionLabel ? 'Add a record to continue.' : 'Use Refresh to check for updates.')}
      </Text>
      {actionLabel && onAction ? (
        <TouchableOpacity style={styles.emptyCta} onPress={onAction} activeOpacity={0.85}>
          <Text style={styles.emptyCtaTxt}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </Animated.View>
  );

  const renderSafetyItem = ({ item }: { item: any }) => {
    const isSos = item.incident_type === 'sos_alert' || item.incident_type === 'sos';
    const isOverspeed = item.incident_type === 'overspeed';
    const isSafeguarding = item.incident_type === 'safeguarding_mismatch' || item.incident_type === 'safeguarding_anomaly';

    const typeColor = isSos ? '#EF4444' : isOverspeed ? '#F59E0B' : '#8B5CF6';
    const typeIcon = isSos ? 'warning' : isOverspeed ? 'speedometer' : 'shield-half';
    const typeTitle = isSos ? 'Driver SOS Alert' : isOverspeed ? 'Sustained Overspeed' : 'Safeguarding Anomaly';

    const isResolved = item.status === 'resolved' || item.status === 'recovered' || item.status === 'false_positive';
    const isAck = item.status === 'acknowledged';
    const details = item.metadata || item.details || {};
    const recordedSpeed = item.speed ?? details.peak_speed ?? details.speed_kmh ?? '--';
    const limitSpeed = item.speed_limit ?? details.speed_limit ?? 50;

    return (
      <Animated.View entering={FadeInDown.duration(300)} style={styles.safetyCard}>
        <View style={styles.safetyCardHeader}>
          <View style={[styles.safetyTypeBadge, { backgroundColor: `${typeColor}15` }]}>
            <Ionicons name={typeIcon as any} size={16} color={typeColor} />
            <Text style={[styles.safetyTypeTxt, { color: typeColor }]}>{typeTitle}</Text>
          </View>
          <View style={[styles.safetyStatusBadge, isResolved ? styles.safetyStatusBadgeResolved : isAck ? styles.safetyStatusBadgeAck : styles.safetyStatusBadgeOpen]}>
            <Text style={[styles.safetyStatusTxt, isResolved ? styles.safetyStatusTxtResolved : isAck ? styles.safetyStatusTxtAck : styles.safetyStatusTxtOpen]}>
              {item.status ? item.status.toUpperCase() : 'ACTIVE'}
            </Text>
          </View>
        </View>

        <View style={styles.safetyCardBody}>
          {isOverspeed && (
            <Text style={styles.safetyDetailMain}>
              Recorded <Text style={{ fontWeight: '700', color: '#EF4444' }}>{recordedSpeed} km/h</Text> (Limit: {limitSpeed} km/h) for {Math.round(details.duration_seconds || 0)}s
            </Text>
          )}
          {isSafeguarding && (
            <Text style={styles.safetyDetailMain}>
              Student <Text style={{ fontWeight: '700' }}>{details.student_name || 'Student'}</Text> was boarded on bus but marked <Text style={{ fontWeight: '700', color: '#EF4444' }}>Absent</Text> in class {details.class_name || ''}
            </Text>
          )}
          {isSos && (
            <Text style={styles.safetyDetailMain}>
              Emergency SOS triggered by driver: {details.driver_name || 'Driver'}. Location: {item.location_lat ? `${Number(item.location_lat).toFixed(4)}, ${Number(item.location_lng).toFixed(4)}` : details.latitude ? `${details.latitude}, ${details.longitude}` : 'Live trip'}
            </Text>
          )}

          <View style={styles.safetyMetaRow}>
            <Text style={styles.safetyMetaTxt}>
              {item.created_at ? new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
              {item.bus_no ? ` • Bus ${item.bus_no}` : item.bus_id ? ` • Bus ID #${item.bus_id}` : ''}
              {item.route_name ? ` • Route ${item.route_name}` : item.route_id ? ` • Route #${item.route_id}` : ''}
            </Text>
          </View>
        </View>

        {!isResolved && (
          <View style={styles.safetyActionsRow}>
            {!isAck && (
              <TouchableOpacity
                style={styles.safetyAckBtn}
                onPress={() => handleAcknowledge(item.id)}
                activeOpacity={0.8}
              >
                <Ionicons name="checkmark-circle-outline" size={16} color="#4F46E5" />
                <Text style={styles.safetyAckBtnTxt}>Acknowledge</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.safetyResolveBtn}
              onPress={() => handleResolve(item.id)}
              activeOpacity={0.8}
            >
              <Ionicons name="shield-checkmark" size={16} color="#10B981" />
              <Text style={styles.safetyResolveBtnTxt}>Resolve</Text>
            </TouchableOpacity>
          </View>
        )}
      </Animated.View>
    );
  };

  const listData =
    tab === 'buses' ? filteredBuses : tab === 'routes' ? filteredRoutes : tab === 'live' ? liveRows : tab === 'safety' ? safetyIncidents : [];

  return (
    <View style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <TourTarget id="screen.admin-transport.overview"><AdminHeader
        title="Transport Management"
        showBackButton={true}
        rightAction={{
          icon: 'cloud-upload-outline',
          onPress: () => router.push('/admin/transport-import'),
        }}
      /></TourTarget>

      {/* One bounded scroll surface renders every record. Virtualized batches inside
          the web navigation shell could leave the directory stuck at eight rows. */}
      <TourTarget id="screen.admin-transport.workspace" native><TourScrollView
        testID="transport-directory"
        style={styles.scrollArea}
        contentContainerStyle={[styles.listContent, isDesktop && styles.listContentDesktop]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor="#6366F1" />}
      >
        <View style={styles.statsContainer}>
          {[
            { label: 'Buses', accessible: 'total buses', value: busesLoaded ? transportData.length : '—', hint: busesLoaded ? `${readyCount} assigned · ${busFilterCounts.inactive} inactive` : 'Fleet overview', icon: 'bus-outline', fill: theme.dark ? '#253D69' : '#243B6B', ink: '#FFFFFF', detail: '#C9D8F2', onPress: () => { setTab('buses'); clearFilters(); } },
            { label: 'Routes', accessible: 'total routes', value: routesLoaded ? routeCount : '—', hint: 'Stops & student assignments', visibleHint: routesLoaded ? `${totalStops} stops · ${routesWithBus} with a bus` : 'Route coverage', icon: 'map-outline', fill: palette.primary.fill, ink: palette.primary.ink, detail: palette.primary.ink, onPress: () => { setTab('routes'); clearFilters(); } },
            { label: 'Live trips', accessible: 'live trips', value: liveLoaded ? liveCount : '—', hint: liveLoaded ? liveCount ? 'On the road now' : 'No trips running' : 'Today', icon: 'navigate-outline', fill: palette.live.fill, ink: palette.live.ink, detail: palette.live.ink, onPress: () => setTab('live') },
            { label: 'Needs setup', accessible: 'needs setup', value: busesLoaded ? needsSetupCount : '—', hint: 'Driver or route missing', icon: 'alert-circle-outline', fill: needsSetupCount ? palette.attention.fill : palette.inactive.fill, ink: needsSetupCount ? palette.attention.ink : palette.inactive.ink, detail: needsSetupCount ? palette.attention.ink : palette.inactive.ink, onPress: () => { setTab('buses'); setBusQuery(''); setBusFilter('needs'); } },
          ].map((stat) => (
            <TouchableOpacity key={stat.label} style={[styles.statCard, { backgroundColor: stat.fill }, !isDesktop && styles.statCardMobile]} onPress={stat.onPress} accessibilityRole="button" accessibilityLabel={`${stat.value} ${stat.accessible}. ${stat.hint}`} activeOpacity={0.85}>
              <View style={styles.statMainRow}>
                <View style={[styles.statIconBadge, { backgroundColor: stat.label === 'Buses' ? 'rgba(255,255,255,0.12)' : theme.dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.6)' }]}><Ionicons name={stat.icon as keyof typeof Ionicons.glyphMap} size={22} color={stat.ink} /></View>
                <View style={styles.statTextGroup}><Text style={[styles.statValue, { color: stat.ink }]}>{stat.value}</Text><Text style={[styles.statLabel, { color: stat.ink }]}>{stat.label}</Text></View>
              </View>
              {isDesktop && <Text style={[styles.statHint, { color: stat.detail }]} numberOfLines={1}>{stat.visibleHint || stat.hint}</Text>}
            </TouchableOpacity>
          ))}
        </View>

        <TourScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabScroll} contentContainerStyle={styles.pillNav} accessibilityRole="tablist">
          {TABS.map((item) => (
            <TouchableOpacity key={item.key} style={[styles.pillBtn, tab === item.key && styles.pillBtnOn]} onPress={() => setTab(item.key)} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: tab === item.key }} activeOpacity={0.8}>
              <Ionicons name={item.icon} size={17} color={tab === item.key ? palette.primary.ink : theme.colors.textSecondary} />
              <Text style={[styles.pillTxt, tab === item.key && styles.pillTxtOn]}>{item.label}</Text>
              {item.key === 'safety' && Boolean(safetyDashboard?.activeSosCount) && <Text style={styles.alertCount}>{safetyDashboard?.activeSosCount}</Text>}
            </TouchableOpacity>
          ))}
        </TourScrollView>

        <View style={styles.workspaceColumns}>
          <View style={styles.directoryMain}>
            <View style={styles.controlsRow}>
              <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{TAB_TITLES[tab]}</Text>{(tab === 'buses' || tab === 'routes') && <View style={styles.sectionCount}><Text style={styles.sectionCountText}>{(tab === 'buses' ? busesLoaded : routesLoaded) ? tab === 'buses' ? transportData.length : routeRows.length : '—'}</Text></View>}</View>
              <View style={styles.introActions}>
                {isDesktop && <TouchableOpacity style={styles.secondaryButton} accessibilityRole="button" accessibilityLabel="Import transport data" onPress={() => router.push('/admin/transport-import')}><Ionicons name="cloud-upload-outline" size={17} color={palette.primary.ink} /><Text style={styles.secondaryButtonText}>Import</Text></TouchableOpacity>}
                <TouchableOpacity style={styles.refreshButton} accessibilityRole="button" accessibilityLabel="Refresh transport data" accessibilityState={{ disabled: loading, busy: loading }} disabled={loading} onPress={onRefresh}><Ionicons name="refresh-outline" size={19} color={palette.primary.ink} /></TouchableOpacity>
                {(tab === 'buses' || tab === 'routes') && <TouchableOpacity style={styles.actionBtn} accessibilityRole="button" accessibilityLabel={tab === 'buses' ? 'Add bus' : 'Add route'} onPress={() => tab === 'buses' ? setAddBusOpen(true) : setAddOpen(true)} activeOpacity={0.85}><Ionicons name="add" size={19} color="#FFFFFF" /><Text style={styles.actionBtnTxt}>{tab === 'buses' ? 'Add bus' : 'Add route'}</Text></TouchableOpacity>}
              </View>
            </View>

            {tab === 'buses' && needsSetupCount > 0 && (
              <TouchableOpacity style={styles.setupBanner} onPress={() => { setBusQuery(''); setBusFilter('needs'); }} accessibilityRole="button" accessibilityLabel="Review buses needing setup" activeOpacity={0.85}>
                <Ionicons name="alert-circle-outline" size={20} color={palette.attention.ink} />
                <Text style={styles.setupBannerTxt}>{needsSetupCount} bus{needsSetupCount === 1 ? '' : 'es'} need assignments</Text>
                <Text style={styles.setupBannerAction}>Review</Text>
                <Ionicons name="arrow-forward" size={16} color={palette.attention.ink} />
              </TouchableOpacity>
            )}

            {(tab === 'buses' || tab === 'routes') && (
              <View style={styles.toolbarBlock}>
                <View style={styles.searchBar}>
                  <Ionicons name="search" size={18} color={theme.colors.textSecondary} />
                  <TextInput style={styles.searchInput} accessibilityLabel={tab === 'buses' ? 'Search buses' : 'Search routes'} placeholder={tab === 'buses' ? 'Search bus, registration, driver or route…' : 'Search route, bus or driver…'} placeholderTextColor={theme.colors.textSecondary} value={tab === 'buses' ? busQuery : routeQuery} onChangeText={tab === 'buses' ? setBusQuery : setRouteQuery} autoCorrect={false} />
                  {(tab === 'buses' ? busQuery : routeQuery) ? (
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => tab === 'buses' ? setBusQuery('') : setRouteQuery('')} hitSlop={8}>
                      <Ionicons name="close-circle" size={20} color={theme.colors.textSecondary} />
                    </TouchableOpacity>
                  ) : null}
                </View>
                <View style={styles.filterRow}>
                  {tab === 'buses' ? BUS_FILTERS.map((f) => (
                    <TouchableOpacity key={f.key} style={[styles.filterChip, busFilter === f.key && styles.filterChipOn]} onPress={() => setBusFilter(f.key)} accessibilityRole="button" accessibilityLabel={`${f.label}: ${busFilterCounts[f.key]} buses`} accessibilityState={{ selected: busFilter === f.key }} activeOpacity={0.85}>
                      <Text style={[styles.filterChipTxt, busFilter === f.key && styles.filterChipTxtOn]}>{f.label}</Text>
                      <Text style={[styles.filterChipCount, busFilter === f.key && styles.filterChipTxtOn]}>{busFilterCounts[f.key]}</Text>
                    </TouchableOpacity>
                  )) : ['all', ...Object.keys(DIR_LABEL)].map((direction) => (
                    <TouchableOpacity key={direction} style={[styles.filterChip, routeDirection === direction && styles.filterChipOn]} onPress={() => setRouteDirection(direction)} accessibilityRole="button" accessibilityLabel={direction === 'all' ? 'All routes' : `${DIR_LABEL[direction]} routes`} accessibilityState={{ selected: routeDirection === direction }} activeOpacity={0.85}>
                      <Text style={[styles.filterChipTxt, routeDirection === direction && styles.filterChipTxtOn]}>{direction === 'all' ? 'All routes' : DIR_LABEL[direction]}</Text>
                      <Text style={[styles.filterChipCount, routeDirection === direction && styles.filterChipTxtOn]}>{direction === 'all' ? routeRows.length : routeRows.filter((r) => (r.direction || 'morning') === direction).length}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {loadError && (
              <View style={styles.errorBanner} accessibilityRole="alert">
                <Ionicons name="alert-circle-outline" size={20} color="#DC2626" />
                <Text style={styles.errorText}>{loadError}</Text>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Retry loading transport data" onPress={onRefresh}><Text style={styles.deleteActionText}>Retry</Text></TouchableOpacity>
              </View>
            )}

            {tab === 'safety' && (
              <Animated.View entering={FadeInDown.duration(400)} style={styles.safetyOverviewBox}>
                <View style={styles.safetyKpiGrid}>
                  <View style={[styles.safetyKpiCard, safetyDashboard?.activeSosCount ? { borderColor: '#EF4444' } : null]}>
                    <Ionicons name="alert-circle" size={20} color={safetyDashboard?.activeSosCount ? '#EF4444' : '#64748B'} />
                    <Text style={[styles.safetyKpiVal, safetyDashboard?.activeSosCount ? { color: '#EF4444' } : null]}>
                      {safetyDashboard?.activeSosCount || 0}
                    </Text>
                    <Text style={styles.safetyKpiLbl}>Active SOS</Text>
                  </View>

                  <View style={styles.safetyKpiCard}>
                    <Ionicons name="speedometer-outline" size={20} color="#F59E0B" />
                    <Text style={styles.safetyKpiVal}>{safetyDashboard?.overspeedTodayCount || 0}</Text>
                    <Text style={styles.safetyKpiLbl}>Overspeed Today</Text>
                  </View>

                  <View style={styles.safetyKpiCard}>
                    <Ionicons name="shield-outline" size={20} color="#6366F1" />
                    <Text style={styles.safetyKpiVal}>{safetyDashboard?.unresolvedIncidentsCount || 0}</Text>
                    <Text style={styles.safetyKpiLbl}>Unresolved</Text>
                  </View>
                </View>

                <View style={styles.safetyActionBanner}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.safetyActionTitle}>Safeguarding Morning Check</Text>
                    <Text style={styles.safetyActionSub}>
                      Reconciles morning bus attendance against absent classroom records.
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.safetyReconcileBtn, reconciling && { opacity: 0.6 }]}
                    onPress={handleReconcile}
                    disabled={reconciling}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="sync" size={16} color="#fff" />
                    <Text style={styles.safetyReconcileBtnTxt}>{reconciling ? 'Checking...' : 'Run Check'}</Text>
                  </TouchableOpacity>
                </View>
              </Animated.View>
            )}

            {tab === 'settings' && !loadError && (
              <Animated.View
                entering={FadeInDown.duration(400).springify()}
                style={styles.settingsCard}
              >
                <View style={styles.settingsHeader}>
                  <Ionicons name="settings-outline" size={20} color="#6366F1" style={{ marginRight: 8 }} />
                  <Text style={styles.settingsTitle}>General Settings</Text>
                </View>
                <View style={styles.settingsRow}>
                  <View style={{ flex: 1, paddingRight: 16 }}>
                    <Text style={styles.settingLabel}>Enable Driver Bus Attendance</Text>
                    <Text style={styles.settingDesc}>
                      Allow drivers to mark student attendance at each assigned bus stop during trips.
                    </Text>
                  </View>
                  <Switch
                    disabled={loading}
                    accessibilityLabel="Enable driver bus attendance"
                    value={busAttendanceEnabled}
                    onValueChange={toggleBusAttendance}
                    trackColor={{ false: '#D1D5DB', true: '#C7D2FE' }}
                    thumbColor={busAttendanceEnabled ? '#6366F1' : '#F3F4F6'}
                  />
                </View>
              </Animated.View>
            )}
            {(tab === 'buses' || tab === 'routes') && (
              <View style={styles.resultsRow}>
                <Text style={styles.resultText} accessibilityLiveRegion="polite">
                  {(tab === 'buses' ? busesLoaded : routesLoaded) ? `${loading ? 'Updating' : 'Showing'} ${listData.length} of ${tab === 'buses' ? transportData.length : routeRows.length} ${tab === 'buses' ? 'buses' : 'routes'}` : loading ? 'Loading directory…' : 'Directory unavailable'}
                </Text>
                <View style={styles.resultActions}>
                  {(tab === 'buses' ? busQuery || busFilter !== 'all' : routeQuery || routeDirection !== 'all') ? (
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear filters" onPress={clearFilters}><Text style={styles.linkText}>Clear filters</Text></TouchableOpacity>
                  ) : null}
                  <TouchableOpacity style={styles.sortButton} accessibilityRole="button" accessibilityLabel={`Sort ${tab === 'buses' ? 'buses' : 'routes'} ${sortDescending ? 'ascending' : 'descending'}`} onPress={() => setSortDescending((value) => !value)}>
                    <Ionicons name={sortDescending ? 'arrow-up' : 'arrow-down'} size={14} color={theme.colors.textSecondary} />
                    <Text style={styles.resultText}>{sortDescending ? 'Z–A' : 'A–Z'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <View style={[styles.directoryGrid, useGrid && listData.length > 1 && (tab === 'buses' || tab === 'routes') && styles.directoryGridWide]}>
              {listData.map((item, index) => (
                <View key={`${tab}-${'id' in item ? item.id : item.route_id}`} style={[styles.directoryCell, useGrid && listData.length > 1 && (tab === 'buses' || tab === 'routes') && styles.directoryCellWide]}>
                  {tab === 'buses' ? renderBusItem({ item: item as BusItem, index }) : tab === 'routes' ? renderRouteItem({ item: item as RouteRow, index }) : tab === 'live' ? renderLiveRow({ item: item as LiveRouteRow, index }) : renderSafetyItem({ item })}
                </View>
              ))}
            </View>
            {!listData.length && tab !== 'settings' && !loadError && (
              loading ? <View style={styles.loadingDirectory} accessibilityLabel="Loading transport records">{Array.from({ length: isDesktop ? 4 : 3 }, (_, index) => <View key={index} style={styles.skeletonCard}><View style={styles.skeletonHeading}><View style={styles.skeletonIcon} /><View style={styles.skeletonTitle} /><View style={styles.skeletonStatus} /></View><View style={styles.skeletonHeading}><View style={styles.skeletonField} /><View style={styles.skeletonField} /></View></View>)}</View> : (
                <EmptyState
                  message={tab === 'buses' ? busQuery || busFilter !== 'all' ? 'No buses match your filters' : 'No buses added' : tab === 'routes' ? routeQuery || routeDirection !== 'all' ? 'No routes match your filters' : 'No routes added' : tab === 'safety' ? 'No safety incidents recorded' : 'No trips to show today'}
                  description={tab === 'buses' ? busQuery || busFilter !== 'all' ? 'Try another search or clear your filters to see the full fleet.' : 'Add your first bus, then assign a driver and route.' : tab === 'routes' ? routeQuery || routeDirection !== 'all' ? 'Try another search or direction to find your route.' : 'Create a route to organise stops and student pickups.' : tab === 'safety' ? 'New alerts and incidents will appear here.' : 'Trips will appear here when they are scheduled or started.'}
                  icon={tab === 'buses' ? 'bus-outline' : tab === 'routes' ? 'map-outline' : tab === 'safety' ? 'shield-checkmark-outline' : 'navigate-outline'}
                  actionLabel={tab === 'buses' ? busQuery || busFilter !== 'all' ? 'Clear filters' : 'Add first bus' : tab === 'routes' ? routeQuery || routeDirection !== 'all' ? 'Clear filters' : 'Add first route' : undefined}
                  onAction={tab === 'buses' ? busQuery || busFilter !== 'all' ? clearFilters : () => setAddBusOpen(true) : tab === 'routes' ? routeQuery || routeDirection !== 'all' ? clearFilters : () => setAddOpen(true) : undefined}
                />
              )
            )}
            {listData.length > 0 && <Text style={styles.directoryEnd}>All {listData.length} {tab === 'buses' ? 'buses' : tab === 'routes' || tab === 'live' ? 'routes' : 'incidents'} shown{(tab === 'buses' && (busQuery || busFilter !== 'all')) || (tab === 'routes' && (routeQuery || routeDirection !== 'all')) ? ' for your filters' : ''}</Text>}
          </View>
          {hasSidebar && (tab === 'buses' || tab === 'routes') && renderFleetSidebar()}
        </View>
      </TourScrollView></TourTarget>

      <Modal visible={addOpen} transparent animationType="fade" onRequestClose={() => !creating && setAddOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => !creating && setAddOpen(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: '100%', maxWidth: 500 }}>
            <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
              <Text style={styles.sheetTitle}>Create New Route</Text>
              <Text style={styles.inputLabel}>Route Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Route A - Morning"
                placeholderTextColor="#9CA3AF"
                value={newName}
                onChangeText={setNewName}
              />
              <Text style={styles.inputLabel}>Trip Direction</Text>
              <View style={styles.segRow}>
                {(['morning', 'afternoon', 'evening', 'both'] as const).map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[styles.segChip, newDirection === d && styles.segChipOn]}
                    onPress={() => setNewDirection(d)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.segChipTxt, newDirection === d && styles.segChipTxtOn]}>
                      {DIR_LABEL[d]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.sheetActions}>
                <TouchableOpacity style={styles.cancelBtn} disabled={creating} onPress={() => setAddOpen(false)}>
                  <Text style={styles.cancelBtnTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.submitBtn} disabled={creating} onPress={createRoute}>
                  {creating ? (
                    <Text style={styles.submitBtnTxt}>Creating...</Text>
                  ) : (
                    <LinearGradient colors={['#4F46E5', '#6366F1']} style={styles.submitBtnBg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                      <Text style={styles.submitBtnTxt}>Create Route</Text>
                    </LinearGradient>
                  )}
                </TouchableOpacity>
              </View>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

      {/* ADD BUS MODAL */}
      <Modal visible={addBusOpen} transparent animationType="fade" onRequestClose={() => !creating && setAddBusOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => !creating && setAddBusOpen(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: '100%', maxWidth: 500 }}>
            <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
              <Text style={styles.sheetTitle}>Create New Bus</Text>

              <Text style={styles.inputLabel}>Bus Number / Name</Text>
              <TextInput style={styles.input} placeholder="e.g. Bus 01" placeholderTextColor="#9CA3AF" value={newBusNo} onChangeText={setNewBusNo} />

              <Text style={styles.inputLabel}>Registration Number</Text>
              <TextInput style={styles.input} placeholder="e.g. IND-1234" placeholderTextColor="#9CA3AF" value={newBusReg} onChangeText={setNewBusReg} />

              <Text style={styles.inputLabel}>Capacity</Text>
              <TextInput style={styles.input} placeholder="e.g. 40" placeholderTextColor="#9CA3AF" keyboardType="numeric" value={newBusCap} onChangeText={setNewBusCap} />

              <View style={styles.sheetActions}>
                <TouchableOpacity style={styles.cancelBtn} disabled={creating} onPress={() => setAddBusOpen(false)}>
                  <Text style={styles.cancelBtnTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.submitBtn} disabled={creating} onPress={createBus}>
                  {creating ? (
                    <Text style={styles.submitBtnTxt}>Creating...</Text>
                  ) : (
                    <LinearGradient colors={['#4F46E5', '#6366F1']} style={styles.submitBtnBg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                      <Text style={styles.submitBtnTxt}>Create Bus</Text>
                    </LinearGradient>
                  )}
                </TouchableOpacity>
              </View>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

      {/* EDIT BUS MODAL */}
      <Modal visible={editBusOpen} transparent animationType="fade" onRequestClose={() => !creating && setEditBusOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => !creating && setEditBusOpen(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: '100%', maxWidth: 500 }}>
            <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
              <Text style={styles.sheetTitle}>Edit Bus</Text>

              <Text style={styles.inputLabel}>Bus Number / Name</Text>
              <TextInput style={styles.input} placeholder="e.g. Bus 01" placeholderTextColor="#9CA3AF" value={editBusNo} onChangeText={setEditBusNo} />

              <Text style={styles.inputLabel}>Registration Number</Text>
              <TextInput style={styles.input} placeholder="e.g. IND-1234" placeholderTextColor="#9CA3AF" value={editBusReg} onChangeText={setEditBusReg} />

              <Text style={styles.inputLabel}>Capacity</Text>
              <TextInput style={styles.input} placeholder="e.g. 40" placeholderTextColor="#9CA3AF" keyboardType="numeric" value={editBusCap} onChangeText={setEditBusCap} />

              <Text style={styles.inputLabel}>Status</Text>
              <View style={styles.segRow}>
                <TouchableOpacity
                  style={[styles.segChip, editBusActive && styles.segChipOn]}
                  onPress={() => setEditBusActive(true)}
                >
                  <Text style={[styles.segChipTxt, editBusActive && styles.segChipTxtOn]}>Active</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.segChip, !editBusActive && styles.segChipOn]}
                  onPress={() => setEditBusActive(false)}
                >
                  <Text style={[styles.segChipTxt, !editBusActive && styles.segChipTxtOn]}>Inactive</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.sheetActions}>
                <TouchableOpacity style={styles.cancelBtn} disabled={creating} onPress={() => setEditBusOpen(false)}>
                  <Text style={styles.cancelBtnTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.submitBtn} disabled={creating} onPress={saveEditBus}>
                  {creating ? (
                    <Text style={styles.submitBtnTxt}>Saving...</Text>
                  ) : (
                    <LinearGradient colors={['#4F46E5', '#6366F1']} style={styles.submitBtnBg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                      <Text style={styles.submitBtnTxt}>Save Changes</Text>
                    </LinearGradient>
                  )}
                </TouchableOpacity>
              </View>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

      {/* EDIT ROUTE MODAL */}
      <Modal visible={editRouteOpen} transparent animationType="fade" onRequestClose={() => !creating && setEditRouteOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => !creating && setEditRouteOpen(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ width: '100%', maxWidth: 500 }}>
            <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
              <Text style={styles.sheetTitle}>Edit Route</Text>
              <Text style={styles.inputLabel}>Route Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Anthwar Route"
                placeholderTextColor="#9CA3AF"
                value={editRouteName}
                onChangeText={setEditRouteName}
              />
              <Text style={styles.inputLabel}>Trip Direction</Text>
              <View style={styles.segRow}>
                {(['morning', 'afternoon', 'evening', 'both'] as const).map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[styles.segChip, editRouteDirection === d && styles.segChipOn]}
                    onPress={() => setEditRouteDirection(d)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.segChipTxt, editRouteDirection === d && styles.segChipTxtOn]}>
                      {DIR_LABEL[d]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.sheetActions}>
                <TouchableOpacity style={styles.cancelBtn} disabled={creating} onPress={() => setEditRouteOpen(false)}>
                  <Text style={styles.cancelBtnTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.submitBtn} disabled={creating} onPress={saveEditRoute}>
                  {creating ? (
                    <Text style={styles.submitBtnTxt}>Saving...</Text>
                  ) : (
                    <LinearGradient colors={['#059669', '#10B981']} style={styles.submitBtnBg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                      <Text style={styles.submitBtnTxt}>Save Changes</Text>
                    </LinearGradient>
                  )}
                </TouchableOpacity>
              </View>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

      {/* ASSIGN BUS MODAL — compact summary + focused picker */}
      <Modal visible={assignBusOpen} transparent animationType="fade" onRequestClose={() => !creating && setAssignBusOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => !creating && setAssignBusOpen(false)}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={{ width: '100%', maxWidth: isDesktop ? 560 : 500 }}
          >
            <Pressable style={[styles.sheet, styles.assignSheet]} onPress={(e) => e.stopPropagation()}>
              <View style={styles.assignHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.assignKicker}>Assignment</Text>
                  <Text style={styles.assignTitle} numberOfLines={1}>{assignBusLabel}</Text>
                </View>
                <TouchableOpacity
                  style={styles.assignCloseBtn}
                  onPress={() => !creating && setAssignBusOpen(false)}
                  hitSlop={10}
                  accessibilityLabel="Close"
                >
                  <Ionicons name="close" size={20} color="#64748B" />
                </TouchableOpacity>
              </View>

              <View style={styles.assignSummaryRow}>
                <TouchableOpacity
                  style={[
                    styles.assignSummaryCard,
                    assignFocus === 'driver' && styles.assignSummaryCardOn,
                    !assignDriverId && styles.assignSummaryCardEmpty,
                  ]}
                  onPress={() => {
                    setAssignFocus('driver');
                    setAssignPickerQuery('');
                  }}
                  activeOpacity={0.85}
                >
                  <View style={styles.assignSummaryTop}>
                    <Ionicons
                      name="person"
                      size={14}
                      color={assignFocus === 'driver' ? '#4338CA' : '#64748B'}
                    />
                    <Text style={styles.assignSummaryLabel}>Driver</Text>
                  </View>
                  <Text
                    style={[
                      styles.assignSummaryValue,
                      !assignDriverId && styles.assignSummaryValueEmpty,
                    ]}
                    numberOfLines={1}
                  >
                    {selectedDriverName || 'Not assigned'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.assignSummaryCard,
                    assignFocus === 'route' && styles.assignSummaryCardOn,
                    !assignRouteId && styles.assignSummaryCardEmpty,
                  ]}
                  onPress={() => {
                    setAssignFocus('route');
                    setAssignPickerQuery('');
                  }}
                  activeOpacity={0.85}
                >
                  <View style={styles.assignSummaryTop}>
                    <Ionicons
                      name="map"
                      size={14}
                      color={assignFocus === 'route' ? '#4338CA' : '#64748B'}
                    />
                    <Text style={styles.assignSummaryLabel}>Route</Text>
                  </View>
                  <Text
                    style={[
                      styles.assignSummaryValue,
                      !assignRouteId && styles.assignSummaryValueEmpty,
                    ]}
                    numberOfLines={1}
                  >
                    {selectedRoute?.name || 'Not assigned'}
                  </Text>
                </TouchableOpacity>
              </View>

              {routeConflict ? (
                <View style={styles.conflictBanner}>
                  <Ionicons name="warning" size={16} color="#B45309" />
                  <Text style={styles.conflictBannerTxt}>
                    This route is on {routeConflict}. Saving moves it to {assignBusLabel}.
                  </Text>
                </View>
              ) : null}

              <View style={styles.assignPickerHeader}>
                <Text style={styles.assignPickerTitle}>
                  {assignFocus === 'driver' ? 'Choose driver' : 'Choose route'}
                </Text>
                {(assignFocus === 'driver' ? assignDriverId : assignRouteId) ? (
                  <TouchableOpacity
                    style={styles.clearLink}
                    onPress={() =>
                      assignFocus === 'driver'
                        ? setAssignDriverId(null)
                        : setAssignRouteId(null)
                    }
                    hitSlop={8}
                  >
                    <Ionicons name="close-circle-outline" size={15} color="#DC2626" />
                    <Text style={styles.clearLinkTxt}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.assignSearchBar}>
                <Ionicons name="search" size={16} color="#94A3B8" />
                <TextInput
                  style={styles.searchInput}
                  placeholder={
                    assignFocus === 'driver' ? 'Search drivers…' : 'Search routes…'
                  }
                  placeholderTextColor="#94A3B8"
                  value={assignPickerQuery}
                  onChangeText={setAssignPickerQuery}
                  autoCorrect={false}
                />
                {assignPickerQuery ? (
                  <TouchableOpacity onPress={() => setAssignPickerQuery('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={16} color="#CBD5E1" />
                  </TouchableOpacity>
                ) : null}
              </View>

              <TourScrollView
                style={styles.assignListScroll}
                contentContainerStyle={styles.assignListContent}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
              >
                {assignFocus === 'driver'
                  ? filteredAssignDrivers.length === 0
                    ? (
                      <Text style={styles.pickerEmpty}>
                        {assignPickerQuery ? 'No drivers match' : 'No drivers available'}
                      </Text>
                    )
                    : filteredAssignDrivers.map((item) => {
                        const selected = assignDriverId === item.id;
                        return (
                          <TouchableOpacity
                            key={item.id}
                            style={[styles.pickerRow, selected && styles.pickerRowOn]}
                            onPress={() => setAssignDriverId(item.id)}
                            activeOpacity={0.85}
                          >
                            <View style={[styles.pickerAvatar, selected && styles.pickerAvatarOn]}>
                              <Text style={[styles.pickerAvatarTxt, selected && styles.pickerAvatarTxtOn]}>
                                {String(item.display_name || '?').charAt(0).toUpperCase()}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.pickerRowTxt, selected && styles.pickerRowTxtOn]} numberOfLines={1}>
                                {item.display_name}
                              </Text>
                              {item.current_route_name ? (
                                <Text style={styles.pickerRowMeta} numberOfLines={1}>
                                  Currently on {item.current_route_name}
                                </Text>
                              ) : (
                                <Text style={styles.pickerRowMeta}>Available</Text>
                              )}
                            </View>
                            <View style={[styles.radioOuter, selected && styles.radioOuterOn]}>
                              {selected ? <View style={styles.radioInner} /> : null}
                            </View>
                          </TouchableOpacity>
                        );
                      })
                  : filteredAssignRoutes.length === 0
                    ? (
                      <Text style={styles.pickerEmpty}>
                        {assignPickerQuery ? 'No routes match' : 'No routes created yet'}
                      </Text>
                    )
                    : filteredAssignRoutes.map((item) => {
                        const selected = assignRouteId === item.id;
                        const takenByOther = Boolean(item.bus_id && item.bus_id !== assignBusId);
                        return (
                          <TouchableOpacity
                            key={item.id}
                            style={[
                              styles.pickerRow,
                              selected && styles.pickerRowOn,
                              takenByOther && !selected && styles.pickerRowConflict,
                            ]}
                            onPress={() => setAssignRouteId(item.id)}
                            activeOpacity={0.85}
                          >
                            <View style={[styles.pickerAvatar, styles.pickerAvatarRoute, selected && styles.pickerAvatarOn]}>
                              <Ionicons
                                name="map-outline"
                                size={16}
                                color={selected ? '#4338CA' : '#64748B'}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.pickerRowTxt, selected && styles.pickerRowTxtOn]} numberOfLines={1}>
                                {item.name}
                              </Text>
                              <Text
                                style={[
                                  styles.pickerRowMeta,
                                  takenByOther && styles.pickerRowMetaWarn,
                                ]}
                                numberOfLines={1}
                              >
                                {DIR_LABEL[item.direction || ''] || item.direction || 'Route'}
                                {takenByOther
                                  ? ` · on ${item.bus_no || 'another bus'}`
                                  : item.bus_no
                                    ? ` · ${item.bus_no}`
                                    : ' · free'}
                              </Text>
                            </View>
                            {takenByOther ? (
                              <View style={styles.conflictPill}>
                                <Text style={styles.conflictPillTxt}>In use</Text>
                              </View>
                            ) : null}
                            <View style={[styles.radioOuter, selected && styles.radioOuterOn]}>
                              {selected ? <View style={styles.radioInner} /> : null}
                            </View>
                          </TouchableOpacity>
                        );
                      })}
              </TourScrollView>

              <View style={styles.assignFooter}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  disabled={creating}
                  onPress={() => setAssignBusOpen(false)}
                >
                  <Text style={styles.cancelBtnTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.submitBtn, (!assignDirty || creating) && styles.submitBtnDisabled]}
                  disabled={!assignDirty || creating}
                  onPress={confirmBusAssignment}
                >
                  <LinearGradient
                    colors={
                      creating || !assignDirty
                        ? ['#94A3B8', '#94A3B8']
                        : ['#4F46E5', '#6366F1']
                    }
                    style={styles.submitBtnBg}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    <Text style={styles.submitBtnTxt}>
                      {creating ? 'Saving…' : assignDirty ? 'Save changes' : 'No changes'}
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

    </View>
  );
}

const getStyles = (theme: Theme) =>
  StyleSheet.create({
    loadingDirectory: { gap: 10 },
    skeletonCard: { padding: 14, borderRadius: 12, backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border, gap: 14 },
    skeletonHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    skeletonIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: theme.dark ? '#293B55' : '#E4EBF5' },
    skeletonTitle: { height: 14, width: '30%', borderRadius: 4, backgroundColor: theme.dark ? '#293B55' : '#E4EBF5' },
    skeletonStatus: { height: 20, width: 64, borderRadius: 5, marginLeft: 'auto', backgroundColor: theme.dark ? '#293B55' : '#E4EBF5' },
    skeletonField: { height: 42, flex: 1, borderRadius: 7, backgroundColor: theme.dark ? '#203147' : '#F0F4F9' },
    statMainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    workspaceColumns: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
    directoryMain: { flex: 1, minWidth: 0 },
    sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    sectionCount: { backgroundColor: theme.dark ? '#24364F' : '#DFE7F2', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
    sectionCountText: { fontSize: 11, fontWeight: '800', color: theme.colors.textSecondary },
    refreshButton: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.card },
    cardIdentity: { flex: 1, minWidth: 120 },
    identityText: { flex: 1, minWidth: 0 },
    vehicleIcon: { width: 42, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
    cardUtilities: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    iconAction: { width: 34, height: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 7 },
    busAssignments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    assignmentField: { flex: 1, flexBasis: 150, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: theme.dark ? '#34445C' : '#DEE6F0', backgroundColor: theme.dark ? '#19283C' : '#F5F8FC' },
    assignmentText: { flex: 1, minWidth: 0 },
    fieldLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 1, color: theme.colors.textSecondary, marginBottom: 3 },
    fieldValue: { fontSize: 12, fontWeight: '700', color: theme.colors.textStrong, flexShrink: 1 },
    cardFootnote: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10 },
    inlineDetail: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0 },
    capacityText: { fontSize: 10, fontWeight: '500', color: theme.colors.textSecondary },
    statusDot: { width: 6, height: 6, borderRadius: 3 },
    routeMetrics: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 12, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: theme.colors.border },
    routeMetric: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    routeMetricValue: { fontSize: 17, fontWeight: '800', color: theme.colors.textStrong },
    routeAssignmentLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, paddingTop: 10 },
    driverSummary: { flex: 1, minWidth: 100 },
    routeActionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
    routeSmallAction: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36 },
    fleetSidebar: { width: 280, gap: 12 },
    insightCard: { backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.dark ? '#31415A' : '#DCE4EF', borderRadius: 12, padding: 16 },
    insightHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
    insightTitle: { fontSize: 13, fontWeight: '800', color: theme.colors.textStrong },
    readinessValueRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    readinessValue: { fontSize: 32, fontWeight: '800', color: transportPalette(theme.dark).ready.ink, fontVariant: ['tabular-nums'] },
    readinessDenominator: { fontSize: 18, fontWeight: '500', color: theme.colors.textSecondary },
    percentBadge: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 },
    percentText: { fontSize: 12, fontWeight: '800' },
    insightCaption: { fontSize: 10, color: theme.colors.textSecondary, marginTop: 4, lineHeight: 15 },
    readinessTrack: { flexDirection: 'row', height: 9, borderRadius: 5, overflow: 'hidden', backgroundColor: theme.dark ? '#2A3B52' : '#E7EDF5', marginTop: 14 },
    readinessLegend: { flexDirection: 'row', justifyContent: 'space-between', gap: 6, marginTop: 10 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    legendLabel: { fontSize: 9, color: theme.colors.textSecondary },
    legendCount: { fontSize: 10, fontWeight: '800', color: theme.colors.textStrong },
    sidebarDivider: { height: 1, backgroundColor: theme.colors.border, marginVertical: 12 },
    issueRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 38 },
    issueIcon: { width: 26, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
    issueLabel: { flex: 1, fontSize: 11, color: theme.colors.text },
    issueCount: { fontSize: 13, fontWeight: '800' },
    coverageStats: { flexDirection: 'row', gap: 16 },
    coverageMetric: { flex: 1 },
    coverageValue: { fontSize: 23, fontWeight: '800', color: theme.colors.textStrong },
    coverageDenominator: { fontSize: 14, fontWeight: '500', color: theme.colors.textSecondary },
    directionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34 },
    directionLabel: { width: 64, fontSize: 11, color: theme.colors.text },
    directionTrack: { flex: 1, height: 5, borderRadius: 3, backgroundColor: theme.dark ? '#293A54' : '#E9EEF6', overflow: 'hidden' },
    directionFill: { height: '100%', backgroundColor: theme.dark ? '#819BD0' : '#6F88B9', borderRadius: 3 },
    directionCount: { width: 20, textAlign: 'right', fontSize: 11, fontWeight: '800', color: theme.colors.textStrong },

    scrollArea: { flex: 1, minHeight: 0 },

    introActions: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
    },
    secondaryButton: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, minHeight: 40, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.card,
    },
    secondaryButtonText: {
      fontSize: 12, fontWeight: '600', color: transportPalette(theme.dark).primary.ink,
    },

    statCardMobile: {
      flexBasis: '45%', minWidth: 0, paddingHorizontal: 12, paddingVertical: 10,
    },
    tabScroll: {
      flexGrow: 0, flexShrink: 0, backgroundColor: theme.dark ? '#17243A' : '#E3EAF4', borderRadius: 11, marginBottom: 16,
    },
    statHint: {
      fontSize: 11, lineHeight: 16, marginTop: 8, opacity: 0.9,
    },
    sectionTitle: {
      fontSize: 18, fontWeight: '800', color: theme.colors.textStrong,
    },

    alertCount: { color: '#DC2626', backgroundColor: '#FEE2E2', borderRadius: 8, paddingHorizontal: 5, fontSize: 11, fontWeight: '700' },
    filterChipCount: {
      fontSize: 11, fontWeight: '800', color: theme.colors.textSecondary,
    },
    resultsRow: {
      flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8,
    },
    resultText: {
      fontSize: 11, fontWeight: '500', color: theme.colors.textSecondary,
    },
    resultActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    linkText: {
      color: transportPalette(theme.dark).primary.ink, fontSize: 12, fontWeight: '700',
    },
    sortButton: {
      flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 8,
    },
    directoryGrid: {
      gap: 10,
    },
    directoryGridWide: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start',
    },
    directoryCell: { width: '100%', minWidth: 0 },
    directoryCellWide: {
      width: 'auto', flexBasis: '48%', flexGrow: 1, maxWidth: '50%',
    },
    directoryEnd: {
      textAlign: 'center', color: theme.colors.textSecondary, fontSize: 10, paddingTop: 14, paddingBottom: 4,
    },
    errorBanner: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: theme.dark ? '#371F2A' : '#FEF2F2', padding: 16, borderRadius: 12, marginBottom: 16 },
    errorText: { flex: 1, color: theme.colors.text, fontSize: 13, lineHeight: 20 },
    container: {
      flex: 1, minHeight: 0, backgroundColor: theme.dark ? '#101A2C' : '#F0F4FA',
    },
    listContent: {
      paddingHorizontal: 12, paddingTop: 14, paddingBottom: 28,
    },
    listContentDesktop: {
      width: '100%', paddingHorizontal: 20,
    },
    statsContainer: {
      flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14,
    },
    statCard: {
      flex: 1, minWidth: 140, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12,
    },
    statIconBadge: {
      width: 42, height: 42, borderRadius: 11, justifyContent: 'center', alignItems: 'center',
    },
    statTextGroup: {
      flex: 1, minWidth: 0,
    },
    statValue: {
      fontSize: 27, lineHeight: 30, fontWeight: '800', fontVariant: ['tabular-nums'],
    },
    statLabel: {
      fontSize: 12, fontWeight: '600', marginTop: 1,
    },
    controlsRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8,
    },
    pillNav: {
      flexDirection: 'row', gap: 4, padding: 4,
    },
    pillBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 17, paddingVertical: 10, borderRadius: 8, minHeight: 40,
    },
    pillBtnOn: {
      backgroundColor: theme.dark ? '#334D78' : '#FFFFFF', shadowColor: '#1B2E50', shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 },
    },
    pillTxt: {
      fontSize: 13, fontWeight: '600', color: theme.colors.textSecondary,
    },
    pillTxtOn: {
      color: transportPalette(theme.dark).primary.ink, fontWeight: '800',
    },
    actionBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 13, minHeight: 40, backgroundColor: '#2C447F', borderRadius: 8,
    },

    actionBtnTxt: {
      color: '#FFFFFF', fontSize: 13, fontWeight: '700',
    },
    card: {
      backgroundColor: theme.colors.card, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: theme.dark ? '#31415A' : '#DCE4EF', borderLeftWidth: 4, borderLeftColor: '#95A3B7',
    },
    cardHeader: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap',
    },
    routeContainer: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    iconBox: {
      width: 48,
      height: 48,
      borderRadius: 14,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 14,
    },
    routeTitle: {
      fontSize: 17, fontWeight: '800', color: theme.colors.textStrong, marginBottom: 2,
    },
    vehicleText: {
      fontSize: 12, color: theme.colors.textSecondary, fontWeight: '500', flexShrink: 1,
    },
    statusBadge: {
      flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 5, borderRadius: 6,
    },

    statusArrived: {
      backgroundColor: '#E0F2FE',
    },
    statusText: {
      fontSize: 10, fontWeight: '700',
    },

    trackButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 12,
      backgroundColor: '#F0F9FF',
      borderRadius: 12,
      marginTop: 16,
      borderWidth: 1,
      borderColor: '#BAE6FD',
    },

    deleteActionText: {
      color: theme.dark ? '#FCA5A5' : '#DC2626',
      fontWeight: '700',
      fontSize: 13,
    },
    trackButtonText: {
      color: '#0284C7',
      fontWeight: '700',
      marginRight: 8,
    },
    emptyContainer: {
      alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 28, backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12,
    },
    emptyIconWrapper: {
      width: 64, height: 64, borderRadius: 16, backgroundColor: transportPalette(theme.dark).primary.fill, justifyContent: 'center', alignItems: 'center', marginBottom: 12,
    },
    emptyTitle: {
      fontSize: 18, fontWeight: '700', color: theme.colors.textStrong, marginBottom: 8, textAlign: 'center',
    },
    emptySub: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },

    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.65)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    sheet: {
      backgroundColor: theme.colors.card,
      borderRadius: 20,
      padding: 24,
      width: '100%',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.1,
      shadowRadius: 15,
      elevation: 10,
    },
    sheetTitle: {
      fontSize: 20,
      fontWeight: '800',
      marginBottom: 20,
      color: theme.colors.textStrong,
    },
    inputLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.colors.text,
      marginBottom: 8,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    input: {
      backgroundColor: theme.colors.background,
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: 12,
      padding: 14,
      fontSize: 16,
      marginBottom: 20,
      color: theme.colors.textStrong,
    },
    segRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 24 },
    segChip: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: theme.colors.background,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    segChipOn: {
      backgroundColor: theme.dark ? '#252449' : '#EEF2FF',
      borderColor: '#818CF8',
    },
    segChipTxt: { fontSize: 13, fontWeight: '700', color: theme.colors.textSecondary },
    segChipTxtOn: { color: theme.dark ? '#C7D2FE' : '#4338CA' },
    sheetActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: 12,
      marginTop: 8,
    },
    cancelBtn: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 10,
      backgroundColor: theme.colors.background,
    },
    cancelBtnTxt: {
      color: theme.colors.textSecondary,
      fontWeight: '700',
      fontSize: 14,
    },
    submitBtn: {
      borderRadius: 10,
      backgroundColor: '#4F46E5',
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
      overflow: 'hidden',
    },
    submitBtnBg: {
      paddingHorizontal: 20,
      paddingVertical: 12,
    },
    submitBtnTxt: {
      color: '#fff',
      fontWeight: '700',
      fontSize: 14,
    },
    settingsCard: {
      backgroundColor: theme.colors.card,
      borderRadius: 20,
      padding: 20,
      marginHorizontal: 4,
      marginTop: 8,
      marginBottom: 20,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.05,
      shadowRadius: 10,
      elevation: 2,
    },
    settingsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 16,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
      paddingBottom: 12,
    },
    settingsTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.colors.textStrong,
    },
    settingsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    settingLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: theme.colors.textStrong,
      marginBottom: 4,
    },
    settingDesc: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      lineHeight: 18,
    },

    setupBanner: {
      flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: transportPalette(theme.dark).attention.fill, borderWidth: 1, borderColor: transportPalette(theme.dark).attention.edge, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 9, marginBottom: 10,
    },
    setupBannerTxt: {
      flex: 1, fontSize: 12, fontWeight: '600', color: transportPalette(theme.dark).attention.ink,
    },
    setupBannerAction: {
      fontSize: 12, fontWeight: '800', color: transportPalette(theme.dark).attention.ink,
    },

    toolbarBlock: {
      marginBottom: 4, gap: 8,
    },
    searchBar: {
      flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: theme.colors.card, borderRadius: 9, borderWidth: 1, borderColor: theme.dark ? '#34455F' : '#CBD7E7', paddingHorizontal: 12, minHeight: 42,
    },
    searchInput: {
      flex: 1, minWidth: 0, fontSize: 13, color: theme.colors.textStrong, paddingVertical: 10,
    },
    filterRow: {
      flexDirection: 'row', flexWrap: 'wrap', gap: 6,
    },
    filterChip: {
      flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 7, backgroundColor: theme.dark ? '#1A293E' : '#EAF0F7', borderWidth: 1, borderColor: 'transparent', minHeight: 36, justifyContent: 'center',
    },
    filterChipOn: {
      backgroundColor: transportPalette(theme.dark).primary.fill, borderColor: transportPalette(theme.dark).primary.edge,
    },
    filterChipTxt: {
      fontSize: 11, fontWeight: '600', color: theme.colors.textSecondary,
    },
    filterChipTxtOn: {
      color: transportPalette(theme.dark).primary.ink,
    },
    emptyCta: {
      marginTop: 16,
      backgroundColor: '#4F46E5',
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 12,
    },
    emptyCtaTxt: {
      color: '#fff',
      fontWeight: '700',
      fontSize: 14,
    },
    assignSheet: {
      maxHeight: '90%',
      paddingTop: 18,
      paddingBottom: 16,
    },
    assignHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginBottom: 14,
      gap: 12,
    },
    assignKicker: {
      fontSize: 11,
      fontWeight: '700',
      color: '#94A3B8',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      marginBottom: 2,
    },
    assignTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: theme.colors.textStrong,
      letterSpacing: -0.3,
    },
    assignCloseBtn: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: theme.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    assignSummaryRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 12,
    },
    assignSummaryCard: {
      flex: 1,
      backgroundColor: '#F8FAFC',
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: theme.colors.border,
      paddingHorizontal: 12,
      paddingVertical: 12,
      minHeight: 72,
    },
    assignSummaryCardOn: {
      backgroundColor: theme.dark ? '#252449' : '#EEF2FF',
      borderColor: '#818CF8',
    },
    assignSummaryCardEmpty: {
      borderStyle: 'dashed',
    },
    assignSummaryTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 6,
    },
    assignSummaryLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    assignSummaryValue: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.colors.textStrong,
    },
    assignSummaryValueEmpty: {
      color: '#94A3B8',
      fontWeight: '600',
    },
    conflictBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: theme.dark ? '#30291B' : '#FFFBEB',
      borderWidth: 1,
      borderColor: theme.dark ? '#78551C' : '#FCD34D',
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 12,
    },
    conflictBannerTxt: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: theme.dark ? '#FDE68A' : '#92400E',
      lineHeight: 18,
    },
    assignPickerHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    assignPickerTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: theme.colors.textStrong,
    },
    clearLink: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 4,
      paddingHorizontal: 6,
      minHeight: 32,
    },
    clearLinkTxt: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.dark ? '#FCA5A5' : '#DC2626',
    },
    assignSearchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: '#F8FAFC',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingHorizontal: 12,
      paddingVertical: Platform.OS === 'ios' ? 10 : 2,
      marginBottom: 10,
    },
    assignListScroll: {
      maxHeight: 260,
      marginBottom: 12,
    },
    assignListContent: {
      paddingBottom: 4,
    },
    pickerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 10,
      borderRadius: 14,
      backgroundColor: theme.colors.card,
      borderWidth: 1,
      borderColor: theme.colors.border,
      marginBottom: 8,
      minHeight: 56,
      gap: 10,
    },
    pickerRowOn: {
      backgroundColor: theme.dark ? '#252449' : '#EEF2FF',
      borderColor: '#818CF8',
    },
    pickerRowConflict: {
      borderColor: theme.dark ? '#78551C' : '#FCD34D',
      backgroundColor: theme.dark ? '#30291B' : '#FFFBEB',
    },
    pickerAvatar: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: '#E2E8F0',
      alignItems: 'center',
      justifyContent: 'center',
    },
    pickerAvatarRoute: {
      backgroundColor: '#ECFDF5',
    },
    pickerAvatarOn: {
      backgroundColor: '#C7D2FE',
    },
    pickerAvatarTxt: {
      fontSize: 14,
      fontWeight: '800',
      color: '#475569',
    },
    pickerAvatarTxtOn: {
      color: theme.dark ? '#C7D2FE' : '#3730A3',
    },
    pickerRowTxt: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.colors.text,
    },
    pickerRowTxtOn: {
      color: theme.dark ? '#C7D2FE' : '#3730A3',
    },
    pickerRowMeta: {
      fontSize: 12,
      color: '#94A3B8',
      marginTop: 2,
      fontWeight: '500',
    },
    pickerRowMetaWarn: {
      color: theme.dark ? '#FCD34D' : '#B45309',
      fontWeight: '600',
    },
    conflictPill: {
      backgroundColor: '#FEF3C7',
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    conflictPillTxt: {
      fontSize: 10,
      fontWeight: '800',
      color: theme.dark ? '#FCD34D' : '#B45309',
      letterSpacing: 0.2,
    },
    radioOuter: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: '#CBD5E1',
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioOuterOn: {
      borderColor: '#4F46E5',
    },
    radioInner: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: '#4F46E5',
    },
    pickerEmpty: {
      color: theme.colors.textSecondary,
      fontStyle: 'italic',
      paddingVertical: 16,
      textAlign: 'center',
    },
    assignFooter: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: 10,
      paddingTop: 4,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
    },
    submitBtnDisabled: {
      opacity: 0.85,
    },

    safetyOverviewBox: {
      marginBottom: 16,
      gap: 12,
    },
    safetyKpiGrid: {
      flexDirection: 'row',
      gap: 10,
    },
    safetyKpiCard: {
      flex: 1,
      backgroundColor: theme.colors.card,
      borderRadius: 12,
      padding: 12,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    safetyKpiVal: {
      fontSize: 20,
      fontWeight: '700',
      color: theme.colors.textStrong,
      marginTop: 4,
    },
    safetyKpiLbl: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 2,
      textAlign: 'center',
    },
    safetyActionBanner: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, padding: 16,
    },
    safetyActionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: '#312E81',
    },
    safetyActionSub: {
      fontSize: 11,
      color: theme.dark ? '#C7D2FE' : '#4338CA',
      marginTop: 2,
    },
    safetyReconcileBtn: {
      backgroundColor: '#4F46E5',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    safetyReconcileBtnTxt: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    safetyCard: {
      backgroundColor: theme.colors.card,
      borderRadius: 12,
      padding: 14,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    safetyCardHeader: {
      flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center', marginBottom: 8,
    },
    safetyTypeBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    },
    safetyTypeTxt: {
      fontSize: 12,
      fontWeight: '700',
    },
    safetyStatusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 6,
    },
    safetyStatusBadgeOpen: {
      backgroundColor: theme.dark ? '#371F2A' : '#FEF2F2',
    },
    safetyStatusBadgeAck: {
      backgroundColor: '#EFF6FF',
    },
    safetyStatusBadgeResolved: {
      backgroundColor: '#ECFDF5',
    },
    safetyStatusTxt: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.5,
    },
    safetyStatusTxtOpen: {
      color: theme.dark ? '#FCA5A5' : '#DC2626',
    },
    safetyStatusTxtAck: {
      color: '#2563EB',
    },
    safetyStatusTxtResolved: {
      color: '#059669',
    },
    safetyCardBody: {
      gap: 4,
    },
    safetyDetailMain: {
      fontSize: 13,
      color: theme.colors.text,
      lineHeight: 18,
    },
    safetyMetaRow: {
      marginTop: 4,
    },
    safetyMetaTxt: {
      fontSize: 11,
      color: '#94A3B8',
    },
    safetyActionsRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
    },
    safetyAckBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 6,
      backgroundColor: theme.dark ? '#252449' : '#EEF2FF',
    },
    safetyAckBtnTxt: {
      fontSize: 12,
      fontWeight: '600',
      color: '#4F46E5',
    },
    safetyResolveBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 6,
      backgroundColor: '#ECFDF5',
    },
    safetyResolveBtnTxt: {
      fontSize: 12,
      fontWeight: '600',
      color: '#059669',
    },
  });
