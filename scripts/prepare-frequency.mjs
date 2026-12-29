/** Reproduce the optional vocabulary comparison table from the exact MIT source. */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync, gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const release = "67fa2e36e72f69d9134b8a1037b83fbb070b9775";
const location =
  "https://raw.githubusercontent.com/fxsjy/jieba/" +
  release +
  "/jieba/dict.txt";
const original =
  "7197c3211ddd98962b036cdf40324d1ea2bfaa12bd028e68faa70111a88e12a8";
const digest =
  "9ba4dd7f31edc3cf8232a7de4e4617f1e0d152a6b64304a7814a7b4ae86c356a";
const out = fileURLToPath(
  new URL("../vendor/jieba-frequency.bin", import.meta.url),
);
const hash = (b) => createHash("sha256").update(b).digest("hex");
const source = process.argv[2];
if (!source) {
  const compressed = await readFile(out);
  assert.equal(hash(compressed), digest);
  assert.equal(hash(gunzipSync(compressed)), original);
  console.log("结巴原词表与发布文件校验通过");
} else {
  const input =
    source === "--download"
      ? Buffer.from(
          await (
            await fetch(location, { signal: AbortSignal.timeout(60000) })
          ).arrayBuffer(),
        )
      : await readFile(source);
  assert.equal(hash(input), original, "词表版本或换行不匹配，原文件未修改");
  const gz = gzipSync(input, { level: 9 });
  assert.equal(
    hash(gz),
    digest,
    "压缩结果与发布版本不同，请检查 Node/zlib 版本",
  );
  await writeFile(out, gz);
  console.log("已生成", out);
}
