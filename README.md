# GTekReciept

Private-use native Android receipt and expense tracker.

## Features
- Kotlin + Jetpack Compose Android app
- Camera capture and photo picker
- DeepSeek Vision (`deepseek-flash`) and Anthropic Claude vision integration
- Enter your own API key in Settings; keys encrypted at rest with Android Keystore
- Local Room / SQLite database, one database row per receipt line item
- Basic duplicate warning using vendor/date/invoice number (vendor/date fallback when invoice number is blank)
- Date-range report and category totals
- UTF-8 CSV export with semicolon separators, opens in Excel
- English and Brazilian Portuguese interface
- Fixed currency: Brazilian Real (BRL)
- GitHub Actions workflow builds a debug APK

## Build from GitHub
1. Create a GitHub repository.
2. Unzip this ZIP and upload the contents of the `GTekReciept` folder to the repository root.
3. Commit to `main` or `master`.
4. Open the repository's Actions tab and run **Build Android APK** (push also triggers it).
5. Download the `GTekReciept-debug-apk` artifact.
6. Extract `app-debug.apk` and install it on your Android phone.

## Build locally
Open this folder in Android Studio with JDK 17 and Android SDK Platform 35. Allow Gradle sync, then build the `app` debug variant. Output:
`app/build/outputs/apk/debug/app-debug.apk`

## First use
Open Settings, choose language and AI provider, paste the matching API key and save. Return Home and scan a receipt.
- DeepSeek key: https://platform.deepseek.com/
- Anthropic key: https://console.anthropic.com/

## Implementation notes
- DeepSeek uses the official vision-capable `deepseek-flash` model through `https://api.deepseek.com/chat/completions`.
- Claude uses `claude-sonnet-4-5` through the Anthropic Messages API. If Anthropic changes model availability, update the model ID in `ReceiptAi.kt`.
- AI extraction may be imperfect. Review extracted lines before saving.
- Receipt images are sent directly to the selected AI provider; there is no app backend.
- Local API keys are encrypted at rest. A key in any client-side app can still be extracted from a compromised/rooted device or a modified APK. This project is for private use, not public distribution.
- This MVP provides review-before-save but not inline editing of extracted receipt fields yet. Date filters are typed as YYYY-MM-DD. The duplicate check can warn on two separate same-vendor same-day receipts if invoice numbers are absent.
