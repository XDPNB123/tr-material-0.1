import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
export function validNewPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 8 && value.length <= 128;
}
// 同一密码每次使用不同的随机盐，数据库只保存“盐:摘要”。
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return (
    salt + ":" + ((await derive(password, salt, 64)) as Buffer).toString("hex")
  );
}
export async function verifyPassword(password: string, stored?: string) {
  // 用户不存在时仍完成一次推导，避免账号是否存在造成明显的校验耗时差异。
  const [salt, hash] = (stored ?? "0".repeat(32) + ":" + "0".repeat(128)).split(
    ":",
  );
  const actual = (await derive(password, salt, 64)) as Buffer;
  return timingSafeEqual(Buffer.from(hash, "hex"), actual) && Boolean(stored);
}
