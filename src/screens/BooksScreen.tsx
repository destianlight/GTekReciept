import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Book, createBook, deleteBook, listBooks, updateBook } from '../lib/db';
import { Button, Card, Empty, Icon, Input, useTheme } from '../components/ui';
import type { RootStackParamList } from '../navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Books'>;

export default function BooksScreen({ navigation }: Props) {
  const { colors, styles } = useTheme();
  const [books, setBooks] = useState<Book[]>([]);
  const [editing, setEditing] = useState<Book | 'new' | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const load = useCallback(() => {
    listBooks().then(setBooks);
  }, []);
  useFocusEffect(load);

  const openForm = (b: Book | 'new') => {
    setEditing(b);
    setName(b === 'new' ? '' : b.name);
    setDescription(b === 'new' ? '' : b.description);
  };

  const save = async () => {
    if (!name.trim()) return Alert.alert('Name is required');
    if (editing === 'new') await createBook(name, description);
    else if (editing) await updateBook(editing.id, name, description);
    setEditing(null);
    load();
  };

  const remove = (b: Book) =>
    Alert.alert('Delete book?', `"${b.name}" and all its receipts will be deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteBook(b.id);
          setEditing(null);
          load();
        },
      },
    ]);

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.pad}
        data={books}
        keyExtractor={(b) => String(b.id)}
        ListHeaderComponent={
          editing ? (
            <Card>
              <View style={[styles.row, { justifyContent: 'flex-start', marginBottom: 12 }]}>
                <Icon name={editing === 'new' ? 'plus' : 'edit'} size={18} color={colors.primary} />
                <Text style={[styles.h2, { marginBottom: 0, marginLeft: 8 }]}>{editing === 'new' ? 'New book' : 'Edit book'}</Text>
              </View>
              <Input label="Name" value={name} onChangeText={setName} placeholder="e.g. Personal, My Company Ltda" />
              <Input label="Description" value={description} onChangeText={setDescription} placeholder="Optional" multiline />
              <Button title="Save" icon="check" onPress={save} />
              {editing !== 'new' && <Button title="Delete book" icon="trash" kind="danger" onPress={() => remove(editing)} />}
              <Button title="Cancel" kind="ghost" onPress={() => setEditing(null)} />
            </Card>
          ) : (
            <View style={{ marginBottom: 8 }}>
              <Button title="New book" icon="plus" onPress={() => openForm('new')} />
            </View>
          )
        }
        ListEmptyComponent={
          editing ? undefined : (
            <Empty icon="book" text="Create a book for each set of receipts you keep, like Personal or a business." />
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => navigation.navigate('Book', { bookId: item.id, name: item.name })}
            onLongPress={() => openForm(item)}
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
          >
            <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={[styles.iconBubble, { backgroundColor: colors.primary }]}>
                <Text style={{ color: colors.primaryText, fontSize: 18, fontWeight: '800' }}>
                  {item.name.trim().charAt(0).toUpperCase() || '?'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {item.name}
                </Text>
                {item.description ? (
                  <Text style={styles.muted} numberOfLines={2}>
                    {item.description}
                  </Text>
                ) : null}
              </View>
              <Icon name="chevron" size={20} color={colors.muted} />
            </Card>
          </Pressable>
        )}
        ListFooterComponent={
          books.length > 0 ? (
            <Text style={[styles.muted, { textAlign: 'center', marginTop: 8 }]}>Long-press a book to edit or delete it.</Text>
          ) : undefined
        }
      />
    </View>
  );
}
