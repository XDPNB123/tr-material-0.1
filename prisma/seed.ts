import { db, write, addNode, saveMaterial } from "../lib/db";
import { seedSamples } from "./sample-materials";
async function seed() {
  await write(async (tx) => {
    // 先建立原型中展示的分支和初始编码，再补全扩展示例；每条路径的末两级依次是型号、规格。
    const paths = [
      ["机械物料", "紧固件", "螺栓", "六角螺栓", "GB/T 5783", "M8 × 30"],
      ["机械物料", "紧固件", "螺栓", "六角螺栓", "DIN 933", "M8 × 30"],
      ["机械物料", "紧固件", "螺栓", "六角螺栓", "ISO 4017", "M8 × 30"],
      ["机械物料", "紧固件", "螺栓", "六角螺栓", "GB/T 5783", "M8 × 25"],
      ["机械物料", "紧固件", "螺栓", "六角螺栓", "GB/T 5783", "M8 × 40"],
      ["机械物料", "紧固件", "螺栓", "法兰螺栓", "DIN 6921", "M10 × 30"],
      ["机械物料", "紧固件", "螺栓", "内六角螺栓", "DIN 912", "M6 × 20"],
      ["机械物料", "紧固件", "螺母", "六角螺母", "DIN 934", "M8"],
      ["机械物料", "紧固件", "垫圈", "平垫圈", "DIN 125", "M8"],
      ["机械物料", "传动件", "轴承", "深沟球轴承", "6204", "内径 20 mm"],
      ["机械物料", "密封件", "密封圈", "O 形圈", "NBR", "20 × 2"],
      ["电气物料", "低压电器", "断路器", "微型断路器", "C16", "16 A"],
      ["仪表物料", "测量仪表", "压力表", "径向压力表", "Y-100", "1.6 MPa"],
    ];
    for (const [i, path] of paths.entries()) {
      let id: string | null = null;
      for (const name of path) id = (await addNode(tx, id, name)).id;
      if (i < 3) await saveMaterial(tx, id!, "东明", "件");
    }
  });
  console.log("新增扩展示例物料：", await seedSamples());
}
seed()
  .finally(() => db.$disconnect())
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
