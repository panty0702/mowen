"""Repack the four official text spreadsheets without editing entries.

Python 3.11+, openpyxl==3.1.5 opencc-python-reimplemented==0.1.7
python scripts/build-reading-moe.py /dir/containing/download /path/to/jieba.txt
Use the official PDF and ODT files beside download/. See vendor/moe/NOTICE.md.
All inputs are pinned. No fetching at build time. Ordinary builds use the bins.
"""
from collections import defaultdict
import gzip
import hashlib
from io import BytesIO
import json
from pathlib import Path
import re
import struct
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

import opencc
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "vendor/moe"
BASE = "https://language.moe.gov.tw/001/Upload/Files/site_content/M0001/respub/"
BLOCK = 128
BOOKS = [
    ("revised", "重編國語辭典修訂本", "2015_20260929", "reviseddict_10312", "reviseddict", 163909,
     "65a24fff76d0fbfa078541f39761bb9f302bdf7ad6bb48be4ce1052d1b49f609",
     "0854656a196d3f2583f1e931c3cb4f2d0d7821dacb2d6b80ee5fc9d0563b86b9",
     "ea1086d297ac5a7a795246f088cc49fd950f816ea508ed903fee936c4f8718ef"),
    ("concised", "國語辭典簡編本", "2014_20260929", "conciseddict_10312", "concised", 45178,
     "5bab99dac44ad7a6ccdcf481e770e8aca05ede7445c4cc25b8199e0e5df64cf2",
     "0bb35da2444915b3b747e57b0b5833698b54dc439edb0e3b2873bef74bb259b6",
     "2c9e77ebdd0f4b6d5482d9fff9816a8c432a94af985df44c706ab2c0ec0a9240"),
    ("idioms", "成語典", "2020_20260929", "idiomsdict_10409", "idiomsdict", 5489,
     "33dc230ceb126cccfe3dc6e17e3b38b99618b8d6c6ff85ee911493065dc2850e",
     "ce154de2a9fb1eee4a591d2fa0d8cef2437f82e72d21fecdd5098d85d81ac8ad",
     "9147c0abd70dbbb83d2cae1eab74ec56a7137e48b067c3df67eea293dae411c9"),
    ("mini", "國語小字典", "2019_20260929", "minidict_10312", "mini", 4719,
     "f83404ae6ab76c094890352eaee6703c9dad566ab529cdc6f16a72841df35232",
     "535c2dd49b1adf9528c515fe0bb20dd61f235686056cf825eb8330aeb6da4667",
     "076e45bdd1632286ecfb66fddbedcb1bdeef41502f3cdb1f420917f558bd91f9"),
]


def check(file, expected):
    if hashlib.sha256(file.read_bytes()).hexdigest() != expected:
        raise ValueError(f"Unexpected input {file}")


def search_groups(jieba):
    # Equivalence classes for lookup only. No converted entry is stored.
    table = Path(opencc.__file__).parent / "dictionary/TSCharacters.txt"
    check(table, "6b5a0a799bea2bb22c001f635eaa3fc2904310f0c08addbff275477a80ecf09a")
    check(jieba, "7197c3211ddd98962b036cdf40324d1ea2bfaa12bd028e68faa70111a88e12a8")
    groups = defaultdict(list)
    for line in table.read_text(encoding="utf8").splitlines():
        trad, simple, *_ = line.split()
        if ord(trad) <= 65535 and ord(simple) <= 65535 and trad != simple:
            groups[simple].append(trad)
    classes = ["".join(variants) + base for base, variants in groups.items()]
    lookup = {char: group[0] for group in classes for char in group}
    index = str.maketrans(lookup)
    rare = set()
    for line in jieba.read_text(encoding="utf8").splitlines():
        word, count, pos = line.split()
        if len(word) >= 2 and 0 < int(count) <= 80 and pos in {"a", "ad", "an", "z", "o", "v", "vd", "d"}:
            rare.add(word.translate(index))
    (OUT / "variants.json").write_text(json.dumps(classes, ensure_ascii=False) + "\n",
                                        encoding="utf8", newline="\n")
    return index, rare


def packed(value):
    raw = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()
    blob = gzip.compress(raw, compresslevel=8, mtime=0)
    if json.loads(gzip.decompress(blob)) != value:
        raise ValueError("JSON round-trip mismatch")
    return blob


def cell_text(value):
    if value is None:
        return ""
    # Decode the spreadsheet's XML representation of CR, including CRLF.
    return str(value).replace("_x000D_", "\r")


