import { syncWeeks, WeekRecord, weekRecords } from './weekOffline';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { rescueContexts, syncPendingRescues } from './rescueOffline';
import type { VoteRecord } from './vote';
import type { TeachingContext } from './client';
import { ClassroomApi, sameContext, sameUnit, stillAssigned, statusOf, Unit, UnitPackage, revoked } from './classroom';
import { ClockError, currentPack, delivered, Delivery, downloads, onAndroid, retainDownloads, saveDownload, savedVotes, syncDeliveries, syncVotes } from './offline';

export function useClassroom(api: ClassroomApi | undefined, enabled: boolean, selected: TeachingContext | undefined,
  active: boolean, refresh: () => void) {
  const [packs,setPacks] = useState<UnitPackage[]>([]);
  const [weeks,setWeeks]=useState<WeekRecord[]>([]);
  const [votes,setVotes] = useState<VoteRecord[]>([]);
  const [events,setEvents] = useState<Delivery[]>([]);
  const [units,setUnits] = useState<Unit[]>([]);
  const [rescueScope,setRescueScope] = useState<TeachingContext>();
  const [pilot,setPilot]=useState<{context:TeachingContext;cards:boolean}>();
  const [voteAccess,setVoteAccess] = useState(false);
  const [preview,setPreview] = useState(false);
  const [offline,setOffline] = useState(false);
  const [notice,setNotice] = useState('');
  const [saving,setSaving] = useState(false);
  const generation = useRef(0);
  const connected = useRef<boolean | undefined>(undefined);
  const sync = useCallback(async () => {
    if (!api || !onAndroid()) return;
    try {
      const events=connected.current === false ? await delivered(api.owner) : await syncDeliveries(api);
      setEvents(events);
      setVotes(connected.current === false ? await savedVotes(api.owner) : await syncVotes(api,events));
      setWeeks(connected.current===false?await weekRecords(api.owner):await syncWeeks(api));
      if (connected.current!==false) await syncPendingRescues(api).catch(()=>{
        setNotice('Private follow-ups are waiting for sync. Reopen Missed Lesson Rescue to retry.');
      });
    } catch { setNotice('Could not read pending confirmations. Retry when the device is unlocked.'); }
  },[api]);
  const restore = useCallback(async () => {
    if (!api || !onAndroid()) return [];
    setWeeks(await weekRecords(api.owner));
    const saved = await downloads(api.owner);
    setPacks(saved);
    return saved;
  },[api]);
  const restrict = useCallback(async (allowed: TeachingContext[]) => {
    if (!api || !onAndroid()) return;
    setWeeks(await weekRecords(api.owner,c=>allowed.some(row=>sameContext(row,c))));
    await rescueContexts(api.owner,c=>allowed.some(row=>sameContext(row,c)));
    setPacks(await retainDownloads(api.owner,p => allowed.some(row => sameContext(row,p.context))));
  },[api]);

  useEffect(() => {
    if (!api) return;
    const unsubscribe = NetInfo.addEventListener(state => {
      const online = state.isConnected !== false && state.isInternetReachable !== false;
      const changed = online !== connected.current && (!online || connected.current === false);
      connected.current = online;
      setOffline(!online);
      if (changed) refresh();
    });
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => { unsubscribe?.(); listener?.remove(); };
  },[api,refresh]);

  useEffect(() => {
    if (!api || !enabled) return;
    void sync();
    const id = setInterval(() => {
      if (onAndroid()) void restore().catch(() => setNotice('Secure storage unavailable.'));
      if (connected.current !== false) void sync();
    },60000);
    return () => clearInterval(id);
  },[api,enabled,offline,sync,restore]);

  const invalidate = useCallback(() => { generation.current++; },[]);
  useEffect(() => {
    const id = ++generation.current;
    setPilot(undefined);setVoteAccess(false);setUnits([]); setNotice(''); setPreview(false); setSaving(false);
    if (!api || !enabled || !active || !selected) { setRescueScope(undefined); return; }
    if (offline) {
      if (onAndroid()) void rescueContexts(api.owner).then(rows=>{
        if (id===generation.current) setRescueScope(rows.find(c=>sameContext(c,selected)));
      }).catch(()=>{ if (id===generation.current) setRescueScope(undefined); });
      else setRescueScope(undefined);
      return invalidate;
    }
    void api.list(selected).then(async data => {
      if (id!==generation.current) return;
      setUnits(data.units);
      setPreview(data.preview);
      if (data.pilotEnabled) setPilot({context:selected,cards:!!data.cardQaEnabled});
      setRescueScope(data.rescueEnabled && !data.preview ? selected:undefined);
      if (!data.pilotEnabled && onAndroid()) setWeeks(await weekRecords(api.owner,c=>!sameContext(c,selected)));
      if (!data.rescueEnabled && onAndroid()) await rescueContexts(api.owner,c=>!sameContext(c,selected));
      setVoteAccess(!!data.votesEnabled && data.rosterAllowed);
      if (onAndroid()) {
        const saved = await retainDownloads(api.owner,p => !sameContext(p.context,selected) ||
          stillAssigned(p,data));
        if (id===generation.current) setPacks(saved);
      }
    }).catch(async error => {
      if (id!==generation.current) return;
      if (revoked(error)) {
        setRescueScope(undefined);
        if (onAndroid()) setWeeks(await weekRecords(api.owner,c=>!sameContext(c,selected)).catch(()=>[]));
        if (onAndroid()) await rescueContexts(api.owner,c=>!sameContext(c,selected)).catch(()=>{});
        setPacks(packs => packs.filter(p=>!sameContext(p.context,selected)));
        if (onAndroid()) await retainDownloads(api.owner,p=>!sameContext(p.context,selected)).catch(()=>{});
      }
      setNotice('Could not refresh the unit list.');
    });
    return invalidate;
  },[api,enabled,active,selected,offline,invalidate]);

  async function download(unit: Unit) {
    if (!api || !selected || !onAndroid() || saving) return;
    const id = generation.current;
    setNotice(''); setSaving(true);
    try {
      const pack = await api.download(selected,unit);
      if (id!==generation.current) return;
      if (!sameUnit(unit,pack.content.unit) || pack.content.unit.versionId!==unit.versionId) throw new Error('Edition changed. Refresh first.');
      const saved = await saveDownload(api.owner,pack,selected);
      if (id===generation.current) { setPacks(saved); setNotice('Saved on this device.'); }
    } catch (error) {
      if (id!==generation.current) return;
      if (revoked(error)) {
        setPacks(saved => saved.filter(p => !sameContext(p.context,selected)));
        await retainDownloads(api.owner,p => !sameContext(p.context,selected)).catch(()=>{});
      }
      setNotice(error instanceof ClockError ? error.message : statusOf(error) ? 'Download failed. Check access and retry.' : 'Could not save this unit. Check storage and retry.');
    } finally { if (id===generation.current) setSaving(false); }
  }
  async function remove(pack: UnitPackage) {
    if (!api) return;
    try {
      setPacks(await retainDownloads(api.owner,p => !sameContext(p.context,pack.context) || !sameUnit(p.content.unit,pack.content.unit)));
      setNotice('Unit removed. Pending confirmations are preserved.');
    } catch { setNotice('Could not remove this download.'); }
  }
  const available = packs.flatMap(pack => {
    const current = currentPack(pack);
    return selected && current && sameContext(selected,current.context) ? [current] : [];
  });
  const rescueAccess=!!(selected && rescueScope && sameContext(rescueScope,selected));
  const pilotAccess=!!(!offline && selected && pilot && sameContext(pilot.context,selected));
  return {weeks,setWeeks,pilotAccess,cardQaEnabled:pilotAccess && !!pilot?.cards,rescueAccess,api,available,packs,units,events,setEvents,votes,setVotes,voteAccess:offline || voteAccess,notice,setNotice,sync,preview,offline,connected,
    download,remove,saving,restore,restrict};
}
export type ClassroomState = ReturnType<typeof useClassroom>;
