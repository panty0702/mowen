import { createRequire } from "node:module";
import { mkdir, readFile, writeFile, open } from "node:fs/promises";
import { createWriteStream, createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { createHash } from "node:crypto";
import path from "node:path";
const require = createRequire(import.meta.url);
const pkg = require.resolve("electron/package.json");
const dir = path.dirname(pkg);
const { version } = JSON.parse(await readFile(pkg, "utf8"));
const name = `electron-v${version}-win32-x64.zip`;
const checksums = JSON.parse(await readFile(path.join(dir, "checksums.json"), "utf8"));
const expected = checksums[name];
if (!expected) throw Error("No pinned checksum for this artifact");
const cache = path.resolve(process.env.electron_config_cache || "work/electron-cache");
await mkdir(cache, { recursive: true });
const zip = path.join(cache, name);
const url = process.env.ELECTRON_MIRROR
  ? `${process.env.ELECTRON_MIRROR.replace(/\/$/, "")}/${version}/${name}`
  : `https://github.com/electron/electron/releases/download/v${version}/${name}`;
if (process.env.ELECTRON_RANGE_DOWNLOAD === "1") {
  const first = await fetch(url, { headers: { Range: 'bytes=0-1048575' }, signal: AbortSignal.timeout(30000) });
  const range = first.headers.get('content-range')?.match(/^bytes 0-1048575\/(\d+)$/);
  if (first.status !== 206 || !range) throw Error('Range download unavailable');
  const size = Number(range[1]), chunk = 1048576;
  const handle = await open(zip, 'w');
  try {
    await handle.writeFile(Buffer.from(await first.arrayBuffer()));
    for (let start = chunk; start < size; start += chunk * 4) {
      const buffers = await Promise.all(Array.from({ length: Math.min(4, Math.ceil((size-start)/chunk)) }, async (_,i) => {
        const from = start+i*chunk, end = Math.min(from+chunk-1,size-1);
        const r = await fetch(url, {headers:{Range:`bytes=${from}-${end}`}, signal:AbortSignal.timeout(45000)});
        if (r.status !== 206 || r.headers.get('content-range') !== `bytes ${from}-${end}/${size}`) throw Error('Unexpected range response');
        const buffer = Buffer.from(await r.arrayBuffer());
        if (buffer.length !== end-from+1) throw Error('Truncated range');
        return buffer;
      }));
      for (const buffer of buffers) await handle.writeFile(buffer);
      console.log(`Downloaded ${Math.min(start+chunk*4,size)} / ${size}`);
    }
  } finally { await handle.close(); }
} else {
  const response = await fetch(url, { signal: AbortSignal.timeout(300000) });
  if (!response.ok) throw Error(`Download returned ${response.status}`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(zip));
}
const hash = createHash("sha256");
for await (const chunk of createReadStream(zip)) hash.update(chunk);
if (hash.digest("hex") !== expected) throw Error("Electron checksum mismatch; extraction refused");
console.log("Electron SHA-256 verified");
const electronRequire = createRequire(pkg);
const { extract } = electronRequire("@electron-internal/extract-zip");
await mkdir(path.join(dir, "dist"), { recursive: true });
await extract(zip, { dir: path.join(dir, "dist") });
await writeFile(path.join(dir, "path.txt"), "electron.exe");
console.log(`Electron ${version} ready`);
