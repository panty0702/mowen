import { z } from "zod";
import { ImageConnectionSchema } from "@/lib/book-cover";

const Input = z.object({
  connection: ImageConnectionSchema,
  prompt: z.string().trim().min(1).max(12000),
});
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
async function limitedJson(response: Response) {
  if (!response.body) throw new Error("empty");
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let text = "",
    bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 24000000) throw new Error("large");
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
  }
}
export async function POST(request: Request) {
  const local = new URL(request.url);
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(local.hostname) ||
    request.headers.get("origin") !== local.origin
  )
    return json({ error: "封面接口仅允许本机工作台调用" }, 403);
  if (!request.headers.get("content-type")?.includes("application/json"))
    return json({ error: "请求格式错误" }, 415);
  let input;
  try {
    const raw = await request.text();
    if (raw.length > 20000) return json({ error: "封面请求过长" }, 413);
    input = Input.parse(JSON.parse(raw));
  } catch {
    return json({ error: "请检查图像模型配置与封面提示词" }, 400);
  }
  const { connection, prompt } = input;
  const url = new URL(connection.baseUrl);
  if (
    url.username ||
    url.password ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ))
  )
    return json({ error: "图像服务须使用 HTTPS，本机接口可使用 HTTP" }, 400);
  url.pathname = url.pathname.replace(/\/+$/, "") + "/images/generations";
  url.search = "";
  url.hash = "";
  try {
    const response = await fetch(url, {
      method: "POST",
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        ...(connection.apiKey
          ? { Authorization: `Bearer ${connection.apiKey}` }
          : {}),
      },
      body: JSON.stringify({
        model: connection.model,
        prompt,
        n: 1,
        size: connection.size,
        ...(connection.responseFormat === "b64_json"
          ? { response_format: "b64_json" }
          : {}),
      }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(180000)]),
    });
    if (!response.ok) {
      const errors: Record<number, string> = {
        400: "图像服务不接受当前参数，请检查模型、尺寸和返回格式",
        401: "图像服务 API Key 无效",
        403: "图像模型无访问权限",
        404: "未找到图像生成接口或模型",
        429: "图像额度不足或请求过于频繁",
      };
      return json(
        {
          error:
            errors[response.status] || `图像服务返回错误（${response.status}）`,
        },
        502,
      );
    }
    const body = await limitedJson(response);
    const encoded = body?.data?.[0]?.b64_json;
    if (typeof encoded !== "string" || !encoded.length)
      return json(
        {
          error:
            "接口未返回 Base64 图片，请选择 Base64 返回格式；当前不接收临时图片链接",
        },
        502,
      );
    if (encoded.length > 22000000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))
      return json({ error: "图像数据无效或过大" }, 502);
    const header = atob(encoded.slice(0, 32));
    const mime = header.startsWith("\x89PNG\r\n\x1a\n")
      ? "png"
      : header.startsWith("\xff\xd8\xff")
        ? "jpeg"
        : header.startsWith("RIFF") && header.slice(8, 12) === "WEBP"
          ? "webp"
          : "";
    if (!mime) return json({ error: "图像服务返回了不支持的图片格式" }, 502);
    return json({ image: `data:image/${mime};base64,${encoded}` });
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error &&
          ["TimeoutError", "AbortError"].includes(error.name)
            ? "封面生成已取消或超时"
            : "无法获取封面图片，请检查图像接口与网络",
      },
      502,
    );
  }
}
