import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, type ScrollViewInstance, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { NotoSerifTC_400Regular, NotoSerifTC_600SemiBold } from "@expo-google-fonts/noto-serif-tc";
import { NotoSansTC_400Regular, NotoSansTC_500Medium } from "@expo-google-fonts/noto-sans-tc";
import { IBMPlexMono_400Regular } from "@expo-google-fonts/ibm-plex-mono";
import type { Session } from "@supabase/supabase-js";

import { CHAT_MAX, EMAIL_RE, SENSITIVE, TRI, summarize, vagueness } from "./supabase/functions/_shared/yijing";
import { Hexagram } from "./src/components/Hexagram";
import { font, Palette, size, space, usePalette } from "./src/theme";
import {
  ApiError, ask, interpret, loadConsent, loadHistory, Reading, saveConsent, sendCode, supabase, verifyCode,
} from "./src/lib/api";

export default function App() {
  const [loaded] = useFonts({ NotoSerifTC_400Regular, NotoSerifTC_600SemiBold, NotoSansTC_400Regular, NotoSansTC_500Medium, IBMPlexMono_400Regular });
  const c = usePalette();
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!loaded || session === undefined) return <View style={{ flex: 1, backgroundColor: c.paper }} />;
  return (
    <SafeAreaProvider>
      {session ? <Home email={session.user.email ?? ""} /> : <Login />}
    </SafeAreaProvider>
  );
}

type S = ReturnType<typeof makeStyles>;

