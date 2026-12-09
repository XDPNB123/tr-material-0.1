"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useState } from "react";
export function AuthForm({
  register = false,
  passwordChanged = false,
}: {
  register?: boolean;
  passwordChanged?: boolean;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="auth-screen">
      <Card className="auth-card panel">
        <div className="auth-brand">
          <img src="/mark.png" alt="" width="32" height="32" />
          物料编码系统
        </div>
        <h1>{register ? "注册账号" : "登录工作台"}</h1>
        <p>
          {register
            ? "新账号可以查看物料和编码记录。"
            : "使用你的账号访问物料分类和编码记录。"}
        </p>
        {error ? (
          <Alert className="toast" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : (
          passwordChanged && (
            <Alert className="toast" role="status">
              <AlertDescription>
                密码已修改，请使用新密码登录。
              </AlertDescription>
            </Alert>
          )
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            setBusy(true);
            setError("");
            try {
              if (register && data.get("password") !== data.get("confirm"))
                throw new Error("两次输入的密码不一致");
              // 注册成功后服务端也会建立会话，因此注册与登录可以共用成功后的工作台入口。
              const res = await fetch(
                "/api/auth/" + (register ? "register" : "login"),
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    username: data.get("username"),
                    password: data.get("password"),
                  }),
                },
              );
              if (!res.ok) throw new Error((await res.json()).error);
              location.replace("/");
            } catch (err) {
              setError(err instanceof Error ? err.message : "请求失败");
              setBusy(false);
            }
          }}
        >
          <Label>
            用户名
            <Input
              name="username"
              required
              minLength={2}
              maxLength={40}
              autoComplete="username"
              autoFocus
            />
          </Label>
          <Label>
            密码
            <Input
              name="password"
              required
              type="password"
              minLength={register ? 8 : 1}
              maxLength={128}
              autoComplete={register ? "new-password" : "current-password"}
              placeholder={register ? "至少 8 位" : undefined}
            />
          </Label>
          {register && (
            <Label>
              确认密码
              <Input
                name="confirm"
                required
                type="password"
                autoComplete="new-password"
              />
            </Label>
          )}
          <Button className="primary w-full" disabled={busy}>
            {busy ? "请稍候…" : register ? "注册并登录" : "登录"}
          </Button>
        </form>
        <Button asChild variant="link" className="px-0">
          <a href={register ? "/login" : "/register"}>
            {register ? "已有账号，去登录" : "没有账号？注册账号"}
          </a>
        </Button>
      </Card>
    </main>
  );
}
export function LogoutButton() {
  const [error, setError] = useState("");
  return (
    <>
      <Button
        variant="outline"
        className="secondary-button"
        onClick={async () => {
          try {
            const res = await fetch("/api/auth/logout", { method: "POST" });
            if (!res.ok) throw new Error();
            location.replace("/login");
          } catch {
            setError("退出失败，请重试");
          }
        }}
      >
        退出登录
      </Button>
      {error && (
        <Alert className="toast" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </>
  );
}
