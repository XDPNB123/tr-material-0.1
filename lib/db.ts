import { createHash } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import {
  brandCode,
  categoryCode,
  materialCode,
  uniqueCode,
  units,
} from "./catalog";

// 开发环境热更新时复用 Prisma 实例，避免每次重新加载模块都新建连接池。
const globalDB = globalThis as unknown as { materialDb?: PrismaClient };
export const db = globalDB.materialDb ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalDB.materialDb = db;
type Tx = Prisma.TransactionClient;
export class InputError extends Error {}
export const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export function checkName(value: unknown) {
  const name = clean(value);
  if (!name || name.length > 80) throw new InputError("名称须为 1～80 个字符");
  return name;
}
export function write<T>(fn: (tx: Tx) => Promise<T>) {
  return db.$transaction(
    async (tx) => {
      // 获取事务级锁，让并发的分类写入依次分配代号，提交或回滚时自动释放。
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(41410351)`;
      return fn(tx);
    },
    { timeout: 120000, maxWait: 15000 },
  );
}
// 前四级按名称取码；后两级取同级最大数字加一，所以删除中间项不会挤动其他代号。
function allocateCode(depth: number, name: string, used: string[]) {
  const base =
    depth < 4
      ? categoryCode(name)
      : String(Math.max(0, ...used.map(Number)) + 1).padStart(3, "0");
  if (!base) throw new InputError("分类名称需要包含中文、字母或数字");
  return uniqueCode(base, used);
}
export async function addNode(
  tx: Tx,
  parentId: string | null,
  value: unknown,
  requestedCode?: string,
) {
  const name = checkName(value);
  const parent = parentId
    ? await tx.category.findUnique({ where: { id: parentId } })
    : null;
  if (parentId && !parent) throw new InputError("上级分类不存在");
  const depth = parent ? parent.depth + 1 : 0;
  if (depth > 5) throw new InputError("规格已经是最后一级");
  const siblings = await tx.category.findMany({ where: { parentId } });
  // 批量导入和填充示例会反复经过同一条路径，遇到已有节点时直接复用。
  const found = siblings.find((item) => item.name === name);
  if (found) return found;
  const used = siblings.map((s) => s.code);
  const code = requestedCode ?? allocateCode(depth, name, used);
  return tx.category.create({
    data: {
      id: [parentId, code].filter(Boolean).join("/"),
      parentId,
      depth,
      name,
      code,
      position: siblings.reduce(
        (next, sibling) => Math.max(next, sibling.position + 1),
        0,
      ),
    },
  });
}
async function getCategory(tx: Tx, id: string) {
  const category = await tx.category.findUnique({ where: { id } });
  if (!category) throw new InputError("该分类已不存在，请刷新页面");
  return category;
}

export async function renameCategory(tx: Tx, id: string, value: unknown) {
  const name = checkName(value);
  const category = await getCategory(tx, id);
  if (category.name === name) return category;
  const siblings = await tx.category.findMany({
    where: { parentId: category.parentId },
    select: { name: true, code: true },
  });
  if (siblings.some((sibling) => sibling.name === name)) {
    throw new InputError("同一层级已存在该名称");
  }
  const code = allocateCode(
    category.depth,
    name,
    siblings.map((s) => s.code),
  );
  const newId = [category.parentId, code].filter(Boolean).join("/");
  // 外键会跟随主键更新，但后代 ID 和物料编码中嵌入的路径前缀需要手动替换。
  // 前缀带分隔符，避免把代号相似的兄弟节点也改掉。
  await tx.$executeRaw`
    UPDATE "Material"
    SET code = replace(${newId}::text, '/', '-') || substr(code, length(${id}::text) + 1)
    WHERE "specId" = ${id} OR starts_with("specId", ${id} || '/')
  `;
  const updated = await tx.category.update({
    where: { id },
    data: { name, code, id: newId },
  });
  await tx.$executeRaw`
    UPDATE "Category"
    SET id = ${newId} || substr(id, length(${id}::text) + 1)
    WHERE starts_with(id, ${id} || '/')
  `;
  return updated;
}

export async function categoryDeletionImpact(tx: Tx, id: string) {
  const category = await getCategory(tx, id);
  // 后代 ID 以当前 ID 加斜杠开头；选择规格本身时也要计入直属的物料记录。
  const descendantFilter = { startsWith: id + "/" };
  const materialFilter = {
    OR: [{ specId: id }, { specId: descendantFilter }],
  };
  const descendants = await tx.category.findMany({
    where: { id: descendantFilter },
    select: { id: true, name: true, depth: true },
    orderBy: { id: "asc" },
  });
  const materials = await tx.material.findMany({
    where: materialFilter,
    select: { code: true, createdAt: true },
    orderBy: { code: "asc" },
  });
  const counts = Array.from({ length: 6 }, () => 0);
  for (const node of descendants) counts[node.depth]++;
  // 把警告框对应的删除范围做成摘要，确认时重新计算，防止误删确认期间新加入的数据。
  const revision = createHash("sha256")
    .update(JSON.stringify([category, descendants, materials]))
    .digest("hex");
  return { category, counts, materialCount: materials.length, revision };
}

export async function deleteCategory(tx: Tx, id: string, revision: string) {
  const impact = await categoryDeletionImpact(tx, id);
  if (revision !== impact.revision) {
    throw new InputError("受影响的数据已变更，请返回并重新查看删除范围");
  }
  const descendants = { startsWith: id + "/" };
  const materials = await tx.material.deleteMany({
    where: { OR: [{ specId: id }, { specId: descendants }] },
  });
  // 数据库禁止删除仍被子节点引用的父节点，因此先删物料，再从规格逐层向上删除。
  for (let depth = 5; depth > impact.category.depth; depth--) {
    if (impact.counts[depth]) {
      await tx.category.deleteMany({ where: { id: descendants, depth } });
    }
  }
  await tx.category.delete({ where: { id } });
  return { deletedMaterials: materials.count };
}

export async function saveMaterial(
  tx: Tx,
  specId: string,
  brandName: string,
  unit: string,
  expected?: string,
) {
  if (!Object.hasOwn(units, unit)) throw new InputError("请选择有效的计量单位");
  if (brandName.length > 80) throw new InputError("品牌名称过长");
  const ids = specId.split("/");
  if (ids.length !== 6) throw new InputError("请选择有效规格");
  const nodes = await tx.category.findMany({
    where: { id: { in: ids.map((_, i) => ids.slice(0, i + 1).join("/")) } },
    orderBy: { depth: "asc" },
  });
  const brand = brandCode(brandName, await tx.brand.findMany());
  const code = materialCode(nodes, brand, unit);
  if (!code) throw new InputError("请选齐六级分类并检查品牌名称");
  // 页面预览与提交之间可能有人改名。以数据库重算的结果核对预览值，避免保存过时代码。
  if (expected && expected !== code)
    throw new InputError("编码信息已变化，请刷新后重新生成");
  if (brandName)
    await tx.brand.upsert({
      where: { name: brandName },
      create: { name: brandName, code: brand },
      update: {},
    });
  if (await tx.material.findUnique({ where: { code } }))
    return { code, created: false };
  await tx.material.create({
    data: { code, specId, brandName: brandName || null, unit },
  });
  return { code, created: true };
}
// 在同一快照内读取分类、品牌和记录，确保记录表使用的祖先节点与物料属于同一版本。
export async function readCatalog() {
  const [nodes, brands, records] = await db.$transaction(
    [
      db.category.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }] }),
      db.brand.findMany({ orderBy: { name: "asc" } }),
      db.material.findMany({
        orderBy: [{ createdAt: "desc" }, { code: "asc" }],
        select: { code: true, specId: true, brandName: true, unit: true },
      }),
    ],
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
  return { nodes, brands, records };
}
export function failure(error: unknown) {
  if (error instanceof InputError || error instanceof SyntaxError)
    return Response.json({ error: error.message }, { status: 400 });
  console.error(error);
  return Response.json({ error: "保存失败，请稍后重试" }, { status: 500 });
}