function Shell({ children, scrollRef }: { children: React.ReactNode; scrollRef?: React.RefObject<ScrollViewInstance | null> }) {
  const c = usePalette();
  const s = useMemo(() => makeStyles(c), [c]);
  return (
    <SafeAreaView style={s.root} edges={["top", "left", "right"]}>
      <StatusBar style="auto" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView ref={scrollRef} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
          <Masthead s={s} />
          {children}
          <View style={s.footer}>
            <Text style={s.foot}>卦辭與爻辭依《周易》通行本。解讀僅供自我省思，不代替醫療、法律或財務等專業意見。</Text>
            <Text style={[s.foot, { fontFamily: font.mono, marginTop: space(1) }]}>乾1 兌2 離3 震4 巽5 坎6 艮7 坤8</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/* ---------- 登入：郵箱 → 6 位數驗證碼 ---------- */
function Login() {
  const c = usePalette();
  const s = useMemo(() => makeStyles(c), [c]);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [cool, setCool] = useState(0);

  useEffect(() => { loadConsent().then(setConsent); }, []);
  useEffect(() => { if (cool <= 0) return; const t = setTimeout(() => setCool(cool - 1), 1000); return () => clearTimeout(t); }, [cool]);

  async function onSend() {
    setErr("");
    const e = email.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) return setErr("請填入正確的郵箱，例如 name@example.com。");
    if (!consent) return setErr("請先勾選同意，我們才能保存你的提問紀錄並寄出解讀。");
    setBusy(true);
    try { await sendCode(e); saveConsent(); setSent(true); setCool(60); setCode(""); }
    catch (x) { setErr(x instanceof ApiError ? x.message : "驗證碼寄不出去，請再試一次。"); }
    finally { setBusy(false); }
  }
  async function onVerify() {
    setErr("");
    if (!/^\d{6}$/.test(code)) return setErr("請輸入信裡的 6 位數驗證碼。");
    setBusy(true);
    try { await verifyCode(email.trim().toLowerCase(), code); }
    catch (x) { setErr(x instanceof ApiError ? x.message : "驗證失敗，請再試一次。"); setBusy(false); }
  }

  return (
    <Shell>
      <Step no="00" title="用郵箱登入" tag="SIGN IN" s={s}>
        <Text style={s.help}>輸入郵箱，我們會寄一組 6 位數驗證碼給你。登入後，每一卦的解讀與追問都會保存在你的帳號，也會寄一份到信箱。</Text>
        <TextInput style={s.input} value={email} onChangeText={(t) => { setEmail(t); setSent(false); }} editable={!busy}
          placeholder="name@example.com" placeholderTextColor={c.ink3} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
        <Pressable style={s.consent} onPress={() => setConsent(!consent)} accessibilityRole="checkbox" accessibilityState={{ checked: consent }}>
          <View style={[s.box, consent && { backgroundColor: c.ink }]}>{consent && <Text style={{ color: c.onInk, fontSize: 12 }}>✓</Text>}</View>
          <Text style={[s.help, { flex: 1 }]}>同意保存我的提問、解讀與追問紀錄，並寄到這個郵箱。</Text>
        </Pressable>
        {sent && (
          <>
            <Text style={[s.help, { marginTop: space(2) }]}>{`驗證碼已寄到 ${email.trim()}，10 分鐘內有效。`}</Text>
            <TextInput style={[s.input, s.codeInput]} value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000" placeholderTextColor={c.ink3} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} />
          </>
        )}
      </Step>
      {!!err && <Text style={s.err}>{err}</Text>}
      {sent ? (
        <>
          <Pressable style={[s.btn, busy && { opacity: 0.6 }]} onPress={onVerify} disabled={busy}><Text style={s.btnText}>{busy ? "驗證中" : "登入"}</Text></Pressable>
          <Pressable style={[s.btn2, cool > 0 && { opacity: 0.5 }]} onPress={onSend} disabled={cool > 0 || busy}>
            <Text style={s.btn2Text}>{cool > 0 ? `重寄驗證碼（${cool}）` : "重寄驗證碼"}</Text>
          </Pressable>
        </>
      ) : (
        <Pressable style={[s.btn, busy && { opacity: 0.6 }]} onPress={onSend} disabled={busy}><Text style={s.btnText}>{busy ? "寄送中" : "寄驗證碼"}</Text></Pressable>
      )}
    </Shell>
  );
}

/* ---------- 起卦 ---------- */
function Home({ email }: { email: string }) {
  const c = usePalette();
  const s = useMemo(() => makeStyles(c), [c]);
  const scroll = useRef<ScrollViewInstance>(null);

  const [q, setQ] = useState("");
  const [n, setN] = useState(["", "", ""]);
  const [err, setErr] = useState("");
  const [vague, setVague] = useState("");
  const [vagueAck, setVagueAck] = useState(false);
  const [current, setCurrent] = useState<Reading | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiNote, setAiNote] = useState("");
  const [hist, setHist] = useState<Reading[]>([]);
  const [histOpen, setHistOpen] = useState(false);

  useEffect(() => { loadHistory().then(setHist); }, []);

  const setDigit = (i: number, v: string) => setN((p) => p.map((x, k) => (k === i ? v.replace(/\D/g, "").slice(0, 6) : x)));
  const pv = (i: number) => {
    if (!n[i]) return "";
    const v = +n[i];
    if (i === 2) return `餘${v % 6}  第 ${v % 6 || 6} 爻`;
    const r = v % 8 || 8;
    return `餘${v % 8}  ${TRI[r][2]} ${TRI[r][0]}・${TRI[r][1]}`;
  };
  const upsert = (r: Reading) => setHist((h) => [r, ...h.filter((x) => x.id !== r.id)]);

  async function onCast() {
    setErr("");
    const question = q.trim();
    if (!question) return setErr("請先寫下你想問的問題。");
    const vg = vagueness(question);
    if (vg && !vagueAck) { setVague(vg + " 想改得更具體可以現在修改；確定就這樣問，請再按一次「起卦」。"); setVagueAck(true); return; }
    if (n.some((x) => !x || +x <= 0)) return setErr("請填入三個正整數，建議各寫一個三位數。");
    const r: Reading = { id: "local-" + Date.now(), t: Date.now(), q: question, nums: n.map(Number) as Reading["nums"], chat: [] };
    setCurrent(r); setAiNote(""); setVague("");
    setTimeout(() => scroll.current?.scrollTo({ y: 0, animated: true }), 50);
    await runAI(r); // 起卦後自動分析
  }

  async function runAI(r: Reading) {
    setBusy(true); setAiNote("");
    try {
      const res = await interpret(r.q, r.nums);
      const done: Reading = { ...r, id: res.id ?? r.id, t: res.created_at ? Date.parse(res.created_at) : r.t, ai: res.ai, emailed: res.emailed };
      setCurrent(done); upsert(done);
      setAiNote(res.emailed ? `解讀已寄到 ${email}` : "");
    } catch (e) {
      setAiNote(e instanceof ApiError ? e.message : "解讀時連線中斷了，請再試一次。");
    } finally { setBusy(false); }
  }

  function reset() { setCurrent(null); setQ(""); setN(["", "", ""]); setVagueAck(false); }

  return (
    <Shell scrollRef={scroll}>
      <View style={s.account}>
        <Text style={s.meta}>{email}</Text>
        <Pressable onPress={() => supabase.auth.signOut()} hitSlop={8}><Text style={s.link}>登出</Text></Pressable>
      </View>

      {current ? (
        <ResultView r={current} c={c} s={s} busy={busy} note={aiNote} onRetry={() => runAI(current)} onNew={reset}
          onChat={(chat) => { const r = { ...current, chat }; setCurrent(r); upsert(r); }} />
      ) : (
        <>
          <Step no="01" title="寫下你的問題" tag="QUESTION" s={s}>
            <Text style={s.help}>心裡默念你的問題，然後挑三組你心有靈犀的數字。問題要具體一點。</Text>
            <TextInput style={[s.input, s.qInput]} value={q} multiline placeholder="例如：今年年底前換工作，對我是好時機嗎？"
              placeholderTextColor={c.ink3} onChangeText={(t) => { setQ(t); setVagueAck(false); setVague(""); }} maxLength={300} />
            {!!vague && <Text style={s.warn}>{vague}</Text>}
          </Step>

          <Step no="02" title="三組數字" tag="NUMBERS" s={s}>
            {["下卦 ÷8", "上卦 ÷8", "變爻 ÷6"].map((label, i) => (
              <View key={i} style={s.numRow}>
                <Text style={s.numLabel}>{label}</Text>
                <TextInput style={[s.input, s.numInput]} value={n[i]} keyboardType="number-pad" placeholder="000"
                  placeholderTextColor={c.ink3} onChangeText={(t) => setDigit(i, t)} />
                <Text style={s.numPv}>{pv(i)}</Text>
              </View>
            ))}
          </Step>

          {!!err && <Text style={s.err}>{err}</Text>}
          <Pressable style={({ pressed }) => [s.btn, pressed && { opacity: 0.8 }]} onPress={onCast}>
            <Text style={s.btnText}>起卦</Text>
          </Pressable>
        </>
      )}

      <History hist={hist} open={histOpen} setOpen={setHistOpen} onPick={(r) => { setCurrent(r); setAiNote(""); scroll.current?.scrollTo({ y: 0 }); }} s={s} />
    </Shell>
  );
}

