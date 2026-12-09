import { guard } from "@/lib/auth";
import { db, failure } from "@/lib/db";
import { permissions, accountFields } from "@/lib/permissions";
export async function PATCH(req: Request) {
  try {
    const denied = await guard("isAdmin", req);
    if (denied) return denied;
    const body = await req.json();
    if (
      typeof body?.id !== "string" ||
      Object.keys(permissions).some((k) => typeof body[k] !== "boolean")
    )
      return Response.json({ error: "权限数据不完整" }, { status: 400 });
    const { id, canView, canCreate, canEdit, canDelete } = body;
    if (!canView && (canCreate || canEdit || canDelete))
      return Response.json({ error: "操作物料需要查看权限" }, { status: 400 });
    // guard 已验证操作者是管理员；此处限制目标账号，只允许调整普通用户的四项权限。
    const rows = await db.user.updateManyAndReturn({
      where: { id, isAdmin: false },
      data: { canView, canCreate, canEdit, canDelete },
      select: accountFields,
    });
    if (!rows.length)
      return Response.json(
        { error: "只能管理普通用户的权限" },
        { status: 400 },
      );
    return Response.json(rows[0]);
  } catch (e) {
    return failure(e);
  }
}
