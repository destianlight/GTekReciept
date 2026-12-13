import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { fetchNfce, parseQr, stripTags } from '../lib/nfce';
import { ParsedReceipt, receiptExists } from '../lib/db';
import { loadAiSettings, receiptFromPageText, receiptFromPhoto } from '../lib/ai';
import { Button, Icon, useTheme } from '../components/ui';
import { useBook } from '../BookContext';
import type { RootStackParamList } from '../navigation';

const DUPLICATE = 'This receipt is already saved in this book.';

/** Finds the first NFC-e QR code in an image file. Returns null when there is none or it can't be read. */
async function qrFromImage(uri: string) {
  try {
    const codes = await scanFromURLAsync(uri, ['qr']);
    for (const c of codes) {
      const qr = parseQr(c.data);
      if (qr) return qr;
    }
  } catch {
    // Unreadable image or no decoder result: treat as "no QR".
  }
  return null;
}

function Corner({ pos, color }: { pos: 'tl' | 'tr' | 'bl' | 'br'; color: string }) {
  const size = 34;
  const w = 4;
  const style: Record<string, number | string> = { position: 'absolute', width: size, height: size, borderColor: color };
  if (pos[0] === 't') Object.assign(style, { top: 0, borderTopWidth: w });
  else Object.assign(style, { bottom: 0, borderBottomWidth: w });
  if (pos[1] === 'l') Object.assign(style, { left: 0, borderLeftWidth: w, [pos[0] === 't' ? 'borderTopLeftRadius' : 'borderBottomLeftRadius']: 14 });
  else Object.assign(style, { right: 0, borderRightWidth: w, [pos[0] === 't' ? 'borderTopRightRadius' : 'borderBottomRightRadius']: 14 });
  return <View style={style} />;
}

export default function ScanScreen() {
  const { colors, styles } = useTheme();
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

  const done = (parsed: ParsedReceipt, source: 'qr' | 'photo') => {
    setBusy(null);
    lock.current = false;
    nav.navigate('Review', { bookId, parsed, source });
  };

  const onScanned = async (data: string) => {
    if (lock.current) return;
    lock.current = true;
    const qr = parseQr(data);
    if (!qr) return fail('This QR code is not an NFC-e link.');
    if (await receiptExists(bookId, qr.accessKey)) return fail(DUPLICATE);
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
      done(result, 'qr');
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
      const asset = res.canceled ? null : res.assets[0];
      if (!asset?.base64) {
        lock.current = false;
        return;
      }

      // Gallery: try the NFC-e QR code in the picture first. Only if there is no QR, SEFAZ fails,
      // or SEFAZ returns no items, fall back to reading the line items from the photo with AI.
      let qr: ReturnType<typeof parseQr> = null;
      if (fromGallery) {
        setBusy('Looking for the QR code…');
        qr = await qrFromImage(asset.uri);
        if (qr) {
          if (await receiptExists(bookId, qr.accessKey)) return fail(DUPLICATE);
          try {
            setBusy('Fetching receipt from SEFAZ…');
            const { parsed } = await fetchNfce(qr.url, qr.accessKey);
            if (parsed.items.length > 0) return done(parsed, 'qr');
          } catch {
            // SEFAZ down or page not readable: continue with the photo.
          }
        }
      }

      setBusy('Reading the photo with AI…');
      const parsed = await receiptFromPhoto(asset.base64);
      if (qr) {
        parsed.url = qr.url;
        parsed.accessKey = parsed.accessKey ?? qr.accessKey;
      }
      if (parsed.items.length === 0) return fail('The AI found no items in the photo.');
      if (await receiptExists(bookId, parsed.accessKey)) return fail(DUPLICATE);
      done(parsed, 'photo');
    } catch (e: any) {
      fail(e?.message ?? String(e));
    }
  };

  return (
    <View style={styles.screen}>
      <View style={{ flex: 1, margin: 16, borderRadius: 24, overflow: 'hidden', backgroundColor: '#000' }}>
        {!permission ? null : !permission.granted ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
            <Icon name="camera" size={44} color="#ffffffaa" />
            <Text style={{ color: '#fff', textAlign: 'center', marginVertical: 14 }}>Camera access is needed to scan the QR code.</Text>
            <Button title="Allow camera" icon="camera" onPress={requestPermission} />
          </View>
        ) : focused && !busy ? (
          <View style={{ flex: 1 }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={(r) => onScanned(r.data)}
            />
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 230, height: 230 }}>
                <Corner pos="tl" color={colors.primary} />
                <Corner pos="tr" color={colors.primary} />
                <Corner pos="bl" color={colors.primary} />
                <Corner pos="br" color={colors.primary} />
              </View>
              <View style={{ marginTop: 18, flexDirection: 'row', alignItems: 'center', backgroundColor: '#000a', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 }}>
                <Icon name="qr" size={16} color="#fff" />
                <Text style={{ color: '#fff', marginLeft: 8, fontWeight: '600' }}>Point at the NFC-e QR code</Text>
              </View>
            </View>
          </View>
        ) : null}
        {busy ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator color={colors.primary} size="large" />
            <Text style={{ color: '#fff', marginTop: 12 }}>{busy}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
        <Text style={[styles.muted, { textAlign: 'center', marginBottom: 6 }]}>
          No QR, or it won&apos;t read? Use a photo. Gallery photos are checked for a QR code first.
        </Text>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1, marginRight: 6 }}>
            <Button title="Take photo" icon="camera" kind="secondary" onPress={() => photo(false)} disabled={!!busy} />
          </View>
          <View style={{ flex: 1, marginLeft: 6 }}>
            <Button title="From gallery" icon="image" kind="secondary" onPress={() => photo(true)} disabled={!!busy} />
          </View>
        </View>
      </View>
    </View>
  );
}
