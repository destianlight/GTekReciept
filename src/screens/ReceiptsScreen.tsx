import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Period, listReceipts, Receipt } from '../lib/db';
import { PERIOD_KEYS, PERIOD_LABELS, PeriodKey, customPeriod, periodFor } from '../lib/periods';
import { Card, Chip, Empty, Icon, IconBubble, brl, fmtDate, useTheme } from '../components/ui';
import { useBook } from '../BookContext';
import type { RootStackParamList } from '../navigation';

type Row = Receipt & { item_count: number };
type Filter = { key: PeriodKey } | { key: 'custom'; from: Date; to: Date };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthTitle = (isoDate: string) => `${MONTHS[Number(isoDate.slice(5, 7)) - 1] ?? '?'} ${isoDate.slice(0, 4)}`;
const shortDay = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

/**
 * Opens Android's date picker and resolves the picked day, or null if dismissed.
 * Uses the default design: the Material 3 design crashes unless the app theme is Material 3.
 */
const pickDay = (okLabel: string, value: Date, minimumDate?: Date) =>
  new Promise<Date | null>((resolve) => {
    try {
      DateTimePickerAndroid.open({
        value,
        mode: 'date',
        minimumDate,
        maximumDate: new Date(),
        positiveButton: { label: okLabel },
        onChange: (event, date) => resolve(event.type === 'set' && date ? date : null),
        onError: () => resolve(null),
      });
    } catch {
      resolve(null);
    }
  });

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function ReceiptsScreen() {
  const { colors, styles } = useTheme();
  const { bookId } = useBook();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [filter, setFilter] = useState<Filter>({ key: 'month' });
  const [rows, setRows] = useState<Row[]>([]);

  const period: Period = useMemo(
    () => (filter.key === 'custom' ? customPeriod(filter.from, filter.to) : periodFor(filter.key)),
    [filter],
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      listReceipts(bookId, period)
        .then((r) => {
          if (active) setRows(r);
        })
        .catch((error) => console.error('Could not load receipts', error));
      return () => {
        active = false;
      };
    }, [bookId, period]),
  );

  const sections = useMemo(() => {
    const byMonth = new Map<string, { title: string; total: number; data: Row[] }>();
    for (const r of rows) {
      const key = r.issued_at.slice(0, 7);
      let section = byMonth.get(key);
      if (!section) {
        section = { title: monthTitle(r.issued_at), total: 0, data: [] };
        byMonth.set(key, section);
      }
      section.total += r.total;
      section.data.push(r);
    }
    return [...byMonth.values()];
  }, [rows]);

  const total = rows.reduce((s, r) => s + r.total, 0);

  const pickCustom = async () => {
    const today = new Date();
    const startDefault = filter.key === 'custom' ? filter.from : new Date(today.getFullYear(), today.getMonth(), 1);
    const from = await pickDay('Set start', startDefault);
    if (!from) return;
    // Let the first dialog close before opening the second.
    await wait(300);
    const to = await pickDay('Set end', filter.key === 'custom' && filter.to >= from ? filter.to : today, from);
    if (!to) return;
    setFilter({ key: 'custom', from, to });
  };

  const customLabel = filter.key === 'custom' ? `${shortDay(filter.from)} – ${shortDay(filter.to)}` : 'Custom…';
  const periodName = filter.key === 'custom' ? 'these dates' : PERIOD_LABELS[filter.key].toLowerCase();

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: 12, paddingBottom: 4 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16 }}>
          {PERIOD_KEYS.map((k) => (
            <Chip key={k} label={PERIOD_LABELS[k]} on={filter.key === k} onPress={() => setFilter({ key: k })} />
          ))}
          <Chip label={customLabel} icon="calendar" on={filter.key === 'custom'} onPress={pickCustom} />
        </ScrollView>
      </View>
      <SectionList
        contentContainerStyle={[styles.pad, { paddingTop: 8 }]}
        sections={sections}
        keyExtractor={(r) => String(r.id)}
        stickySectionHeadersEnabled={false}
        initialNumToRender={15}
        ListHeaderComponent={
          rows.length > 0 ? (
            <View style={[styles.row, { marginBottom: 4, paddingHorizontal: 4 }]}>
              <Text style={styles.muted}>
                {rows.length} {rows.length === 1 ? 'receipt' : 'receipts'}
              </Text>
              <Text style={[styles.muted, { fontWeight: '700' }]}>{brl(total)}</Text>
            </View>
          ) : undefined
        }
        renderSectionHeader={({ section }) => (
          <View style={[styles.row, { marginTop: 14, marginBottom: 8, paddingHorizontal: 4 }]}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{section.title}</Text>
            <Text style={[styles.muted, { fontWeight: '600' }]}>{brl(section.total)}</Text>
          </View>
        )}
        ListEmptyComponent={
          <Empty
            icon="scan"
            text={
              filter.key === 'all'
                ? 'No receipts yet. Open the Scan tab and point the camera at the NFC-e QR code.'
                : `No receipts for ${periodName}. Pick another period above.`
            }
          />
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => nav.navigate('Receipt', { receiptId: item.id, bookId })} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
              <IconBubble name="bag" />
              <View style={{ flex: 1 }}>
                <View style={styles.row}>
                  <Text style={[styles.title, { flex: 1, marginRight: 8 }]} numberOfLines={1}>
                    {item.store}
                  </Text>
                  <Text style={[styles.title, { color: colors.primary }]}>{brl(item.total)}</Text>
                </View>
                <View style={[styles.row, { justifyContent: 'flex-start', marginTop: 4 }]}>
                  <Icon name="calendar" size={13} color={colors.muted} />
                  <Text style={[styles.muted, { marginLeft: 4, marginRight: 10 }]}>{fmtDate(item.issued_at)}</Text>
                  <Text style={[styles.muted, { marginRight: 10 }]}>{item.item_count} items</Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{item.source === 'qr' ? 'QR' : item.source === 'photo' ? 'PHOTO' : 'MANUAL'}</Text>
                  </View>
                </View>
              </View>
            </Card>
          </Pressable>
        )}
      />
    </View>
  );
}
