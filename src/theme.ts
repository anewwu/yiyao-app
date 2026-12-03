// 色票、字型、字級：照 VDB 美編紀錄（Swiss × Japanese Minimal，單一朱紅強調色、8px 網格）
import { useColorScheme } from "react-native";

const light = {
  paper: "#f3f2ee", panel: "#fbfaf8", ink: "#1a1b1b", ink2: "#56595a", ink3: "#8b8e8f",
  rule: "#d9d8d2", rule2: "#c4c3bc", accent: "#b23a2e", onInk: "#f3f2ee",
};
const dark: typeof light = {
  paper: "#141515", panel: "#1b1c1c", ink: "#e7e5df", ink2: "#adaba5", ink3: "#7d7c77",
  rule: "#2c2d2c", rule2: "#3c3d3b", accent: "#de6a5c", onInk: "#141515",
};
export type Palette = typeof light;
export const usePalette = (): Palette => (useColorScheme() === "dark" ? dark : light);

export const font = {
  serif: "NotoSerifTC_400Regular",
  serifBold: "NotoSerifTC_600SemiBold",
  sans: "NotoSansTC_400Regular",
  sansMedium: "NotoSansTC_500Medium",
  mono: "IBMPlexMono_400Regular",
};

// 手機字級（xxl 36 / xl 24 / l 20 / m 16 / s 14 / xs 12）
export const size = { xxl: 36, xl: 24, l: 20, m: 16, s: 14, xs: 12 };
export const space = (n: number) => n * 8;
