// POST /functions/v1/interpret
// body: { email, question, nums: [a,b,c], consent: true }
// 1. 檢查輸入與每日次數  2. 呼叫 Claude 解卦  3. 存紀錄  4. 寄信給提問者
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { buildPrompt, EMAIL_RE, summarize } from "../_shared/yijing.ts";
import { letterHTML } from "../_shared/letter.ts";

const DAILY_LIMIT = Number(Deno.env.get("DAILY_LIMIT") ?? "3");
const MAIL_FROM = Deno.env.get("MAIL_FROM") ?? "一爻之間 <reading@example.com>";

const anthropic = new Anthropic(); // 讀取 ANTHROPIC_API_KEY
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "method" });

  let body: { email?: string; question?: string; nums?: number[]; consent?: boolean };
  try { body = await req.json(); } catch { return json(400, { error: "bad_json" }); }

  const email = String(body.email ?? "").trim().toLowerCase();
  const question = String(body.question ?? "").trim().slice(0, 300);
  const nums = (body.nums ?? []).map((n) => Math.floor(Number(n)));
  if (!EMAIL_RE.test(email)) return json(400, { error: "email", message: "請填入正確的郵箱。" });
  if (!question) return json(400, { error: "question", message: "請先寫下你想問的問題。" });
  if (nums.length !== 3 || nums.some((n) => !Number.isFinite(n) || n <= 0 || n > 999999))
    return json(400, { error: "nums", message: "請填入三個正整數。" });
  if (body.consent !== true) return json(400, { error: "consent", message: "需要同意保存紀錄並寄信，才能解讀。" });
  const triple = nums as [number, number, number];

  // 每個 email 每 24 小時的次數上限
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count, error: cErr } = await db.from("readings").select("id", { count: "exact", head: true })
    .eq("email", email).gte("created_at", since);
  if (cErr) return json(500, { error: "db", message: "暫時無法讀取紀錄，請稍後再試。" });
  if ((count ?? 0) >= DAILY_LIMIT)
    return json(429, { error: "limit", message: `同一個郵箱一天最多問 ${DAILY_LIMIT} 次，明天再來。` });

  // 呼叫 Claude
  let ai = "";
  try {
    const res = await anthropic.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: buildPrompt(question, triple) }],
    } as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming);
    if (res.stop_reason === "refusal") return json(422, { error: "refused", message: "這個問題無法產生解讀，換個方式描述問題再試試。" });
    ai = res.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("").trim();
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json(503, { error: "busy", message: "問的人有點多，請過一分鐘再試。" });
    console.error(e);
    return json(502, { error: "ai", message: "解讀時連線中斷了，請再試一次。" });
  }

  const { ben, zhi, mvLabel } = summarize(triple);
  const { data: row, error: iErr } = await db.from("readings").insert({
    email, question, nums: triple, ben, zhi, moving: mvLabel, ai,
  }).select("id, created_at").single();
  if (iErr) console.error(iErr);

  // 寄信（失敗不影響畫面上的解讀）
  let emailed = false;
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (resendKey && row) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: MAIL_FROM,
        to: [email],
        subject: `一爻之間｜${question.slice(0, 30)}`,
        html: letterHTML({ question, nums: triple, ai, created_at: row.created_at }),
      }),
    });
    emailed = r.ok;
    if (r.ok) await db.from("readings").update({ emailed_at: new Date().toISOString() }).eq("id", row.id);
    else console.error("resend", r.status, await r.text());
  }

  return json(200, { id: row?.id ?? null, ai, emailed });
});
