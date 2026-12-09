"use client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
} from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useEffect, useState } from "react";
import { permissions, type Account, type Permission } from "@/lib/permissions";
const keys = Object.keys(permissions) as Permission[];
type Feedback = { message: string; failed?: boolean };
function PermissionRow({
  initial,
  onFeedback,
}: {
  initial: Account;
  onFeedback: (feedback: Feedback) => void;
}) {
  // 每行单独维护已保存值和编辑草稿；只有本行点击保存才发送 PATCH。
  const [saved, setSaved] = useState(initial),
    [draft, setDraft] = useState(initial),
    [busy, setBusy] = useState(false);
  return (
    <TableRow>
      <TableCell>{initial.username}</TableCell>
      <TableCell>{initial.isAdmin ? "系统管理员" : "普通用户"}</TableCell>
      {keys.map((key) => (
        <TableCell key={key}>
          <Checkbox
            aria-label={initial.username + " " + permissions[key]}
            checked={initial.isAdmin || draft[key]}
            disabled={initial.isAdmin || busy}
            onCheckedChange={(checkedValue) => {
              const value = checkedValue === true;
              const next = { ...draft, [key]: value };
              // 物料操作依赖查看权限，关闭查看时同时清空三项写权限；接口会再次检查这条约束。
              if (key === "canView" && !value)
                next.canCreate = next.canEdit = next.canDelete = false;
              if (key !== "canView" && value) next.canView = true;
              setDraft(next);
            }}
          />
        </TableCell>
      ))}
      <TableCell>
        <div className="permission-actions">
          {initial.isAdmin ? (
            "全部权限"
          ) : (
            <Button
              variant="outline"
              className="secondary-button"
              disabled={busy || keys.every((key) => draft[key] === saved[key])}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await fetch("/api/permissions", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(draft),
                  });
                  const info = await res.json();
                  if (!res.ok) throw new Error(info.error);
                  setSaved(info);
                  setDraft(info);
                  onFeedback({ message: initial.username + " 的权限已保存" });
                } catch (e) {
                  onFeedback({
                    message:
                      initial.username +
                      "：" +
                      (e instanceof Error ? e.message : "保存失败"),
                    failed: true,
                  });
                } finally {
                  setBusy(false);
                }
              }}
            >
              保存
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
export default function PermissionTable({ accounts }: { accounts: Account[] }) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 3500);
    return () => clearTimeout(timer);
  }, [feedback]);
  return (
    <div className="overflow-x-auto">
      {feedback && (
        <Alert className="toast" role={feedback.failed ? "alert" : "status"}>
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            {["用户名", "身份", ...Object.values(permissions), "操作"].map(
              (s) => (
                <TableHead key={s}>{s}</TableHead>
              ),
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {accounts.map((a) => (
            <PermissionRow key={a.id} initial={a} onFeedback={setFeedback} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
