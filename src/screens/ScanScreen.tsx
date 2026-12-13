import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { fetchNfce, parseQr, stripTags } from '../lib/nfce';
import { ParsedReceipt, receiptExists } from '../lib/db';
import { loadAiSettings, receiptFromPageText } from '../lib/ai';
import { QueuePhoto, enqueuePhoto } from '../lib/scanQueue';
import { isScannerAvailable, isUnavailableError, scanReceiptAsync } from '../../modules/receipt-scanner';
import { Button, Icon, useTheme } from '../components/ui';
import { useBook } from '../BookContext';
import type { RootStackParamList } from '../navigation';

const DUPLICATE = 'This receipt is already saved in this book.';

function Corner({ pos, color }: { pos: 'tl' | 'tr' | 'bl' | 'br'; color: string }) {
  const size = 34;
  const width = 4;
  const style: Record<string, number | string> = { position: 'absolute', width: size, height: size, borderColor: color };
  if (pos[0] === 't') Object.assign(style, { top: 0, borderTopWidth: width });
  else Object.assign(style, { bottom: 0, borderBottomWidth: width });
  if (pos[1] === 'l') {
    Object.assign(style, {
      left: 0,
      borderLeftWidth: width,
      [pos[0] === 't' ? 'borderTopLeftRadius' : 'borderBottomLeftRadius']: 14,
    });
  } else {
    Object.assign(style, {
      right: 0,
      borderRightWidth: width,
      [pos[0] === 't' ? 'borderTopRightRadius' : 'borderBottomRightRadius']: 14,
    });
  }
  return <View style={style} />;
}

