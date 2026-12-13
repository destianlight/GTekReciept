import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { listScanJobs } from '../lib/db';
import { subscribeScanQueue } from '../lib/scanQueue';
import { Icon, useTheme } from './ui';

type Counts = { total: number; ready: number; failed: number };

/**
 * Header button for the scan queue. Hidden while the queue is empty.
 * Green count = photos ready to review, red = something failed, grey = still reading.
 */
export function QueueBadge({ bookId, onPress }: { bookId: number; onPress: () => void }) {
  const { colors } = useTheme();
  const [counts, setCounts] = useState<Counts>({ total: 0, ready: 0, failed: 0 });

  const refresh = useCallback(() => {
    listScanJobs(bookId)
      .then((jobs) =>
        setCounts({
          total: jobs.length,
          ready: jobs.filter((j) => j.status === 'ready').length,
          failed: jobs.filter((j) => j.status === 'failed').length,
        }),
      )
      .catch((error) => console.error('Could not load scan queue count', error));
  }, [bookId]);

  // Every queue change goes through scanQueue.ts, which notifies subscribers.
  useEffect(() => {
    refresh();
    return subscribeScanQueue(refresh);
  }, [refresh]);

  if (counts.total === 0) return null;

  const bg = counts.failed > 0 ? colors.danger : counts.ready > 0 ? colors.primary : colors.muted;
  const label = counts.total > 99 ? '99+' : String(counts.total);

  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityLabel={`Scan queue, ${counts.total} photos`}
      style={({ pressed }) => ({ padding: 4, marginRight: 14, opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name="receipt" size={22} color={colors.text} />
      <View
        style={{
          position: 'absolute',
          top: -2,
          right: -6,
          minWidth: 18,
          height: 18,
          paddingHorizontal: 4,
          borderRadius: 9,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: colors.bg, fontSize: 11, fontWeight: '800' }}>{label}</Text>
      </View>
    </Pressable>
  );
}
