import type { ParsedReceipt } from './lib/db';

export type RootStackParamList = {
  Books: undefined;
  Book: { bookId: number; name: string };
  Review: { bookId: number; parsed: ParsedReceipt; source: 'qr' | 'photo'; queueJobId?: number };
  ScanQueue: { bookId: number };
  Receipt: { receiptId: number; bookId: number };
  Settings: undefined;
};

export type TabParamList = {
  Receipts: undefined;
  Scan: undefined;
  Reports: undefined;
};
