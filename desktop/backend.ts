import { z } from "zod";
export { POST as ai } from "../app/api/ai/route";
export { POST as cover } from "../app/api/cover/route";
export { WorkspaceSchema } from "../lib/workspace";
const textConnection = z.object({
  baseUrl: z.string().url().max(500),
  model: z.string().max(200),
  apiKey: z.string().max(2000),
  provider: z.enum(["openai", "deepseek", "custom"]).optional(),
  thinking: z.enum(["auto", "enabled", "disabled"]).optional(),
  reasoningEffort: z.enum(["auto", "low", "medium", "high"]),
});
export const ConnectionsSchema = z.object({
  write: textConnection,
  review: textConnection,
  image: z.object({
    baseUrl: z.string().url().max(500),
    model: z.string().max(200),
    apiKey: z.string().max(2000),
    size: z.enum(["1024x1536", "1024x1024", "1024x1792", "auto"]),
    responseFormat: z.enum(["auto", "b64_json"]),
  }),
});
