"""Build local matching data from the public-domain classics in chinese-poetry.

Use a checkout at the revision pinned in lib/reading-sources.json.
python -m pip install opencc-python-reimplemented==0.1.7
python scripts/build-reading-passages.py /path/to/chinese-poetry
Only the classical text and bibliographic fields are retained, not modern
commentary, translations, or introductory material.
"""
import gzip
import hashlib
import json
from pathlib import Path
import re
import sys

from opencc import OpenCC

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = json.loads((ROOT / "lib/reading-sources.json").read_text(encoding="utf-8"))
T2S = OpenCC("t2s")
CHECKSUM = "50784ba526fe71e78f661e4448b3e6b90769a335830dabe6aebb6dec0ef97a79"


def works(key, data):
    if key in ("qianziwen", "sanzijing-traditional", "zhuzijiaxun", "daxue", "zhongyong"):
        yield "《" + (data.get("title") or data["chapter"]) + "》", data["paragraphs"]
    elif key in ("guwenguanzhi", "qianjiashi", "youxueqionglin", "shenglvqimeng"):
        for volume in data["content"]:
            for work in volume["content"]:
                author = re.sub(r"^（[^）]+）|^.+?：", "", work.get("author", "")).strip()
                label = (author + "《" + work["chapter"] + "》"
                         if author else "《" + data["title"] + "·" + work["chapter"] + "》")
                parts = work["paragraphs"]
                if parts and isinstance(parts[0], dict):
                    for part in parts:
                        yield label + part["subchapter"], part["paragraphs"]
                else:
                    yield label, parts
    elif key == "zengguangxianwen":
        for work in data["content"]:
            yield "《增广贤文·" + work["chapter"] + "》", work["paragraphs"]
    else:
        for work in data:
            if key in ("lunyu", "mengzi"):
                name = ("论语" if key == "lunyu" else "孟子") + "·" + work["chapter"]
            elif key == "shijing":
                name = "诗经·" + work["section"] + "·" + work["title"]
            elif key == "chuci":
                name = "楚辞·" + work["title"]
            else:
                name = work.get("title") or work.get("rhythmic")
                if not name:
                    continue
            author = "曹操" if key == "caocao" else work.get("author", "")
            label = author + "《" + name + "》"
            yield label, work.get("paragraphs") or work.get("content") or work.get("para")


def sentences(paragraph):
    for match in re.finditer(r"[^。？！；\n]+[。？！；]?[」』”]*", paragraph):
        sentence = match[0].strip()
        if not sentence or re.search(r"[\[\]{}<>#0-9（）()□]", sentence):
            continue
        if len(sentence) > 76:
            yield from [s for s in re.split("(?<=，)", sentence) if 5 <= len(s) <= 76]
        else:
            yield sentence


def extract(key, raw):
    data = json.loads(raw)
    # Resolve the line containing the original JSON string, without reformatting
    # the third-party source. A line link can be checked independently.
    cursor = 0
    for label, paragraphs in works(key, data):
        label = T2S.convert(label).strip()
        assert isinstance(paragraphs, list)
        result = []
        for n, para in enumerate(paragraphs):
            cursor = raw.find(json.dumps(para, ensure_ascii=False), cursor)
            if cursor < 0:
                raise ValueError(f"Failed to locate original text in {key}: {label}")
            line = raw.count("\n", 0, cursor) + 1
            cursor += 1
            if key == "qianziwen":
                if n % 2:
                    continue
                para += "，" + paragraphs[n+1] + "。"
            for sentence in sentences(para):
                if len(re.findall(r"[\u3400-\u9fff]", sentence)) < 5:
                    continue
                simple = T2S.convert(sentence)
                result.append([line, simple, sentence if simple != sentence else ""])
        if result:
            yield [key, label, result]


def build(folder):
    texts = {key: (folder / path).read_text(encoding="utf-8-sig")
             for key, path in MANIFEST["files"].items()}
    digest = hashlib.sha256("".join(texts.values()).encode()).hexdigest()
    if digest != CHECKSUM:
        raise ValueError("Check source revision and line endings: " + digest)
    entries = []
    for key, text in texts.items():
        entries.extend(extract(key, text))
    compressed = json.dumps(entries, ensure_ascii=False, separators=(",", ":")).encode()
    output = ROOT / "vendor/reading-passages.bin"
    with gzip.GzipFile(str(output), "wb", compresslevel=9, mtime=0) as stream:
        stream.write(compressed)
    print(len(entries), "groups", sum(len(entry[2]) for entry in entries),
          "lines", output.stat().st_size, "bytes")


if __name__ == "__main__":
    build(Path(sys.argv[1]))
