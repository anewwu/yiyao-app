// 一爻之間：傅佩榮數字卦的起卦規則與 AI 提示詞。
// App（Expo）和後端（Supabase Edge Function）共用這一份，避免兩邊算法不一致。
import { HEX, type HexEntry } from "./hexagrams.ts";

export { HEX };
export type { HexEntry };

// 先天八卦數：乾1 兌2 離3 震4 巽5 坎6 艮7 坤8 → [卦名, 自然物, 符號]
export const TRI: Record<number, [string, string, string]> = {
  1: ["乾", "天", "☰"], 2: ["兌", "澤", "☱"], 3: ["離", "火", "☲"], 4: ["震", "雷", "☳"],
  5: ["巽", "風", "☴"], 6: ["坎", "水", "☵"], 7: ["艮", "山", "☶"], 8: ["坤", "地", "☷"],
};
// 由下而上的爻，1 = 陽
export const BITS: Record<number, string> = { 1: "111", 2: "110", 3: "101", 4: "100", 5: "011", 6: "010", 7: "001", 8: "000" };
const FROM_BITS: Record<string, number> = Object.fromEntries(Object.entries(BITS).map(([k, v]) => [v, +k]));
export const POS = ["初", "二", "三", "四", "五", "上"];

export type Cast = { lo: number; up: number; mv: number; bits: string; lo2: number; up2: number; nbits: string };

/** 第一組數 ÷8 → 下卦，第二組 ÷8 → 上卦，第三組 ÷6 → 變爻（由下數起）；餘 0 視為 8／6。 */
export function cast(a: number, b: number, c: number): Cast {
  const lo = a % 8 || 8, up = b % 8 || 8, mv = c % 6 || 6;
  const bits = BITS[lo] + BITS[up];
  const nb = bits.split("");
  nb[mv - 1] = nb[mv - 1] === "1" ? "0" : "1";
  const nbits = nb.join("");
  return { lo, up, mv, bits, lo2: FROM_BITS[nbits.slice(0, 3)], up2: FROM_BITS[nbits.slice(3)], nbits };
}

export const hex = (lo: number, up: number): HexEntry => HEX["" + lo + up];

export function fullName(lo: number, up: number): string {
  const h = hex(lo, up);
  return lo === up ? TRI[up][0] + "為" + TRI[up][1] : TRI[up][1] + TRI[lo][1] + h[1];
}

/** i = 0..5（初爻到上爻） */
export function lineLabel(bits: string, i: number): string {
  const n = bits[i] === "1" ? "九" : "六";
  if (i === 0) return "初" + n;
  if (i === 5) return "上" + n;
  return n + POS[i];
}

export const SENSITIVE = /(病|健康|醫|手術|開刀|癌|藥|懷孕|生產|身體|憂鬱|焦慮症|法律|官司|訴訟|律師|告|合約|判決|投資|股票|股市|基金|加密|比特幣|虛擬幣|期貨|買房|房貸|理財|借錢|貸款|賭)/;

/** 問題是否太籠統（沿用原型的提示規則） */
export function vagueness(q: string): string {
  const core = q.replace(/[\s？?。，,！!]/g, "");
  if (core.length < 8) return "這個問題有點短。";
  if (/(未來|運勢|運氣|命運|如何|怎麼樣|會好嗎|好不好)/.test(q) && !/(該不該|要不要|能不能|是否|適合|還是|會不會)/.test(q) && !/(\d|月|年|週|周|半年|今天|明天|這次)/.test(q)) return "這個問題比較籠統，卦象會很難對焦。";
  return "";
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function summarize(nums: [number, number, number]) {
  const c = cast(...nums);
  const H = hex(c.lo, c.up), H2 = hex(c.lo2, c.up2);
  const mvLabel = lineLabel(c.bits, c.mv - 1);
  return {
    c, H, H2, mvLabel,
    ben: fullName(c.lo, c.up),
    zhi: fullName(c.lo2, c.up2),
    line: H[3][c.mv - 1],
  };
}

/** 與網頁原型相同的解卦提示詞 */
export function buildPrompt(question: string, nums: [number, number, number]): string {
  const { c, H, H2, mvLabel, ben, zhi } = summarize(nums);
  const sens = SENSITIVE.test(question);
  return `你是一位溫和、理性的《易經》解讀者，採用傅佩榮先生數字卦的讀法：本卦是現況，變爻爻辭是關鍵提醒，之卦是發展方向。請替提問者把卦象連結到他的問題。

提問者的問題：「${question}」
起卦數字：${nums.join("、")}
本卦：${ben}（第${H[0]}卦，下${TRI[c.lo][0]}上${TRI[c.up][0]}）
本卦卦辭：${H[2]}
變爻：${mvLabel}，爻辭：${H[3][c.mv - 1]}
之卦：${zhi}（第${H2[0]}卦），卦辭：${H2[2]}

寫作要求：
- 全部使用繁體中文、台灣用語，白話、溫暖、具體，約 350 到 500 字。
- 分成四段，每段開頭用「【】」標出小標：【卦象】一兩句說明本卦的意象與現況；【關鍵一爻】解釋變爻爻辭的字面意思，再說明它對這個問題的提醒；【走向】從之卦看事情可能怎麼發展；【可以想想】給二到三個具體的反思問題或行動方向，每點以「・」開頭。
- 不做絕對的吉凶斷言，不保證結果；把「吉、凶、悔、吝、厲、無咎」解釋成處境與態度的提醒。
- ${sens ? "這個問題涉及健康、法律或金錢，最後加一句溫和提醒：重要決定請以醫師、律師或專業理財人士的意見為準。" : "若問題涉及健康、法律或投資，最後加一句溫和提醒請諮詢專業人士；否則不必加。"}
- 不要使用 Markdown 符號（#、*、**）。`;
}

export const CHAT_MAX = 12; // 每一卦最多追問次數
export type ChatTurn = { role: "user" | "assistant"; content: string };

/** 追問對談的規則（與網頁原型相同），放在對話的第一則 */
export function buildFollowUpRules(question: string, nums: [number, number, number], ai: string): string {
  const { c, H, H2, mvLabel, ben, zhi } = summarize(nums);
  const sens = SENSITIVE.test(question);
  return `你是一位溫和、理性的《易經》老師，採用傅佩榮先生數字卦的讀法（本卦是現況，變爻爻辭是關鍵提醒，之卦是發展方向）。提問者已經起了一卦，現在針對不清楚的地方向你請教。

提問者原本的問題：「${question}」
起卦數字：${nums.join("、")}
本卦：${ben}（第${H[0]}卦）卦辭：${H[2]}
變爻：${mvLabel}，爻辭：${H[3][c.mv - 1]}
之卦：${zhi}（第${H2[0]}卦）卦辭：${H2[2]}
${ai ? "先前給他的白話解讀：\n" + ai.slice(0, 1800) : "（還沒有產生白話解讀）"}

回答規則：
- 繁體中文、台灣用語，像當面請教一樣自然，一次回答一個重點，約 120 到 250 字。
- 解釋古文時先說字面意思，再連回他的問題；緊扣這一卦，不要換成別的卦或重新起卦。
- 不做絕對的吉凶斷言或保證結果；不知道或卦象無法回答的，就直說，並建議他觀察或自問什麼。
- 若他問的是和這一卦無關的新事情，溫和建議他重新寫下問題、另起一卦。
- ${sens ? "這個問題涉及健康、法律或金錢，必要時提醒以醫師、律師或專業理財人士的意見為準。" : "涉及健康、法律或投資時，提醒以專業意見為準。"}
- 不要使用 Markdown 符號（#、*、**）。`;
}
