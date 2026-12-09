import { Prisma } from "@prisma/client";
import { checkOrigin, endSession, startSession } from "@/lib/auth";
import { db, failure } from "@/lib/db";
import { hashPassword, validNewPassword, verifyPassword } from "@/lib/password";
export async function POST(
  req: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  try {
    const denied = checkOrigin(req);
    if (denied) return denied;
    const { action } = await params;
    if (action === "logout") {
      await endSession();
      return Response.json({ ok: true });
    }
    if (!["login", "register"].includes(action))
      return new Response(null, { status: 404 });
    const body = await req.json();
    const username =
      typeof body?.username === "string"
        ? body.username.normalize("NFKC").trim().toLowerCase()
        : "";
    const password = body?.password;
    if (
      !/^[\p{L}\p{N}_.-]{2,40}$/u.test(username) ||
      typeof password !== "string" ||
      password.length > 128 ||
      !password.length
    )
      return Response.json(
        {
          error: "用户名须为 2～40 位字母、汉字、数字或 . _ -，密码最多 128 位",
        },
        { status: 400 },
      );
    if (action === "register") {
      if (username === "admin")
        return Response.json(
          { error: "该用户名为系统保留账号" },
          { status: 409 },
        );
      if (!validNewPassword(password))
        return Response.json({ error: "密码至少 8 位" }, { status: 400 });
      // 公开注册只写用户名和密码摘要，权限由 User 模型的默认值设为仅查看。
      const user = await db.user.create({
        data: { username, passwordHash: await hashPassword(password) },
      });
      if (!(await startSession(user.id, user.passwordHash)))
        return Response.json(
          { error: "登录信息已变化，请重试" },
          { status: 401 },
        );
    } else {
      const user = await db.user.findUnique({ where: { username } });
      if (!(await verifyPassword(password, user?.passwordHash)) || !user)
        return Response.json({ error: "用户名或密码不正确" }, { status: 401 });
      if (!(await startSession(user.id, user.passwordHash)))
        return Response.json(
          { error: "登录信息已变化，请重试" },
          { status: 401 },
        );
    }
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return Response.json({ error: "用户名已被使用" }, { status: 409 });
    return failure(e);
  }
}