function Masthead({ s }: { s: S }) {
  return (
    <View style={s.mast}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={s.title}>一爻之間</Text>
        <View style={s.seal}><Text style={s.sealText}>爻</Text></View>
      </View>
      <Text style={s.motto}>一爻之間，除了動靜，還有許多光景</Text>
    </View>
  );
}

function Step({ no, title, tag, s, children }: { no: string; title: string; tag: string; s: S; children: React.ReactNode }) {
  return (
    <View style={s.step}>
      <View style={s.stepHead}>
        <Text style={s.stepNo}>{no}</Text>
        <Text style={s.stepTitle}>{title}</Text>
        <Text style={s.stepTag}>{tag}</Text>
      </View>
      <View style={{ gap: space(1) }}>{children}</View>
    </View>
  );
}

type ResultProps = { r: Reading; c: Palette; s: S; busy: boolean; note: string; onRetry: () => void; onNew: () => void; onChat: (chat: Reading["chat"]) => void };

function ResultView({ r, c, s, busy, note, onRetry, onNew, onChat }: ResultProps) {
  const { c: k, H, H2, mvLabel, ben, zhi, line } = summarize(r.nums);
  const sens = SENSITIVE.test(r.q);
  return (
    <View>
      <Text style={s.asked}>{r.q}</Text>
      <Text style={s.meta}>{r.nums.map((x) => String(x).padStart(3, "0")).join(" / ")}</Text>

      <View style={s.pair}>
        <View style={s.panel}>
          <Text style={[s.panelTag, { color: c.accent }]}>本卦</Text>
          <Hexagram bits={k.bits} mv={k.mv} lo={k.lo} up={k.up} c={c} width={140} />
          <Text style={s.hexName}>{ben}</Text>
          <Text style={s.hexNo}>{`No.${H[0]}・上${TRI[k.up][0]}下${TRI[k.lo][0]}`}</Text>
        </View>
        <View style={s.arrow}><Text style={s.arrowText}>{`${mvLabel}動`}</Text><Text style={s.arrowText}>→</Text></View>
        <View style={s.panel}>
          <Text style={s.panelTag}>之卦</Text>
          <Hexagram bits={k.nbits} lo={k.lo2} up={k.up2} c={c} width={140} />
          <Text style={s.hexName}>{zhi}</Text>
          <Text style={s.hexNo}>{`No.${H2[0]}・上${TRI[k.up2][0]}下${TRI[k.lo2][0]}`}</Text>
        </View>
      </View>

      <Step no="03" title="這一卦在說什麼" tag="READING" s={s}>
        {sens && <Text style={s.care}>你的問題可能和健康、法律或金錢有關。卦象能幫你整理心情與思路，但做決定前，請一定諮詢醫師、律師或理財專業人士。</Text>}
        {busy && <View style={{ flexDirection: "row", gap: space(1), alignItems: "center" }}><ActivityIndicator color={c.accent} /><Text style={s.help}>正在研墨，細讀這一卦……</Text></View>}
        {!!r.ai && <Text style={s.ai}>{r.ai}</Text>}
        {!!note && <Text style={s.help}>{note}</Text>}
        {!busy && !r.ai && <Pressable style={s.btn2} onPress={onRetry}><Text style={s.btn2Text}>再試一次</Text></Pressable>}
      </Step>

      <Text style={s.orig}>原文對照</Text>
      <View style={s.dl}>
        <Row label={`本卦卦辭・${H[1]}・現況`} text={H[2]} s={s} />
        <Row label={`變爻爻辭・${mvLabel}・關鍵`} text={line} s={s} key1 c={c} />
        <Row label={`之卦卦辭・${H2[1]}・走向`} text={H2[2]} s={s} />
      </View>
      <Text style={[s.help, { marginBottom: space(4) }]}>
        <Text style={{ fontFamily: font.sansMedium, color: c.ink }}>讀法　</Text>本卦是現在的處境，變爻是這件事的關鍵提醒，之卦是順著變化可能的走向。先讀變爻，再看前後兩卦。
      </Text>

      {!!r.ai && !r.id.startsWith("local-") && <Chat r={r} c={c} s={s} onChat={onChat} />}

      <Pressable style={s.btn2} onPress={onNew}><Text style={s.btn2Text}>問下一個問題</Text></Pressable>
    </View>
  );
}

