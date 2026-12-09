"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  Layers,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { LogoutButton } from "@/components/auth-form";
import { permissions, type Account, type Permission } from "@/lib/permissions";
import Papa from "papaparse";
import {
  brandCode,
  levels,
  materialCode,
  pathOf,
  units,
  type Catalog,
  type Entry,
  type NodeItem,
} from "@/lib/catalog";

// 选择上级后，沿每级第一个子项补齐路径；遇到空分支就停，界面可以继续添加下级。
function descend(nodes: NodeItem[], chosen: NodeItem[]) {
  const path = [...chosen];
  while (path.length < 6) {
    const next = nodes.find((n) => n.parentId === (path.at(-1)?.id ?? null));
    if (!next) break;
    path.push(next);
  }
  return path;
}
// BOM 让表格软件正确识别中文；转义公式前缀，按文本导出用户输入的名称。
function downloadCsv(rows: string[][], filename: string) {
  const csv = Papa.unparse(rows, { escapeFormulae: true });
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function post(
  url: string,
  body: string,
  type = "application/json",
  method = "POST",
) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": type },
    body,
  });
  const value = await res.json();
  if (!res.ok) throw new Error(value.error || "请求失败");
  return value;
}
type Modal =
  | { type: "add"; depth: number }
  | { type: "manage"; node: NodeItem }
  | {
      type: "delete";
      node: NodeItem;
      counts: number[];
      materialCount: number;
      revision: string;
    }
  | { type: "import" }
  | { type: "detail"; entry: Entry }
  | { type: "account" };
const pageSize = 10;
const csvHeaders = [...levels, "品牌", "单位", "物料编码"];

