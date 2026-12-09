import { randomBytes } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { db } from "../lib/db";
import { hashPassword } from "../lib/password";
async function create() {
  if (await db.user.findFirst({ where: { isAdmin: true } })) {
    console.log("系统管理员已存在。");
    return;
  }
  const username = "admin",
    password = randomBytes(18).toString("base64url");
  const directory = path.resolve(".local");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, "管理员登录信息.txt");
  // 首次创建的凭据文件只允许当前系统用户读写，wx 避免覆盖已有文件。后续改密只更新数据库。
  await writeFile(file, `用户名：${username}\n密码：${password}\n`, {
    flag: "wx",
    mode: 0o600,
  });
  try {
    await db.user.create({
      data: {
        username,
        passwordHash: await hashPassword(password),
        isAdmin: true,
        canView: true,
        canEdit: true,
        canCreate: true,
        canDelete: true,
      },
    });
  } catch (error) {
    await unlink(file);
    throw error;
  }
  console.log("管理员登录信息已保存在", file);
}
create()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
