import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { listReceipts, Receipt } from '../lib/db';
import { Card, Empty, brl, fmtDate, styles } from '../components/ui';
import { useBook } from '../BookContext';
import type { RootStackParamList } from '../navigation';

export default function ReceiptsScreen() {
  const { bookId } = useBook();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [rows, setRows] = useState<(Receipt & { item_count: number })[]>([]);

  useFocusEffect(
    useCallback(() => {
      listReceipts(bookId).then(setRows);
    }, [bookId]),
  );

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.pad}
        data={rows}
        keyExtractor={(r) => String(r.id)}
        ListEmptyComponent={<Empty text="No receipts yet. Open the Scan tab and point the camera at the NFC-e QR code." />}
        renderItem={({ item }) => (
          <Pressable onPress={() => nav.navigate('Receipt', { receiptId: item.id, bookId })}>
            <Card>
              <View style={styles.row}>
                <Text style={[styles.title, { flex: 1 }]} numberOfLines={1}>
                  {item.store}
                </Text>
                <Text style={styles.title}>{brl(item.total)}</Text>
              </View>
              <Text style={styles.muted}>
                {fmtDate(item.issued_at)} · {item.item_count} items · {item.source === 'qr' ? 'QR' : 'Photo'}
              </Text>
            </Card>
          </Pressable>
        )}
      />
    </View>
  );
}
