import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/auth";
import { AuthForm } from "@/components/auth-form";
export default async function Page() {
  // 已有会话直接进入工作台，避免登录期间注册另一个账号意外切换身份。
  if (await currentAccount()) redirect("/");
  return <AuthForm register />;
}
