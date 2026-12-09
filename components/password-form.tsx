"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useState } from "react";

export default function PasswordForm({ username }: { username: string }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="auth-screen">
      <Card className="auth-card panel">
        {error && (
          <Alert className="toast" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <h1>修改密码</h1>
        <p>{username}，保存后所有设备都需要使用新密码重新登录。</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const newPassword = form.get("newPassword");
            // 确认密码用于发现输入错误，无需发送到服务器。
            if (newPassword !== form.get("confirm")) {
              setError("两次输入的新密码不一致");
              return;
            }
            setBusy(true);
            setError("");
            try {
              const res = await fetch("/api/auth/change-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  currentPassword: form.get("currentPassword"),
                  newPassword,
                }),
              });
              if (res.status === 401) {
                location.replace("/login");
                return;
              }
              if (!res.ok) throw new Error((await res.json()).error);
              location.replace("/login?changed=1");
            } catch (e) {
              setError(e instanceof Error ? e.message : "修改失败，请重试");
              setBusy(false);
            }
          }}
        >
          <Label>
            当前密码
            <Input
              autoFocus
              required
              type="password"
              name="currentPassword"
              maxLength={128}
              autoComplete="current-password"
            />
          </Label>
          <Label>
            新密码
            <Input
              required
              type="password"
              name="newPassword"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder="8～128 位"
            />
          </Label>
          <Label>
            确认新密码
            <Input
              required
              type="password"
              name="confirm"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
            />
          </Label>
          <Button className="primary w-full" disabled={busy}>
            {busy ? "正在保存…" : "保存新密码"}
          </Button>
        </form>
        <Button asChild variant="link" className="px-0">
          <a href="/">返回工作台</a>
        </Button>
      </Card>
    </main>
  );
}
