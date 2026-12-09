import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { accountFields, type Permission } from "./permissions";

const name = "material_session",
  maxAge = 60 * 60 * 24 * 7;
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
// 浏览器携带会话令牌，服务端用其摘要查会话，并读取用户当前的权限。
export async function currentAccount() {
  const token = (await cookies()).get(name)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: digest(token) },
    select: { expiresAt: true, user: { select: accountFields } },
  });
  return session && session.expiresAt > new Date() ? session.user : null;
}
export async function startSession(userId: string, verifiedHash: string) {
  const jar = await cookies(),
    token = randomBytes(32).toString("hex"),
    old = jar.get(name)?.value;
  const issued = await db.$transaction(async (tx) => {
    // 与改密的行更新互斥，防止旧密码刚通过校验、会话却在改密成功后才创建。
    const users = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM "User" WHERE id = ${userId} AND "passwordHash" = ${verifiedHash} FOR SHARE`;
    if (!users.length) return false;
    await tx.session.deleteMany({
      where: {
        OR: [
          { expiresAt: { lte: new Date() } },
          ...(old ? [{ tokenHash: digest(old) }] : []),
        ],
      },
    });
    await tx.session.create({
      data: {
        userId,
        tokenHash: digest(token),
        expiresAt: new Date(Date.now() + maxAge * 1000),
      },
    });
    return true;
  });
  if (!issued) return false;
  // 浏览器只持有随机令牌，HttpOnly 限制脚本读取；查询会话使用该令牌的 SHA-256 摘要。
  jar.set(name, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
  return true;
}
export async function clearSessionCookie() {
  (await cookies()).delete(name);
}
export async function endSession() {
  const jar = await cookies(),
    token = jar.get(name)?.value;
  if (token)
    await db.session.deleteMany({ where: { tokenHash: digest(token) } });
  await clearSessionCookie();
}
// 浏览器提供 Origin 时先检查来源，再让带 Cookie 的写请求进入业务处理。
export function checkOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (
    origin &&
    origin !== new URL(req.url).origin &&
    origin !== `${new URL(req.url).protocol}//${req.headers.get("host")}`
  ) {
    return Response.json({ error: "请求来源无效" }, { status: 403 });
  }
}
// 调用方收到 Response 后立即返回；校验通过时继续执行业务逻辑。
export async function guard(permission: Permission | "isAdmin", req?: Request) {
  const originError = req && checkOrigin(req);
  if (originError) return originError;
  const account = await currentAccount();
  if (!account) return Response.json({ error: "请先登录" }, { status: 401 });
  // 管理员可执行全部操作；普通账号访问物料接口需同时拥有查看权限和本次操作权限。
  if (
    !account.isAdmin &&
    !(permission !== "isAdmin" && account.canView && account[permission])
  )
    return Response.json({ error: "当前账号没有此权限" }, { status: 403 });
}
