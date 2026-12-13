import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Category,
  Item,
  ItemFields,
  Receipt,
  addItem,
  deleteItem,
  deleteReceipt,
  getOrCreateCategory,
  getReceipt,
  listCategories,
  listItems,
  setItemCategory,
  setReceiptTotal,
  updateItem,
} from '../lib/db';
import { ItemEditor } from '../components/ItemEditor';
import { autoCategorize } from '../lib/categorize';
import { Button, Card, Chip, Icon, Input, brl, fmtDate, useTheme } from '../components/ui';
import type { RootStackParamList } from '../navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Receipt'>;
type Row = Item & { category: string | null };

export default function ReceiptScreen({ route, navigation }: Props) {
  const { colors, styles } = useTheme();
  const { receiptId, bookId } = route.params;
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [items, setItems] = useState<Row[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [picking, setPicking] = useState<Row | null>(null);
  const [newCat, setNewCat] = useState('');
  const [running, setRunning] = useState(false);
  const [editing, setEditing] = useState<{ item: Row | null } | null>(null);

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

  const refresh = async () => {
    const [nextReceipt, nextItems, nextCategories] = await load();
    setReceipt(nextReceipt);
    setItems(nextItems);
    setCategories(nextCategories);
  };

  const choose = async (catId: number | null) => {
    if (!picking) return;
    await setItemCategory(picking.id, catId);
    setPicking(null);
    setNewCat('');
    await refresh();
  };

  const saveItem = async (f: ItemFields) => {
    if (!editing) return;
    try {
      if (editing.item) await updateItem(editing.item.id, f);
      else await addItem(receiptId, f);
      setEditing(null);
      await refresh();
    } catch (e: any) {
      Alert.alert('Could not save item', e?.message ?? String(e));
    }
  };

  const removeItem = (row: Row) =>
    Alert.alert('Delete item?', row.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteItem(row.id);
          setEditing(null);
          await refresh();
        },
      },
    ]);

  const rerun = async () => {
    setRunning(true);
    try {
      const ok = await autoCategorize(bookId, items);
      if (!ok) Alert.alert('No AI key', 'Add an AI provider and key in Settings.');
      await refresh();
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

  // Photo and manual receipts can be corrected. QR receipts come from SEFAZ and stay as they are.
  const editable = receipt.source !== 'qr';
  const itemSum = items.reduce((sum, it) => sum + it.total, 0);
  const mismatch = Math.abs(itemSum - receipt.total) > 0.05;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.pad}>
        <Card style={{ backgroundColor: colors.primary, borderColor: colors.primary }}>
          <Text style={{ color: colors.primaryText, fontSize: 18, fontWeight: '700' }} numberOfLines={2}>
            {receipt.store}
          </Text>
          <Text style={{ color: colors.primaryText, opacity: 0.8, fontSize: 13, marginTop: 2 }}>
            {fmtDate(receipt.issued_at)} · CNPJ {receipt.cnpj ?? '—'}
          </Text>
          <Text style={{ color: colors.primaryText, fontSize: 30, fontWeight: '800', marginTop: 10 }}>{brl(receipt.total)}</Text>
          {receipt.url ? (
            <Pressable
              onPress={() => Linking.openURL(receipt.url!)}
              style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}
              hitSlop={8}
            >
              <Icon name="external" size={14} color={colors.primaryText} />
              <Text style={{ color: colors.primaryText, fontWeight: '700', marginLeft: 6, fontSize: 13 }}>Open on SEFAZ</Text>
            </Pressable>
          ) : null}
        </Card>
        <Text style={[styles.muted, { marginBottom: 8, marginLeft: 4 }]}>
          {editable ? 'Tap an item to change its category or fix it.' : 'Tap an item to change its category.'}
        </Text>
        <Card style={{ paddingVertical: 4 }}>
          {items.map((it, i) => (
            <Pressable
              key={it.id}
              onPress={() => setPicking(it)}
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
              </View>
              <View style={[styles.row, { justifyContent: 'flex-start', marginTop: 4 }]}>
                <Icon name="tag" size={13} color={it.category ? colors.primary : colors.muted} />
                <Text style={[styles.muted, { marginLeft: 4, color: it.category ? colors.primary : colors.muted, fontWeight: '600' }]}>
                  {it.category ?? 'Uncategorized'}
                </Text>
                <Text style={[styles.muted, { marginLeft: 8 }]}>
                  {it.qty} {it.unit ?? ''}
                </Text>
              </View>
            </Pressable>
          ))}
        </Card>
        {editable && mismatch ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Icon name="info" size={16} color={colors.muted} />
            <Text style={[styles.muted, { flex: 1, marginLeft: 8 }]}>
              Items add up to {brl(itemSum)}, receipt total is {brl(receipt.total)}.
            </Text>
            <Pressable
              hitSlop={8}
              onPress={async () => {
                await setReceiptTotal(receiptId, Math.round(itemSum * 100) / 100);
                await refresh();
              }}
            >
              <Text style={{ color: colors.primary, fontWeight: '700', marginLeft: 8 }}>Use items total</Text>
            </Pressable>
          </Card>
        ) : null}
        {editable ? <Button title="Add item" icon="plus" kind="secondary" onPress={() => setEditing({ item: null })} /> : null}
        <Button title="Re-run AI categories" icon="sparkles" kind="secondary" onPress={rerun} loading={running} />
        <Button title="Delete receipt" icon="trash" kind="danger" onPress={remove} />
      </ScrollView>

      <Modal visible={!!picking} transparent animationType="slide" onRequestClose={() => setPicking(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay }}>
          <View
            style={{
              backgroundColor: colors.card,
              padding: 18,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              maxHeight: '75%',
            }}
          >
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 12 }} />
            <Text style={styles.h2} numberOfLines={2}>
              {picking?.name}
            </Text>
            <ScrollView>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {categories.map((c) => (
                  <Chip key={c.id} label={c.name} icon="tag" on={picking?.category_id === c.id} onPress={() => choose(c.id)} />
                ))}
                <Chip label="Uncategorized" on={picking?.category_id == null} onPress={() => choose(null)} />
              </View>
              <Input label="New category" value={newCat} onChangeText={setNewCat} placeholder="e.g. Snacks" />
              <Button
                title="Add and use"
                icon="plus"
                disabled={!newCat.trim()}
                onPress={async () => choose(await getOrCreateCategory(bookId, newCat))}
              />
              {editable && picking ? (
                <Button
                  title="Edit item"
                  icon="edit"
                  kind="secondary"
                  onPress={() => {
                    setEditing({ item: picking });
                    setPicking(null);
                  }}
                />
              ) : null}
              <Button title="Close" kind="ghost" onPress={() => setPicking(null)} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {editing ? (
        <ItemEditor
          key={editing.item?.id ?? 'new'}
          visible
          item={
            editing.item
              ? { name: editing.item.name, qty: editing.item.qty, unit: editing.item.unit, unitPrice: editing.item.unit_price, total: editing.item.total }
              : null
          }
          onSave={saveItem}
          onDelete={editing.item ? () => removeItem(editing.item!) : undefined}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </View>
  );
}
