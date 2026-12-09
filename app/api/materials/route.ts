import { guard } from "@/lib/auth";
import { readCatalog, saveMaterial, write, clean, failure } from "@/lib/db";
export const dynamic = "force-dynamic";
// 工作台刷新读取完整分类与编码快照，只有查看权限通过后才查询数据库。
export async function GET() {
  const denied = await guard("canView");
  if (denied) return denied;
  return Response.json(await readCatalog());
}
export async function POST(req: Request) {
  const denied = await guard("canCreate", req);
  if (denied) return denied;
  try {
    const { specId, brand, unit, code } = await req.json();
    const result = await write((tx) =>
      saveMaterial(tx, clean(specId), clean(brand), clean(unit), clean(code)),
    );
    // 同一编码重复提交会复用记录；首次创建返回 201，已有记录返回 200。
    return Response.json(result, { status: result.created ? 201 : 200 });
  } catch (e) {
    return failure(e);
  }
}
