import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Category,
  Item,
  Receipt,
  deleteReceipt,
  getOrCreateCategory,
  getReceipt,
  listCategories,
  listItems,
  setItemCategory,
} from '../lib/db';
import { autoCategorize } from '../lib/categorize';
import { Button, Card, Input, brl, colors, fmtDate, styles } from '../components/ui';
import type { RootStackParamList } from '../navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Receipt'>;
type Row = Item & { category: string | null };

export default function ReceiptScreen({ route, navigation }: Props) {
  const { receiptId, bookId } = route.params;
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [items, setItems] = useState<Row[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [picking, setPicking] = useState<Row | null>(null);
  const [newCat, setNewCat] = useState('');
  const [running, setRunning] = useState(false);

  const load = useCallback(
    () => Promise.all([getReceipt(receiptId), listItems(receiptId), listCategories(bookId)]),
    [receiptId, bookId],
  );
  useEffect(() => {
    let active = true;
    void load().then(([nextReceipt, nextItems, nextCategories]) => {
      if (!active) return;
      setReceipt(nextReceipt);
      setItems(nextItems);
      setCategories(nextCategories);
    });
    return () => {
      active = false;
    };
  }, [load]);

  const choose = async (catId: number | null) => {
    if (!picking) return;
    await setItemCategory(picking.id, catId);
    setPicking(null);
    setNewCat('');
    const [nextReceipt, nextItems, nextCategories] = await load();
    setReceipt(nextReceipt);
    setItems(nextItems);
    setCategories(nextCategories);
  };

  const rerun = async () => {
    setRunning(true);
    try {
      const ok = await autoCategorize(bookId, items);
      if (!ok) Alert.alert('No AI key', 'Add an AI provider and key in Settings.');
      const [nextReceipt, nextItems, nextCategories] = await load();
      setReceipt(nextReceipt);
      setItems(nextItems);
      setCategories(nextCategories);
    } catch (e: any) {
      Alert.alert('AI categories failed', e?.message ?? String(e));
    } finally {
      setRunning(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete receipt?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteReceipt(receiptId);
          navigation.goBack();
        },
      },
    ]);

  if (!receipt) return <View style={styles.screen} />;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.pad}>
        <Card>
          <Text style={styles.title}>{receipt.store}</Text>
          <Text style={styles.muted}>
            {fmtDate(receipt.issued_at)} · CNPJ {receipt.cnpj ?? '—'}
          </Text>
          <View style={[styles.row, { marginTop: 8 }]}>
            <Text style={styles.title}>Total paid</Text>
            <Text style={styles.title}>{brl(receipt.total)}</Text>
          </View>
          {receipt.url ? (
            <Text style={[styles.muted, { color: colors.primary, marginTop: 6 }]} onPress={() => Linking.openURL(receipt.url!)}>
              Open on SEFAZ
            </Text>
          ) : null}
        </Card>
        <Text style={[styles.muted, { marginBottom: 6 }]}>Tap an item to change its category.</Text>
        {items.map((it) => (
          <Pressable key={it.id} onPress={() => setPicking(it)}>
            <Card style={{ paddingVertical: 10 }}>
              <View style={styles.row}>
                <Text style={{ flex: 1, marginRight: 8 }}>{it.name}</Text>
                <Text style={{ fontWeight: '600' }}>{brl(it.total)}</Text>
              </View>
              <Text style={[styles.muted, { color: it.category ? colors.primary : colors.muted }]}>
                {it.category ?? 'Uncategorized'} · {it.qty} {it.unit ?? ''}
              </Text>
            </Card>
          </Pressable>
        ))}
        <Button title="Re-run AI categories" kind="secondary" onPress={rerun} loading={running} />
        <Button title="Delete receipt" kind="danger" onPress={remove} />
      </ScrollView>

      <Modal visible={!!picking} transparent animationType="slide" onRequestClose={() => setPicking(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' }}>
          <View style={{ backgroundColor: colors.bg, padding: 16, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '75%' }}>
            <Text style={styles.h2} numberOfLines={2}>
              {picking?.name}
            </Text>
            <ScrollView>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {categories.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => choose(c.id)}
                    style={[styles.chip, picking?.category_id === c.id && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                  >
                    <Text style={{ color: picking?.category_id === c.id ? '#fff' : colors.text }}>{c.name}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => choose(null)} style={styles.chip}>
                  <Text style={{ color: colors.muted }}>Uncategorized</Text>
                </Pressable>
              </View>
              <Input label="New category" value={newCat} onChangeText={setNewCat} placeholder="e.g. Snacks" />
              <Button
                title="Add and use"
                disabled={!newCat.trim()}
                onPress={async () => choose(await getOrCreateCategory(bookId, newCat))}
              />
              <Button title="Close" kind="secondary" onPress={() => setPicking(null)} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
