import { addNode, saveMaterial, write } from "../lib/db";

// 每个物料系列描述前四级路径、可用规格和匹配的型号；同一型号下可以有多种规格。
type Family = {
  path: string[];
  specs: string[];
  models: (spec: string, index: number) => string[];
  brand: string;
  unit: string;
};

const mechanical = "机械物料",
  electrical = "电气物料",
  instruments = "仪表物料";
const diameters = [4, 5, 6, 8, 10, 12];
const threadSizes = diameters.map((d) => "M" + d);
const boltSizes = diameters.flatMap((d) =>
  [20, 25, 30, 40].map((l) => `M${d} × ${l}`),
);
const families: Family[] = [];
function family(
  path: string[],
  specs: string[],
  models: string[] | Family["models"],
  brand: string,
  unit = "件",
) {
  families.push({
    path,
    specs,
    models: Array.isArray(models) ? () => models : models,
    brand,
    unit,
  });
}
family(
  [mechanical, "紧固件", "螺栓", "六角螺栓"],
  boltSizes,
  ["GB/T 5783", "DIN 933", "ISO 4017"],
  "东明",
);
family(
  [mechanical, "紧固件", "螺栓", "法兰螺栓"],
  boltSizes,
  ["DIN 6921", "GB/T 5789"],
  "示例五金",
);
family(
  [mechanical, "紧固件", "螺栓", "内六角螺栓"],
  boltSizes,
  ["DIN 912", "ISO 4762"],
  "示例五金",
);
family(
  [mechanical, "紧固件", "螺母", "六角螺母"],
  threadSizes,
  ["DIN 934", "ISO 4032"],
  "示例五金",
);
family(
  [mechanical, "紧固件", "垫圈", "平垫圈"],
  threadSizes,
  ["DIN 125", "ISO 7089"],
  "示例五金",
);
family(
  [mechanical, "传动件", "轴承", "深沟球轴承"],
  [20, 25, 30, 35, 40, 45, 50, 55].map((n) => `内径 ${n} mm`),
  (_, i) =>
    ["", "-2RS", "-ZZ"].map((s) => "62" + String(i + 4).padStart(2, "0") + s),
  "示例传动",
);
family(
  [mechanical, "密封件", "密封圈", "O 形圈"],
  [12, 16, 20, 25, 30, 40].flatMap((d) => [2, 3].map((t) => `${d} × ${t}`)),
  ["NBR", "FKM", "EPDM"],
  "示例密封",
);

const amperes = [6, 10, 16, 20, 25, 32, 40, 50, 63].map((n) => n + " A");
family(
  [electrical, "低压电器", "断路器", "微型断路器"],
  amperes,
  (s) => ["B", "C", "D"].map((c) => c + parseInt(s)),
  "示例电器",
);
family(
  [electrical, "低压电器", "接触器", "交流接触器"],
  ["9 A", "12 A", "18 A", "25 A", "32 A", "40 A"],
  (s) => ["24", "110", "220"].map((v) => `KM-${parseInt(s)}-AC${v}`),
  "示例电器",
);
family(
  [electrical, "连接器件", "端子", "导轨端子"],
  ["1.5", "2.5", "4", "6", "10", "16", "25", "35"].map((n) => n + " mm²"),
  (s) => ["灰", "蓝", "黄绿"].map((c) => `接线型-${parseFloat(s)}-${c}`),
  "示例连接",
);
family(
  [electrical, "控制元件", "按钮", "面板按钮"],
  ["红色", "绿色", "黄色", "蓝色", "黑色", "白色"],
  () => ["自复位常开", "自复位常闭", "自锁常开"],
  "示例控制",
);
family(
  [electrical, "线缆", "电源线", "铜芯导线"],
  ["0.75", "1", "1.5", "2.5", "4", "6", "10", "16"].map((n) => n + " mm²"),
  ["BVR-红", "BVR-蓝", "BVR-黑"],
  "示例线缆",
  "米",
);
family(
  [electrical, "电源", "直流电源", "导轨电源"],
  ["15 W", "30 W", "60 W", "120 W", "240 W"],
  (s) => ["12", "24", "48"].map((v) => `DR-${parseInt(s)}-${v}V`),
  "示例电源",
);

family(
  [instruments, "测量仪表", "压力表", "径向压力表"],
  [0.1, 0.16, 0.25, 0.4, 0.6, 1, 1.6, 2.5, 4, 6].map((n) => n + " MPa"),
  ["Y-60", "Y-100", "Y-150"],
  "示例仪表",
);
family(
  [instruments, "测量仪表", "压力表", "轴向压力表"],
  [0.1, 0.16, 0.25, 0.4, 0.6, 1, 1.6, 2.5].map((n) => n + " MPa"),
  ["Y-60Z", "Y-100Z", "Y-150Z"],
  "示例仪表",
);
family(
  [instruments, "温度仪表", "热电阻", "铂热电阻"],
  [50, 75, 100, 150, 200, 250, 300, 400].map((n) => `插深 ${n} mm`),
  ["Pt100 二线", "Pt100 三线", "Pt100 四线"],
  "示例测温",
);
family(
  [instruments, "流量仪表", "流量计", "电磁流量计"],
  [10, 15, 20, 25, 32, 40, 50, 65, 80, 100].map((n) => "DN" + n),
  ["一体型 4–20 mA", "分体型 4–20 mA", "一体型 RS485"],
  "示例流量",
);
family(
  [instruments, "尺寸量具", "卡尺", "游标卡尺"],
  [150, 200, 300, 500].map((n) => `0～${n} mm`),
  ["分度值 0.02 mm", "分度值 0.05 mm"],
  "示例量具",
);

family(
  [instruments, "液位仪表", "液位计", "投入式液位计"],
  [1, 2, 3, 5, 8, 10, 15, 20].map((n) => `量程 ${n} m`),
  ["两线制 4–20 mA", "四线制 RS485"],
  "示例液位",
);

export async function seedSamples() {
  return write(async (tx) => {
    // Include the user's existing instrument subgroup when present.
    const custom = await tx.category.findFirst({
      where: { parent: { name: instruments }, name: "1", depth: 1 },
    });
    const batch = [...families];
    if (custom)
      batch.push({
        path: [instruments, custom.name, "温度探头", "接触式探头"],
        specs: ["100 mm", "150 mm", "200 mm"],
        models: () => ["K 型", "J 型"],
        brand: "示例测温",
        unit: "件",
      });
    // 使用与工作台相同的分类和物料写入函数，重复执行时只统计实际新增的记录。
    let created = 0;
    for (const f of batch) {
      let parent: string | null = null;
      for (const name of f.path) parent = (await addNode(tx, parent, name)).id;
      for (const [index, spec] of f.specs.entries()) {
        for (const model of f.models(spec, index)) {
          const modelNode = await addNode(tx, parent, model);
          const leaf = await addNode(tx, modelNode.id, spec);
          if ((await saveMaterial(tx, leaf.id, f.brand, f.unit)).created)
            created++;
        }
      }
    }
    return created;
  });
}
