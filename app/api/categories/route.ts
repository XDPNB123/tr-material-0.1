import { guard } from "@/lib/auth";
import {
  addNode,
  categoryDeletionImpact,
  clean,
  deleteCategory,
  failure,
  InputError,
  renameCategory,
  write,
} from "@/lib/db";

// 删除弹窗先读取各层影响数量和 revision，确认请求必须带回相同的 revision。
export async function GET(req: Request) {
  const denied = await guard("canDelete");
  if (denied) return denied;
  try {
    const id = clean(new URL(req.url).searchParams.get("id"));
    return Response.json(await write((tx) => categoryDeletionImpact(tx, id)), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return failure(e);
  }
}

// 改名会重算路径和编码，整个分支在一次写事务中完成更新。
export async function PATCH(req: Request) {
  const denied = await guard("canEdit", req);
  if (denied) return denied;
  try {
    const { id, name } = await req.json();
    return Response.json(
      await write((tx) => renameCategory(tx, clean(id), name)),
    );
  } catch (e) {
    return failure(e);
  }
}

export async function DELETE(req: Request) {
  const denied = await guard("canDelete", req);
  if (denied) return denied;
  try {
    const { id, revision } = await req.json();
    if (!clean(revision)) throw new InputError("请先确认删除范围");
    return Response.json(
      await write((tx) => deleteCategory(tx, clean(id), clean(revision))),
    );
  } catch (e) {
    return failure(e);
  }
}

// Next.js 将 POST /api/categories 交给此函数。保存前重新鉴权，因此撤权也对已打开的弹窗生效。
export async function POST(req: Request) {
  const denied = await guard("canCreate", req);
  if (denied) return denied;
  try {
    const { parentId, name } = await req.json();
    const node = await write(async (tx) => {
      const parent = clean(parentId) || null;
      if (
        await tx.category.findFirst({
          where: { parentId: parent, name: clean(name) },
        })
      )
        throw new InputError("同一层级已存在该名称");
      return addNode(tx, parent, name);
    });
    return Response.json(node, { status: 201 });
  } catch (e) {
    return failure(e);
  }
}
