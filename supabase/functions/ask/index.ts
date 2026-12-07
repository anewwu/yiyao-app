// POST /functions/v1/ask（需要登入）
// body: { reading_id, question }
// 針對某一卦追問：只能問自己的紀錄，每卦最多 CHAT_MAX 次，對話存回紀錄的 chat 欄位。
import Anthropic from "@anthropic-ai/sdk";
import { buildFollowUpRules, CHAT_MAX, type ChatTurn } from "../_shared/yijing.ts";
import { cors, currentUser, db, json } from "../_shared/http.ts";

const anthropic = new Anthropic();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "method" });

  const user = await currentUser(req);
  if (!user) return json(401, { error: "auth", message: "請先用郵箱驗證碼登入。" });

  let body: { reading_id?: string; question?: string };
  try { body = await req.json(); } catch { return json(400, { error: "bad_json" }); }
  const q = String(body.question ?? "").trim().slice(0, 300);
  if (!q) return json(400, { error: "question", message: "請寫下想追問的內容。" });

  const { data: r, error } = await db.from("readings").select("id, user_id, question, nums, ai, chat")
    .eq("id", String(body.reading_id ?? "")).maybeSingle();
  if (error || !r || r.user_id !== user.id) return json(404, { error: "not_found", message: "找不到這一卦的紀錄。" });

  const chat: ChatTurn[] = Array.isArray(r.chat) ? r.chat : [];
  if (chat.filter((m) => m.role === "user").length >= CHAT_MAX)
    return json(429, { error: "limit", message: `這一卦已經追問 ${CHAT_MAX} 次了。想問新的事情，建議重新起一卦。` });

  const rules = buildFollowUpRules(r.question, r.nums as [number, number, number], r.ai ?? "");
  // 規則當第一則 user；原型的歷史以 user 開頭，所以先放一則 assistant 承接，保持輪流
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
    { role: "user", content: rules },
    { role: "assistant", content: "好的，請問。" },
    ...chat.slice(-12).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: q },
  ];

  let answer = "";
  try {
    const res = await anthropic.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 8000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages,
    } as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming);
    if (res.stop_reason === "refusal") return json(422, { error: "refused", message: "這個問題無法回答，換個方式問問看。" });
    answer = res.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("").trim();
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json(503, { error: "busy", message: "問的人有點多，請過一分鐘再試。" });
    console.error(e);
    return json(502, { error: "ai", message: "連線中斷了，請再按一次「請教」。" });
  }

  const next: ChatTurn[] = [...chat, { role: "user", content: q }, { role: "assistant", content: answer }];
  const { error: uErr } = await db.from("readings").update({ chat: next }).eq("id", r.id);
  if (uErr) console.error(uErr);
  return json(200, { answer, chat: next, remaining: CHAT_MAX - next.filter((m) => m.role === "user").length });
});
