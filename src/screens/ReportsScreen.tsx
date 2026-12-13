import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Period, exportRows, periodSummary, totalsByCategory, totalsByMonth } from '../lib/db';
import { CategoryDonut, MonthBars } from '../components/Charts';
import { Button, Card, Chip, Empty, Icon, brl, useTheme } from '../components/ui';
import { useBook } from '../BookContext';

type Key = 'month' | 'lastMonth' | 'year' | 'last12' | 'all';
const LABELS: Record<Key, string> = {
  month: 'This month',
  lastMonth: 'Last month',
  year: 'This year',
  last12: 'Last 12 months',
  all: 'All time',
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function periodFor(k: Key): Period {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (k) {
    case 'month':
      return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 1)) };
    case 'lastMonth':
      return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 1)) };
    case 'year':
      return { from: iso(new Date(y, 0, 1)), to: iso(new Date(y + 1, 0, 1)) };
    case 'last12':
      return { from: iso(new Date(y, m - 11, 1)), to: iso(new Date(y, m + 1, 1)) };
    default:
      return { from: '0000-01-01', to: '9999-12-31' };
  }
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export default function ReportsScreen() {
  const { colors, styles } = useTheme();
  const { bookId, name } = useBook();
  const { width } = useWindowDimensions();
  const [key, setKey] = useState<Key>('month');
  const [byCat, setByCat] = useState<{ category: string; total: number }[]>([]);
  const [byMonth, setByMonth] = useState<{ month: string; total: number }[]>([]);
  const [summary, setSummary] = useState<{ total: number; count: number }>({ total: 0, count: 0 });
  const [exporting, setExporting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const p = periodFor(key);
      totalsByCategory(bookId, p).then(setByCat);
      totalsByMonth(bookId, key === 'month' || key === 'lastMonth' ? periodFor('last12') : p).then(setByMonth);
      periodSummary(bookId, p).then((s) => setSummary({ total: s?.total ?? 0, count: s?.count ?? 0 }));
    }, [bookId, key]),
  );

  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows = await exportRows(bookId, periodFor(key));
      if (!rows.length) return Alert.alert('Nothing to export for this period');
      // Semicolon separator and comma decimals: opens correctly in Excel with Brazilian/European locale.
      const header = ['Date', 'Store', 'CNPJ', 'Access key', 'Item', 'Code', 'Qty', 'Unit', 'Unit price', 'Item total', 'Category', 'Receipt total'];
      const lines = rows.map((r) =>
        [r.issued_at.slice(0, 10), r.store, r.cnpj, r.access_key ? `'${r.access_key}` : '', r.item, r.code, r.qty, r.unit, r.unit_price, r.item_total, r.category ?? 'Uncategorized', r.receipt_total]
          .map(csvCell)
          .join(';'),
      );
      const csv = '﻿' + 'sep=;\n' + [header.join(';'), ...lines].join('\r\n');
      const safe = name.replace(/[^\w-]+/g, '_');
      const file = new File(Paths.cache, `${safe}_${key}_${iso(new Date())}.csv`);
      if (file.exists) file.delete();
      file.write(csv);
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export receipts (CSV)', UTI: 'public.comma-separated-values-text' });
    } catch (e: any) {
      Alert.alert('Export failed', e?.message ?? String(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.pad}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
        {(Object.keys(LABELS) as Key[]).map((k) => (
          <Chip key={k} label={LABELS[k]} on={key === k} onPress={() => setKey(k)} />
        ))}
      </ScrollView>
      <Card style={{ backgroundColor: colors.primary, borderColor: colors.primary }}>
        <View style={[styles.row, { justifyContent: 'flex-start' }]}>
          <Icon name="calendar" size={14} color={colors.primaryText} />
          <Text style={{ color: colors.primaryText, opacity: 0.85, fontSize: 13, marginLeft: 6 }}>{LABELS[key]}</Text>
        </View>
        <Text style={{ fontSize: 32, fontWeight: '800', color: colors.primaryText, marginTop: 4 }}>{brl(summary.total)}</Text>
        <Text style={{ color: colors.primaryText, opacity: 0.85, fontSize: 13 }}>
          {summary.count} receipts{summary.count ? ` · average ${brl(summary.total / summary.count)}` : ''}
        </Text>
      </Card>
      {byCat.length === 0 ? (
        <Empty icon="chart" text="No receipts in this period." />
      ) : (
        <>
          <Card>
            <Text style={styles.h2}>By category</Text>
            <CategoryDonut data={byCat} />
          </Card>
          {byMonth.length > 1 && (
            <Card>
              <Text style={styles.h2}>By month</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <MonthBars data={byMonth} width={width - 64} />
              </ScrollView>
            </Card>
          )}
        </>
      )}
      <Button title="Export to Excel (CSV)" icon="download" onPress={exportCsv} loading={exporting} />
    </ScrollView>
  );
}
