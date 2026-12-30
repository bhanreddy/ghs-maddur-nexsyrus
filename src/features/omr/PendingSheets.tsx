import React, { useEffect, useState } from 'react';
import { Alert, Button, Image, Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Files from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { omrOfflineQueue, type PendingSheet } from '../../services/omrOfflineQueue';
import { pendingExport } from '../../services/omrOffline';

function fail(error: Error) {
  Alert.alert('Saved scans', error.message);
}

export default function PendingSheets({ examId, close }: { examId: string; close: () => void }) {
  const [rows, setRows] = useState<PendingSheet[]>([]);
  const [photo, setPhoto] = useState<{ id: string; uri: string }>();
  const [busy, setBusy] = useState(false);
  const [legacy, setLegacy] = useState(0);
  const selected = rows.filter((row) => row.omrExamId === examId);
  useEffect(() => {
    const refresh = () => {
      omrOfflineQueue.pending().then(setRows).catch(fail);
    };
    refresh();
    omrOfflineQueue.legacyCount().then(setLegacy).catch(fail);
    return omrOfflineQueue.addListener(refresh);
  }, []);
  async function sync() {
    setBusy(true);
    try {
      const result = await omrOfflineQueue.syncQueue();
      Alert.alert(
        'Sync receipts',
        `${result.synced} accepted · ${result.failed} still pending. Check review for flagged sheets.`,
      );
    } catch (err: any) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }
  async function share(format: 'csv' | 'pdf') {
    try {
      const data = pendingExport(selected, format);
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is unavailable on this device.');
      const uri =
        format === 'pdf'
          ? (await Print.printToFileAsync({ html: data })).uri
          : Files.cacheDirectory + `pending-${examId}.csv`;
      if (format === 'csv') await Files.writeAsStringAsync(uri, data);
      await Sharing.shareAsync(uri, { mimeType: format === 'csv' ? 'text/csv' : 'application/pdf' });
    } catch (err: any) {
      fail(err);
    }
  }
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, padding: 18, backgroundColor: 'white' }}>
        <Button title="Back to camera" onPress={close} />
        <Text style={{ fontSize: 21, fontWeight: '700', marginVertical: 10 }}>
          Pending sheets · {rows.length}
        </Text>
        <Text>
          Scores are provisional until the server checks the photo. Export covers this exam only (
          {selected.length}).
        </Text>
        {!!legacy && (
          <Text style={{ color: '#993800' }}>
            {legacy} older captures have no owner information. Retain this device and reconcile the originals
            before rescanning.
          </Text>
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginVertical: 10 }}>
          <Button disabled={busy || !rows.length} title={busy ? 'Syncing…' : 'Retry all'} onPress={sync} />
          <Button title="CSV" disabled={!selected.length} onPress={() => share('csv')} />
          <Button title="PDF" disabled={!selected.length} onPress={() => share('pdf')} />
        </View>
        <ScrollView>
          {rows.map((row) => {
            const id = row.clientScanId;
            return (
              <View
                key={id}
                style={{ paddingVertical: 14, borderBottomColor: '#CBD5E1', borderBottomWidth: 1 }}
              >
                <Text style={{ fontSize: 16, fontWeight: '700' }}>
                  {row.omrExamId === examId ? 'Current exam' : row.omrExamId} · Roll {row.roll ?? '—'}{' '}
                  {row.section} ·{' '}
                  {row.score == null
                    ? 'Awaiting grading'
                    : `${row.score}/${row.maximum} (v${row.keyVersion})`}
                </Text>
                <Text selectable>
                  {id} · {row.retryCount} retries
                </Text>
                {!!(row.error || row.note) && (
                  <Text style={{ color: '#993800' }}>{row.error || row.note}</Text>
                )}
                {row.readings
                  ?.filter((a) => row.flags?.includes(a.questionNumber))
                  .map((a) => (
                    <Text key={a.questionNumber}>
                      Review Q{a.questionNumber} ·{' '}
                      {Object.entries(a.allOptions)
                        .map(([opt, value]) => `${opt} ${Math.round(value.fillRatio * 100)}%`)
                        .join(' · ')}
                    </Text>
                  ))}
                {photo?.id === id && (
                  <Image
                    accessibilityLabel="Pending sheet"
                    source={{ uri: photo.uri }}
                    resizeMode="contain"
                    style={{ height: 460, width: '100%' }}
                  />
                )}
                <Button
                  title={photo?.id === id ? 'Hide photo' : 'Inspect original'}
                  onPress={() =>
                    photo?.id === id
                      ? setPhoto(undefined)
                      : omrOfflineQueue
                          .photo(id)
                          .then((raw) => setPhoto({ id, uri: 'data:image/jpeg;base64,' + raw }))
                          .catch(fail)
                  }
                />
                {!!row.error && (
                  <Button
                    title="Discard failed capture"
                    color="#AB291C"
                    disabled={busy}
                    onPress={() =>
                      Alert.alert(
                        'Remove this unsynced photo?',
                        'Only discard after reconciling or recapturing the original sheet.',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Discard',
                            style: 'destructive',
                            onPress: () => omrOfflineQueue.discard(id).catch(fail),
                          },
                        ],
                      )
                    }
                  />
                )}
              </View>
            );
          })}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
