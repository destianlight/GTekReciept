import { Directory, File, Paths } from 'expo-file-system';
import { scanFromURLAsync } from 'expo-camera';
import type { ParsedReceipt } from './db';
import {
  claimScanJob,
  createScanJob,
  deleteScanJob,
  getScanJob,
  hasQueuedScanJobs,
  markScanFailed,
  markScanReady,
  receiptExists,
  retryScanJob as retryScanJobInDb,
} from './db';
import { receiptFromPhoto } from './ai';
import { fetchNfce, parseQr } from './nfce';

const scanDirectory = new Directory(Paths.document, 'scan-queue');
const activeScans = new Map<number, AbortController>();
let worker: Promise<void> | null = null;

// Lets screens (like the queue badge in the header) refresh when the queue changes.
const listeners = new Set<() => void>();
export function subscribeScanQueue(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function notifyQueueChanged() {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.warn('Scan queue listener failed', error);
    }
  });
}

/** A photo to queue: from the camera, the gallery, or Google's document scanner. */
export type QueuePhoto = { uri: string; mimeType?: string | null };

export async function enqueuePhoto(bookId: number, asset: QueuePhoto) {
  if (!scanDirectory.exists) scanDirectory.create({ intermediates: true, idempotent: true });

  const file = new File(scanDirectory, `scan-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`);
  await new File(asset.uri).copy(file);
  try {
    const id = await createScanJob(bookId, file.uri, asset.mimeType ?? 'image/jpeg');
    notifyQueueChanged();
    startScanQueueWorker();
    return id;
  } catch (error) {
    if (file.exists) file.delete();
    throw error;
  }
}

export function startScanQueueWorker() {
  if (worker) return;
  worker = processQueue()
    .catch((error) => console.error('Scan queue stopped unexpectedly', error))
    .finally(() => {
      worker = null;
      hasQueuedScanJobs()
        .then((hasQueuedJobs) => {
          if (hasQueuedJobs) startScanQueueWorker();
        })
        .catch((error) => console.error('Could not check for queued scans', error));
    });
}

async function processQueue() {
  while (true) {
    const job = await claimScanJob();
    if (!job) return;
    const controller = new AbortController();
    activeScans.set(job.id, controller);

    try {
      if (!job.image_uri) throw new Error('The saved scan photo is missing.');
      const file = new File(job.image_uri);
      if (!file.exists) throw new Error('The saved scan photo is missing.');

      let qr: ReturnType<typeof parseQr> = null;
      try {
        const codes = await scanFromURLAsync(file.uri, ['qr']);
        qr = codes.map((code) => parseQr(code.data)).find((candidate) => candidate !== null) ?? null;
      } catch {
        qr = null;
      }
      if (controller.signal.aborted) continue;

      let parsed: ParsedReceipt | null = null;
      let source: 'qr' | 'photo' = 'photo';
      if (qr) {
        if (await receiptExists(job.book_id, qr.accessKey)) {
          throw new Error('This receipt is already saved in this book.');
        }
        try {
          const response = await fetchNfce(qr.url, qr.accessKey, controller.signal);
          if (response.parsed.items.length > 0) {
            parsed = response.parsed;
            source = 'qr';
          }
        } catch (error) {
          if (controller.signal.aborted) continue;
          console.warn('Could not read the receipt QR page; falling back to photo reading', error);
        }
      }
      if (controller.signal.aborted) continue;

      if (!parsed) {
        const imageBase64 = await file.base64();
        parsed = await receiptFromPhoto(imageBase64, controller.signal, job.mime_type);
        if (qr) {
          parsed.url = qr.url;
          parsed.accessKey = parsed.accessKey ?? qr.accessKey;
        }
      }
      if (controller.signal.aborted) continue;
      if (parsed.items.length === 0) throw new Error('The AI found no items in the photo.');
      if (await receiptExists(job.book_id, parsed.accessKey)) {
        throw new Error('This receipt is already saved in this book.');
      }
      if (controller.signal.aborted) continue;

      const result = await markScanReady(job.id, parsed, source);
      if (result.changes && file.exists) {
        try {
          file.delete();
        } catch (error) {
          console.warn('Could not remove processed scan photo', error);
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        await markScanFailed(job.id, error instanceof Error ? error.message : String(error));
      }
    } finally {
      activeScans.delete(job.id);
      notifyQueueChanged();
    }
  }
}

export async function retryScanJob(id: number) {
  const result = await retryScanJobInDb(id);
  notifyQueueChanged();
  if (result.changes) startScanQueueWorker();
}

export async function removeScanJob(id: number) {
  activeScans.get(id)?.abort();
  const job = await getScanJob(id);
  await deleteScanJob(id);
  if (job?.image_uri) {
    const file = new File(job.image_uri);
    if (file.exists) file.delete();
  }
  notifyQueueChanged();
}
