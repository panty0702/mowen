import { unzipSync } from "fflate";
import { type Handler, Parser } from "htmlparser2";

export const ACCEPT_CORPUS = ".txt,.md,.markdown,.docx,.epub";
const MAX_CHARS = 3_000_000;
const TOO_LONG = "单本书最多支持 300 万字符，请按卷拆分上传";
const TOO_LARGE = "文档解压后过大或结构过于复杂，请按卷拆分或另存为 TXT";
class CorpusError extends Error {}

function decode(bytes: Uint8Array) {
  const [a, b] = bytes;
  const utf16 =
    (a === 0xff && b === 0xfe) || (a === 60 && b === 0)
      ? "utf-16le"
      : (a === 0xfe && b === 0xff) || (a === 0 && b === 60)
        ? "utf-16be"
        : undefined;
  try {
    return new TextDecoder(utf16 ?? "utf-8", { fatal: true }).decode(bytes);
  } catch {
    if (!utf16) {
      try {
        return new TextDecoder("gb18030", { fatal: true }).decode(bytes);
      } catch {
        /* report an actionable encoding error below */
      }
    }
    throw new CorpusError("无法识别文字编码，请另存为 UTF-8 TXT");
  }
}

// Read only requested book parts. Cap allocations in the ZIP filter *before*
// inflation, including the stored size of uncompressed entries.
function readParts(bytes: Uint8Array, paths: Set<string>, limit: number) {
  let entries = 0;
  let compressed = 0;
  const parts = unzipSync(bytes, {
    filter({ name, originalSize, size }) {
      if (++entries > 20_000) throw new CorpusError(TOO_LARGE);
      if (!paths.has(name)) return false;
      limit -= Math.max(originalSize, size);
      compressed += size;
      if (limit < 0 || compressed > bytes.length)
        throw new CorpusError(TOO_LARGE);
      return true;
    },
  });
  return (path: string) => {
    if (!parts[path])
      throw new CorpusError("文档缺少正文或目录文件，请重新导出");
    return decode(parts[path]);
  };
}

function readPart(bytes: Uint8Array, path: string, limit: number) {
  return readParts(bytes, new Set([path]), limit)(path);
}