export default function Workspace({
  initial,
  user,
}: {
  initial: Catalog;
  user: Account;
}) {
  const [data, setData] = useState(initial);
  const [selected, setSelected] = useState(() => descend(initial.nodes, []));
  const [page, setPage] = useState(1);
  const [brand, setBrand] = useState("东明"),
    [unit, setUnit] = useState("件");
  const [all, setAll] = useState(false),
    [search, setSearch] = useState(""),
    [global, setGlobal] = useState("");
  const [globalOpen, setGlobalOpen] = useState(false),
    [checked, setChecked] = useState<string[]>([]);
  const [modal, setModal] = useState<Modal | null>(null),
    [name, setName] = useState(""),
    [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const searchBox = useRef<HTMLDivElement>(null);
  const cancelDeletion = useRef<HTMLButtonElement>(null);
  const classSection = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (modal?.type === "delete") cancelDeletion.current?.focus();
    setError("");
  }, [modal]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    function dismiss(e: PointerEvent) {
      if (!searchBox.current?.contains(e.target as Node)) setGlobalOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  // 预先为每个节点建立祖先路径索引，供搜索结果、面包屑和表格共用。
  const paths = useMemo(
    () => new Map(data.nodes.map((n) => [n.id, pathOf(data.nodes, n.id)])),
    [data.nodes],
  );
  const rows = useMemo(
    () => data.records.map((r) => ({ ...r, path: paths.get(r.specId) ?? [] })),
    [data.records, paths],
  );
  const match = (s: string, q: string) =>
    s.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase());
  // 当前分类按型号过滤，所以选中某个规格时，同型号的其他规格仍可在表格中查看。
  const scope = selected[Math.min(selected.length - 1, 4)]?.id;
  const visible = rows.filter(
    (r) =>
      (all || !scope || r.path.some((n) => n.id === scope)) &&
      match(
        [r.code, r.brandName, r.unit, ...r.path.map((n) => n.name)].join(" "),
        search,
      ),
  );
  if (!all) visible.sort((a, b) => a.code.localeCompare(b.code));
  // 先筛选再分页。删除最后一页的数据后，把页码收回到仍有记录的页面。
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, pages);
  const pageRows = visible.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  useEffect(() => setPage(1), [search, all, scope]);
  const bcode = brandCode(brand, data.brands),
    preview = materialCode(selected, bcode, unit);
  const globalNodes =
    global.trim().length >= 2
      ? data.nodes
          .filter((n) => match(n.name + " " + n.code, global))
          .slice(0, 8)
      : [];
  const globalRows =
    global.trim().length >= 2
      ? rows
          .filter((r) =>
            match(
              [r.code, r.brandName, ...r.path.map((n) => n.name)].join(" "),
              global,
            ),
          )
          .slice(0, 8)
      : [];
  // 写入后重新拉取数据库快照，在仍然存在的最深父级下恢复选择。
  async function refresh() {
    const res = await fetch("/api/materials", { cache: "no-store" });
    if (!res.ok) throw new Error("数据刷新失败");
    const fresh: Catalog = await res.json();
    setData(fresh);
    setSelected((path) => {
      const surviving = path.findLast((node) =>
        fresh.nodes.some((n) => n.id === node.id),
      );
      return descend(fresh.nodes, pathOf(fresh.nodes, surviving?.id));
    });
    return fresh;
  }
  async function act(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "操作失败";
      setError(msg);
      if (!modal) setNotice(msg);
    } finally {
      setBusy(false);
    }
  }
  function pick(n: NodeItem, nodes = data.nodes) {
    setSelected(descend(nodes, pathOf(nodes, n.id)));
    setChecked([]);
    setGlobalOpen(false);
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice("已复制到剪贴板");
    } catch {
      setNotice("复制失败，请选中编码手动复制");
    }
  }
  // 勾选可跨页，导出从完整筛选结果取行。没有勾选时导出全部匹配记录。
  function exporting() {
    const subset = visible.filter((r) => checked.includes(r.code)),
      list = subset.length ? subset : visible;
    if (!list.length) {
      setNotice("当前没有可导出的记录");
      return;
    }
    downloadCsv(
      [
        csvHeaders,
        ...list.map((r) => [
          ...r.path.map((n) => n.name),
          r.brandName ?? "",
          r.unit,
          r.code,
        ]),
      ],
      "物料编码.csv",
    );
    setNotice(`已导出 ${list.length} 条编码`);
  }
  function importing() {
    setFile(null);
    setModal({ type: "import" });
  }
  function openCategory(node: NodeItem) {
    setName(node.name);
    setModal({ type: "manage", node });
  }
  function requestDeletion(node: NodeItem) {
    return act(async () => {
      const res = await fetch(
        "/api/categories?" + new URLSearchParams({ id: node.id }),
      );
      const impact = await res.json();
      if (!res.ok) throw new Error(impact.error || "无法获取删除范围");
      setModal({
        type: "delete",
        node: impact.category,
        counts: impact.counts,
        materialCount: impact.materialCount,
        revision: impact.revision,
      });
    });
  }
  const importTemplate = () =>
    downloadCsv(
      [
        csvHeaders,
        [
          "机械物料",
          "紧固件",
          "螺栓",
          "六角螺栓",
          "GB/T 5783",
          "M8 × 30",
          "东明",
          "件",
          "",
        ],
      ],
      "物料导入模板.csv",
    );
  return (
    <div className="shell min-h-screen">
      <aside className="rail fixed inset-y-0 left-0 flex flex-col items-center">
        <div className="logo">
          <img src="/mark.png" width={40} height={40} alt="" />
        </div>
        <nav aria-label="主导航" className="flex flex-col gap-3">
          <Button
            variant="ghost"
            className="active"
            aria-current="page"
            aria-label="物料分类"
            title="物料分类"
            onClick={() =>
              classSection.current?.scrollIntoView({ behavior: "smooth" })
            }
          >
            <Layers />
          </Button>
          {user.isAdmin && (
            <Button asChild variant="ghost" title="权限管理">
              <a aria-label="权限管理" href="/permissions">
                <UserRound />
              </a>
            </Button>
          )}
        </nav>
      </aside>
      <header className="appbar sticky top-0 z-20 flex items-center gap-5">
        <h1>物料编码系统</h1>
        <div ref={searchBox} className="global relative">
          <Label className="searchfield">
            <Search />
            <Input
              aria-label="全局搜索"
              placeholder="全局搜索（至少输入两个字）"
              value={global}
              onFocus={() => setGlobalOpen(true)}
              onChange={(e) => {
                setGlobal(e.target.value);
                setGlobalOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setGlobalOpen(false);
              }}
            />
          </Label>
          {globalOpen && global.trim().length >= 2 && (
            <div className="results">
              {!globalNodes.length && !globalRows.length && <p>没有匹配结果</p>}
              {globalNodes.map((n) => (
                <Button
                  variant="ghost"
                  key={n.id}
                  onClick={() => {
                    pick(n);
                    setAll(false);
                    setSearch("");
                    setGlobal("");
                  }}
                >
                  <Layers size={15} />
                  {paths
                    .get(n.id)
                    ?.map((p) => p.name)
                    .join(" / ")}
                </Button>
              ))}
              {globalRows.map((r) => (
                <Button
                  variant="ghost"
                  key={r.code}
                  onClick={() => {
                    setSelected(r.path);
                    setBrand(r.brandName ?? "");
                    setUnit(r.unit);
                    setAll(false);
                    setSearch(r.code);
                    setChecked([]);
                    setGlobal("");
                    setGlobalOpen(false);
                  }}
                >
                  <Code2 size={15} />
                  {r.code}
                </Button>
              ))}
            </div>
          )}
        </div>
        <Button
          variant="outline"
          className="secondary-button ml-auto"
          disabled={!user.canCreate && !user.isAdmin}
          onClick={importing}
        >
          <Upload />
          批量导入
        </Button>
        <Button
          variant="ghost"
          className="account flex items-center gap-2"
          onClick={() => setModal({ type: "account" })}
        >
          <span>
            <UserRound />
          </span>
          {user.username}
          <ChevronDown size={15} />
        </Button>
      </header>
      <main className="mx-auto flex max-w-[1900px] flex-col gap-6 p-4 lg:p-6">
        <Card className="panel catalog-panel" ref={classSection}>
          <CardHeader className="sectionhead">
            <h2>物料分类</h2>
            <p>
              {selected.map((n) => n.name).join(" / ") || "请选择或添加大类"}
            </p>
          </CardHeader>
          <div className="classifier">
            <div className="classgrid">
              {levels.map((level, i) => {
                const parent = i === 0 ? null : selected[i - 1]?.id;
                const options = data.nodes.filter(
                  (n) => n.depth === i && n.parentId === parent,
                );
                return (
                  <div key={level} className="lane">
                    <div className={`lanehead tint${i}`}>
                      <img src={`/categories/${i}.png`} alt="" />
                      <h3>{level}</h3>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="addcat"
                        title={`新增${level}`}
                        aria-label={`新增${level}`}
                        disabled={
                          // 禁用后浏览器不会触发 onClick。新增下级分类还需要先选中父级。
                          (!user.isAdmin && !user.canCreate) ||
                          (i > 0 && !parent)
                        }
                        onClick={() => {
                          setName("");
                          setModal({ type: "add", depth: i });
                        }}
                      >
                        <Plus size={15} />
                      </Button>
                    </div>
                    <div className="choices" key={parent ?? "root"}>
                      {options.map((n) => (
                        <div
                          key={n.id}
                          className={`choice-row ${selected[i]?.id === n.id ? "chosen" : ""}`}
                        >
                          <Button
                            variant="ghost"
                            className="choice-select justify-start"
                            aria-pressed={selected[i]?.id === n.id}
                            title={n.name}
                            onClick={() => pick(n)}
                          >
                            {selected[i]?.id === n.id && <Check size={17} />}
                            <span>{n.name}</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="choice-manage"
                            aria-label={`管理${level}：${n.name}`}
                            title={`管理${level}`}
                            disabled={
                              busy ||
                              (!user.isAdmin &&
                                !user.canEdit &&
                                !user.canDelete)
                            }
                            onClick={() => openCategory(n)}
                          >
                            <MoreHorizontal size={16} />
                          </Button>
                        </div>
                      ))}
                      {!options.length && (
                        <small>
                          {parent !== undefined ? "暂无选项" : "请选择上一级"}
                        </small>
                      )}
                    </div>
                    <div className="segment">
                      代码：<code>{selected[i]?.code ?? "—"}</code>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="attributes">
              <Label>
                品牌（选填）
                <span className="attr">
                  <Input
                    value={brand}
                    maxLength={80}
                    list="brands"
                    placeholder="输入品牌"
                    onChange={(e) => setBrand(e.target.value)}
                  />
                  <small>{bcode || "—"}</small>
                </span>
              </Label>
              <datalist id="brands">
                {data.brands.map((b) => (
                  <option key={b.name}>{b.name}</option>
                ))}
              </datalist>
              <div>
                <Label htmlFor="material-unit">单位</Label>
                <div className="unit-field">
                  <NativeSelect
                    id="material-unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                  >
                    {Object.keys(units).map((u) => (
                      <NativeSelectOption key={u}>{u}</NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <small aria-hidden="true">{units[unit]}</small>
                </div>
              </div>
            </div>
          </div>
          <div className="preview flex flex-wrap items-center gap-3">
            <span className="previewlabel">
              <Code2 />
              编码预览
            </span>
            <code>{preview || "请完善分类及品牌信息"}</code>
            <Button
              variant="ghost"
              size="icon-sm"
              className="icon"
              disabled={!preview}
              aria-label="复制预览编码"
              onClick={() => copy(preview)}
            >
              <Copy />
            </Button>
            <Button
              className="primary ml-auto"
              disabled={busy || !preview || (!user.isAdmin && !user.canCreate)}
              onClick={() =>
                act(async () => {
                  const r = await post(
                    "/api/materials",
                    JSON.stringify({
                      specId: selected[5].id,
                      brand,
                      unit,
                      code: preview,
                    }),
                  );
                  await refresh();
                  setSearch("");
                  setNotice(r.created ? "编码已生成" : "该编码已存在");
                })
              }
            >
              生成编码
            </Button>
          </div>
        </Card>
        <Card className="panel records">
          <div className="tools flex flex-wrap items-center gap-4">
            <h2>编码记录</h2>
            <Tabs
              value={all ? "all" : "current"}
              onValueChange={(value) => {
                setAll(value === "all");
                setChecked([]);
              }}
            >
              <TabsList aria-label="编码记录范围" className="tabs">
                {["当前分类", "全部编码"].map((t, i) => (
                  <TabsTrigger
                    value={i ? "all" : "current"}
                    key={t}
                    title={i ? "所有物料编码" : "当前型号下的规格编码"}
                  >
                    {t}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <Label className="searchfield recordsearch ml-auto">
              <Search />
              <Input
                aria-label="搜索编码记录"
                placeholder="搜索编码、分类、规格、型号"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setChecked([]);
                }}
              />
            </Label>
            <Button
              variant="outline"
              className="secondary-button"
              onClick={exporting}
            >
              <Download />
              批量导出
            </Button>
          </div>
          <div
            className="tablewrap overflow-x-auto"
            role="region"
            aria-label="编码记录表格"
            tabIndex={0}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <Checkbox
                      aria-label="选择本页全部记录"
                      checked={
                        !!pageRows.length &&
                        pageRows.every((r) => checked.includes(r.code))
                      }
                      onCheckedChange={(checkedValue) => {
                        const codes = pageRows.map((r) => r.code);
                        const select = checkedValue === true;
                        setChecked((previous) =>
                          select
                            ? Array.from(new Set([...previous, ...codes]))
                            : previous.filter((code) => !codes.includes(code)),
                        );
                      }}
                    />
                  </TableHead>
                  {["物料编码", ...levels, "品牌", "单位", "操作"].map((h) => (
                    <TableHead key={h}>{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((r) => (
                  <TableRow key={r.code}>
                    <TableCell>
                      <Checkbox
                        aria-label={`选择 ${r.code}`}

                        checked={checked.includes(r.code)}
                        onCheckedChange={(checkedValue) =>
                          setChecked(
                            checkedValue === true
                              ? [...checked, r.code]
                              : checked.filter((c) => c !== r.code),
                          )
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <code>{r.code}</code>
                    </TableCell>
                    {levels.map((_, i) => (
                      <TableCell key={i} className="record-category">
                        {r.path[i]?.name ?? "—"}
                      </TableCell>
                    ))}
                    <TableCell>{r.brandName || "—"}</TableCell>
                    <TableCell>{r.unit}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="icon"
                          aria-label="复制物料编码"
                          onClick={() => copy(r.code)}
                        >
                          <Copy />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="icon"
                          aria-label="查看编码详情"
                          onClick={() => setModal({ type: "detail", entry: r })}
                        >
                          <MoreHorizontal />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {!visible.length && (
                  <TableRow>
                    <TableCell colSpan={levels.length + 5} className="empty">
                      暂无匹配的编码记录
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          <nav aria-label="编码记录分页" className="pagination">
            <span>
              共 {visible.length} 条 · 每页 {pageSize} 条
            </span>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                className="secondary-button"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
              >
                上一页
              </Button>
              <span aria-live="polite">
                {currentPage} / {pages}
              </span>
              <Button
                variant="outline"
                className="secondary-button"
                disabled={currentPage >= pages}
                onClick={() => setPage(currentPage + 1)}
              >
                下一页
              </Button>
            </div>
          </nav>
        </Card>
      </main>
      <Dialog
        open={!!modal}
        onOpenChange={(open) => {
          if (!open && !busy) setModal(null);
        }}
      >
        <DialogContent
          className="catalog-dialog"
          showCloseButton={false}
          aria-describedby={undefined}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
          onPointerDownOutside={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => {
            if (modal?.type === "delete") {
              event.preventDefault();
              cancelDeletion.current?.focus();
            }
          }}
        >
          {modal && error && (
            <Alert className="toast" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button
            variant="ghost"
            aria-label="关闭"
            className="icon close"
            disabled={busy}
            onClick={() => setModal(null)}
          >
            <X />
          </Button>
          {modal?.type === "add" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  // 点击表头的加号只会打开弹窗，提交表单时才向分类接口发送新增请求。
                  const n = await post(
                    "/api/categories",
                    JSON.stringify({
                      name,
                      parentId: selected[modal.depth - 1]?.id ?? null,
                    }),
                  );
                  const fresh = await refresh();
                  pick(n, fresh.nodes);
                  setModal(null);
                  setNotice("分类已添加");
                });
              }}
            >
              <DialogTitle>新增{levels[modal.depth]}</DialogTitle>
              <p>
                {selected
                  .slice(0, modal.depth)
                  .map((n) => n.name)
                  .join(" / ") || "顶级分类"}
              </p>
              <Label>
                名称
                <Input
                  autoFocus
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Label>
              <Button className="primary" disabled={busy}>
                保存
              </Button>
            </form>
          )}
          {modal?.type === "manage" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  const updated = await post(
                    "/api/categories",
                    JSON.stringify({ id: modal.node.id, name }),
                    "application/json",
                    "PATCH",
                  );
                  const fresh = await refresh();
                  const leafId = selected.at(-1)?.id;
                  if (
                    leafId === modal.node.id ||
                    leafId?.startsWith(modal.node.id + "/")
                  ) {
                    const nextId =
                      updated.id + leafId.slice(modal.node.id.length);
                    setSelected(
                      descend(fresh.nodes, pathOf(fresh.nodes, nextId)),
                    );
                  }
                  setChecked([]);
                  setPage(1);
                  setModal(null);
                  setNotice("名称、类别代码及关联物料编码已同步更新");
                });
              }}
            >
              <DialogTitle>管理{levels[modal.node.depth]}</DialogTitle>
              <p>
                {paths
                  .get(modal.node.id)
                  ?.map((node) => node.name)
                  .join(" / ")}
              </p>
              <Label>
                名称
                <Input
                  autoFocus
                  required
                  maxLength={80}
                  value={name}
                  disabled={busy || (!user.canEdit && !user.isAdmin)}
                  onChange={(event) => setName(event.target.value)}
                />
              </Label>
              <p className="rename-note">
                保存后将重新分配类别代码，并更新所有关联物料编码。
              </p>
              <div className="flex items-center justify-between gap-3">
                <Button
                  variant="ghost"
                  type="button"
                  className="danger-link"
                  disabled={busy || (!user.isAdmin && !user.canDelete)}
                  onClick={() => requestDeletion(modal.node)}
                >
                  <Trash2 size={16} /> 删除{levels[modal.node.depth]}
                </Button>
                <Button
                  className="primary"
                  disabled={
                    busy ||
                    (!user.canEdit && !user.isAdmin) ||
                    !name.trim() ||
                    name.trim() === modal.node.name
                  }
                >
                  保存名称
                </Button>
              </div>
            </form>
          )}
          {modal?.type === "delete" && (
            <>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="danger-text" size={22} />
                删除{levels[modal.node.depth]}？
              </DialogTitle>
              <p>
                删除「{modal.node.name}
                」会同时永久删除它的所有下级分类和关联物料编码。
              </p>
              <dl className="delete-impact">
                {levels.slice(modal.node.depth + 1).map((level, i) => (
                  <div key={level}>
                    <dt>{level}</dt>
                    <dd>{modal.counts[modal.node.depth + 1 + i]} 项</dd>
                  </div>
                ))}
                <div>
                  <dt>关联物料编码</dt>
                  <dd>{modal.materialCount} 条</dd>
                </div>
              </dl>
              <p className="danger-text">此操作无法撤销。</p>
              <div className="flex justify-end gap-3">
                <Button
                  variant="ghost"
                  ref={cancelDeletion}
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => openCategory(modal.node)}
                >
                  返回
                </Button>
                <Button
                  className="primary danger-button"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      const result = await post(
                        "/api/categories",
                        JSON.stringify({
                          id: modal.node.id,
                          revision: modal.revision,
                        }),
                        "application/json",
                        "DELETE",
                      );
                      await refresh();
                      setChecked([]);
                      setModal(null);
                      setNotice(
                        `分类已删除，同时删除 ${result.deletedMaterials} 条编码`,
                      );
                    })
                  }
                >
                  {busy ? "正在删除…" : "确认删除"}
                </Button>
              </div>
            </>
          )}
          {modal?.type === "import" && (
            <>
              <DialogTitle>批量导入</DialogTitle>
              <p>
                按模板填写六级分类、品牌和单位。系统自动分配编码，跳过重复记录。每批最多
                500 行。
              </p>
              <Button
                variant="outline"
                className="secondary-button"
                onClick={importTemplate}
              >
                <Download />
                下载 CSV 模板
              </Button>
              <Label className="file">
                选择 UTF-8 CSV 文件
                <Input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </Label>
              <Button
                className="primary"
                disabled={!file || busy}
                onClick={() =>
                  act(async () => {
                    const result = await post(
                      "/api/import",
                      await file!.text(),
                      "text/csv",
                    );
                    await refresh();
                    setModal(null);
                    setAll(true);
                    setSearch("");
                    setChecked([]);
                    setNotice(
                      `新增 ${result.created} 条，跳过 ${result.skipped} 条`,
                    );
                  })
                }
              >
                {busy ? "导入中…" : "确认导入"}
              </Button>
            </>
          )}
          {modal?.type === "detail" && (
            <>
              <DialogTitle>编码详情</DialogTitle>
              <p className="break-all">
                <code>{modal.entry.code}</code>
              </p>
              <dl>
                {[
                  ...(paths.get(modal.entry.specId) ?? []).map((n, i) => [
                    levels[i],
                    n.name,
                  ]),
                  ["品牌", modal.entry.brandName || "—"],
                  ["单位", modal.entry.unit],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {modal?.type === "account" && (
            <>
              <DialogTitle>{user.username}</DialogTitle>
              <p>
                {user.isAdmin
                  ? "系统管理员"
                  : (Object.keys(permissions) as Permission[])
                      .filter((key) => user[key])
                      .map((key) => permissions[key])
                      .join(" · ")}
              </p>
              <div className="flex flex-wrap gap-3">
                {user.isAdmin && (
                  <Button
                    asChild
                    variant="outline"
                    className="secondary-button"
                  >
                    <a href="/permissions">权限管理</a>
                  </Button>
                )}
                <Button asChild variant="outline" className="secondary-button">
                  <a href="/account/password">修改密码</a>
                </Button>
                <LogoutButton />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      {notice && !modal && (
        <Alert
          className="toast"
          role={notice === error ? "alert" : "status"}
          key={notice}
        >
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
