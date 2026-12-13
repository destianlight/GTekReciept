import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ItemFields, ParsedReceipt, saveReceipt } from '../lib/db';
import { removeScanJob } from '../lib/scanQueue';
import { autoCategorize } from '../lib/categorize';
import { Button, Card, Icon, Input, brl, fmtDate, useTheme } from '../components/ui';
import type { RootStackParamList } from '../navigation';
import { ItemEditor, amountText, parseAmount } from '../components/ItemEditor';

type ParsedItem = ParsedReceipt['items'][number];
const toFields = (it: ParsedItem): ItemFields => ({ name: it.name, qty: it.qty, unit: it.unit, unitPrice: it.unitPrice, total: it.total });

type Props = NativeStackScreenProps<RootStackParamList, 'Review'>;

export default function ReviewScreen({ route, navigation }: Props) {
  const { colors, styles } = useTheme();
  const { bookId, parsed, source, queueJobId } = route.params;
  const [store, setStore] = useState(parsed.store);
  const [date, setDate] = useState(parsed.issuedAt.slice(0, 10));
  const [saving, setSaving] = useState<string | null>(null);
  // Photo scans are read by AI and can be wrong, so their items and total are editable.
  // QR receipts come straight from SEFAZ and stay as they are.
  const editable = source === 'photo';
  const [items, setItems] = useState<ParsedItem[]>(parsed.items);
  const [totalText, setTotalText] = useState(amountText(parsed.total));
  const [editing, setEditing] = useState<{ index: number | null } | null>(null);
  const total = editable ? parseAmount(totalText) : parsed.total;
  const itemSum = items.reduce((s, i) => s + i.total, 0);

  const saveItem = (f: ItemFields) => {
    if (!editing) return;
    setItems((current) => {
      if (editing.index === null) return [...current, { ...f, code: null }];
      return current.map((it, i) => (i === editing.index ? { ...it, ...f } : it));
    });
    setEditing(null);
  };
  const deleteItemAt = (index: number) =>
    Alert.alert('Delete item?', items[index]?.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setItems((current) => current.filter((_, i) => i !== index));
          setEditing(null);
        },
      },
    ]);

  const save = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Alert.alert('Date must be YYYY-MM-DD');
    if (!Number.isFinite(total)) return Alert.alert('Check the total paid', 'Type an amount like 123,45.');
    if (items.length === 0) return Alert.alert('No items', 'Add at least one item before saving.');
    try {
      setSaving('Saving…');
      const issuedAt = date + parsed.issuedAt.slice(10);
      const { receiptId, itemIds } = await saveReceipt(bookId, { ...parsed, store, issuedAt, total, items }, source);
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
          itemIds.map((id, i) => ({ id, name: items[i].name })),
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
        <Text style={{ color: colors.primaryText, fontSize: 30, fontWeight: '800' }}>{Number.isFinite(total) ? brl(total) : '—'}</Text>
        <Text style={{ color: colors.primaryText, opacity: 0.8, fontSize: 13 }}>
          {items.length} items · issued {fmtDate(parsed.issuedAt)} · {source === 'qr' ? 'from QR' : 'from photo'}
        </Text>
      </Card>
      <Card>
        <Input label="Store" value={store} onChangeText={setStore} />
        <Input label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
        {editable ? <Input label="Total paid" value={totalText} onChangeText={setTotalText} keyboardType="decimal-pad" /> : null}
        <Text style={styles.muted}>CNPJ: {parsed.cnpj ?? '—'}</Text>
        {parsed.accessKey ? (
          <Text style={[styles.muted, { marginTop: 2 }]} selectable>
            Key: {parsed.accessKey}
          </Text>
        ) : null}
        {Number.isFinite(total) && Math.abs(itemSum - total) > 0.05 ? (
          <View style={[styles.row, { justifyContent: 'flex-start', marginTop: 8 }]}>
            <Icon name="info" size={14} color={colors.muted} />
            <Text style={[styles.muted, { marginLeft: 6, flex: 1 }]}>
              Items add up to {brl(itemSum)} (difference is discounts or rounding).
            </Text>
          </View>
        ) : null}
      </Card>
      <Text style={[styles.h2, { marginTop: 4, marginLeft: 4 }]}>Items</Text>
      <Text style={[styles.muted, { marginBottom: 8, marginLeft: 4 }]}>
        {editable ? 'Read by AI — tap an item to fix it.' : 'Items from SEFAZ (QR code) can’t be edited.'}
      </Text>
      <Card style={{ paddingVertical: 4 }}>
        {items.map((it, i) => (
          <Pressable
            key={i}
            disabled={!editable}
            onPress={() => setEditing({ index: i })}
            style={({ pressed }) => ({
              paddingVertical: 10,
              opacity: pressed ? 0.6 : 1,
              borderBottomWidth: i < items.length - 1 ? 1 : 0,
              borderBottomColor: colors.border,
            })}
          >
            <View style={styles.row}>
              <Text style={[styles.text, { flex: 1, marginRight: 8 }]}>{it.name}</Text>
              <Text style={[styles.text, { fontWeight: '700' }]}>{brl(it.total)}</Text>
              {editable ? (
                <View style={{ marginLeft: 8 }}>
                  <Icon name="edit" size={14} color={colors.muted} />
                </View>
              ) : null}
            </View>
            <Text style={styles.muted}>
              {it.qty} {it.unit ?? ''} × {brl(it.unitPrice)}
            </Text>
          </Pressable>
        ))}
        {items.length === 0 ? <Text style={[styles.muted, { paddingVertical: 10 }]}>No items.</Text> : null}
      </Card>
      {editable ? <Button title="Add item" icon="plus" kind="secondary" onPress={() => setEditing({ index: null })} disabled={!!saving} /> : null}
      <Button title="Save receipt" icon="check" onPress={save} loading={!!saving} />
      {saving ? <Text style={[styles.muted, { textAlign: 'center' }]}>{saving}</Text> : null}
      <Button title="Discard" icon="x" kind="ghost" onPress={() => navigation.goBack()} disabled={!!saving} />
      {editing ? (
        <ItemEditor
          key={editing.index ?? 'new'}
          visible
          item={editing.index === null ? null : toFields(items[editing.index])}
          onSave={saveItem}
          onDelete={editing.index === null ? undefined : () => deleteItemAt(editing.index!)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </ScrollView>
  );
}
