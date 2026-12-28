import { Wllama } from "@wllama/wllama";
import { parseInterpretation, readingPrompt } from "./reading-prompt";
import type { ReadingInterpretation } from "./creative-library";

const wasm = new URL(
  "../node_modules/@wllama/wllama/esm/wasm/wllama.wasm",
  import.meta.url,
).href;
const silent = () => {};
const format = {
  type: "json_schema" as const,
  json_schema: {
    name: "close_reading",
    strict: true,
    schema: {
      type: "object",
      properties: { analysis: { type: "string" }, writing: { type: "string" } },
      required: ["analysis", "writing"],
      additionalProperties: false,
    },
  },
};

export async function loadReadingModel(file: File, signal: AbortSignal) {
  // Accept a local file, never a URL or a credential from the workspace.
  if (
    file.size < 1024 ||
    file.size > 2 * 1024 * 1024 * 1024 ||
    (await file.slice(0, 4).text()) !== "GGUF"
  ) {
    throw Error("请选择完整的 GGUF 模型文件，大小不超过 2 GiB。");
  }
  signal.throwIfAborted();
  const runner = new Wllama(
    { default: wasm },
    {
      suppressNativeLog: true,
      logger: { log: silent, debug: silent, warn: silent, error: silent },
    },
  );
  const close = () => {
    void runner.exit().catch(silent);
  };
  signal.addEventListener("abort", close, { once: true });
  try {
    await runner.loadModel([file], {
      n_threads: 1,
      n_gpu_layers: 0,
      n_ctx: 2048,
      n_batch: 128,
      n_ubatch: 128,
      warmup: false,
      reasoning: false,
    });
    signal.throwIfAborted();
  } catch (e) {
    close();
    throw e;
  }
  const meta = runner.getModelMetadata().meta;
  const name = String(
    meta["general.name"] || meta["general.architecture"] || "GGUF",
  )
    .replace(/[\r\n\t]/g, " ")
    .slice(0, 100);
  return {
    name,
    close,
    async run(
      text: string,
      context: string,
      abortSignal: AbortSignal,
    ): Promise<ReadingInterpretation> {
      if (context.length > 600 || text.length > 300)
        throw Error("请选择更短的一段原文。");
      abortSignal.throwIfAborted();
      const response = await runner.createChatCompletion({
        messages: readingPrompt(text, context),
        max_tokens: 280,
        temperature: 0.35,
        top_p: 0.9,
        seed: 42,
        response_format: format,
        abortSignal,
        stream: false,
        chat_template_kwargs: { enable_thinking: false },
      });
      abortSignal.throwIfAborted();
      const answer = parseInterpretation(
        response.choices[0].message.content || "",
        context,
      );
      return {
        ...answer,
        model: name,
        bytes: file.size,
        engine: "wllama-4.1.0",
        prompt: "reading-1",
        createdAt: new Date().toISOString(),
      };
    },
  };
}
export type LocalReader = Awaited<ReturnType<typeof loadReadingModel>>;
