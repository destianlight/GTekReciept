import * as SecureStore from 'expo-secure-store';
import type { ParsedReceipt } from './db';

export type Provider = 'claude' | 'openai' | 'deepseek';
export type AiSettings = { provider: Provider; apiKey: string; model: string };

export const PROVIDERS: Record<Provider, { label: string; defaultModel: string; vision: boolean }> = {
  claude: { label: 'Claude (Anthropic)', defaultModel: 'claude-haiku-5-5', vision: true },
  openai: { label: 'OpenAI', defaultModel: 'gpt-4.1-mini', vision: true },
  deepseek: { label: 'DeepSeek', defaultModel: 'deepseek-flash', vision: true },
};

export async function loadAiSettings(): Promise<AiSettings | null> {
  const provider = (await SecureStore.getItemAsync('ai_provider')) as Provider | null;
  if (!provider || !PROVIDERS[provider]) return null;
  const apiKey = (await SecureStore.getItemAsync(`ai_key_${provider}`)) ?? '';
  const model = (await SecureStore.getItemAsync(`ai_model_${provider}`)) || PROVIDERS[provider].defaultModel;
  return { provider, apiKey, model };
}

export async function getProviderConfig(provider: Provider) {
  return {
    apiKey: (await SecureStore.getItemAsync(`ai_key_${provider}`)) ?? '',
    model: (await SecureStore.getItemAsync(`ai_model_${provider}`)) || PROVIDERS[provider].defaultModel,
  };
}

export async function saveAiSettings(s: AiSettings) {
  await SecureStore.setItemAsync('ai_provider', s.provider);
  await SecureStore.setItemAsync(`ai_key_${s.provider}`, s.apiKey.trim());
  await SecureStore.setItemAsync(`ai_model_${s.provider}`, s.model.trim() || PROVIDERS[s.provider].defaultModel);
}

async function requireSettings(needVision: boolean) {
  const s = await loadAiSettings();
  if (!s || !s.apiKey) throw new Error('Set an AI provider and API key in Settings first.');
  if (needVision && !PROVIDERS[s.provider].vision)
    throw new Error(`${PROVIDERS[s.provider].label} can't read images. Pick another provider for photo scans.`);
  return s;
}

/** Sends one prompt (optionally with a JPEG) and returns the model's text answer. */
async function complete(
  s: AiSettings,
  prompt: string,
  imageBase64?: string,
  signal?: AbortSignal,
  imageMimeType = 'image/jpeg',
): Promise<string> {
  if (s.provider === 'claude') {
    const content: unknown[] = [];
    if (imageBase64) {
      content.push({ type: 'image', source: { type: 'base64', media_type: imageMimeType, data: imageBase64 } });
    }
    content.push({ type: 'text', text: prompt });
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': s.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model: s.model, max_tokens: 4096, messages: [{ role: 'user', content }] }),
      signal,
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error?.message ?? `Claude error ${res.status}`);
    return (json.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
  }

  const base = s.provider === 'openai' ? 'https://api.openai.com/v1' : 'https://api.deepseek.com';
  const content: unknown = imageBase64
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:${imageMimeType};base64,${imageBase64}` } },
      ]
    : prompt;
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${s.apiKey}` },
    body: JSON.stringify({
      model: s.model,
      messages: [{ role: 'user', content }],
      // DeepSeek's vision docs don't cover JSON mode with images, so only ask for it on text requests there.
      // parseJson() below copes with either answer.
      ...(s.provider === 'deepseek' && imageBase64 ? {} : { response_format: { type: 'json_object' } }),
    }),
    signal,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message ?? `${PROVIDERS[s.provider].label} error ${res.status}`);
  return json.choices?.[0]?.message?.content ?? '';
}

function parseJson<T>(text: string): T {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('The AI did not return JSON.');
  return JSON.parse(text.slice(start, end + 1)) as T;
}

const RECEIPT_SCHEMA = `Return ONLY a JSON object with this shape:
{"store": string, "cnpj": string|null, "issuedAt": "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM:SS", "total": number,
 "accessKey": 44-digit string or null,
 "items": [{"name": string, "code": string|null, "qty": number, "unit": string|null, "unitPrice": number, "total": number}]}
Numbers use a dot as decimal separator. "total" is the amount paid (Valor a pagar), after discounts.`;

