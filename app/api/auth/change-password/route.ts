import { checkOrigin, currentAccount, clearSessionCookie } from "@/lib/auth";
import { db, failure } from "@/lib/db";
import { hashPassword, verifyPassword, validNewPassword } from "@/lib/password";

export async function POST(req: Request) {
  try {
    const denied = checkOrigin(req);
    if (denied) return denied;
    // 修改本人密码只要求已登录。目标账号来自会话，客户端无需传用户 ID。
    const account = await currentAccount();
    if (!account) return Response.json({ error: "请先登录" }, { status: 401 });
    const body = await req.json();
    const { currentPassword, newPassword } = body ?? {};
    if (
      typeof currentPassword !== "string" ||
      !currentPassword.length ||
      currentPassword.length > 128 ||
      !validNewPassword(newPassword)
    )
      return Response.json(
        { error: "请填写当前密码，新密码长度须为 8～128 位" },
        { status: 400 },
      );
    const user = await db.user.findUnique({
      where: { id: account.id },
      select: { passwordHash: true },
    });
    if (!user || !(await verifyPassword(currentPassword, user.passwordHash)))
      return Response.json({ error: "当前密码不正确" }, { status: 400 });
    if (currentPassword === newPassword)
      return Response.json(
        { error: "新密码须与当前密码不同" },
        { status: 400 },
      );

    const nextHash = await hashPassword(newPassword);
    const changed = await db.$transaction(async (tx) => {
      // 只替换刚验证过的旧摘要；两个设备同时改密时，后到的请求不能覆盖先保存的新密码。
      const result = await tx.user.updateMany({
        where: { id: account.id, passwordHash: user.passwordHash },
        data: { passwordHash: nextHash },
      });
      if (!result.count) return false;
      // 密码和会话在同一个事务里更新，成功后所有设备都需重新登录。
      await tx.session.deleteMany({ where: { userId: account.id } });
      return true;
    });
    if (!changed)
      return Response.json(
        { error: "密码已被更改，请重新登录" },
        { status: 409 },
      );
    await clearSessionCookie();
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
