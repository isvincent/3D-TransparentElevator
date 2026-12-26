// 全站共用常數：所有長度單位為公尺，質量為公斤，時間為秒
export const FH = 4.2;                       // 樓層高
export const FLOORS = [
  { id: 0, label: 'B1', name: '停車場', color: '#5b7c8d' },
  { id: 1, label: '1',  name: '大廳', color: '#c9803a' },
  { id: 2, label: '2',  name: '圖書館', color: '#4f8a63' },
  { id: 3, label: '3',  name: '創客教室', color: '#3f79b5' },
  { id: 4, label: '4',  name: '辦公室', color: '#8a6bab' },
  { id: 5, label: '5',  name: '空中咖啡廳', color: '#c4574f' },
].map(f => ({ ...f, y: (f.id - 1) * FH }));
export const TOP_Y = FLOORS[5].y;            // 最高停靠樓層高度
export const MR_Y = 21.4;                    // 機房地板
export const PIT_Y = -6.2;                   // 機坑底面
export const CW_SUM = 13;                    // 車廂高度 + 配重高度 = 定值（1:1 捲繩）
export const SPEC = {
  rated: 1000,       // 額定載重 kg（約 15 人）
  car: 1200,         // 空車廂質量 kg
  balance: 0.45,     // 平衡係數
  v: 1.75,           // 額定速度 m/s（105 m/min）
  a: 0.9, j: 1.2,    // 加速度、加加速度（舒適度）
  r: 0.5,            // 曳引輪半徑 m
  eff: 0.85,         // 系統效率
  g: 9.81,
  governorE: 1.15,   // 限速器電氣開關（× 額定速度）
  governorM: 1.25,   // 限速器機械動作（× 額定速度）
};
SPEC.cw = SPEC.car + SPEC.balance * SPEC.rated; // 配重質量 1650 kg
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * t * (t * (t * 6 - 15) + 10);
