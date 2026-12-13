import { requireOptionalNativeModule } from 'expo';

export type ScanResult = { canceled: true } | { canceled: false; uri: string };

type ReceiptScannerNative = {
  isAvailable(): boolean;
  scanAsync(): Promise<ScanResult>;
};

// Optional: missing in Expo Go and on builds made before this module was added.
const native = requireOptionalNativeModule<ReceiptScannerNative>('ReceiptScanner');

/** True when Google's document scanner can be opened on this phone. */
export function isScannerAvailable(): boolean {
  try {
    return native?.isAvailable() ?? false;
  } catch {
    return false;
  }
}

/** Opens Google's scanner for one receipt and returns the cropped JPEG. */
export function scanReceiptAsync(): Promise<ScanResult> {
  if (!native) return Promise.reject(Object.assign(new Error('The document scanner is not in this build.'), { code: 'E_UNAVAILABLE' }));
  return native.scanAsync();
}

/** Errors that mean "this phone can't use the scanner", as opposed to a one-off failure. */
export function isUnavailableError(error: unknown) {
  return (error as { code?: string } | null)?.code === 'E_UNAVAILABLE';
}
