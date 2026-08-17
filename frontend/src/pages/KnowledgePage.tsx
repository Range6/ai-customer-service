import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CloudUpload,
  Database,
  FileText,
  FolderPlus,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { api, DocumentItem, KnowledgeBaseItem } from "../api/client";
import { useToast } from "../components/ui/toast";
import { Modal } from "../components/ui/Modal";

// 文档处理状态的展示映射：状态 → 标签文字 + Tailwind 颜色类
const STATUS_META: Record<string, { label: string; cls: string }> = {
  processing: { label: "处理中", cls: "bg-amber-50 text-amber-600 border-amber-200" },
  ready: { label: "就绪", cls: "bg-emerald-50 text-emerald-600 border-emerald-200" },
  failed: { label: "失败", cls: "bg-red-50 text-red-600 border-red-200" },
};

/** 把字节数格式化为可读的 B / KB / MB */
function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function KnowledgePage() {
  const { showToast } = useToast();
  const [kbs, setKbs] = useState<KnowledgeBaseItem[]>([]);
  const [selectedKb, setSelectedKb] = useState<number | null>(null);
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [deletingKb, setDeletingKb] = useState<number | null>(null);

  // 拉取全部知识库列表
  const loadKbs = useCallback(async () => {
    const resp = await api.get<KnowledgeBaseItem[]>("/knowledge/kbs");
    setKbs(resp.data);
    return resp.data;
  }, []);

  // 拉取指定知识库下的文档列表
  const loadDocs = useCallback(async (kbId: number) => {
    const resp = await api.get<DocumentItem[]>(`/knowledge/kbs/${kbId}/documents`);
    setDocs(resp.data);
    return resp.data;
  }, []);

  // 首次进入页面加载知识库列表
  useEffect(() => {
    loadKbs();
  }, [loadKbs]);

  // 切换选中知识库时，加载其文档
  useEffect(() => {
    if (selectedKb == null) return;
    loadDocs(selectedKb);
  }, [selectedKb, loadDocs]);

  // 有文档处于"处理中"时每 3 秒轮询一次，直到全部就绪/失败
  useEffect(() => {
    if (selectedKb == null) return;
    const hasProcessing = docs.some((d) => d.status === "processing");
    if (!hasProcessing) return;
    const timer = setInterval(() => loadDocs(selectedKb), 3000);
    return () => clearInterval(timer);
  }, [docs, selectedKb, loadDocs]);

  const createKb = async () => {
    if (!newName.trim()) {
      showToast("请输入知识库名称", "error");
      return;
    }
    try {
      const resp = await api.post("/knowledge/kbs", {
        name: newName.trim(),
        description: newDesc.trim(),
      });
      setKbs((prev) => [...prev, resp.data]);
      setCreateOpen(false);
      setNewName("");
      setNewDesc("");
      showToast("知识库创建成功", "success");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      showToast(e.message, "error");
    }
  };

  // 上传文档（支持多选）：逐个 POST 到当前知识库，后端异步解析+向量化
  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0 || selectedKb == null) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append("file", file);
        await api.post(`/knowledge/kbs/${selectedKb}/documents`, form);
      }
      showToast("上传成功，正在向量化…", "success");
      await loadDocs(selectedKb);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      showToast(e.message, "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  // 删除单个文档：同时清理其向量（后端级联删除 Qdrant 点）
  const deleteDoc = async (doc: DocumentItem) => {
    try {
      await api.delete(`/knowledge/documents/${doc.id}`);
      showToast("文档已删除（向量已同步清除）", "success");
      if (selectedKb != null) await loadDocs(selectedKb);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      showToast(e.message, "error");
    }
  };

  // 删除知识库（级联删除其全部文档与向量）；若删的是当前选中项则清空文档列表
  const deleteKb = async (id: number) => {
    try {
      await api.delete(`/knowledge/kbs/${id}`);
      showToast("知识库已删除", "success");
      if (selectedKb === id) {
        setSelectedKb(null);
        setDocs([]);
      }
      await loadKbs();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      showToast(e.message, "error");
    } finally {
      setDeletingKb(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">知识库管理</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            上传文档自动解析、分块、向量化，支撑 RAG 智能问答
          </p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="btn-primary">
          <FolderPlus className="h-4 w-4" />
          新建知识库
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {kbs.map((kb) => (
          <div
            key={kb.id}
            onClick={() => setSelectedKb(kb.id)}
            className={`group cursor-pointer rounded-2xl border p-5 transition-all hover:-translate-y-0.5 hover:shadow-card-hover ${
              selectedKb === kb.id
                ? "border-primary-300 bg-gradient-to-br from-primary-50 to-accent-50 shadow-card ring-1 ring-primary-200"
                : "border-slate-100 bg-white shadow-card"
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-accent-500 text-white shadow-card">
                <Database className="h-5 w-5" />
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setDeletingKb(kb.id);
                }}
                className="rounded-lg p-1.5 text-slate-300 opacity-0 transition-all hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 cursor-pointer"
                title="删除知识库"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <h3 className="mt-3 font-semibold text-slate-900">{kb.name}</h3>
            <p className="mt-1 line-clamp-2 text-xs text-slate-400">{kb.description || "暂无描述"}</p>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1">
                <FileText className="h-3.5 w-3.5" />
                {kb.doc_count} 个文档
              </span>
              <span>{new Date(kb.created_at).toLocaleDateString("zh-CN")}</span>
            </div>
          </div>
        ))}
      </div>

      {/* 文档管理 */}
      <div className="rounded-2xl border border-slate-100 bg-white shadow-card">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary-500" />
            <h2 className="text-sm font-semibold text-slate-900">
              {selectedKb != null ? "文档列表" : "请选择左侧知识库查看文档"}
            </h2>
          </div>
          {selectedKb != null && (
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="btn-ghost !py-2"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}
              {uploading ? "上传中…" : "上传文档"}
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            hidden
            multiple
            accept=".txt,.md,.markdown,.pdf"
            onChange={(e) => upload(e.target.files)}
          />
        </div>

        {/* 拖拽上传区 */}
        {selectedKb != null && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              upload(e.dataTransfer.files);
            }}
            className={`mx-5 mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed py-6 transition-all ${
              dragging ? "border-primary-400 bg-primary-50" : "border-slate-200 hover:border-primary-300 hover:bg-primary-50/50"
            }`}
            onClick={() => fileRef.current?.click()}
          >
            <CloudUpload className={`h-6 w-6 ${dragging ? "text-primary-500" : "text-slate-300"}`} />
            <p className="mt-2 text-sm text-slate-500">拖拽文件到此处，或点击上传</p>
            <p className="mt-0.5 text-xs text-slate-400">支持 txt / md / pdf，单文件 ≤ 20MB</p>
          </div>
        )}

        <div className="px-5 py-4">
          {selectedKb == null ? (
            <p className="py-8 text-center text-sm text-slate-400">选择一个知识库以管理其文档</p>
          ) : docs.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">该知识库暂无文档，请上传</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-400">
                    <th className="pb-2 pr-4 font-medium">文档名称</th>
                    <th className="pb-2 pr-4 font-medium">类型</th>
                    <th className="pb-2 pr-4 font-medium">大小</th>
                    <th className="pb-2 pr-4 font-medium">状态</th>
                    <th className="pb-2 pr-4 font-medium">分块数</th>
                    <th className="pb-2 pr-4 font-medium">上传时间</th>
                    <th className="pb-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id} className="group border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                      <td className="py-3 pr-4 font-medium text-slate-700">{d.filename}</td>
                      <td className="py-3 pr-4">
                        <span className="badge border border-slate-200 bg-slate-50 text-slate-500 uppercase">
                          {d.file_type}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-slate-500">{formatSize(d.file_size)}</td>
                      <td className="py-3 pr-4">
                        {d.status === "processing" ? (
                          <span className="badge border border-amber-200 bg-amber-50 text-amber-600">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            处理中
                          </span>
                        ) : (
                          <span className={`badge border ${STATUS_META[d.status]?.cls}`}>
                            {STATUS_META[d.status]?.label}
                          </span>
                        )}
                        {d.status === "failed" && d.error_msg && (
                          <span className="ml-1.5 text-xs text-red-400" title={d.error_msg}>
                            原因：{d.error_msg.slice(0, 40)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-slate-500">{d.chunk_count || "-"}</td>
                      <td className="py-3 pr-4 text-slate-500">
                        {new Date(d.created_at).toLocaleString("zh-CN")}
                      </td>
                      <td className="py-3">
                        <button
                          onClick={() => deleteDoc(d)}
                          className="rounded-lg p-1.5 text-slate-300 opacity-0 transition-all hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 cursor-pointer"
                          title="删除文档"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 创建知识库 */}
      <Modal open={createOpen} title="新建知识库" onClose={() => setCreateOpen(false)}>
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-500">名称</label>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="例如：产品FAQ库"
              className="input-base"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">描述（选填）</label>
            <textarea
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              rows={2}
              placeholder="该知识库的用途说明"
              className="input-base resize-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-ghost" onClick={() => setCreateOpen(false)}>
              取消
            </button>
            <button className="btn-primary" onClick={createKb}>
              <Plus className="h-4 w-4" />
              创建
            </button>
          </div>
        </div>
      </Modal>

      {/* 删除知识库确认 */}
      <Modal
        open={deletingKb != null}
        title="删除知识库"
        onClose={() => setDeletingKb(null)}
        width="max-w-sm"
      >
        <p className="text-sm text-slate-600">
          确认删除该知识库？其下所有文档与向量数据将一并清除，且不可恢复。
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setDeletingKb(null)}>
            取消
          </button>
          <button
            className="btn-primary !from-red-500 !to-red-400"
            onClick={() => deletingKb != null && deleteKb(deletingKb)}
          >
            确认删除
          </button>
        </div>
      </Modal>
    </div>
  );
}
