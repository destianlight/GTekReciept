import { getOrCreateCategory, listCategories, setItemCategory } from './db';
import { categorize, loadAiSettings } from './ai';

/** Runs AI categorisation for saved items. Returns false (silently) when no AI key is set. */
export async function autoCategorize(bookId: number, items: { id: number; name: string }[]) {
  const s = await loadAiSettings();
  if (!s?.apiKey || items.length === 0) return false;
  const existing = (await listCategories(bookId)).map((c) => c.name);
  const names = await categorize(
    items.map((i) => i.name),
    existing,
  );
  for (let i = 0; i < items.length; i++) {
    const catId = await getOrCreateCategory(bookId, names[i]);
    await setItemCategory(items[i].id, catId);
  }
  return true;
}
