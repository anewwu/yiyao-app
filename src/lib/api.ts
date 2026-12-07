// 登入（郵箱 6 位數驗證碼）、解卦、追問、讀取自己的紀錄。
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type Session } from "@supabase/supabase-js";
import type { ChatTurn } from "../../supabase/functions/_shared/yijing";

const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "https://not-configured.supabase.co";
const ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "not-configured";
export const configured = !!process.env.EXPO_PUBLIC_SUPABASE_URL;

export const supabase = createClient(URL_, ANON, {
  auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

export type Reading = {
  id: string;
  t: number;
  q: string;
  nums: [number, number, number];
  ai?: string;
  emailed?: boolean;
  chat?: ChatTurn[];
};

export class ApiError extends Error {}

const CONSENT_KEY = "yiyao-consent-v1";
export const loadConsent = async () => (await AsyncStorage.getItem(CONSENT_KEY).catch(() => null)) === "1";
export const saveConsent = () => AsyncStorage.setItem(CONSENT_KEY, "1").catch(() => {});

export async function sendCode(email: string) {
  if (!configured) throw new ApiError("App 還沒接上後端（缺少 EXPO_PUBLIC_SUPABASE_URL）。");
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw new ApiError(error.status === 429 ? "寄太多次了，請過一分鐘再試。" : "驗證碼寄不出去，請確認郵箱再試一次。");
}

export async function verifyCode(email: string, token: string): Promise<Session> {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.session) throw new ApiError("驗證碼不對或已過期，請重新輸入或再寄一次。");
  return data.session;
}

async function call<T>(fn: string, body: unknown): Promise<T> {
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) throw new ApiError("登入已過期，請重新登入。");
  const res = await fetch(`${URL_}/functions/v1/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session.access_token}`, apikey: ANON },
    body: JSON.stringify(body),
  }).catch(() => { throw new ApiError("連不上網路，請稍後再試。"); });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.message ?? "連線中斷了，請再試一次。");
  return data as T;
}

export const interpret = (question: string, nums: number[]) =>
  call<{ id: string | null; created_at: string | null; ai: string; emailed: boolean }>("interpret", { question, nums });

export const ask = (reading_id: string, question: string) =>
  call<{ answer: string; chat: ChatTurn[]; remaining: number }>("ask", { reading_id, question });

/** 自己的紀錄（資料表的 RLS 只回傳本人的） */
export async function loadHistory(): Promise<Reading[]> {
  const { data, error } = await supabase.from("readings")
    .select("id, created_at, question, nums, ai, chat, emailed_at")
    .order("created_at", { ascending: false }).limit(50);
  if (error || !data) return [];
  return data.map((x) => ({
    id: x.id, t: Date.parse(x.created_at), q: x.question, nums: x.nums as Reading["nums"],
    ai: x.ai ?? "", chat: (x.chat ?? []) as ChatTurn[], emailed: !!x.emailed_at,
  }));
}
