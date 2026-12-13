import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { listReceipts, Receipt } from '../lib/db';
import { Card, Empty, Icon, IconBubble, brl, fmtDate, useTheme } from '../components/ui';
import { useBook } from '../BookContext';
import type { RootStackParamList } from '../navigation';

export default function ReceiptsScreen() {
  const { colors, styles } = useTheme();
  const { bookId } = useBook();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [rows, setRows] = useState<(Receipt & { item_count: number })[]>([]);

  useFocusEffect(
    useCallback(() => {
      listReceipts(bookId).then(setRows);
    }, [bookId]),
  );

  const total = rows.reduce((s, r) => s + r.total, 0);

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.pad}
        data={rows}
        keyExtractor={(r) => String(r.id)}
        ListHeaderComponent={
          rows.length > 0 ? (
            <View style={[styles.row, { marginBottom: 10, paddingHorizontal: 4 }]}>
              <Text style={styles.muted}>{rows.length} receipts</Text>
              <Text style={[styles.muted, { fontWeight: '700' }]}>{brl(total)}</Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={<Empty icon="scan" text="No receipts yet. Open the Scan tab and point the camera at the NFC-e QR code." />}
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