const CHIPS = ["變爻這句話是什麼意思？", "之卦對我的問題代表什麼？", "我現在可以先做哪一步？"];

function Chat({ r, c, s, onChat }: { r: Reading; c: Palette; s: S; onChat: (chat: Reading["chat"]) => void }) {
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const chat = r.chat ?? [];
  const asked = chat.filter((m) => m.role === "user").length;
  const full = asked >= CHAT_MAX;

  async function send(raw: string) {
    const q = raw.trim();
    if (!q || pending) return;
    if (full) return setNote(`這一卦已經追問 ${CHAT_MAX} 次了。想問新的事情，建議重新起一卦。`);
    setPending(q); setText(""); setNote("");
    try { const res = await ask(r.id, q); onChat(res.chat); }
    catch (e) { setText(q); setNote(e instanceof ApiError ? e.message : "連線中斷了，請再按一次「請教」。"); }
    finally { setPending(null); }
  }

  return (
    <Step no="04" title="還有不清楚的？" tag="ASK" s={s}>
      <Text style={s.help}>哪一句看不懂、想知道接下來怎麼做，都可以繼續問。回答會根據這一卦和你的問題。</Text>
      {chat.map((m, i) => <Msg key={i} role={m.role} text={m.content} s={s} />)}
      {pending && <><Msg role="user" text={pending} s={s} /><Msg role="assistant" text="正在翻書，想一想……" s={s} wait /></>}
      {!chat.length && !pending && (
        <View style={s.chips}>
          {CHIPS.map((t) => <Pressable key={t} style={s.chip} onPress={() => send(t)}><Text style={s.chipText}>{t}</Text></Pressable>)}
        </View>
      )}
      {!full && (
        <View style={s.askRow}>
          <TextInput style={[s.input, s.askInput]} value={text} onChangeText={setText} placeholder="哪裡看不懂，直接問……"
            placeholderTextColor={c.ink3} multiline maxLength={300} editable={!pending} />
          <Pressable style={[s.askBtn, !!pending && { opacity: 0.6 }]} onPress={() => send(text)} disabled={!!pending}>
            <Text style={s.btnText}>請教</Text>
          </Pressable>
        </View>
      )}
      <Text style={s.meta}>{full ? `這一卦已經追問 ${CHAT_MAX} 次了。想問新的事情，建議重新起一卦。` : `還可以追問 ${CHAT_MAX - asked} 次`}</Text>
      {!!note && <Text style={s.warn}>{note}</Text>}
    </Step>
  );
}