const localName = (name: string) => name.slice(name.lastIndexOf(":") + 1);
const skipTags = new Set([
  "head",
  "title",
  "script",
  "style",
  "template",
  "noscript",
  "iframe",
  "svg",
  "nav",
  "rt",
  "rp",
  "del",
  "moveFrom",
  "Fallback",
]);
const blocks = new Set([
  "p",
  "br",
  "cr",
  "hr",
  "li",
  "div",
  "section",
  "article",
  "tr",
  "td",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);

// Parse events only. No browser document, external resources or scripts.
function parseMarkup(
  markup: string,
  xmlMode: boolean,
  handler: Partial<Handler>,
) {
  let depth = 0;
  new Parser(
    {
      onopentag(raw, attrs, implied) {
        if (++depth > 256) throw new CorpusError(TOO_LARGE);
        handler.onopentag?.(localName(raw), attrs, implied);
      },
      onclosetag(raw, implied) {
        depth--;
        handler.onclosetag?.(localName(raw), implied);
      },
      ontext: handler.ontext,
    },
    { xmlMode, recognizeSelfClosing: true, recognizeCDATA: true },
  ).end(markup);
}

function bodyText(markup: string, docx: boolean) {
  let hidden = 0;
  let inRun = false;
  let newline = false;
  let text = "";
  parseMarkup(markup, docx, {
    onopentag(tag, attrs) {
      if (
        hidden ||
        skipTags.has(tag) ||
        "hidden" in attrs ||
        attrs["aria-hidden"] === "true"
      ) {
        hidden++;
        return;
      }
      if (tag === "t") inRun = true;
      if (tag === "tab" && docx) text += "\t";
      if (blocks.has(tag)) newline = true;
    },
    onclosetag(tag) {
      if (hidden) {
        hidden--;
        return;
      }
      if (tag === "t") inRun = false;
      if (blocks.has(tag)) newline = true;
    },
    ontext(value) {
      if (hidden || (docx && !inRun)) return;
      if (!docx) {
        value = value.replace(/[\t\r\n ]+/g, " ");
        if (newline) value = value.trimStart();
      }
      if (!value) return;
      if (newline && text) text += "\n";
      newline = false;
      text += value;
      if (text.length > MAX_CHARS) throw new CorpusError(TOO_LONG);
    },
  });
  return text.trim();
}

function epubText(bytes: Uint8Array) {
  const container = "META-INF/container.xml";
  let opf = "";
  parseMarkup(readPart(bytes, container, 256_000), true, {
    onopentag(tag, attrs) {
      if (tag === "rootfile" && !opf) opf = attrs["full-path"];
    },
  });
  if (!opf) throw new CorpusError("找不到 EPUB 目录，请重新导出");
  if (opf.length > 1024) throw new CorpusError(TOO_LARGE);

  // Resolve references within the ZIP, following the reading order in the
  // package spine. URL is only used for path normalization, never fetched.
  const base = new URL("https://epub.invalid/");
  base.pathname = opf;
  const manifest = new Map<string, string>();
  const spine: string[] = [];
  parseMarkup(readPart(bytes, opf, 2_000_000), true, {
    onopentag(tag, attrs) {
      if (tag === "itemref" && attrs.linear !== "no") spine.push(attrs.idref);
      if (tag !== "item" || !attrs.href || !attrs.id) return;
      if (attrs.properties?.split(/\s+/).includes("nav")) return;
      if (
        attrs["media-type"] &&
        !/^(application\/xhtml\+xml|text\/html)$/i.test(attrs["media-type"])
      )
        return;
      const url = new URL(attrs.href, base);
      if (url.origin === base.origin)
        manifest.set(attrs.id, decodeURIComponent(url.pathname.slice(1)));
    },
  });
  const paths = new Set<string>();
  for (const id of spine) {
    const path = manifest.get(id);
    if (path) paths.add(path);
  }
  if (!paths.size)
    throw new CorpusError("找不到可阅读的 EPUB 正文，请选择未加密的文字版");
  const read = readParts(bytes, paths, 48_000_000);
  let text = "";
  for (const path of paths) {
    const chapter = bodyText(read(path), false);
    if (chapter) text += (text ? "\n" : "") + chapter;
    if (text.length > MAX_CHARS) throw new CorpusError(TOO_LONG);
  }
  return text;
}

export async function readCorpusFile(
  file: File,
): Promise<{ title: string; text: string }> {
  const extension = file.name.match(/\.[^.]+$/)?.[0].toLowerCase() ?? "";
  if (!ACCEPT_CORPUS.split(",").includes(extension))
    throw new CorpusError("请选择 TXT、Markdown、DOCX 或 EPUB 文件");
  if (file.size > 15_000_000) throw new CorpusError("单个文件不能超过 15 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text: string;
  try {
    if (extension === ".epub") {
      text = epubText(bytes);
    } else if (extension === ".docx") {
      text = bodyText(readPart(bytes, "word/document.xml", 48_000_000), true);
    } else {
      text = decode(bytes);
    }
  } catch (error) {
    if (error instanceof CorpusError) throw error;
    throw new CorpusError(
      "无法读取文档，请检查文件是否损坏或加密，或另存为 TXT",
    );
  }
  text = text.replace(/\r\n?/g, "\n");
  if (text.includes("\0"))
    throw new CorpusError("无法识别正文，请另存为 UTF-8 TXT");
  if (!text.trim()) throw new CorpusError("文件中没有可分析的文字");
  if (text.length > MAX_CHARS) throw new CorpusError(TOO_LONG);
  return {
    title: file.name.slice(0, -extension.length).trim() || "未命名作品",
    text,
  };
}
