import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/auth";
import { readCatalog } from "@/lib/db";
import Workspace from "@/components/workspace";
import { LogoutButton } from "@/components/auth-form";
export const dynamic = "force-dynamic";
export default async function Page() {
  const user = await currentAccount();
  if (!user) redirect("/login");
  // 先判定查看权限，再读取物料。被撤销查看权限的用户仍可管理自己的登录凭据。
  if (!user.isAdmin && !user.canView)
    return (
      <main className="auth-screen">
        <Card className="auth-card panel">
          <h1>暂无工作台权限</h1>
          <p>{user.username}，请联系系统管理员开通查看权限。</p>
          <Button asChild variant="outline" className="secondary-button">
            <a href="/account/password">修改密码</a>
          </Button>
          <LogoutButton />
        </Card>
      </main>
    );
  return <Workspace user={user} initial={await readCatalog()} />;
}
