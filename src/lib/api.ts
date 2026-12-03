// 呼叫後端解卦，並把紀錄存在手機裡。
import AsyncStorage from "@react-native-async-storage/async-storage";

const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export type Reading = {
  id: string;
  t: number;
  q: string;
  nums: [number, number, number];
  ai?: string;
  emailed?: boolean;
};

export class ApiError extends Error {}

export async function interpret(email: string, question: string, nums: number[]) {
  if (!URL_ || !ANON) throw new ApiError("App 還沒接上後端（缺少 EXPO_PUBLIC_SUPABASE_URL）。");
  const res = await fetch(`${URL_}/functions/v1/interpret`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANON}`, apikey: ANON },
    body: JSON.stringify({ email, question, nums, consent: true }),
  }).catch(() => { throw new ApiError("連不上網路，請稍後再試。"); });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.message ?? "解讀時連線中斷了，請再試一次。");
  return data as { id: string | null; ai: string; emailed: boolean };
}

const KEY = "yiyao-history-v1";
const EMAIL_KEY = "yiyao-email";

export async function loadHistory(): Promise<Reading[]> {
  try { return JSON.parse((await AsyncStorage.getItem(KEY)) ?? "[]"); } catch { return []; }
}
export async function saveHistory(list: Reading[]) {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(list.slice(0, 40))); } catch {}
}
export const loadEmail = async () => (await AsyncStorage.getItem(EMAIL_KEY).catch(() => null)) ?? "";
export const saveEmail = (e: string) => AsyncStorage.setItem(EMAIL_KEY, e).catch(() => {});
