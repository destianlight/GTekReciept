import React, { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { saveReceipt } from '../lib/db';
import { removeScanJob } from '../lib/scanQueue';
import { autoCategorize } from '../lib/categorize';
import { Button, Card, Icon, Input, brl, fmtDate, useTheme } from '../components/ui';
import type { RootStackParamList } from '../navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Review'>;

export default function ReviewScreen({ route, navigation }: Props) {
  const { colors, styles } = useTheme();
  const { bookId, parsed, source, queueJobId } = route.params;
  const [store, setStore] = useState(parsed.store);
  const [date, setDate] = useState(parsed.issuedAt.slice(0, 10));
  const [saving, setSaving] = useState<string | null>(null);
  const itemSum = parsed.items.reduce((s, i) => s + i.total, 0);

  const save = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Alert.alert('Date must be YYYY-MM-DD');
    try {
      setSaving('Saving…');
      const issuedAt = date + parsed.issuedAt.slice(10);
      const { receiptId, itemIds } = await saveReceipt(bookId, { ...parsed, store, issuedAt }, source);
      if (queueJobId !== undefined) {
        try {
          await removeScanJob(queueJobId);
        } catch (error) {
          console.warn('Could not remove reviewed scan from queue', error);
        }
      }
      setSaving('Categorising with AI…');
      try {
        await autoCategorize(
          bookId,
          itemIds.map((id, i) => ({ id, name: parsed.items[i].name })),
        );
      } catch (e: any) {
        Alert.alert('Saved, but AI categories failed', e?.message ?? String(e));
      }
      navigation.replace('Receipt', { receiptId, bookId });
    } catch (e: any) {
      setSaving(null);
      Alert.alert('Could not save', e?.message ?? String(e));
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.pad}>
      <Card style={{ backgroundColor: colors.primary, borderColor: colors.primary }}>
        <Text style={{ color: colors.primaryText, opacity: 0.8, fontSize: 13 }}>Total paid</Text>
        <Text style={{ color: colors.primaryText, fontSize: 30, fontWeight: '800' }}>{brl(parsed.total)}</Text>
        <Text style={{ color: colors.primaryText, opacity: 0.8, fontSize: 13 }}>
          {parsed.items.length} items · issued {fmtDate(parsed.issuedAt)} · {source === 'qr' ? 'from QR' : 'from photo'}
        </Text>
      </Card>
      <Card>
        <Input label="Store" value={store} onChangeText={setStore} />
        <Input label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
        <Text style={styles.muted}>CNPJ: {parsed.cnpj ?? '—'}</Text>
        {parsed.accessKey ? (
          <Text style={[styles.muted, { marginTop: 2 }]} selectable>
            Key: {parsed.accessKey}
          </Text>
        ) : null}
        {Math.abs(itemSum - parsed.total) > 0.05 ? (
          <View style={[styles.row, { justifyContent: 'flex-start', marginTop: 8 }]}>
            <Icon name="info" size={14} color={colors.muted} />
            <Text style={[styles.muted, { marginLeft: 6, flex: 1 }]}>
              Items add up to {brl(itemSum)} (difference is discounts or rounding).
            </Text>
          </View>
        ) : null}
      </Card>
      <Text style={[styles.h2, { marginTop: 4, marginLeft: 4 }]}>Items</Text>
      <Card style={{ paddingVertical: 4 }}>
        {parsed.items.map((it, i) => (
          <View
            key={i}
            style={{ paddingVertical: 10, borderBottomWidth: i < parsed.items.length - 1 ? 1 : 0, borderBottomColor: colors.border }}
          >
            <View style={styles.row}>
              <Text style={[styles.text, { flex: 1, marginRight: 8 }]}>{it.name}</Text>
              <Text style={[styles.text, { fontWeight: '700' }]}>{brl(it.total)}</Text>
            </View>
            <Text style={styles.muted}>
              {it.qty} {it.unit ?? ''} × {brl(it.unitPrice)}
            </Text>
          </View>
        ))}
      </Card>
      <Button title="Save receipt" icon="check" onPress={save} loading={!!saving} />
      {saving ? <Text style={[styles.muted, { textAlign: 'center' }]}>{saving}</Text> : null}
      <Button title="Discard" icon="x" kind="ghost" onPress={() => navigation.goBack()} disabled={!!saving} />
    </ScrollView>
  );
}
