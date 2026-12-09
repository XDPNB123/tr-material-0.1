import { pinyin } from "pinyin-pro";

// 数组顺序就是数据库 depth 的含义。级联列表、CSV 表头、编码拼接共用这套顺序。
export const levels = ["大类", "中类", "小类", "细类", "型号", "规格"];
export const units: Record<string, string> = {
  件: "EA",
  套: "SET",
  个: "PC",
  米: "M",
  千克: "KG",
  盒: "BOX",
};
export type NodeItem = {
  id: string;
  name: string;
  code: string;
  depth: number;
  parentId: string | null;
};
export type BrandItem = { name: string; code: string };
export type Entry = {
  code: string;
  specId: string;
  brandName: string | null;
  unit: string;
};
export type Catalog = {
  nodes: NodeItem[];
  brands: BrandItem[];
  records: Entry[];
};
// 从规格沿 parentId 向上寻找祖先，返回大类到规格的顺序，供面包屑和记录表复用。
export function pathOf(nodes: NodeItem[], id?: string) {
  const path: NodeItem[] = [];
  let node = nodes.find((n) => n.id === id);
  while (node && path.length < 6) {
    path.unshift(node);
    const parent = node.parentId;
    node = nodes.find((n) => n.id === parent);
  }
  return path;
}
function syllables(name: string) {
  return (
    name.normalize("NFKC").match(/[\p{Script=Han}]|[a-zA-Z0-9]/gu) ?? []
  ).map((c) =>
    /^[a-z0-9]$/i.test(c)
      ? c
      : pinyin(c, { toneType: "none" }).replace(/ü/g, "v"),
  );
}
export function categoryCode(name: string) {
  const s = syllables(name);
  if (!s.length) return "";
  const ends = (v: string) => v[0] + v.slice(-1);
  if (s.length === 1) return ends(s[0]).repeat(2).toUpperCase();
  if (s.length === 2) return s.map(ends).join("").toUpperCase();
  if (s.length === 3) return (s[0][0] + s[1][0] + ends(s[2])).toUpperCase();
  // 四个及以上音节按名称长度选择四个位置；沿用旧编码的取字规则，避免前后端生成不同代号。
  const indices = [
    [0, 1, 2, 3],
    [0, 1, 3, 4],
    [0, 2, 4, 5],
    [0, 2, 4, 6],
    [1, 3, 5, 7],
    [2, 4, 6, 8],
  ][Math.min(s.length, 9) - 4];
  return indices
    .map((i) => s[i][0])
    .join("")
    .toUpperCase();
}
// 同级代号冲突时从后缀 2 开始试，直到找到空闲代号。
export function uniqueCode(base: string, used: string[]) {
  let result = base;
  for (let i = 2; used.includes(result); i++) result = base + String(i);
  return result;
}
// 已登记品牌优先沿用原代号。NA 专用于空品牌，也参与新品牌的重名检查。
export function brandCode(name: string, brands: BrandItem[]) {
  if (!name.trim()) return "NA";
  const known = brands.find((b) => b.name === name.trim());
  if (known) return known.code;
  const base = syllables(name)
    .map((s) => s[0])
    .join("")
    .slice(0, 8)
    .toUpperCase();
  return base ? uniqueCode(base, ["NA", ...brands.map((b) => b.code)]) : "";
}
// 只有六级路径和品牌、单位代号都有效时才拼接；空串表示页面还不能提交。
export function materialCode(path: NodeItem[], brand: string, unit: string) {
  return path.length === 6 && brand && Object.hasOwn(units, unit)
    ? [...path.map((n) => n.code), brand, units[unit]].join("-")
    : "";
}
