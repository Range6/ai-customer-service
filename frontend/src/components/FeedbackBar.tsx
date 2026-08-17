import { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { api } from "../api/client";
import { Modal } from "./ui/Modal";
import { useToast } from "./ui/toast";

/**
 * 消息反馈栏：👍/👎 点赞或点踩，点踩会弹出原因填写弹窗
 * feedback 三态："none"（未反馈）/ "like" / "dislike"
 */
export default function FeedbackBar({
  messageId,
  initial,
  onDone,
}: {
  messageId: number;
  initial: string;
  onDone: (feedback: string, text: string) => void;
}) {
  const [feedback, setFeedback] = useState(initial);
  const [modalOpen, setModalOpen] = useState(false); // 点踩原因弹窗
  const [text, setText] = useState(""); // 点踩原因文本
  const [submitting, setSubmitting] = useState(false);
  const { showToast } = useToast();

  // 点赞/点踩入口：再点一次当前值 = 取消反馈
  const submit = async (value: "like" | "dislike") => {
    if (submitting) return;
    if (feedback === value) {
      // 再次点击取消
      try {
        await api.post(`/sessions/messages/${messageId}/feedback`, { feedback: "none" });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } catch (e: any) {
        showToast(e.message, "error");
      }
      return;
    }
    if (value === "dislike") {
      setFeedback("dislike");
      setModalOpen(true);
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/sessions/messages/${messageId}/feedback`, { feedback: "like" });
      setFeedback("like");
      onDone("like", "");
      showToast("感谢反馈！", "success");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      showToast(e.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  // 提交点踩：带原因文本发给后端，关闭弹窗并通知父组件更新状态
  const submitDislike = async () => {
    setSubmitting(true);
    try {
      await api.post(`/sessions/messages/${messageId}/feedback`, {
        feedback: "dislike",
        feedback_text: text,
      });
      setFeedback("dislike");
      onDone("dislike", text);
      setModalOpen(false);
      showToast("已记录您的反馈，我们会持续改进", "success");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      showToast(e.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="mt-2 flex items-center gap-1">
        <button
          onClick={() => submit("like")}
          className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
            feedback === "like" ? "bg-emerald-50 text-emerald-500" : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          }`}
          title="有帮助"
        >
          <ThumbsUp className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => submit("dislike")}
          className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
            feedback === "dislike" ? "bg-red-50 text-red-500" : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          }`}
          title="没帮助"
        >
          <ThumbsDown className="h-3.5 w-3.5" />
        </button>
      </div>

      <Modal open={modalOpen} title="反馈一下，帮我们做得更好" onClose={() => setModalOpen(false)}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          rows={3}
          placeholder="这个回答哪里不满意？例如：答非所问 / 信息过时 / 缺少细节…"
          className="input-base resize-none"
        />
        <div className="mt-3 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setModalOpen(false)}>
            取消
          </button>
          <button className="btn-primary" onClick={submitDislike} disabled={submitting}>
            提交反馈
          </button>
        </div>
      </Modal>
    </>
  );
}
