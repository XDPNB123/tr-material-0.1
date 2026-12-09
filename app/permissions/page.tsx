import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/auth";
import { db } from "@/lib/db";
import { accountFields } from "@/lib/permissions";
import PermissionTable from "@/components/permission-table";
export default async function Page() {
  const user = await currentAccount();
  if (!user) redirect("/login");
  if (!user.isAdmin) redirect("/");
  // 只有管理员通过页面鉴权后才读取账号清单；每次保存还会由权限接口重新鉴权。
  const accounts = await db.user.findMany({
    select: accountFields,
    orderBy: [{ isAdmin: "desc" }, { username: "asc" }],
  });
  return (
    <main className="permission-page">
      <Button asChild variant="link" className="px-0">
        <a href="/">← 返回工作台</a>
      </Button>
      <Card className="panel">
        <h1>权限管理</h1>
        <p>按用户分配操作权限。新注册用户默认仅可查看。</p>
        <PermissionTable accounts={accounts} />
      </Card>
    </main>
  );
}
