// 水墨卦象：每一爻是略帶起伏的毛筆筆畫，同一卦每次畫出來都一樣（以爻位當種子）。
// 動爻塗朱紅，老陽記 ○、老陰記 ×，左側標上／下卦。
import Svg, { Circle, G, Line, Path, Text as SvgText } from "react-native-svg";
import { POS, TRI } from "../../supabase/functions/_shared/yijing";
import { font, Palette } from "../theme";

function brush(x0: number, x1: number, y: number, h: number, seed: number) {
  const rnd = (n: number) => { const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
  const j = (k: number) => (rnd(k) - 0.5) * 1.1;
  const q1 = x0 + (x1 - x0) * 0.28, q3 = x0 + (x1 - x0) * 0.72;
  return `M${x0 + 1.2},${y + 1 + j(1)} C${q1},${y - 0.4 + j(2)} ${q3},${y + 0.3 + j(3)} ${x1 - 0.6},${y + 0.8 + j(4)}` +
    ` Q${x1 + 1.1},${y + h / 2 + j(5)} ${x1 - 0.4},${y + h - 0.6 + j(6)}` +
    ` C${q3},${y + h + 0.5 + j(7)} ${q1},${y + h - 0.2 + j(8)} ${x0 + 0.8},${y + h - 0.9 + j(9)}` +
    ` Q${x0 - 1.2},${y + h / 2 + j(10)} ${x0 + 1.2},${y + 1 + j(1)} Z`;
}

type Props = { bits: string; mv?: number; lo: number; up: number; c: Palette; width?: number };

export function Hexagram({ bits, mv, lo, up, c, width = 200 }: Props) {
  const W = 200, X0 = 52, X1 = 148, BH = 11, GAP = 9, TG = 10, gapMid = 11;
  const rowY = (i: number) => { const r = 5 - i; return 4 + r * (BH + GAP) + (r >= 3 ? TG : 0); };
  const H = rowY(0) + BH + 4;
  const seedBase = +bits.slice(0, 3).split("").reduce((s, ch, k) => s + +ch * (k + 1), 0) * 3;
  const upY = (rowY(5) + rowY(3) + BH) / 2, loY = (rowY(2) + rowY(0) + BH) / 2;
  const sy = rowY(3) + BH + (GAP + TG) / 2;

  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`}
      accessibilityLabel={`卦象，由下而上：${bits.split("").map((b) => (b === "1" ? "陽" : "陰")).join("、")}`}>
      {[5, 4, 3, 2, 1, 0].map((i) => {
        const y = rowY(i), yang = bits[i] === "1", isMv = mv === i + 1, seed = (i + 1) * 7 + seedBase;
        const d = yang ? brush(X0, X1, y, BH, seed)
          : brush(X0, (X0 + X1) / 2 - gapMid / 2, y, BH, seed) + " " + brush((X0 + X1) / 2 + gapMid / 2, X1, y, BH, seed + 5);
        const cy = y + BH / 2, cx = X1 + 30;
        return (
          <G key={i}>
            <Path d={d} fill={isMv ? c.accent : c.ink} />
            <SvgText x={X1 + 8} y={y + BH / 2 + 2.6} fontSize={8} fill={c.ink3} fontFamily={font.mono}>{POS[i]}</SvgText>
            {isMv && (yang
              ? <Circle cx={cx} cy={cy} r={4.2} stroke={c.accent} strokeWidth={1.4} fill="none" />
              : <Path d={`M${cx - 3.6},${cy - 3.6} L${cx + 3.6},${cy + 3.6} M${cx + 3.6},${cy - 3.6} L${cx - 3.6},${cy + 3.6}`} stroke={c.accent} strokeWidth={1.4} />)}
            {isMv && <SvgText x={cx + 8} y={cy + 3.2} fontSize={9} fill={c.accent} fontFamily={font.sans}>動</SvgText>}
          </G>
        );
      })}
      <SvgText x={8} y={upY + 2} fontSize={13} fill={c.ink} fontFamily={font.serifBold}>{TRI[up][0]}</SvgText>
      <SvgText x={8} y={upY + 15} fontSize={8} fill={c.ink3} fontFamily={font.sans}>{`上・${TRI[up][1]}`}</SvgText>
      <SvgText x={8} y={loY + 2} fontSize={13} fill={c.ink} fontFamily={font.serifBold}>{TRI[lo][0]}</SvgText>
      <SvgText x={8} y={loY + 15} fontSize={8} fill={c.ink3} fontFamily={font.sans}>{`下・${TRI[lo][1]}`}</SvgText>
      <Line x1={X0} x2={X1} y1={sy} y2={sy} stroke={c.rule} strokeWidth={0.6} strokeDasharray="2 3" />
    </Svg>
  );
}