function Msg({ role, text, s, wait }: { role: string; text: string; s: S; wait?: boolean }) {
  const me = role === "user";
  return (
    <View style={[s.msg, me && { alignItems: "flex-end" }]}>
      <Text style={[s.who, me && s.whoMe]}>{me ? "你問" : "解卦"}</Text>
      <Text style={[me ? s.msgMe : s.msgAi, wait && s.msgWait]}>{text}</Text>
    </View>
  );
}

function Row({ label, text, s, key1, c }: { label: string; text: string; s: S; key1?: boolean; c?: Palette }) {
  return (
    <View style={s.dlRow}>
      <Text style={[s.dlLabel, key1 && c && { color: c.accent }]}>{label}</Text>
      <Text style={[s.dlText, key1 && { fontFamily: font.serifBold }]}>{text}</Text>
    </View>
  );
}

function History({ hist, open, setOpen, onPick, s }: { hist: Reading[]; open: boolean; setOpen: (b: boolean) => void; onPick: (r: Reading) => void; s: S }) {
  if (!hist.length) return null;
  return (
    <View style={s.hist}>
      <Pressable style={s.histHead} onPress={() => setOpen(!open)}>
        <Text style={s.stepTitle}>{open ? "－" : "＋"}　過去的卜問</Text>
        <Text style={s.stepTag}>{hist.length}</Text>
      </Pressable>
      {open && hist.map((r) => {
        const k = summarize(r.nums);
        const n = (r.chat ?? []).filter((m) => m.role === "user").length;
        return (
          <Pressable key={r.id} style={s.histItem} onPress={() => onPick(r)}>
            <Text style={s.meta}>{fmtDate(r.t) + (n ? `・追問 ${n} 次` : "")}</Text>
            <Text style={s.histQ} numberOfLines={2}>{r.q}</Text>
            <Text style={s.help}>{`${k.ben} → ${k.zhi}`}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const fmtDate = (t: number) => { const d = new Date(t); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`; };

function makeStyles(c: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.paper },
    account: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: -space(2), marginBottom: space(3) },
    link: { fontFamily: font.sans, fontSize: size.s, color: c.accent },
    codeInput: { fontFamily: font.mono, fontSize: size.xl, letterSpacing: 8, textAlign: "center" },
    care: { fontFamily: font.sans, fontSize: size.s, color: c.ink2, lineHeight: size.s * 1.75, borderLeftWidth: 2, borderLeftColor: c.accent, paddingLeft: space(1.5) },
    orig: { fontFamily: font.serifBold, fontSize: size.m, color: c.ink2, letterSpacing: 4, marginTop: space(1) },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: space(1) },
    chip: { borderWidth: 1, borderStyle: "dashed", borderColor: c.rule2, borderRadius: 2, paddingHorizontal: space(1.5), paddingVertical: space(0.5) },
    chipText: { fontFamily: font.sans, fontSize: size.s, color: c.ink2 },
    msg: { gap: space(0.5), marginVertical: space(0.5) },
    who: { fontFamily: font.sans, fontSize: size.xs, color: c.ink3, letterSpacing: 2 },
    whoMe: { color: c.accent },
    msgMe: { fontFamily: font.serif, fontSize: size.m, color: c.ink, lineHeight: size.m * 1.9, backgroundColor: c.panel, borderWidth: 1, borderColor: c.rule2, paddingHorizontal: space(1.75), paddingVertical: space(1), borderRadius: 2, maxWidth: "88%" },
    msgAi: { fontFamily: font.serif, fontSize: size.m, color: c.ink, lineHeight: size.m * 1.9, borderLeftWidth: 1, borderLeftColor: c.rule2, paddingLeft: space(1.75) },
    msgWait: { color: c.ink3 },
    askRow: { flexDirection: "row", gap: space(1), alignItems: "flex-end", marginTop: space(1) },
    askInput: { flex: 1, minHeight: 48, maxHeight: 140, fontFamily: font.serif },
    askBtn: { height: 48, paddingHorizontal: space(2), backgroundColor: c.ink, alignItems: "center", justifyContent: "center", borderRadius: 2 },
    page: { paddingHorizontal: space(2), paddingBottom: space(6), maxWidth: 600, width: "100%", alignSelf: "center" },
    mast: { paddingTop: space(3), paddingBottom: space(2), borderBottomWidth: 3, borderBottomColor: c.ink, marginBottom: space(4) },
    title: { fontFamily: font.serifBold, fontSize: size.xxl, letterSpacing: 7, color: c.ink, lineHeight: size.xxl * 1.2 },
    seal: { width: 40, height: 40, borderWidth: 1.5, borderColor: c.accent, alignItems: "center", justifyContent: "center", borderRadius: 2 },
    sealText: { fontFamily: font.serifBold, fontSize: 22, color: c.accent },
    motto: { fontFamily: font.sans, fontSize: size.s, color: c.ink2, letterSpacing: 1.2, marginTop: space(1) },

    step: { marginBottom: space(4) },
    stepHead: { flexDirection: "row", alignItems: "baseline", gap: space(1), marginBottom: space(2) },
    stepNo: { fontFamily: font.mono, fontSize: size.s, color: c.accent, width: 32 },
    stepTitle: { fontFamily: font.serifBold, fontSize: size.l, color: c.ink, flex: 1 },
    stepTag: { fontFamily: font.mono, fontSize: size.xs, color: c.ink3, letterSpacing: 2 },

    help: { fontFamily: font.sans, fontSize: size.s, color: c.ink2, lineHeight: size.s * 1.75 },
    warn: { fontFamily: font.sans, fontSize: size.s, color: c.accent, lineHeight: size.s * 1.75 },
    err: { fontFamily: font.sans, fontSize: size.s, color: c.accent, marginBottom: space(2) },
    input: { borderWidth: 1, borderColor: c.rule2, backgroundColor: c.panel, borderRadius: 2, paddingHorizontal: space(1.5), paddingVertical: space(1.5), fontFamily: font.sans, fontSize: size.m, color: c.ink },
    qInput: { fontFamily: font.serif, fontSize: size.l, minHeight: 96, textAlignVertical: "top", lineHeight: size.l * 1.5 },
    numRow: { flexDirection: "row", alignItems: "center", gap: space(1.5) },
    numLabel: { fontFamily: font.sans, fontSize: size.xs, color: c.ink3, width: 56, letterSpacing: 1 },
    numInput: { width: 96, fontFamily: font.mono, fontSize: size.l, textAlign: "center" },
    numPv: { fontFamily: font.mono, fontSize: size.s, color: c.ink2, flex: 1 },
    consent: { flexDirection: "row", alignItems: "center", gap: space(1), marginTop: space(1) },
    box: { width: 20, height: 20, borderWidth: 1, borderColor: c.ink, alignItems: "center", justifyContent: "center", borderRadius: 2 },

    btn: { height: 48, backgroundColor: c.ink, alignItems: "center", justifyContent: "center", borderRadius: 2 },
    btnText: { fontFamily: font.serifBold, fontSize: size.m, color: c.onInk, letterSpacing: 6 },
    btn2: { height: 40, borderWidth: 1, borderColor: c.ink, alignItems: "center", justifyContent: "center", borderRadius: 2, marginTop: space(2) },
    btn2Text: { fontFamily: font.sans, fontSize: size.s, color: c.ink, letterSpacing: 2 },

    asked: { fontFamily: font.serifBold, fontSize: size.xl, color: c.ink, lineHeight: size.xl * 1.4 },
    meta: { fontFamily: font.mono, fontSize: size.xs, color: c.ink3, letterSpacing: 0.5, marginTop: space(1) },
    pair: { flexDirection: "row", alignItems: "stretch", gap: space(1), marginVertical: space(3) },
    panel: { flex: 1, borderWidth: 1, borderColor: c.rule2, backgroundColor: c.panel, padding: space(1), alignItems: "center", borderRadius: 2 },
    panelTag: { fontFamily: font.sans, fontSize: size.xs, color: c.ink3, letterSpacing: 3, alignSelf: "flex-start", marginBottom: space(1) },
    hexName: { fontFamily: font.serifBold, fontSize: size.l, color: c.ink, marginTop: space(1) },
    hexNo: { fontFamily: font.mono, fontSize: size.xs, color: c.ink3 },
    arrow: { justifyContent: "center", alignItems: "center", width: 20 },
    arrowText: { fontFamily: font.sans, fontSize: size.xs, color: c.accent, textAlign: "center" },

    dl: { borderTopWidth: 1, borderTopColor: c.rule, marginVertical: space(3) },
    dlRow: { paddingVertical: space(1.5), borderBottomWidth: 1, borderBottomColor: c.rule, gap: space(0.5) },
    dlLabel: { fontFamily: font.sans, fontSize: size.xs, color: c.ink3, letterSpacing: 1.5 },
    dlText: { fontFamily: font.serif, fontSize: size.l, color: c.ink, lineHeight: size.l * 1.75 },
    ai: { fontFamily: font.serif, fontSize: size.m, color: c.ink, lineHeight: size.m * 1.95 },

    hist: { borderTopWidth: 1, borderTopColor: c.rule, marginTop: space(4), paddingTop: space(2) },
    histHead: { flexDirection: "row", alignItems: "baseline" },
    histItem: { paddingVertical: space(1.5), borderBottomWidth: 1, borderBottomColor: c.rule },
    histQ: { fontFamily: font.serif, fontSize: size.m, color: c.ink, marginVertical: space(0.5) },

    footer: { marginTop: space(4), paddingTop: space(2), borderTopWidth: 1, borderTopColor: c.rule },
    foot: { fontFamily: font.sans, fontSize: size.xs, color: c.ink3, lineHeight: size.xs * 1.8 },
  });
}
