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

import { EMAIL_RE, TRI, summarize, vagueness } from "./supabase/functions/_shared/yijing";
import { Hexagram } from "./src/components/Hexagram";
import { font, Palette, size, space, usePalette } from "./src/theme";
import { ApiError, interpret, loadEmail, loadHistory, Reading, saveEmail, saveHistory } from "./src/lib/api";

export default function App() {
  const [loaded] = useFonts({ NotoSerifTC_400Regular, NotoSerifTC_600SemiBold, NotoSansTC_400Regular, NotoSansTC_500Medium, IBMPlexMono_400Regular });
  const c = usePalette();
  if (!loaded) return <View style={{ flex: 1, backgroundColor: c.paper }} />;
  return (
    <SafeAreaProvider>
      <Home />
    </SafeAreaProvider>
  );
}

function Home() {
  const c = usePalette();
  const s = useMemo(() => makeStyles(c), [c]);
  const scroll = useRef<ScrollViewInstance>(null);

  const [q, setQ] = useState("");
  const [n, setN] = useState(["", "", ""]);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState("");
  const [vague, setVague] = useState("");
  const [vagueAck, setVagueAck] = useState(false);
  const [current, setCurrent] = useState<Reading | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiNote, setAiNote] = useState("");
  const [hist, setHist] = useState<Reading[]>([]);
  const [histOpen, setHistOpen] = useState(false);

  useEffect(() => { loadHistory().then(setHist); loadEmail().then(setEmail); }, []);

  const setDigit = (i: number, v: string) => setN((p) => p.map((x, k) => (k === i ? v.replace(/\D/g, "").slice(0, 6) : x)));
  const pv = (i: number) => {
    if (!n[i]) return "";
    const v = +n[i];
    if (i === 2) return `餘${v % 6}  第 ${v % 6 || 6} 爻`;
    const r = v % 8 || 8;
    return `餘${v % 8}  ${TRI[r][2]} ${TRI[r][0]}・${TRI[r][1]}`;
  };

  async function onCast() {
    setErr("");
    const question = q.trim();
    if (!question) return setErr("請先寫下你想問的問題。");
    const vg = vagueness(question);
    if (vg && !vagueAck) { setVague(vg + " 想改得更具體可以現在修改；確定就這樣問，請再按一次「起卦」。"); setVagueAck(true); return; }
    if (n.some((x) => !x || +x <= 0)) return setErr("請填入三個正整數，建議各寫一個三位數。");
    if (!EMAIL_RE.test(email.trim())) return setErr("請填入正確的郵箱，例如 name@example.com。");
    if (!consent) return setErr("請勾選同意，我們才能保存紀錄並把解讀寄給你。");
    saveEmail(email.trim());
    const r: Reading = { id: String(Date.now()), t: Date.now(), q: question, nums: n.map(Number) as Reading["nums"] };
    setCurrent(r); setAiNote(""); setVague("");
    const next = [r, ...hist]; setHist(next); saveHistory(next);
    setTimeout(() => scroll.current?.scrollTo({ y: 0, animated: true }), 50);
    await runAI(r, next);
  }

  async function runAI(r: Reading, list = hist) {
    setBusy(true); setAiNote("");
    try {
      const res = await interpret(email.trim(), r.q, r.nums);
      const done = { ...r, ai: res.ai, emailed: res.emailed };
      setCurrent(done);
      const next = list.map((x) => (x.id === r.id ? done : x)); setHist(next); saveHistory(next);
      setAiNote(res.emailed ? `解讀已寄到 ${email.trim()}` : "");
    } catch (e) {
      setAiNote(e instanceof ApiError ? e.message : "解讀時連線中斷了，請再試一次。");
    } finally { setBusy(false); }
  }

  function reset() { setCurrent(null); setQ(""); setN(["", "", ""]); setVagueAck(false); }

  return (
    <SafeAreaView style={s.root} edges={["top", "left", "right"]}>
      <StatusBar style="auto" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
          <Masthead c={c} s={s} />

          {current ? (
            <ResultView r={current} c={c} s={s} busy={busy} note={aiNote} onRetry={() => runAI(current)} onNew={reset} />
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

              <Step no="03" title="寄給你" tag="EMAIL" s={s}>
                <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="name@example.com"
                  placeholderTextColor={c.ink3} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
                <Pressable style={s.consent} onPress={() => setConsent(!consent)} accessibilityRole="checkbox" accessibilityState={{ checked: consent }}>
                  <View style={[s.box, consent && { backgroundColor: c.ink }]}>{consent && <Text style={{ color: c.onInk, fontSize: 12 }}>✓</Text>}</View>
                  <Text style={s.help}>同意保存我的問題與解讀，並寄到這個郵箱。</Text>
                </Pressable>
              </Step>

              {!!err && <Text style={s.err}>{err}</Text>}
              <Pressable style={({ pressed }) => [s.btn, pressed && { opacity: 0.8 }]} onPress={onCast}>
                <Text style={s.btnText}>起卦</Text>
              </Pressable>
            </>
          )}

          <History hist={hist} open={histOpen} setOpen={setHistOpen} onPick={(r) => { setCurrent(r); setAiNote(""); scroll.current?.scrollTo({ y: 0 }); }} s={s} />

          <View style={s.footer}>
            <Text style={s.foot}>卦辭與爻辭依《周易》通行本。解讀僅供自我省思，不代替醫療、法律或財務等專業意見。</Text>
            <Text style={[s.foot, { fontFamily: font.mono, marginTop: space(1) }]}>乾1 兌2 離3 震4 巽5 坎6 艮7 坤8</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type S = ReturnType<typeof makeStyles>;

function Masthead({ c, s }: { c: Palette; s: S }) {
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

function ResultView({ r, c, s, busy, note, onRetry, onNew }: { r: Reading; c: Palette; s: S; busy: boolean; note: string; onRetry: () => void; onNew: () => void }) {
  const { c: k, H, H2, mvLabel, ben, zhi, line } = summarize(r.nums);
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

      <Text style={s.help}><Text style={{ fontFamily: font.sansMedium, color: c.ink }}>讀法　</Text>本卦是現況，變爻是關鍵提醒，之卦是發展方向。</Text>

      <View style={s.dl}>
        <Row label="本卦卦辭" text={H[2]} s={s} />
        <Row label={`${mvLabel}　關鍵`} text={line} s={s} key1 c={c} />
        <Row label="之卦卦辭" text={H2[2]} s={s} />
      </View>

      <Step no="04" title="白話解讀" tag="READING" s={s}>
        {busy && <View style={{ flexDirection: "row", gap: space(1), alignItems: "center" }}><ActivityIndicator color={c.accent} /><Text style={s.help}>正在研墨，細讀這一卦……</Text></View>}
        {!!r.ai && <Text style={s.ai}>{r.ai}</Text>}
        {!!note && <Text style={s.help}>{note}</Text>}
        {!busy && !r.ai && <Pressable style={s.btn2} onPress={onRetry}><Text style={s.btn2Text}>再試一次</Text></Pressable>}
      </Step>

      <Pressable style={s.btn2} onPress={onNew}><Text style={s.btn2Text}>問下一個問題</Text></Pressable>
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
        return (
          <Pressable key={r.id} style={s.histItem} onPress={() => onPick(r)}>
            <Text style={s.meta}>{fmtDate(r.t)}</Text>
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
