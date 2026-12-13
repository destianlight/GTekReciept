import * as SQLite from 'expo-sqlite';

export type Book = { id: number; name: string; description: string; created_at: string };
export type Category = { id: number; book_id: number; name: string };
export type Receipt = {
  id: number;
  book_id: number;
  store: string;
  cnpj: string | null;
  issued_at: string; // ISO date
  total: number;
  access_key: string | null;
  source: 'qr' | 'photo' | 'manual';
  url: string | null;
  created_at: string;
};
export type Item = {
  id: number;
  receipt_id: number;
  name: string;
  code: string | null;
  qty: number;
  unit: string | null;
  unit_price: number;
  total: number;
  category_id: number | null;
};

/** A receipt as parsed from SEFAZ or AI, before it is saved. */
export type ParsedReceipt = {
  store: string;
  cnpj: string | null;
  issuedAt: string; // ISO
  total: number;
  accessKey: string | null;
  url: string | null;
  items: { name: string; code: string | null; qty: number; unit: string | null; unitPrice: number; total: number }[];
};

export type ScanJob = {
  id: number;
  book_id: number;
  image_uri: string | null;
  mime_type: string;
  source: 'qr' | 'photo';
  status: 'queued' | 'processing' | 'ready' | 'failed';
  error: string | null;
  parsed_json: string | null;
  created_at: string;
};

export const db = SQLite.openDatabaseSync('receipts.db');

