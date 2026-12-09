import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/auth";
import { AuthForm } from "@/components/auth-form";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ changed?: string }>;
}) {
  // 有有效会话时直接进入工作台，改密成功的用户已退出，会在此看到重新登录提示。
  if (await currentAccount()) redirect("/");
  return <AuthForm passwordChanged={(await searchParams).changed === "1"} />;
}
