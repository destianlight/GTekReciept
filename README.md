# GTekReciept (Android)

Standalone Android app (Expo SDK 58 / React Native) for Brazilian NFC-e receipts. Everything is stored on
the phone (SQLite). There is no backend.

## Features
- **Books**: separate sets of receipts (Personal, a company, …). Just a name and a description. Long-press to edit or delete.
- **QR scan**: reads the NFC-e QR code, opens the SEFAZ lookup page (built for SEFAZ-RJ's layout, which many states share) and saves store, date, total and every item.
  If the page layout isn't recognised, the page text goes to your AI provider to extract the items.
- **Photo scan fallback**: take or pick a photo and the AI reads the receipt (Claude or OpenAI; DeepSeek has no image input).
- **AI categories**: after saving, each item gets a general category. The book's existing categories go with every call so the AI reuses them.
  Tap any item to change its category, or re-run the AI.
- **Reports**: total, receipt count and average for this month, last month, this year, the last 12 months or all time. Category donut chart, monthly bars, **CSV export** (`;`-separated, comma decimals, UTF-8 BOM, so it opens in Excel).
- **Settings**: pick a provider (Claude / OpenAI / DeepSeek), paste an API key and optionally change the model. Keys live in Android's encrypted SecureStore.

## Run / build
```bash
npm install
npx expo run:android          # dev build on a connected device or emulator (needs Android SDK)
```
Release APK/AAB without Android Studio, using EAS:
```bash
npx eas-cli@latest build -p android --profile preview      # APK to sideload
npx eas-cli@latest build -p android --profile production   # AAB for Play Store
```
(`eas build:configure` creates `eas.json` on first run. For a preview APK, set `"buildType": "apk"` under `build.preview.android`.)

Local release build: `npx expo prebuild -p android && cd android && ./gradlew assembleRelease`.

Expo Go won't work for everything because the app uses native modules (camera, SQLite, SecureStore). Use a dev build.

## Code map
- `App.tsx`: navigation (Books → book tabs: Receipts / Scan / Reports; Review, Receipt, Settings)
- `src/lib/db.ts`: SQLite schema and queries (books, categories, receipts, items)
- `src/lib/nfce.ts`: QR parsing, access-key decoding and the SEFAZ HTML parser
- `src/lib/ai.ts`: Claude / OpenAI / DeepSeek calls (photo extraction, page-text extraction, categorisation)
- `src/screens/*`: UI

## Notes
- Default models: `claude-haiku-5-5`, `gpt-4.1-mini`, `deepseek-chat`. You can change them in Settings if a provider renames its models.
- Duplicate receipts (same access key in the same book) are rejected.
- Tax reform (IBS/CBS/IS, NT 2025.002): the SEFAZ consumer page shows items and totals, not the full XML. Reform tax groups are therefore not
  captured. The access key, CNPJ and per-item data are stored, so XML import can be added later.