export default function ScanScreen() {
  const { colors, styles } = useTheme();
  const { bookId } = useBook();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const focused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState<string | null>(null);
  const [torch, setTorch] = useState(false);
  // Google's scanner needs Google Play services. Without it, fall back to the plain camera (no crop).
  const [scannerAvailable] = useState(isScannerAvailable);
  const lock = useRef(false);
  const qrController = useRef<AbortController | null>(null);

  useEffect(() => {
    if (focused) {
      const resetBusy = setTimeout(() => setBusy(null), 0);
      return () => clearTimeout(resetBusy);
    }
    qrController.current?.abort();
    qrController.current = null;
    lock.current = false;
  }, [focused]);

  const fail = (message: string) => {
    setBusy(null);
    Alert.alert('Could not read receipt', message, [{ text: 'OK', onPress: () => (lock.current = false) }]);
  };

  const done = (parsed: ParsedReceipt, source: 'qr' | 'photo') => {
    setBusy(null);
    lock.current = false;
    nav.navigate('Review', { bookId, parsed, source });
  };

  const onScanned = async (data: string) => {
    if (lock.current) return;
    lock.current = true;
    const controller = new AbortController();
    qrController.current = controller;
    const qr = parseQr(data);
    if (!qr) return fail('This QR code is not an NFC-e link.');
    try {
      const exists = await receiptExists(bookId, qr.accessKey);
      if (!focused || controller.signal.aborted) return;
      if (exists) return fail(DUPLICATE);
      setBusy('Fetching receipt from SEFAZ…');
      const { html, parsed } = await fetchNfce(qr.url, qr.accessKey, controller.signal);
      if (!focused || controller.signal.aborted) return;
      let result = parsed;
      if (parsed.items.length === 0) {
        const ai = await loadAiSettings();
        if (!focused || controller.signal.aborted) return;
        if (!ai?.apiKey) {
          return fail('The SEFAZ page layout was not recognised. Add an AI key in Settings to read it, or use a photo scan.');
        }
        setBusy('Reading the page with AI…');
        result = await receiptFromPageText(stripTags(html), qr.url, qr.accessKey, controller.signal);
      }
      if (!focused || controller.signal.aborted) return;
      if (result.items.length === 0) return fail('No items found on the SEFAZ page. Try a photo scan.');
      done(result, 'qr');
    } catch (error) {
      if (controller.signal.aborted || !focused) return;
      fail(error instanceof Error ? error.message : String(error));
    }
  };

  const addToQueue = async (photos: QueuePhoto[]) => {
    let added = 0;
    const failures: string[] = [];
    for (const item of photos) {
      setBusy(`Adding photo ${added + failures.length + 1} of ${photos.length} to queue…`);
      try {
        await enqueuePhoto(bookId, item);
        added += 1;
      } catch (error) {
        failures.push(error instanceof Error ? error.message : String(error));
      }
    }
    if (failures.length) {
      Alert.alert('Some photos could not be queued', `${added} added. ${failures.join('\n')}`);
    }
  };

  const run = async (task: () => Promise<void>) => {
    lock.current = true;
    try {
      await task();
    } catch (error) {
      Alert.alert('Could not add photos', error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
      lock.current = false;
    }
  };

  /** Plain camera or gallery through the image picker. Camera photos here are not cropped. */
  const photo = (fromGallery: boolean) =>
    run(async () => {
      if (!fromGallery) {
        const cameraPermission = await ImagePicker.requestCameraPermissionsAsync();
        if (!cameraPermission.granted) {
          Alert.alert('Camera needed', 'Camera permission is needed for photo scans.');
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        quality: 0.6,
        allowsMultipleSelection: fromGallery,
        selectionLimit: fromGallery ? 10 : 1,
      };
      const result = fromGallery
        ? await ImagePicker.launchImageLibraryAsync(options)
        : await ImagePicker.launchCameraAsync(options);
      if (result.canceled || !result.assets.length) return;
      await addToQueue(result.assets);
    });

  /** Google's document scanner: finds the receipt, crops and straightens it, then it goes to the queue. */
  const scan = () =>
    run(async () => {
      // Unmount the live camera so Google's scanner can use it.
      setBusy('Opening scanner…');
      let result;
      try {
        result = await scanReceiptAsync();
      } catch (error) {
        if (isUnavailableError(error)) {
          // Usually the first use without internet (Google downloads the scanner once). Offer the plain camera.
          Alert.alert('Scanner not available', 'The receipt scanner could not open right now. Take a normal photo instead?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Take photo', onPress: () => photo(false) },
          ]);
          return;
        }
        throw error;
      }
      if (result.canceled) return;
      await addToQueue([{ uri: result.uri, mimeType: 'image/jpeg' }]);
    });

  return (
    <View style={styles.screen}>
      <View style={{ flex: 1, margin: 16, marginBottom: 10, borderRadius: 24, overflow: 'hidden', backgroundColor: '#000' }}>
        {!permission ? null : !permission.granted ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
            <Icon name="camera" size={44} color="#ffffffaa" />
            <Text style={{ color: '#fff', textAlign: 'center', marginVertical: 14 }}>
              Camera access is needed to scan the QR code.
            </Text>
            <Button title="Allow camera" icon="camera" onPress={requestPermission} />
          </View>
        ) : focused && !busy ? (
          <View style={{ flex: 1 }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={(result) => onScanned(result.data)}
            />
            <View
              pointerEvents="none"
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{ width: 200, height: 200 }}>
                <Corner pos="tl" color={colors.primary} />
                <Corner pos="tr" color={colors.primary} />
                <Corner pos="bl" color={colors.primary} />
                <Corner pos="br" color={colors.primary} />
              </View>
              <View
                style={{
                  marginTop: 16,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: '#000a',
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 20,
                }}
              >
                <Icon name="qr" size={16} color="#fff" />
                <Text style={{ color: '#fff', marginLeft: 8, fontWeight: '600' }}>Point at the NFC-e QR code</Text>
              </View>
            </View>
            <Pressable
              onPress={() => setTorch((on) => !on)}
              hitSlop={8}
              accessibilityLabel={torch ? 'Turn light off' : 'Turn light on'}
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                width: 42,
                height: 42,
                borderRadius: 21,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: torch ? colors.primary : '#000a',
              }}
            >
              <Icon name="flash" size={20} color={torch ? colors.primaryText : '#fff'} />
            </Pressable>
          </View>
        ) : busy ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 }}>
            <ActivityIndicator color={colors.primary} size="large" />
            <Text style={{ color: '#fff', marginTop: 12, textAlign: 'center' }}>{busy}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <Text style={[styles.muted, { textAlign: 'center', marginBottom: 8 }]}>No QR? Scan the receipt instead.</Text>
        {scannerAvailable ? (
          <Button title="Scan receipt" icon="scan" onPress={scan} disabled={!!busy} />
        ) : (
          <Button title="Take photo" icon="camera" onPress={() => photo(false)} disabled={!!busy} />
        )}
        <Button title="From gallery" icon="image" kind="ghost" onPress={() => photo(true)} disabled={!!busy} />
      </View>
    </View>
  );
}
