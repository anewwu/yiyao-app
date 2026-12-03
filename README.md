# 一爻之間・手機 App

傅佩榮數字卦的問卦 App：寫下具體的問題、挑三組數字，起出本卦、變爻、之卦，再由 AI 寫白話解讀，並把解讀寄到提問者的信箱。畫面沿用網頁原型的美編版（宋體、朱紅、水墨卦象）。

## 結構

| 位置 | 內容 |
|---|---|
| `App.tsx` | App 畫面：問題、三組數字、郵箱、結果、過去的卜問 |
| `src/components/Hexagram.tsx` | 水墨卦象（動爻朱紅，老陽 ○、老陰 ×） |
| `src/theme.ts` | 色票（淺色／深色）、字型、字級 |
| `src/lib/api.ts` | 呼叫後端、手機內的紀錄 |
| `supabase/functions/_shared/` | 起卦規則、卦爻辭、AI 提示詞、信件樣式（App 和後端共用） |
| `supabase/functions/interpret/` | 後端：檢查次數 → Claude 解卦 → 存紀錄 → 用 Resend 寄信 |
| `supabase/migrations/` | 資料表 `readings`，以及每位提問者的名冊 `askers` |

## 起卦規則

第一組數 ÷8 的餘數 → 下卦；第二組 ÷8 → 上卦；第三組 ÷6 → 變爻（由下往上數）。餘 0 當作 8／6。先天數：乾1 兌2 離3 震4 巽5 坎6 艮7 坤8。

## 在自己手機上試

1. 安裝 Node.js 22 以上，在這個資料夾執行 `npm install`。
2. 複製 `.env.example` 成 `.env`，填入 Supabase 網址與 anon key。
3. `npx expo start`，用手機上的 Expo Go 掃 QR code。

## 架後端（Supabase）

```bash
npx supabase login
npx supabase link --project-ref 你的專案代號
npx supabase db push                                   # 建立資料表
npx supabase secrets set ANTHROPIC_API_KEY=... RESEND_API_KEY=... MAIL_FROM="一爻之間 <reading@你的網域>"
npx supabase functions deploy interpret --no-verify-jwt
```

- 紀錄只有後端讀得到（資料表開了 RLS、沒有開放規則）。在 Supabase 後台的 Table Editor 看 `askers` 就是每位提問者的名冊。
- 同一個郵箱一天預設最多 3 次，用 `DAILY_LIMIT` 調整。
- 寄信要先在 Resend 驗證自己的網域，`MAIL_FROM` 要用那個網域。

## 上架

用 Expo 的 EAS 雲端打包：`npx eas build --platform all`，再 `npx eas submit`。需要 Apple 開發者帳號（每年 99 美元）與 Google Play 開發者帳號（一次 25 美元）。上架前還要準備：App 圖示、隱私權政策網址（因為收集 email）、商店截圖。

## 還沒做

- App 圖示與啟動畫面
- 提問者在 App 裡查看自己過去寄出的所有紀錄（目前手機只存本機紀錄，完整紀錄在信箱與後台）
- 紫微斗數（第二階段）
