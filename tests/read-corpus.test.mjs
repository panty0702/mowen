import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { ACCEPT_CORPUS, readCorpusFile } from "../lib/read-corpus.ts";

const read = (name, data) => readCorpusFile(new File([data], name));
const fixture = async (name) =>
  read(name, await readFile(new URL("./fixtures/" + name, import.meta.url)));
const archive = (entries) =>
  zipSync(
    Object.fromEntries(
      Object.entries(entries).map(([path, text]) => [path, strToU8(text)]),
    ),
  );

test("preserves Markdown, normalizes CR/CRLF, strips UTF-8 BOM and last extension", async () => {
  for (const ext of [".txt", ".md", ".markdown"]) {
    assert.ok(ACCEPT_CORPUS.includes(ext));
    assert.deepEqual(
      await read(
        "上班.第一卷" + ext.toUpperCase(),
        "\uFEFF# 点卯\r\n**启禀**\r请假",
      ),
      {
        title: "上班.第一卷",
        text: "# 点卯\n**启禀**\n请假",
      },
    );
  }
});

test("reads GB18030 and both UTF-16 byte orders", async () => {
  const gb = Uint8Array.of(0xcc, 0xec, 0xcd, 0xa5); // 天庭
  const utf16 = Buffer.from("\uFEFF天庭", "utf16le");
  for (const data of [gb, utf16, Buffer.from(utf16).swap16()]) {
    assert.equal((await read("天书.txt", data)).text, "天庭");
  }
});

test("DOCX joins runs, keeps paragraph breaks and ignores instructions and deleted words", async () => {
  const book = await fixture("tingban.docx");
  assert.equal(book.title, "tingban");
  assert.ok(
    book.text.startsWith("天庭的点卯簿刚翻开，值日星官就打了个哈欠。\n“昨晚"),
  );
  const zip = archive({
    "word/document.xml":
      "<w:document><w:body><w:p><w:t>下班</w:t><w:br/><w:t>值夜&amp;巡山</w:t>" +
      "<w:del><w:t>删节</w:t></w:del><w:instrText>命令</w:instrText></w:p></w:body></w:document>",
    "word/footnotes.xml": "<w:t>脚注</w:t>",
  });
  assert.equal((await read("样本.DOCX", zip)).text, "下班\n值夜&巡山");
});

test("EPUB follows the OPF spine, not archive or alphabetical order", async () => {
  const book = await fixture("taoyuan.epub");
  assert.equal(book.title, "taoyuan");
  assert.equal(book.text.split("\n").length, 4);
  assert.ok(book.text.startsWith("清晨，我被调到蟠桃园点卯。"));
  assert.ok(book.text.endsWith("退回树上。”"));
  assert.doesNotMatch(book.text, /目录|color|black/);
});

test("EPUB resolves local paths, avoids duplicate chapters, hidden markup, scripts and remote content", async () => {
  const zip = archive({
    "META-INF/container.xml": '<rootfile full-path="OPS/dir/book.opf"/>',
    "OPS/dir/book.opf":
      '<opf:manifest><opf:item id="nav" properties="nav" href="nav.xhtml"/>' +
      '<opf:item id="one" href="../%E5%A4%A9.xhtml#p"/><opf:item id="net" href="https://example.com/x.html"/>' +
      '</opf:manifest><opf:spine><opf:itemref idref="nav"/><opf:itemref idref="one"/>' +
      '<opf:itemref idref="one"/><opf:itemref idref="net"/></opf:spine>',
    "OPS/天.xhtml":
      "<head><title>不取</title></head><body><p>值<span>夜</span>。</p>" +
      '<img src="https://example.com/x.jpg"/><script>throw Error("不执行")</script>' +
      "<div hidden>不取</div><div>上值&hellip;</div></body>",
  });
  assert.equal((await read("目录.epub", zip)).text, "值夜。\n上值…");
});

test("rejects empty, unsupported, damaged or oversized books", async () => {
  await assert.rejects(read("旧版.doc", "文字"), /DOCX/);
  await assert.rejects(read("空白.txt", " \n\t "), /没有可分析/);
  await assert.rejects(read("二进制.txt", "abc\x00xyz"), /UTF-8/);
  await assert.rejects(read("损坏.docx", "无效 ZIP"), /损坏/);
  await assert.rejects(read("缺失.epub", archive({ other: "空" })), /缺少正文/);
  await assert.rejects(
    readCorpusFile({ name: "大书.txt", size: 15_000_001 }),
    /15 MB/,
  );
  assert.equal(
    (await read("整本.txt", "天".repeat(3_000_000))).text.length,
    3_000_000,
  );
  await assert.rejects(read("过长.txt", "天".repeat(3_000_001)), /300 万/);
});

test("rejects oversized ZIP entries before inflating their contents", async () => {
  const zip = archive({ "word/document.xml": "x" });
  // Change the declared size of a stored part in the central directory only.
  const view = new DataView(zip.buffer, zip.byteOffset, zip.length);
  const directory = view.getUint32(zip.length - 6, true);
  view.setUint16(directory + 10, 0, true);
  view.setUint32(directory + 24, 48_000_001, true);
  await assert.rejects(read("解压过大.docx", zip), /解压后过大/);
});