def build(source, search, rare, key, version, count):
    archive = f"dict_{key}_{version}"
    with ZipFile(source / "download" / (archive + ".zip")) as z:
        wb = load_workbook(BytesIO(z.read(archive + ".xlsx")), read_only=True, data_only=True)
    sheet = wb.active
    rows = sheet.values
    headers = [cell_text(x) for x in next(rows)]
    head = headers.index({"idioms": "成語", "mini": "單字"}.get(key, "字詞名"))
    if len(headers) != len(set(headers)) or any(not x for x in headers):
        raise ValueError("Inspect workbook headers")
    blocks, titles, buffer, tags = [], [], [], {}
    for row, values in enumerate(rows, 2):
        fields = [cell_text(x) for x in values]
        word = fields[head]
        if not word or len(fields) != len(headers):
            raise ValueError(f"Inspect {archive} row {row}")
        titles.append(word)
        buffer.append(fields)
        if len(buffer) == BLOCK:
            blocks.append(packed(buffer))
            buffer = []
        # Tags live only in the discovery index, outside the dictionary records.
        if key == "idioms" and len(word) >= 3:
            tags[row] = "I"
        elif key == "revised":
            if len(word) >= 3 and re.match(r"^[（(]諺語[)）]", fields[15]):
                tags[row] = "P"
            elif word.translate(search) in rare:
                tags[row] = "R"
    if buffer:
        blocks.append(packed(buffer))
    if len(titles) != count:
        raise ValueError("Unexpected number of entries")
    meta = dict(book=key, version=version, block=BLOCK, headers=headers, head=head,
                titles=titles, tags={str(r): t for r, t in tags.items()},
                sizes=[len(b) for b in blocks])
    header = packed(meta)
    data = struct.pack("<I", len(header)) + header + b"".join(blocks)
    (OUT / (key + ".bin")).write_bytes(data)
    print(key, len(titles), "rows,", len(headers), "fields,", len(tags), "signals,", len(data), "bytes", flush=True)
    wb.close()
    return dict(sheet=sheet.title, rows=count, columns=len(headers),
                sha256=hashlib.sha256(data).hexdigest())


def main(source, jieba):
    OUT.mkdir(exist_ok=True)
    search, rare = search_groups(jieba)
    books = {}
    notes = [
        "# 教育部國語辭典 · 原文与授权",
        "以下四种文字数据库各自按[創用 CC 姓名標示－禁止改作 3.0 臺灣]"
        "(https://creativecommons.org/licenses/by-nd/3.0/tw/legalcode.zh-hant)提供。"
        "不适用墨文程序的 MIT 许可。完整使用说明 PDF 随软件分发，下方同时附上官方 ODT 正文。"
        "核对[公众授权网](" + BASE + "index.html)上的版本与条件。"
        "发现原始内容错误或遗漏时，应同意无偿提供完整信息给教育部供研究与修订参考。",
        "使用 scripts/build-reading-moe.py 转存官方文字工作表。保留繁体原文、全部栏位、"
        "多音与同名条目、原始次序和原表行号。仅改变存储与排版。拼音、符号、例句均按发布版。"
        "公开网站可能使用另一个版本，核对所引内容请下载对应版本的文字数据库。"
        "本软件与发布者无隶属关系。AI 解读、个人笔记与检索提示由墨文分开呈现。",
        "检索使用独立字形等价表 variants.json，取自 [OpenCC](https://github.com/BYVoid/OpenCC) "
        "TSCharacters，经 opencc-python-reimplemented 0.1.7 分组，仅取首选 BMP 对应字。"
        "版权归 BYVoid 和 OpenCC 贡献者所有，Apache-2.0 许可见 vendor/opencc.LICENSE。"
        "词频提示参照 jieba 词表，许可见 vendor/jieba.LICENSE。"
    ]
    for key, title, version, pdf, page, count, digest, pdf_hash, odt_hash in BOOKS:
        archive = f"dict_{key}_{version}.zip"
        check(source / "download" / archive, digest)
        check(source / (pdf + ".pdf"), pdf_hash)
        check(source / (pdf + ".odt"), odt_hash)
        (OUT / (pdf + ".pdf")).write_bytes((source / (pdf + ".pdf")).read_bytes())
        props = build(source, search, rare, key, version, count)
        link = BASE + "dict_" + page + "_download.html"
        books[key] = {"title": title, "version": version, "page": link, "license": pdf + ".pdf",
                      "archive": archive, "archiveSha256": digest, **props}
        notes.extend([
            f"## 《{title}》",
            f"中華民國教育部（Ministry of Education, R.O.C.）。《{title}》（版本編號：{version}）網址：http://dict.{key}.moe.edu.tw/",
            f"[資料下載]({link}) · [{archive}]({BASE}download/{archive}) · [使用說明]({BASE}{pdf}.pdf)",
            f"ZIP SHA-256 {digest}\n\n工作表 {props['sheet']}，共 {count} 行条目，{props['columns']} 栏。"
        ])
        with ZipFile(source / (pdf + ".odt")) as odt:
            doc = ElementTree.fromstring(odt.read("content.xml"))
            lines = ["".join(p.itertext()).strip() for p in doc.iter() if p.tag.endswith(("}p", "}h"))]
            notes.append("\n".join(s for s in lines if s))
    (OUT / "NOTICE.md").write_text("\n\n".join(notes) + "\n", encoding="utf8", newline="\n")
    (OUT / "books.json").write_text(json.dumps(books, ensure_ascii=False, indent=2) + "\n",
                                    encoding="utf8", newline="\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
