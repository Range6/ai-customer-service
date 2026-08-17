import { authStorage } from "./client";

export interface SseEvent {
  event: string;
  data: any;
}

/**
 * 通过 fetch + ReadableStream 解析 SSE 流。
 * 后端返回格式：event: xxx\ndata: {json}\n\n
 */
export async function streamChat(
  body: { session_id: number | null; question: string; kb_ids?: number[] },
  onEvent: (ev: SseEvent) => void
): Promise<void> {
  const resp = await fetch("/api/chat/stream", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authStorage.getToken() || ""}`,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    let detail = `请求失败（${resp.status}）`;
    try {
      const data = await resp.json();
      detail = data.detail || detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }

  const reader = resp.body!.getReader();
  const decoder = new TextDecoder("utf-8");
  // buffer 缓存未读满的字节：网络分包可能把一个 SSE 块拆成多次到达，需要攒齐再解析
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // 按空行切分 SSE 块（后端每个事件以 \n\n 结尾）
    const blocks = buffer.split("\n\n");
    // 最后一段可能是不完整的半个事件，留在 buffer 里等下次数据到来
    buffer = blocks.pop() || "";

    for (const block of blocks) {
      parseBlock(block, onEvent);
    }
  }

  // 流结束时 buffer 里的残留块（若后端结尾没有 \n\n）
  if (buffer.trim()) {
    parseBlock(buffer, onEvent);
  }
}

/** 解析单个 SSE 块（形如 event: xxx\ndata: {...}\n），回调给上层处理 */
function parseBlock(block: string, onEvent: (ev: SseEvent) => void) {
  let event = "message";
  const dataLines: string[] = [];
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) {
      // "event:" 后去掉前缀和空白，得到事件名（intent/sources/delta/done/suggestions/error）
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }
  if (dataLines.length === 0) return;
  const raw = dataLines.join("\n");
  let data: any = raw;
  try {
    data = JSON.parse(raw);
  } catch {
    /* 非 JSON 数据按字符串处理 */
  }
  onEvent({ event, data });
}
