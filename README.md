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
| `supabase/functions/interpret/` | 後端：確認登入 → 檢查次數（綁帳號）→ Claude 解卦 → 存紀錄 → 用 Resend 寄信 |
| `supabase/functions/ask/` | 後端：針對某一卦追問，每卦最多 12 次，對話存回紀錄 |
| `supabase/migrations/` | 資料表 `readings`（綁帳號、含追問對話），以及每位提問者的名冊 `askers` |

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
npx supabase db push                                   # 建立資料表與權限
npx supabase secrets set ANTHROPIC_API_KEY=... RESEND_API_KEY=... MAIL_FROM="一爻之間 <reading@你的網域>"
npx supabase functions deploy interpret
npx supabase functions deploy ask
```

**郵箱驗證碼登入**（在 Supabase 後台設定一次）：

1. Authentication → Sign In / Providers → Email：開啟，驗證碼長度設 6 位、有效時間 600 秒。
2. Authentication → Emails → SMTP Settings：改用 Resend 的 SMTP（主機 `smtp.resend.com`、帳號 `resend`、密碼是 Resend API key、寄件人用你驗證過的網域）。
3. Authentication → Emails → Templates → Magic Link：內文改成顯示驗證碼，例如「你的一爻之間登入驗證碼：{{ .Token }}，10 分鐘內有效。」

- 每個人只看得到自己的紀錄（資料表 RLS：本人可讀，寫入只由後端處理）。在 Supabase 後台看 `askers` 就是名冊。
- 每個帳號一天預設最多 3 卦，用 `DAILY_LIMIT` 調整；每一卦最多追問 12 次。
- 同意保存紀錄的勾選在登入畫面，第一次登入勾一次就好。

## 上架

用 Expo 的 EAS 雲端打包：`npx eas build --platform all`，再 `npx eas submit`。需要 Apple 開發者帳號（每年 99 美元）與 Google Play 開發者帳號（一次 25 美元）。上架前還要準備：App 圖示、隱私權政策網址（因為收集 email）、商店截圖。

## 還沒做

- App 圖示與啟動畫面
- 紫微斗數（第二階段）
