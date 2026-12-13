import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Book, createBook, deleteBook, listBooks, updateBook } from '../lib/db';
import { Button, Card, Empty, Input, colors, styles } from '../components/ui';
import type { RootStackParamList } from '../navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Books'>;

export default function BooksScreen({ navigation }: Props) {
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
              <Text style={styles.h2}>{editing === 'new' ? 'New book' : 'Edit book'}</Text>
              <Input label="Name" value={name} onChangeText={setName} placeholder="e.g. Personal, My Company Ltda" />
              <Input
                label="Description"
                value={description}
                onChangeText={setDescription}
                placeholder="Optional"
                multiline
              />
              <Button title="Save" onPress={save} />
              {editing !== 'new' && <Button title="Delete book" kind="danger" onPress={() => remove(editing)} />}
              <Button title="Cancel" kind="secondary" onPress={() => setEditing(null)} />
            </Card>
          ) : (
            <Button title="+ New book" onPress={() => openForm('new')} />
          )
        }
        ListEmptyComponent={
          editing ? undefined : <Empty text="Create a book for each set of receipts you keep, like Personal or a business." />
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => navigation.navigate('Book', { bookId: item.id, name: item.name })}
            onLongPress={() => openForm(item)}
          >
            <Card>
              <Text style={styles.title}>{item.name}</Text>
              {item.description ? <Text style={styles.muted}>{item.description}</Text> : null}
            </Card>
          </Pressable>
        )}
        ListFooterComponent={
          books.length > 0 ? (
            <Text style={[styles.muted, { textAlign: 'center', marginTop: 8, color: colors.muted }]}>
              Long-press a book to edit or delete it.
            </Text>
          ) : undefined
        }
      />
    </View>
  );
}