type AiReceipt = Omit<ParsedReceipt, 'url'>;

function normalize(r: Partial<AiReceipt>, url: string | null): ParsedReceipt {
  const items = (r.items ?? [])
    .filter((i) => i && i.name)
    .map((i) => ({
      name: String(i.name).trim(),
      code: i.code ? String(i.code) : null,
      qty: Number(i.qty) || 1,
      unit: i.unit ? String(i.unit) : null,
      unitPrice: Number(i.unitPrice) || Number(i.total) || 0,
      total: Number(i.total) || (Number(i.qty) || 1) * (Number(i.unitPrice) || 0),
    }));
  const key = r.accessKey ? String(r.accessKey).replace(/\D/g, '') : '';
  return {
    store: r.store ? String(r.store) : '',
    cnpj: r.cnpj ? String(r.cnpj) : null,
    issuedAt: r.issuedAt && /^\d{4}-\d{2}-\d{2}/.test(r.issuedAt) ? r.issuedAt : new Date().toISOString().slice(0, 10),
    total: Number(r.total) || Math.round(items.reduce((s, i) => s + i.total, 0) * 100) / 100,
    accessKey: key.length === 44 ? key : null,
    url,
    items,
  };
}

export async function receiptFromPhoto(
  imageBase64: string,
  signal?: AbortSignal,
  imageMimeType?: string,
): Promise<ParsedReceipt> {
  const s = await requireSettings(true);
  const text = await complete(
    s,
    `This is a photo of a Brazilian receipt (NFC-e / cupom fiscal). Read every purchased item.\n${RECEIPT_SCHEMA}`,
    imageBase64,
    signal,
    imageMimeType,
  );
  return normalize(parseJson<AiReceipt>(text), null);
}

/** Fallback when the SEFAZ page layout isn't recognised: let the AI read the page text. */
export async function receiptFromPageText(pageText: string, url: string, accessKey: string | null, signal?: AbortSignal) {
  const s = await requireSettings(false);
  const text = await complete(
    s,
    `Below is the text of a Brazilian NFC-e consultation page from SEFAZ. Extract the receipt.\n${RECEIPT_SCHEMA}\n\nPAGE TEXT:\n${pageText.slice(0, 20000)}`,
    undefined,
    signal,
  );
  const r = normalize(parseJson<AiReceipt>(text), url);
  if (!r.accessKey) r.accessKey = accessKey;
  return r;
}

/**
 * Assigns a short, general category to each item. Existing categories of the book are sent
 * so the AI reuses them instead of inventing near-duplicates.
 */
export async function categorize(itemNames: string[], existing: string[]): Promise<string[]> {
  const s = await requireSettings(false);
  const prompt = `You categorise purchased items from Brazilian receipts for a simple expense tracker.
Use broad, general categories (e.g. Groceries, Meat & Fish, Produce, Bakery, Dairy, Beverages, Alcohol, Cleaning,
Personal Care, Pharmacy, Pet, Household, Fuel, Restaurant, Electronics, Clothing, Other).
Existing categories (reuse one of these whenever it fits; match spelling exactly): ${JSON.stringify(existing)}
Only create a new category if none of the existing ones fit. Category names are in English, 1-3 words, Title Case.
Items (product names are often abbreviated Portuguese):
${itemNames.map((n, i) => `${i}: ${n}`).join('\n')}
Return ONLY JSON: {"categories": [string, ...]} with exactly ${itemNames.length} entries, in the same order.`;
  const out = parseJson<{ categories: string[] }>(await complete(s, prompt));
  const cats = Array.isArray(out.categories) ? out.categories : [];
  return itemNames.map((_, i) => (typeof cats[i] === 'string' && cats[i].trim() ? cats[i].trim() : 'Other'));
}

export async function testConnection(s: AiSettings) {
  const text = await complete(s, 'Reply with the JSON object {"ok": true} and nothing else.');
  return parseJson<{ ok: boolean }>(text).ok === true;
}
