import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { listScanJobs, ScanJob, ParsedReceipt } from '../lib/db';
import { removeScanJob, retryScanJob } from '../lib/scanQueue';
import { Button, Card, Empty, useTheme } from '../components/ui';
import type { RootStackParamList } from '../navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'ScanQueue'>;

const statusLabels: Record<ScanJob['status'], string> = {
  queued: 'Waiting',
  processing: 'Reading photo…',
  ready: 'Ready to review',
  failed: 'Failed',
};

export default function ScanQueueScreen({ route, navigation }: Props) {
  const { bookId } = route.params;
  const { colors, styles } = useTheme();
  const insets = useSafeAreaInsets();
  const [jobs, setJobs] = useState<ScanJob[]>([]);

  const refresh = useCallback(async () => {
    try {
      setJobs(await listScanJobs(bookId));
    } catch (error) {
      console.error('Could not load scan queue', error);
    }
  }, [bookId]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = async () => {
        try {
          const current = await listScanJobs(bookId);
          if (active) setJobs(current);
        } catch (error) {
          console.error('Could not load scan queue', error);
        }
      };
      void load();
      const interval = setInterval(load, 1200);
      return () => {
        active = false;
        clearInterval(interval);
      };
    }, [bookId]),
  );

  const openReview = (job: ScanJob) => {
    if (!job.parsed_json) return;
    try {
      const parsed = JSON.parse(job.parsed_json) as ParsedReceipt;
      navigation.navigate('Review', { bookId, parsed, source: job.source, queueJobId: job.id });
    } catch (error) {
      Alert.alert('Could not open scan', error instanceof Error ? error.message : String(error));
    }
  };

  const retry = async (id: number) => {
    try {
      await retryScanJob(id);
      await refresh();
    } catch (error) {
      Alert.alert('Could not retry scan', error instanceof Error ? error.message : String(error));
    }
  };

  const remove = (job: ScanJob) => {
    Alert.alert('Remove scan?', 'This will discard this queued photo and its results.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeScanJob(job.id);
            await refresh();
          } catch (error) {
            Alert.alert('Could not remove scan', error instanceof Error ? error.message : String(error));
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={[styles.pad, { paddingBottom: Math.max(insets.bottom, 16) }]}
        data={jobs}
        keyExtractor={(job) => String(job.id)}
        ListHeaderComponent={
          <Text style={[styles.muted, { marginBottom: 10 }]}>
            Photos are read one at a time. You can leave this screen while they process; results stay here until reviewed.
          </Text>
        }
        ListEmptyComponent={<Empty text="No scans in the queue. Add receipt photos from the Scan tab." />}
        renderItem={({ item }) => {
          let summary = `Scan #${item.id}`;
          if (item.parsed_json) {
            try {
              const parsed = JSON.parse(item.parsed_json) as ParsedReceipt;
              summary = parsed.store || `Receipt with ${parsed.items.length} items`;
            } catch {
              summary = `Scan #${item.id}`;
            }
          }
          return (
            <Card>
              <View style={styles.row}>
                <Text style={[styles.title, { flex: 1 }]} numberOfLines={1}>
                  {summary}
                </Text>
                <Text style={[styles.muted, { color: item.status === 'failed' ? colors.danger : colors.primary }]}>
                  {statusLabels[item.status]}
                </Text>
              </View>
              {item.error ? <Text style={{ color: colors.danger, marginTop: 6 }}>{item.error}</Text> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
                {item.status === 'ready' ? (
                  <Pressable onPress={() => openReview(item)} style={{ marginRight: 20, paddingVertical: 6 }}>
                    <Text style={{ color: colors.primary, fontWeight: '600' }}>Review receipt</Text>
                  </Pressable>
                ) : null}
                {item.status === 'failed' && item.image_uri ? (
                  <Pressable onPress={() => retry(item.id)} style={{ marginRight: 20, paddingVertical: 6 }}>
                    <Text style={{ color: colors.primary, fontWeight: '600' }}>Retry</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => remove(item)} style={{ paddingVertical: 6 }}>
                  <Text style={{ color: colors.danger, fontWeight: '600' }}>
                    {item.status === 'processing' ? 'Cancel' : 'Remove'}
                  </Text>
                </Pressable>
              </View>
            </Card>
          );
        }}
      />
      <View style={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 12) }}>
        <Button title="Back to scanning" onPress={() => navigation.goBack()} />
      </View>
    </View>
  );
}
