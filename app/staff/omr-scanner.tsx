import { TourTarget, TourScrollView } from '@/src/features/app-tour';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  Pressable,
  Modal,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Haptics from '@/src/utils/haptics';
import { omrService, OmrExam, OmrScanResult } from '@/src/services/omrService';
import NetInfo from '@react-native-community/netinfo';
import * as Images from 'expo-image-manipulator';
import PendingSheets from '@/src/features/omr/PendingSheets';
import { cachedPapers, loadPack, gradeLocal } from '@/src/services/omrOffline';
import type { OfflinePack } from '@/src/services/omrService';
import { omrOfflineQueue, newClientScanId } from '@/src/services/omrOfflineQueue';
import { decodeOmrQrPayload } from '@/src/utils/omrQr';
async function online() {
  const net = await NetInfo.fetch();
  return !!net.isConnected && net.isInternetReachable !== false;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function StaffOmrScannerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ examId?: string; batchId?: string }>();

  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<any>(null);

  const [torch, setTorch] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [exams, setExams] = useState<OmrExam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>(params.examId || '');
  const [batchMode, setBatchMode] = useState<boolean>(true);
  const [batchCount, setBatchCount] = useState<number>(0);
  const [reviewCount, setReviewCount] = useState<number>(0);
  const [offlinePendingCount, setOfflinePendingCount] = useState<number>(0);

  const [guidanceMsg, setGuidanceMsg] = useState<string>('Align OMR Sheet inside the markers');
  const [guidanceType, setGuidanceType] = useState<'info' | 'success' | 'warning'>('info');
  const [showExamPicker, setShowExamPicker] = useState(false);
  const [batch, setBatch] = useState<{exam:string; id:string} | null>(null);
  const activeBatchId = batch?.exam === selectedExamId ? batch.id : undefined;
  const [showPending, setShowPending] = useState(false);
  const [pack, setPack] = useState<OfflinePack | null>(null);
  const [packMessage, setPackMessage] = useState('Select a paper while online');
  const detectedQrRef = useRef<{ sid: string; eid: string; raw: string; last: number; at: number } | null>(null);
  const lastCapturedSheetRef = useRef<string>('');
  const autoCaptureTimerRef = useRef<any>(null);
  const captureLockRef = useRef(false);

  // Preview / Verification Modal after capture
  const [previewScan, setPreviewScan] = useState<OmrScanResult | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState<boolean>(false);
  const autoNextTimerRef = useRef<any>(null);

  // Load active exams
  useEffect(() => {
    const ready = (list:OmrExam[]) => {
      setExams(list);
      setSelectedExamId(prev => prev || list[0]?.id || '');
    };
    (async () => {
      const saved = await cachedPapers();
      if (saved.length) ready(saved);
      if (await online()) {
        ready((await omrService.getExams()).data);
        await omrOfflineQueue.syncQueue();
      } else if (!saved.length) setGuidanceMsg('Open this exam online once to enable offline grading.');
    })().catch(err => setGuidanceMsg(err.message));

    const unsubscribe = omrOfflineQueue.addListener((count) => {
      setOfflinePendingCount(count);
    });
    omrOfflineQueue.getQueueCount().then(setOfflinePendingCount).catch(err => setGuidanceMsg(err.message));

    return () => {
      unsubscribe();
      if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current);
    };
  }, []);

  // Real-time QR Code scanning for instant sheet identification
  const onBarcodeScanned = useCallback((result: BarcodeScanningResult) => {
    if (!result.data || isCapturing || showPreviewModal || showPending || showExamPicker) return;
    const payload = decodeOmrQrPayload(result.data);
    if (!payload) {
      setGuidanceMsg('Align sheet');
      setGuidanceType('info');
      return;
    }
    if (selectedExamId && payload.examId !== selectedExamId) {
      setGuidanceMsg('This sheet belongs to a different exam');
      setGuidanceType('warning');
      detectedQrRef.current = null;
      return;
    }
    const now=Date.now(), prev=detectedQrRef.current;
    const at=prev?.sid===payload.sheetId && now-prev.last<1000 ? prev.at : now;
    detectedQrRef.current = { sid: payload.sheetId, eid: payload.examId, raw: result.data, at, last:now };
    if (lastCapturedSheetRef.current === payload.sheetId) {
      setGuidanceMsg('Sheet already captured. Present the next sheet.');
      setGuidanceType('info');
      return;
    }
    setGuidanceMsg('Sheet detected. Hold steady');
    setGuidanceType('success');
  }, [isCapturing, selectedExamId, showPreviewModal, showPending, showExamPicker]);

  // Handle Capture Action
  const handleCapture = useCallback(async (opts?: { replaceExisting?: boolean; auto?: boolean }) => {
    if (isCapturing || !cameraRef.current) return;
    if (captureLockRef.current) return;
    if (!selectedExamId) {
      setGuidanceMsg('Please select an active OMR exam first');
      setGuidanceType('warning');
      return;
    }

    captureLockRef.current = true;
    const clientId = newClientScanId();
    if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current);
    setIsCapturing(true);
    setGuidanceMsg('Processing OMR Sheet...');
    setGuidanceType('info');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const qr = detectedQrRef.current;
    const replacing = opts?.replaceExisting && previewScan?.status === 'DUPLICATE' ? previewScan.sheetId : undefined;
    if (opts?.replaceExisting) setShowPreviewModal(false);
    try {
      const who = await omrService.queueIdentity();
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.9, skipProcessing: false });
      if (!photo?.uri) throw new Error('Unable to capture the page. Retake this sheet.');
      const frame = await Images.manipulateAsync(photo.uri,[{resize:{width:Math.min(photo.width || 1450,1450)}}],
        {format:Images.SaveFormat.JPEG,compress:0.88,base64:true});
      const imageBase64=frame.base64;
      if(!imageBase64) throw new Error('Unable to save the photo. Retake this sheet.');
      const connected = await online();
      let result:OmrScanResult | undefined;
      if (connected) {
        try {
          result=await omrService.processScan({
            omr_exam_id:selectedExamId,imageBase64,batch_id:activeBatchId,client_scan_id:clientId,
            sheet_id:replacing || undefined, replace_existing:!!replacing,
          },who);
        } catch (error:any) {
          if (['IDENTITY_CONFLICT','UNIDENTIFIED_STUDENT'].includes(error.code)) {
            await omrOfflineQueue.enqueueScan({omrExamId:selectedExamId,clientScanId:clientId,imageBase64,
              error:error.message,note:'Identity needs teacher review',batchId:activeBatchId},who);
            if (qr) lastCapturedSheetRef.current=qr.sid;
            setGuidanceMsg('Identity unresolved. Open the cloud to inspect the saved photo before rescanning.');
            setGuidanceType('warning');
            return;
          }
          if (error.statusCode!==0 && !(error.statusCode>=500)) throw error;
        }
      }
      if (!result) {
        if (opts?.replaceExisting) throw new Error('Check the current sheet online before replacing it.');
        const ready=pack?.exam.id===selectedExamId ? pack : await loadPack(selectedExamId,false,who);
        let local:ReturnType<typeof gradeLocal> | undefined;
        let note='Photo saved for server grading. Open the exam online to download the key.';
        if (ready) {
          try {
            const png=await Images.manipulateAsync(frame.uri,[],{format:Images.SaveFormat.PNG,base64:true});
            local=gradeLocal(png.base64 || '',ready);
          } catch (err:any) { note=err.message || 'Check the pending photo.'; }
        }
        const queued=await omrOfflineQueue.enqueueScan({omrExamId:selectedExamId,batchId:activeBatchId,
          keyId:ready?.key.id,clientScanId:clientId,imageBase64,...local,note:local?undefined:note},who);
        lastCapturedSheetRef.current=queued.sheetId || qr?.sid || '';
        setGuidanceMsg(local ? `Saved · provisional ${local.score}/${local.maximum} · ${local.flags.length} flagged. Open cloud for details.` : `Saved · ${note}`);
        setGuidanceType(local && !local.flags.length ? 'success':'warning');
        setBatchCount(prev=>prev+1);
        return;
      }

      lastCapturedSheetRef.current = result.sheetId;
      setBatchCount((prev) => prev + 1);
      if (result.status === 'REVIEW_REQUIRED') {
        setReviewCount((prev) => prev + 1);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setPreviewScan(result);
        setShowPreviewModal(true);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (batchMode) {
          setGuidanceMsg(`Scanned ${result.sheetId}. Ready for next sheet.`);
          setGuidanceType('success');
          autoNextTimerRef.current = setTimeout(() => {
            setGuidanceMsg('Align the next sheet');
            setGuidanceType('info');
          }, 900);
        } else {
          setPreviewScan(result);
          setShowPreviewModal(true);
        }
      }
    } catch (err: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (err.statusCode === 409 && err.code === 'DUPLICATE_SHEET') {
        setGuidanceMsg('Duplicate OMR sheet');
        setGuidanceType('warning');
        setPreviewScan({
          scanId: '',
          sheetId: qr?.sid || '',
          status: 'DUPLICATE',
          overallConfidence: 0,
          detectedRollNumber: null,
          evaluation: { totalScore: 0, maxPossibleScore: 0, percentage: 0, correctCount: 0, wrongCount: 0, blankCount: 0, multipleCount: 0 },
          quality: { status: 'WARNING', guidance: 'This sheet was already scanned.' },
          answers: [],
        } as any);
        setShowPreviewModal(true);
      } else {
        setGuidanceMsg(err.message || 'Unable to save. Keep this sheet and retry.');
        setGuidanceType('warning');
        if (opts?.auto && qr) lastCapturedSheetRef.current=qr.sid;
      }
    } finally {
      captureLockRef.current = false;
      setIsCapturing(false);
    }
  }, [isCapturing, selectedExamId, batchMode, activeBatchId, pack, previewScan]);

  const handleNextSheet = useCallback(() => {
    if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current);
    setShowPreviewModal(false);
    setPreviewScan(null);
    setGuidanceMsg('Ready for next sheet. Align in frame.');
    setGuidanceType('info');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  useEffect(() => {
    if (!selectedExamId) return;
    let current = true;
    detectedQrRef.current=null;
    lastCapturedSheetRef.current='';
    setPack(null);
    setBatch(null);
    setBatchCount(0);
    setReviewCount(0);
    setPackMessage('Checking offline availability…');
    (async()=>{
      const who=await omrService.queueIdentity();
      const connected=await online();
      const saved=await loadPack(selectedExamId,connected,who);
      if(!current) return;
      setPack(saved);
      setPackMessage(saved ? `Offline ready · key v${saved.key.version} · ${saved.roster.length} named sheets` : 'Photo capture only · download key online');
      if(params.examId===selectedExamId && params.batchId) setBatch({exam:selectedExamId,id:params.batchId});
      else if(connected){
        const res=await omrService.startBatch({omr_exam_id:selectedExamId,name:`Batch ${new Date().toLocaleTimeString()}`});
        if(current && res.data?.id) setBatch({exam:selectedExamId,id:res.data.id});
      }
    })().catch(error=>{if(current) setPackMessage(error.message);});
    return ()=>{current=false;};
  }, [selectedExamId,params.examId,params.batchId]);

  useEffect(() => {
    if (autoCaptureTimerRef.current) clearTimeout(autoCaptureTimerRef.current);
    autoCaptureTimerRef.current = setInterval(() => {
      const qr = detectedQrRef.current;
      if (!qr || qr.eid !== selectedExamId || isCapturing || showPreviewModal || showPending || showExamPicker || !selectedExamId) return;
      if (lastCapturedSheetRef.current === qr.sid) return;
      if (Date.now() - qr.last > 1200) return;
      if (Date.now() - qr.at < 700) return;
      handleCapture({ auto: true }).catch(() => {});
    }, 250);
    return () => {
      if (autoCaptureTimerRef.current) clearInterval(autoCaptureTimerRef.current);
    };
  }, [handleCapture, isCapturing, selectedExamId, showPreviewModal, showPending, showExamPicker]);

  if (!permission) {
    return (
      <View style={styles.centerRoot}>
        <ActivityIndicator size="large" color="#3B82F6" />
        <Text style={styles.loadingText}>Initializing OMR Camera...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centerRoot}>
        <Ionicons name="camera-outline" size={60} color="#EF4444" />
        <Text style={styles.permissionTitle}>Camera Access Required</Text>
        <Text style={styles.permissionSub}>
          SchoolIMS OMR scanner requires high-resolution camera access to detect and evaluate bubble sheets.
        </Text>
        <TouchableOpacity style={styles.grantBtn} onPress={requestPermission}>
          <Text style={styles.grantBtnText}>Grant Camera Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <TourTarget id="screen.staff-omr-scanner.overview" native><TourTarget id="screen.staff-omr-scanner.workspace" native><View style={styles.root}>
      <StatusBar barStyle="light-content" />

      {/* Live Camera Feed */}
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={onBarcodeScanned}
      />

      {/* Viewfinder Reticle & Guidance Overlay */}
      <SafeAreaView style={styles.overlayContainer} edges={['top', 'bottom']}>
        {/* Top Header Bar */}
        <View style={styles.topBar}>
          <Pressable style={styles.circleBtn} onPress={() => router.back()}>
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>

          <Pressable disabled={isCapturing} style={styles.examPickerChip} onPress={() => setShowExamPicker(true)}>
            <Ionicons name="clipboard-outline" size={14} color="#38BDF8" />
            <Text style={styles.examPickerText} numberOfLines={1}>
              {exams.find((e) => e.id === selectedExamId)?.title || 'Select OMR Exam'}
            </Text>
          </Pressable>

          <View style={styles.topRightActions}>
            <Pressable accessibilityLabel="Pending photos and offline exports" disabled={isCapturing} onPress={()=>setShowPending(true)} style={styles.offlineBadge}>
              <Ionicons name="cloud-offline" size={16} color="#F59E0B" />
              <Text style={styles.offlineText}>{offlinePendingCount}</Text>
            </Pressable>
            <Pressable
              style={[styles.circleBtn, torch && styles.torchActive]}
              onPress={() => setTorch((prev) => !prev)}
            >
              <Ionicons name={torch ? 'flash' : 'flash-outline'} size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        {/* Real-time Guidance Banner */}
        <View style={[styles.guidanceBanner, guidanceType === 'success' ? styles.guidanceSuccess : (guidanceType === 'warning' ? styles.guidanceWarning : null)]}>
          <Ionicons
            name={guidanceType === 'success' ? 'checkmark-circle' : (guidanceType === 'warning' ? 'alert-circle' : 'scan-outline')}
            size={16}
            color="#FFFFFF"
          />
          <Text style={styles.guidanceText}>{guidanceMsg}</Text>
        </View>

        {/* Viewfinder Reticle Area */}
        <View style={styles.viewfinderContainer}>
          <View style={styles.viewfinderFrame}>
            {/* 4 Corner Markers Indicators */}
            <View style={[styles.cornerBracket, styles.bracketTL]} />
            <View style={[styles.cornerBracket, styles.bracketTR]} />
            <View style={[styles.cornerBracket, styles.bracketBL]} />
            <View style={[styles.cornerBracket, styles.bracketBR]} />

            {/* Target Reticle Crosshairs */}
            <View style={styles.centerTarget}>
              <View style={styles.centerDot} />
            </View>

            {/* Alignment Guide Text */}
            <Text style={styles.frameGuideText}>{packMessage} • Keep all four squares visible</Text>
          </View>
        </View>

        {/* Bottom Control Bar */}
        <View style={styles.bottomBar}>
          {/* Batch Mode Toggle */}
          <Pressable
            style={[styles.modeToggleBtn, batchMode && styles.modeToggleActive]}
            onPress={() => setBatchMode((prev) => !prev)}
          >
            <Ionicons name="layers-outline" size={16} color={batchMode ? '#38BDF8' : '#94A3B8'} />
            <Text style={[styles.modeToggleText, batchMode && styles.modeToggleTextActive]}>
              {batchMode ? `BATCH: ${batchCount}` : 'SINGLE'}
            </Text>
          </Pressable>

          {/* Shutter Capture Button */}
          <TouchableOpacity
            style={[styles.shutterOuter, isCapturing && styles.shutterDisabled]}
            disabled={isCapturing}
            onPress={() => void handleCapture()}
          >
            <View style={styles.shutterInner}>
              {isCapturing ? (
                <ActivityIndicator size="small" color="#0F172A" />
              ) : (
                <View style={styles.shutterCore} />
              )}
            </View>
          </TouchableOpacity>

          {/* Review Shortcut / Stats */}
          <Pressable
            style={styles.reviewShortcutBtn}
            onPress={() => router.push({pathname:'/staff/omr-review',params:{examId:selectedExamId}} as any)}
          >
            <Ionicons name="stats-chart" size={18} color="#FFFFFF" />
            {reviewCount > 0 && (
              <View style={styles.reviewBadge}>
                <Text style={styles.reviewBadgeText}>{reviewCount}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </SafeAreaView>

      {showPending && <PendingSheets examId={selectedExamId} close={()=>setShowPending(false)}/>}
      <Modal visible={showExamPicker} transparent animationType="fade" onRequestClose={() => setShowExamPicker(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalHeaderTitle}>Select OMR exam</Text>
            <TourScrollView style={{ maxHeight: 320, marginTop: 12 }}>
              {exams.map((exam) => (
                <TouchableOpacity
                  key={exam.id}
                  style={[styles.examPickerChip, { marginBottom: 8, width: '100%' }]}
                  onPress={() => {
                    setSelectedExamId(exam.id);
                    setShowExamPicker(false);
                  }}
                >
                  <Text style={styles.examPickerText}>{exam.title}</Text>
                </TouchableOpacity>
              ))}
              {exams.length === 0 && (
                <Text style={styles.permissionSub}>No OMR exams are configured yet.</Text>
              )}
            </TourScrollView>
            <TouchableOpacity style={styles.nextSheetBtn} onPress={() => setShowExamPicker(false)}>
              <Text style={styles.nextSheetBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Result Preview & Fast-Forward Modal */}
      <Modal visible={showPreviewModal} transparent animationType="fade" onRequestClose={handleNextSheet}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            {/* Status Header */}
            <View style={[styles.modalHeader, previewScan?.status !== 'PROCESSED' ? styles.headerWarning : styles.headerSuccess]}>
              <Ionicons
                name={previewScan?.status !== 'PROCESSED' ? 'warning' : 'checkmark-circle'}
                size={28}
                color="#FFFFFF"
              />
              <View style={styles.modalHeaderTextWrap}>
                <Text style={styles.modalHeaderTitle}>
                  {previewScan?.status === 'DUPLICATE' ? 'Already scanned' : previewScan?.status === 'REVIEW_REQUIRED' ? 'Review Required' : 'Evaluation Successful'}
                </Text>
                <Text style={styles.modalHeaderSub}>
                  Sheet: {previewScan?.sheetId} • Roll: {previewScan?.detectedRollNumber || 'Unidentified'}
                </Text>
              </View>
            </View>

            {previewScan?.status === 'DUPLICATE' ?
              <Text style={{color:'#9A3412',padding:16}}>Check the original sheet. Only an unfinalized capture of this same student can be replaced.</Text> : <>
            <View style={styles.scoreRow}>
              <View style={styles.scoreBox}>
                <Text style={styles.scoreValue}>
                  {previewScan?.evaluation?.totalScore ?? 0}
                  <Text style={styles.scoreMax}> / {previewScan?.evaluation?.maxPossibleScore ?? 0}</Text>
                </Text>
                <Text style={styles.scoreLabel}>Score</Text>
              </View>

              <View style={styles.dividerV} />

              <View style={styles.scoreBox}>
                <Text style={[styles.scoreValue, { color: '#10B981' }]}>
                  {previewScan?.evaluation?.percentage ?? 0}%
                </Text>
                <Text style={styles.scoreLabel}>Percentage</Text>
              </View>

              <View style={styles.dividerV} />

              <View style={styles.scoreBox}>
                <Text style={[styles.scoreValue, { color: '#38BDF8' }]}>
                  {previewScan?.overallConfidence ?? 0}%
                </Text>
                <Text style={styles.scoreLabel}>Confidence</Text>
              </View>
            </View>

            {/* Answer Breakdown Pills */}
            <View style={styles.breakdownRow}>
              <View style={[styles.pill, { backgroundColor: '#ECFDF5' }]}>
                <Text style={[styles.pillText, { color: '#059669' }]}>
                  ✓ {previewScan?.evaluation?.correctCount ?? 0} Correct
                </Text>
              </View>
              <View style={[styles.pill, { backgroundColor: '#FEF2F2' }]}>
                <Text style={[styles.pillText, { color: '#DC2626' }]}>
                  ✕ {previewScan?.evaluation?.wrongCount ?? 0} Wrong
                </Text>
              </View>
              <View style={[styles.pill, { backgroundColor: '#F1F5F9' }]}>
                <Text style={[styles.pillText, { color: '#64748B' }]}>
                  ○ {previewScan?.evaluation?.blankCount ?? 0} Blank
                </Text>
              </View>
            </View>

            </>}
            {/* Action Buttons */}
            <View style={styles.modalActions}>
              {previewScan?.status === 'DUPLICATE' && !!previewScan.sheetId && (
                <TouchableOpacity
                  style={styles.reviewBtn}
                  onPress={() => handleCapture({ replaceExisting: true })}
                >
                  <Text style={styles.reviewBtnText}>Replace Scan</Text>
                </TouchableOpacity>
              )}

              {previewScan?.status === 'REVIEW_REQUIRED' && (
                <TouchableOpacity
                  style={styles.reviewBtn}
                  onPress={() => {
                    setShowPreviewModal(false);
                    router.push({
                      pathname: '/staff/omr-review',
                      params: { scanId: previewScan?.scanId, examId:selectedExamId },
                    } as any);
                  }}
                >
                  <Text style={styles.reviewBtnText}>Inspect Ambiguities</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.nextSheetBtn} onPress={handleNextSheet}>
                <Text style={styles.nextSheetBtnText}>
                  {batchMode ? 'Next Sheet ➔' : 'Done'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View></TourTarget></TourTarget>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  centerRoot: { flex: 1, backgroundColor: '#0B0F19', alignItems: 'center', justifyContent: 'center', padding: 24 },
  loadingText: { color: '#94A3B8', marginTop: 14, fontSize: 14 },
  permissionTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginTop: 16 },
  permissionSub: { color: '#94A3B8', fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  grantBtn: { backgroundColor: '#2563EB', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10, marginTop: 24 },
  grantBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },

  overlayContainer: { flex: 1, justifyContent: 'space-between' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  torchActive: {
    backgroundColor: '#F59E0B',
    borderColor: '#F59E0B',
  },
  examPickerChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    marginHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  examPickerText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', marginLeft: 6 },
  topRightActions: { flexDirection: 'row', alignItems: 'center' },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    marginRight: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  offlineText: { color: '#F59E0B', fontSize: 11, fontWeight: '700', marginLeft: 4 },

  guidanceBanner: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  guidanceSuccess: { backgroundColor: 'rgba(16, 185, 129, 0.85)', borderColor: '#10B981' },
  guidanceWarning: { backgroundColor: 'rgba(245, 158, 11, 0.85)', borderColor: '#F59E0B' },
  guidanceText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600', marginLeft: 8 },

  viewfinderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  viewfinderFrame: {
    width: SCREEN_WIDTH * 0.86,
    height: SCREEN_WIDTH * 0.86 * 1.38, // A4 aspect ratio representation
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 16,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerBracket: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#38BDF8',
  },
  bracketTL: { top: -2, left: -2, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 },
  bracketTR: { top: -2, right: -2, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 },
  bracketBL: { bottom: -2, left: -2, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 10 },
  bracketBR: { bottom: -2, right: -2, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 10 },

  centerTarget: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#38BDF8' },
  frameGuideText: {
    position: 'absolute',
    bottom: 12,
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },

  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  modeToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  modeToggleActive: { borderColor: '#38BDF8' },
  modeToggleText: { color: '#94A3B8', fontSize: 12, fontWeight: '700', marginLeft: 6 },
  modeToggleTextActive: { color: '#38BDF8' },

  shutterOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterDisabled: { opacity: 0.5 },
  shutterInner: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterCore: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#0F172A',
  },

  reviewShortcutBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    position: 'relative',
  },
  reviewBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  reviewBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },

  // Modal styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerSuccess: { backgroundColor: '#059669' },
  headerWarning: { backgroundColor: '#D97706' },
  modalHeaderTextWrap: { marginLeft: 12 },
  modalHeaderTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  modalHeaderSub: { color: 'rgba(255, 255, 255, 0.85)', fontSize: 12, marginTop: 2 },

  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 20,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  scoreBox: { alignItems: 'center' },
  scoreValue: { fontSize: 22, fontWeight: '800', color: '#0F172A' },
  scoreMax: { fontSize: 13, fontWeight: '500', color: '#64748B' },
  scoreLabel: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 4 },
  dividerV: { width: 1, height: 32, backgroundColor: '#CBD5E1' },

  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 },
  pillText: { fontSize: 12, fontWeight: '700' },

  modalActions: {
    flexDirection: 'row',
    padding: 16,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  reviewBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewBtnText: { color: '#334155', fontWeight: '700', fontSize: 13 },
  nextSheetBtn: {
    flex: 2,
    backgroundColor: '#0F172A',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextSheetBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
