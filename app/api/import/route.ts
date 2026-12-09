import { guard } from "@/lib/auth";
import Papa from "papaparse";
import { levels } from "@/lib/catalog";
import {
  addNode,
  saveMaterial,
  InputError,
  write,
  failure,
  clean,
} from "@/lib/db";
export async function POST(req: Request) {
  const denied = await guard("canCreate", req);
  if (denied) return denied;
  try {
    const csv = await req.text();
    if (csv.length > 2_000_000) throw new InputError("文件过大，请分批导入");
    // 按列名读取 CSV，移除文件开头的 BOM，并跳过空行，兼容工作台导出的中文文件。
    const data = Papa.parse<Record<string, string>>(
      csv.replace(/^\uFEFF/, ""),
      {
        header: true,
        skipEmptyLines: "greedy",
        transformHeader: (h) => h.trim(),
      },
    );
    if (
      data.errors.length ||
      ![...levels, "单位"].every((h) => data.meta.fields?.includes(h))
    )
      throw new InputError(
        "CSV 需要包含大类、中类、小类、细类、型号、规格和单位列，请使用模板",
      );
    if (!data.data.length || data.data.length > 500)
      throw new InputError("每批可导入 1～500 行");
    // 整批共用一个事务，任何一行校验失败，之前在本批次创建的分类和编码也会回滚。
    const result = await write(async (tx) => {
      let created = 0;
      for (const [i, row] of data.data.entries()) {
        try {
          let parent: string | null = null;
          for (const level of levels)
            parent = (await addNode(tx, parent, row[level])).id;
          const result = await saveMaterial(
            tx,
            parent!,
            clean(row["品牌"]),
            clean(row["单位"]),
          );
          if (result.created) created++;
        } catch (e) {
          if (e instanceof InputError)
            throw new InputError(`第 ${i + 2} 行：${e.message}`);
          throw e;
        }
      }
      return { created, skipped: data.data.length - created };
    });
    return Response.json(result);
  } catch (e) {
    return failure(e);
  }
}
