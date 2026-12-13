import React, { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { saveReceipt } from '../lib/db';
import { autoCategorize } from '../lib/categorize';
import { Button, Card, Input, brl, fmtDate, styles } from '../components/ui';
import type { RootStackParamList } from '../navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Review'>;

export default function ReviewScreen({ route, navigation }: Props) {
  const { bookId, parsed, source } = route.params;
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
      <Card>
        <Input label="Store" value={store} onChangeText={setStore} />
        <Input label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
        <Text style={styles.muted}>CNPJ: {parsed.cnpj ?? '—'}</Text>
        {parsed.accessKey ? <Text style={styles.muted}>Key: {parsed.accessKey}</Text> : null}
        <View style={[styles.row, { marginTop: 8 }]}>
          <Text style={styles.title}>Total paid</Text>
          <Text style={styles.title}>{brl(parsed.total)}</Text>
        </View>
        {Math.abs(itemSum - parsed.total) > 0.05 ? (
          <Text style={styles.muted}>Items add up to {brl(itemSum)} (difference is discounts or rounding).</Text>
        ) : null}
      </Card>
      <Text style={[styles.h2, { marginTop: 6 }]}>{parsed.items.length} items</Text>
      {parsed.items.map((it, i) => (
        <Card key={i} style={{ paddingVertical: 10 }}>
          <View style={styles.row}>
            <Text style={{ flex: 1, marginRight: 8 }}>{it.name}</Text>
            <Text style={{ fontWeight: '600' }}>{brl(it.total)}</Text>
          </View>
          <Text style={styles.muted}>
            {it.qty} {it.unit ?? ''} × {brl(it.unitPrice)}
          </Text>
        </Card>
      ))}
      <Button title="Save receipt" onPress={save} loading={!!saving} />
      {saving ? <Text style={[styles.muted, { textAlign: 'center' }]}>{saving}</Text> : null}
      <Button title="Discard" kind="secondary" onPress={() => navigation.goBack()} disabled={!!saving} />
      <Text style={[styles.muted, { textAlign: 'center', marginTop: 4 }]}>Issued {fmtDate(parsed.issuedAt)}</Text>
    </ScrollView>
  );
}
