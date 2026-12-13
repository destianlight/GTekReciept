import type { ParsedReceipt } from './db';

/**
 * NFC-e QR codes hold a URL to the state SEFAZ lookup page, e.g. for Rio de Janeiro:
 *   https://consultadfe.fazenda.rj.gov.br/consultaNFCe/QRCode?p=<44-digit key>|2|1|1|<hash>
 * Older (v1) codes use ?chNFe=<key>&nVersao=100&...
 */
export function parseQr(data: string): { url: string; accessKey: string | null } | null {
  const text = data.trim();
  if (!/^https?:\/\//i.test(text)) return null;
  let key: string | null = null;
  const m = text.match(/[?&](?:p|chNFe)=([^&]+)/i);
  if (m) {
    const digits = decodeURIComponent(m[1]).match(/\d{44}/);
    key = digits ? digits[0] : null;
  }
  if (!key) {
    const any = text.match(/\d{44}/);
    key = any ? any[0] : null;
  }
  return { url: text, accessKey: key };
}

/** Data that can be read from the access key itself (cUF AAMM CNPJ mod serie nNF ...). */
export function infoFromKey(key: string | null) {
  if (!key || key.length !== 44) return { cnpj: null as string | null, yearMonth: null as string | null, uf: null as string | null };
  const yy = key.slice(2, 4);
  const mm = key.slice(4, 6);
  const c = key.slice(6, 20);
  return {
    uf: key.slice(0, 2), // 33 = RJ
    yearMonth: `20${yy}-${mm}`,
    cnpj: `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`,
  };
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decode(s: string) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}
export function stripTags(html: string) {
  return decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(tr|div|p|li)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*/g, '\n')
    .trim();
}

/** "1.234,56" -> 1234.56 */
export function brNumber(s: string | null | undefined): number {
  if (!s) return 0;
  const m = s.match(/-?[\d.]*\d(?:,\d+)?/);
  if (!m) return 0;
  return Number(m[0].replace(/\./g, '').replace(',', '.')) || 0;
}

function byClass(html: string, cls: string): string | null {
  const re = new RegExp(`<[^>]+class="[^"]*\\b${cls}\\b[^"]*"[^>]*>([\\s\\S]*?)</(?:span|div|td|label)>`, 'i');
  const m = html.match(re);
  return m ? stripTags(m[1]) : null;
}

function afterLabel(text: string) {
  return text.replace(/^[^:]*:\s*/, '').trim();
}

/**
 * Parses the standard NFC-e "consulta" HTML layout used by SEFAZ-RJ (and SVRS states):
 * items in <tr id="Item + n"> with spans txtTit, RCod, Rqtd, RUN, RvlUnit and valor;
 * store in .txtTopo; total in .totalNumb next to "Valor a pagar".
 */
export function parseNfceHtml(html: string, url: string, accessKey: string | null): ParsedReceipt {
  const items: ParsedReceipt['items'] = [];
  const chunks = html.split(/<tr[^>]+id="Item\s*\+\s*\d+"[^>]*>/i).slice(1);
  for (const raw of chunks) {
    const chunk = raw.split(/<\/tr>/i)[0];
    const name = byClass(chunk, 'txtTit');
    if (!name) continue;
    const code = byClass(chunk, 'RCod');
    const qty = brNumber(afterLabel(byClass(chunk, 'Rqtd') ?? '1'));
    const unit = afterLabel(byClass(chunk, 'RUN') ?? '') || null;
    const unitPrice = brNumber(afterLabel(byClass(chunk, 'RvlUnit') ?? ''));
    const total = brNumber(byClass(chunk, 'valor')) || Math.round(qty * unitPrice * 100) / 100;
    items.push({
      name: name.replace(/\s+/g, ' ').trim(),
      code: code ? (code.match(/\d+/)?.[0] ?? null) : null,
      qty: qty || 1,
      unit,
      unitPrice: unitPrice || total,
      total,
    });
  }

  const text = stripTags(html);
  const store = byClass(html, 'txtTopo') ?? '';
  const cnpjMatch = text.match(/CNPJ:?\s*([\d./-]{14,18})/i);
  const keyInfo = infoFromKey(accessKey);

  let total = 0;
  const pay = html.match(/Valor a pagar[\s\S]{0,200}?class="[^"]*totalNumb[^"]*"[^>]*>([^<]+)</i);
  if (pay) total = brNumber(pay[1]);
  if (!total) {
    const t = text.match(/Valor a pagar R?\$?:?\s*([\d.,]+)/i) ?? text.match(/Valor total R?\$?:?\s*([\d.,]+)/i);
    if (t) total = brNumber(t[1]);
  }
  if (!total) total = Math.round(items.reduce((s, i) => s + i.total, 0) * 100) / 100;

  let issuedAt = new Date().toISOString().slice(0, 10);
  const em = text.match(/Emiss[ãa]o:?\s*(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}:\d{2}))?/i);
  if (em) issuedAt = `${em[3]}-${em[2]}-${em[1]}${em[4] ? 'T' + em[4] : ''}`;
  else if (keyInfo.yearMonth) issuedAt = `${keyInfo.yearMonth}-01`;

  return {
    store: store.replace(/\s+/g, ' ').trim(),
    cnpj: cnpjMatch ? cnpjMatch[1] : keyInfo.cnpj,
    issuedAt,
    total,
    accessKey,
    url,
    items,
  };
}

export async function fetchNfce(url: string, accessKey: string | null, signal?: AbortSignal) {
  const res = await fetch(url, {
    signal,
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'pt-BR,pt;q=0.9',
    },
  });
  if (!res.ok) throw new Error(`SEFAZ returned HTTP ${res.status}`);
  const html = await res.text();
  return { html, parsed: parseNfceHtml(html, url, accessKey) };
}
