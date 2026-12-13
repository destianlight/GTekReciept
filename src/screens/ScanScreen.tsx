import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { fetchNfce, parseQr, stripTags } from '../lib/nfce';
import { receiptExists } from '../lib/db';
import { loadAiSettings, receiptFromPageText, receiptFromPhoto } from '../lib/ai';
import { Button, colors, styles } from '../components/ui';
import { useBook } from '../BookContext';
import type { RootStackParamList } from '../navigation';

export default function ScanScreen() {
  const { bookId } = useBook();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const focused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState<string | null>(null);
  const lock = useRef(false);

  const fail = (msg: string) => {
    setBusy(null);
    Alert.alert('Could not read receipt', msg, [{ text: 'OK', onPress: () => (lock.current = false) }]);
  };

  const onScanned = async (data: string) => {
    if (lock.current) return;
    lock.current = true;
    const qr = parseQr(data);
    if (!qr) return fail('This QR code is not an NFC-e link.');
    if (await receiptExists(bookId, qr.accessKey)) return fail('This receipt is already saved in this book.');
    try {
      setBusy('Fetching receipt from SEFAZ…');
      const { html, parsed } = await fetchNfce(qr.url, qr.accessKey);
      let result = parsed;
      if (parsed.items.length === 0) {
        const ai = await loadAiSettings();
        if (!ai?.apiKey)
          return fail('The SEFAZ page layout was not recognised. Add an AI key in Settings to read it, or use a photo scan.');
        setBusy('Reading the page with AI…');
        result = await receiptFromPageText(stripTags(html), qr.url, qr.accessKey);
      }
      if (result.items.length === 0) return fail('No items found on the SEFAZ page. Try a photo scan.');
      setBusy(null);
      lock.current = false;
      nav.navigate('Review', { bookId, parsed: result, source: 'qr' });
    } catch (e: any) {
      fail(e?.message ?? String(e));
    }
  };

  const photo = async (fromGallery: boolean) => {
    lock.current = true;
    try {
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], base64: true, quality: 0.6 };
      if (!fromGallery) {
        const p = await ImagePicker.requestCameraPermissionsAsync();
        if (!p.granted) return fail('Camera permission is needed for photo scans.');
      }
      const res = fromGallery ? await ImagePicker.launchImageLibraryAsync(opts) : await ImagePicker.launchCameraAsync(opts);
      if (res.canceled || !res.assets[0]?.base64) {
        lock.current = false;
        return;
      }
      setBusy('Reading the photo with AI…');
      const parsed = await receiptFromPhoto(res.assets[0].base64);
      if (parsed.items.length === 0) return fail('The AI found no items in the photo.');
      if (await receiptExists(bookId, parsed.accessKey)) return fail('This receipt is already saved in this book.');
      setBusy(null);
      lock.current = false;
      nav.navigate('Review', { bookId, parsed, source: 'photo' });
    } catch (e: any) {
      fail(e?.message ?? String(e));
    }
  };

  return (
    <View style={styles.screen}>
      <View style={{ flex: 1, margin: 16, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' }}>
        {!permission ? null : !permission.granted ? (
          <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
            <Text style={{ color: '#fff', textAlign: 'center', marginBottom: 12 }}>
              Camera access is needed to scan the QR code.
            </Text>
            <Button title="Allow camera" onPress={requestPermission} />
          </View>
        ) : focused && !busy ? (
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={(r) => onScanned(r.data)}
          />
        ) : null}
        {busy ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator color="#fff" size="large" />
            <Text style={{ color: '#fff', marginTop: 12 }}>{busy}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <Text style={[styles.muted, { textAlign: 'center', marginBottom: 6, color: colors.muted }]}>
          Point at the QR code at the bottom of the NFC-e. No QR, or it won&apos;t read? Use a photo.
        </Text>
        <Button title="Photo scan (AI)" kind="secondary" onPress={() => photo(false)} disabled={!!busy} />
        <Button title="Pick photo from gallery (AI)" kind="secondary" onPress={() => photo(true)} disabled={!!busy} />
      </View>
    </View>
  );
}