export async function initDb() {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      UNIQUE(book_id, name)
    );
    CREATE TABLE IF NOT EXISTS receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      store TEXT NOT NULL,
      cnpj TEXT,
      issued_at TEXT NOT NULL,
      total REAL NOT NULL,
      access_key TEXT,
      source TEXT NOT NULL,
      url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(book_id, access_key)
    );
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_id INTEGER NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      code TEXT,
      qty REAL NOT NULL DEFAULT 1,
      unit TEXT,
      unit_price REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS scan_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      image_uri TEXT,
      mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
      source TEXT NOT NULL DEFAULT 'photo',
      status TEXT NOT NULL DEFAULT 'queued',
      error TEXT,
      parsed_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_receipts_book ON receipts(book_id, issued_at);
    CREATE INDEX IF NOT EXISTS idx_items_receipt ON items(receipt_id);
    CREATE INDEX IF NOT EXISTS idx_scan_queue_book ON scan_queue(book_id, status, id);
    UPDATE scan_queue SET status = 'queued' WHERE status = 'processing';
  `);
}

// ---------- Books ----------
export const listBooks = () => db.getAllAsync<Book>('SELECT * FROM books ORDER BY name COLLATE NOCASE');
export async function createBook(name: string, description: string) {
  const r = await db.runAsync('INSERT INTO books (name, description) VALUES (?, ?)', name.trim(), description.trim());
  return r.lastInsertRowId;
}
export const updateBook = (id: number, name: string, description: string) =>
  db.runAsync('UPDATE books SET name = ?, description = ? WHERE id = ?', name.trim(), description.trim(), id);
export const deleteBook = (id: number) => db.runAsync('DELETE FROM books WHERE id = ?', id);

// ---------- Categories ----------
export const listCategories = (bookId: number) =>
  db.getAllAsync<Category>('SELECT * FROM categories WHERE book_id = ? ORDER BY name COLLATE NOCASE', bookId);

export async function getOrCreateCategory(bookId: number, name: string): Promise<number> {
  const clean = name.trim().slice(0, 40);
  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM categories WHERE book_id = ? AND name = ? COLLATE NOCASE',
    bookId,
    clean,
  );
  if (existing) return existing.id;
  const r = await db.runAsync('INSERT INTO categories (book_id, name) VALUES (?, ?)', bookId, clean);
  return r.lastInsertRowId;
}

// ---------- Receipts ----------
export const listReceipts = (bookId: number, p: Period = { from: '0000-01-01', to: '9999-12-31' }) =>
  db.getAllAsync<Receipt & { item_count: number }>(
    `SELECT r.*, (SELECT COUNT(*) FROM items i WHERE i.receipt_id = r.id) AS item_count
     FROM receipts r WHERE r.book_id = ? AND r.issued_at >= ? AND r.issued_at < ?
     ORDER BY r.issued_at DESC, r.id DESC`,
    bookId,
    p.from,
    p.to,
  );
export const getReceipt = (id: number) => db.getFirstAsync<Receipt>('SELECT * FROM receipts WHERE id = ?', id);
export const deleteReceipt = (id: number) => db.runAsync('DELETE FROM receipts WHERE id = ?', id);

export const listItems = (receiptId: number) =>
  db.getAllAsync<Item & { category: string | null }>(
    `SELECT i.*, c.name AS category FROM items i LEFT JOIN categories c ON c.id = i.category_id
     WHERE i.receipt_id = ? ORDER BY i.id`,
    receiptId,
  );
export const setItemCategory = (itemId: number, categoryId: number | null) =>
  db.runAsync('UPDATE items SET category_id = ? WHERE id = ?', categoryId, itemId);

/** Editable fields of a line item. */
export type ItemFields = { name: string; qty: number; unit: string | null; unitPrice: number; total: number };

export const updateItem = (id: number, f: ItemFields) =>
  db.runAsync('UPDATE items SET name = ?, qty = ?, unit = ?, unit_price = ?, total = ? WHERE id = ?', f.name, f.qty, f.unit, f.unitPrice, f.total, id);
export const deleteItem = (id: number) => db.runAsync('DELETE FROM items WHERE id = ?', id);
export async function addItem(receiptId: number, f: ItemFields) {
  const r = await db.runAsync(
    'INSERT INTO items (receipt_id, name, code, qty, unit, unit_price, total) VALUES (?, ?, NULL, ?, ?, ?, ?)',
    receiptId,
    f.name,
    f.qty,
    f.unit,
    f.unitPrice,
    f.total,
  );
  return r.lastInsertRowId;
}
export const setReceiptTotal = (id: number, total: number) => db.runAsync('UPDATE receipts SET total = ? WHERE id = ?', total, id);

export async function receiptExists(bookId: number, accessKey: string | null) {
  if (!accessKey) return false;
  const r = await db.getFirstAsync('SELECT id FROM receipts WHERE book_id = ? AND access_key = ?', bookId, accessKey);
  return !!r;
}

export const listScanJobs = (bookId: number) =>
  db.getAllAsync<ScanJob>('SELECT * FROM scan_queue WHERE book_id = ? ORDER BY id DESC', bookId);
export const getScanJob = (id: number) => db.getFirstAsync<ScanJob>('SELECT * FROM scan_queue WHERE id = ?', id);
export async function createScanJob(bookId: number, imageUri: string, mimeType: string) {
  const result = await db.runAsync(
    'INSERT INTO scan_queue (book_id, image_uri, mime_type, status) VALUES (?, ?, ?, ?)',
    bookId,
    imageUri,
    mimeType,
    'queued',
  );
  return result.lastInsertRowId;
}
export async function claimScanJob() {
  const job = await db.getFirstAsync<ScanJob>(
    "SELECT * FROM scan_queue WHERE status = 'queued' ORDER BY id LIMIT 1",
  );
  if (!job) return null;
  const result = await db.runAsync(
    "UPDATE scan_queue SET status = 'processing', error = NULL WHERE id = ? AND status = 'queued'",
    job.id,
  );
  return result.changes ? job : null;
}
export const markScanReady = (id: number, parsed: ParsedReceipt, source: 'qr' | 'photo') =>
  db.runAsync(
    "UPDATE scan_queue SET status = 'ready', image_uri = NULL, parsed_json = ?, source = ?, error = NULL WHERE id = ? AND status = 'processing'",
    JSON.stringify(parsed),
    source,
    id,
  );
export const markScanFailed = (id: number, error: string) =>
  db.runAsync(
    "UPDATE scan_queue SET status = 'failed', error = ? WHERE id = ? AND status = 'processing'",
    error,
    id,
  );
export const retryScanJob = (id: number) =>
  db.runAsync(
    "UPDATE scan_queue SET status = 'queued', error = NULL WHERE id = ? AND status = 'failed' AND image_uri IS NOT NULL",
    id,
  );
export const hasQueuedScanJobs = async () => {
  const result = await db.getFirstAsync<{ pending: number }>(
    "SELECT EXISTS(SELECT 1 FROM scan_queue WHERE status = 'queued') AS pending",
  );
  return result?.pending === 1;
};
export const deleteScanJob = (id: number) => db.runAsync('DELETE FROM scan_queue WHERE id = ?', id);

/** Saves a parsed receipt. Returns the new receipt id and item ids, in order. */
export async function saveReceipt(bookId: number, p: ParsedReceipt, source: Receipt['source']) {
  let receiptId = 0;
  const itemIds: number[] = [];
  await db.withTransactionAsync(async () => {
    const r = await db.runAsync(
      `INSERT INTO receipts (book_id, store, cnpj, issued_at, total, access_key, source, url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      bookId,
      p.store || 'Unknown store',
      p.cnpj,
      p.issuedAt,
      p.total,
      p.accessKey,
      source,
      p.url,
    );
    receiptId = r.lastInsertRowId;
    for (const it of p.items) {
      const ir = await db.runAsync(
        `INSERT INTO items (receipt_id, name, code, qty, unit, unit_price, total) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        receiptId,
        it.name,
        it.code,
        it.qty,
        it.unit,
        it.unitPrice,
        it.total,
      );
      itemIds.push(ir.lastInsertRowId);
    }
  });
  return { receiptId, itemIds };
}

// ---------- Reports ----------
export type Period = { from: string; to: string }; // ISO dates, inclusive from, exclusive to

export const totalsByCategory = (bookId: number, p: Period) =>
  db.getAllAsync<{ category: string; total: number }>(
    `SELECT COALESCE(c.name, 'Uncategorized') AS category, SUM(i.total) AS total
     FROM items i JOIN receipts r ON r.id = i.receipt_id LEFT JOIN categories c ON c.id = i.category_id
     WHERE r.book_id = ? AND r.issued_at >= ? AND r.issued_at < ?
     GROUP BY category ORDER BY total DESC`,
    bookId,
    p.from,
    p.to,
  );

export const totalsByMonth = (bookId: number, p: Period) =>
  db.getAllAsync<{ month: string; total: number }>(
    `SELECT substr(issued_at, 1, 7) AS month, SUM(total) AS total FROM receipts
     WHERE book_id = ? AND issued_at >= ? AND issued_at < ? GROUP BY month ORDER BY month`,
    bookId,
    p.from,
    p.to,
  );

export const periodSummary = (bookId: number, p: Period) =>
  db.getFirstAsync<{ total: number | null; count: number }>(
    `SELECT SUM(total) AS total, COUNT(*) AS count FROM receipts WHERE book_id = ? AND issued_at >= ? AND issued_at < ?`,
    bookId,
    p.from,
    p.to,
  );

export const exportRows = (bookId: number, p: Period) =>
  db.getAllAsync<{
    issued_at: string;
    store: string;
    cnpj: string | null;
    access_key: string | null;
    item: string;
    code: string | null;
    qty: number;
    unit: string | null;
    unit_price: number;
    item_total: number;
    category: string | null;
    receipt_total: number;
  }>(
    `SELECT r.issued_at, r.store, r.cnpj, r.access_key, i.name AS item, i.code, i.qty, i.unit, i.unit_price,
            i.total AS item_total, c.name AS category, r.total AS receipt_total
     FROM items i JOIN receipts r ON r.id = i.receipt_id LEFT JOIN categories c ON c.id = i.category_id
     WHERE r.book_id = ? AND r.issued_at >= ? AND r.issued_at < ?
     ORDER BY r.issued_at, r.id, i.id`,
    bookId,
    p.from,
    p.to,
  );
