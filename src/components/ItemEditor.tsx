import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, ScrollView, Text, View } from 'react-native';
import type { ItemFields } from '../lib/db';
import { Button, Input, brl, useTheme } from './ui';

/** Reads "12,50", "1.234,56" or "12.5" as a number. Returns NaN when it isn't one. */
export function parseAmount(text: string) {
  const t = text.trim().replace(/\s/g, '').replace(/^R\$/i, '');
  if (!t) return NaN;
  const normalised = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  return /^-?\d*\.?\d+$/.test(normalised) ? Number(normalised) : NaN;
}

/** Shows a number the Brazilian way for editing: 12.5 → "12,5". */
export const amountText = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',');

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Bottom sheet to edit or add one line item.
 * Changing quantity or unit price recalculates the total; the total can still be typed directly
 * (for discounts on a line).
 */
export function ItemEditor({
  item,
  visible,
  onSave,
  onDelete,
  onClose,
}: {
  /** null = new item */
  item: ItemFields | null;
  visible: boolean;
  onSave: (fields: ItemFields) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const { colors, styles } = useTheme();
  const [name, setName] = useState(item?.name ?? '');
  const [qty, setQty] = useState(item ? amountText(item.qty) : '1');
  const [unit, setUnit] = useState(item?.unit ?? '');
  const [price, setPrice] = useState(item ? amountText(item.unitPrice) : '');
  const [total, setTotal] = useState(item ? amountText(item.total) : '');

  const recalc = (q: string, p: string) => {
    const nq = parseAmount(q);
    const np = parseAmount(p);
    if (Number.isFinite(nq) && Number.isFinite(np)) setTotal(amountText(round2(nq * np)));
  };

  const nQty = parseAmount(qty);
  const nPrice = parseAmount(price);
  const nTotal = parseAmount(total);
  const valid = name.trim().length > 0 && Number.isFinite(nQty) && nQty > 0 && Number.isFinite(nTotal);

  const save = () => {
    if (!valid) return;
    onSave({
      name: name.trim(),
      qty: nQty,
      unit: unit.trim() || null,
      unitPrice: Number.isFinite(nPrice) ? nPrice : round2(nTotal / nQty),
      total: round2(nTotal),
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="height" style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay }}>
        <View
          style={{
            backgroundColor: colors.card,
            padding: 18,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            maxHeight: '90%',
          }}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 12 }} />
          <Text style={styles.h2}>{item ? 'Edit item' : 'Add item'}</Text>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Input label="Name" value={name} onChangeText={setName} placeholder="e.g. Diesel" />
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, marginRight: 6 }}>
                <Input
                  label="Quantity"
                  value={qty}
                  keyboardType="decimal-pad"
                  onChangeText={(t) => {
                    setQty(t);
                    recalc(t, price);
                  }}
                />
              </View>
              <View style={{ flex: 1, marginLeft: 6 }}>
                <Input label="Unit" value={unit} onChangeText={setUnit} placeholder="UN, KG, L" autoCapitalize="characters" />
              </View>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, marginRight: 6 }}>
                <Input
                  label="Unit price"
                  value={price}
                  keyboardType="decimal-pad"
                  placeholder="0,00"
                  onChangeText={(t) => {
                    setPrice(t);
                    recalc(qty, t);
                  }}
                />
              </View>
              <View style={{ flex: 1, marginLeft: 6 }}>
                <Input label="Total" value={total} keyboardType="decimal-pad" placeholder="0,00" onChangeText={setTotal} />
              </View>
            </View>
            {Number.isFinite(nQty) && Number.isFinite(nPrice) && Number.isFinite(nTotal) && Math.abs(nQty * nPrice - nTotal) > 0.01 ? (
              <Text style={[styles.muted, { marginBottom: 8 }]}>
                Quantity × price is {brl(nQty * nPrice)}. The total you typed is kept (e.g. a line discount).
              </Text>
            ) : null}
            <Button title={item ? 'Save item' : 'Add item'} icon="check" onPress={save} disabled={!valid} />
            {onDelete ? <Button title="Delete item" icon="trash" kind="danger" onPress={onDelete} /> : null}
            <Button title="Cancel" kind="ghost" onPress={onClose} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
