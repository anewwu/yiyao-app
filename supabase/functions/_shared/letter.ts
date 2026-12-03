// 寄給提問者的信：沿用美編版的信件樣式（宋體標題、朱紅左線引言）。
import { summarize } from "./yijing.ts";

const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const S = "font-family:'Noto Serif TC','Songti TC','PMingLiU',serif;";
const K = "font-family:'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif;";
const M = "font-family:'IBM Plex Mono',Menlo,monospace;";

export function letterHTML(r: { question: string; nums: [number, number, number]; ai: string; created_at: string }) {
  const { ben, zhi, mvLabel, line } = summarize(r.nums);
  const d = new Date(r.created_at);
  const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  const ai = esc(r.ai.trim()).replace(/\n/g, "<br>");
  return `<!doctype html><html><body style="margin:0;background:#f3f2ee;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f2ee;"><tr><td align="center" style="padding:32px 16px;">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
<tr><td style="border-bottom:3px solid #1a1b1b;padding-bottom:16px;">
  <div style="${S}font-size:32px;letter-spacing:.2em;color:#1a1b1b;">一爻之間</div>
  <div style="${K}font-size:13px;color:#56595a;letter-spacing:.08em;margin-top:8px;">一爻之間，除了動靜，還有許多光景</div>
</td></tr>
<tr><td style="padding:24px 0;">
  <div style="${M}font-size:12px;color:#8b8e8f;letter-spacing:.04em;">${date}　${r.nums.map((n) => String(n).padStart(3, "0")).join(" / ")}</div>
  <div style="${S}font-size:20px;font-weight:600;color:#1a1b1b;line-height:1.5;margin:8px 0 12px;">${esc(r.question)}</div>
  <div style="${K}font-size:14px;color:#56595a;line-height:1.8;">本卦 <b style="${S}color:#1a1b1b;">${esc(ben)}</b>　→　之卦 <b style="${S}color:#1a1b1b;">${esc(zhi)}</b></div>
  <div style="${S}font-size:16px;line-height:1.8;color:#1a1b1b;margin-top:8px;padding-left:12px;border-left:2px solid #b23a2e;"><span style="${K}font-size:12px;color:#b23a2e;letter-spacing:.12em;">${esc(mvLabel)}</span><br>${esc(line)}</div>
  <div style="${S}font-size:16px;line-height:1.95;color:#1a1b1b;margin-top:24px;">${ai}</div>
</td></tr>
<tr><td style="border-top:1px solid #d9d8d2;padding-top:16px;${K}font-size:12px;color:#8b8e8f;line-height:1.8;">
  卦辭與爻辭依《周易》通行本。解讀僅供自我省思，不代替醫療、法律或財務等專業意見。
</td></tr>
</table></td></tr></table></body></html>`;
}
