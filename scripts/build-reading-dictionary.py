"""Rebuild the separate CC BY-SA data file from the two pinned local inputs.

python -m pip install opencc-python-reimplemented==0.1.7
python scripts/build-reading-dictionary.py /path/to/zh.jsonl /path/to/dict.txt
See vendor/reading-zh.md for provenance, terms, changes and input URLs.
"""
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path
import re
import sys

from opencc import OpenCC

HERE = Path(__file__).resolve().parents[1]
HAN = r"\u3400-\u9fff"
WORD = re.compile(rf"[{HAN}]+(?:[，、][{HAN}]+){{0,2}}")
MANDARIN = re.compile(r"[a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿê '’-]{1,64}")
NOTE = re.compile(r"https?://|[<>{}\[\]#_|/／→⇒=\n\r\t]|(?:另|請|参|參)?[见見][「《]|同[「“]|字形|的[简簡]化字|错误|讀音|發音|异体字|異體字|参看|參看|常用字表|沒有定義|音 [a-z]|汉语拼音|漢語拼音|简体字|定義請見|拼写|拼寫|的變體|的变体|之異體|之异体|『|』|『|《|》|：|^[a-zA-Z]{3}")
NOTES_TO_SKIP = {"no-gloss", "alt-of", "form-of", "surname", "given-name",
                 "place", "proper-noun", "romanization", "abbreviation",
                 "initialism", "acronym", "transliteration", "error-unknown-tag",
                 "misspelling", "person", "xiehouyu", "obsolete"}
PLAIN = {"noun", "verb", "adj", "adv", "intj", "onomatopoeia",
         "pron", "particle", "conj", "prep", "num", "classifier", "det"}
TRADITIONAL = {"literary", "archaic", "poetic", "Classical-Chinese", "classical"}
POS = PLAIN | {"phrase", "proverb", "idiom", "saying", "character", "expression"}
T2S = OpenCC("t2s")


def check(path, digest):
    with path.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != digest:
            raise ValueError(f"{path.name} does not match the documented snapshot")


def read_freq(path):
    data = {}
    with path.open(encoding="utf-8") as stream:
        for line in stream:
            word, freq, pos = line.strip().split()
            data[word] = (int(freq), pos)
    return data


def entry(row, freq):
    title, pos = row["word"], row["pos"]
    if (row["lang_code"] != "zh" or pos not in POS or not 1 <= len(title) <= 24
            or not WORD.fullmatch(title)):
        return
    flags = set(row.get("tags", []))
    if flags & NOTES_TO_SKIP:
        return
    meanings = []
    primary = None
    for sense in row.get("senses", []):
        tags = flags | set(sense.get("tags", []))
        if tags & NOTES_TO_SKIP or sense.get("alt_of") or sense.get("form_of"):
            continue
        glosses = sense.get("glosses", [])
        if not glosses:
            continue
        gloss = glosses[-1].strip().rstrip("。")
        if (not 2 <= len(gloss) <= 62 or NOTE.search(gloss)
                or len(re.findall(rf"[{HAN}]", gloss)) < 2 or gloss == title):
            continue
        if primary is None:
            primary = tags
        gloss = T2S.convert(gloss)
        if gloss not in meanings:
            meanings.append(gloss)
        if len(meanings) == 2:
            break
    if not meanings:
        return
    simplified = next((f["form"] for f in row.get("forms", [])
                       if "Simplified-Chinese" in f.get("tags", [])
                       and len(f["form"]) == len(title)
                       and WORD.fullmatch(f["form"])), None) or T2S.convert(title)
    pinyin = next((s["zh_pron"] for s in row.get("sounds", [])
                   if "Mandarin" in s.get("tags", []) and "Pinyin" in s["tags"]
                   and MANDARIN.fullmatch(s.get("zh_pron", ""))), "")
    kind = ""
    n, tag = freq.get(simplified, (0, ""))
    if pos in {"proverb", "saying"} or "proverb" in primary:
        kind = "P"
    elif pos == "idiom" or "idiomatic" in primary or tag == "i":
        kind = "I"
    elif primary & TRADITIONAL and n <= 600:
        kind = "L"
    elif 0 < n <= 80 and tag in {"a", "ad", "an", "z", "o", "v", "vd", "d"} and pos in {"adj", "verb", "adv", "onomatopoeia"}:
        kind = "R"
    if len(simplified) < 2 or len(simplified) == 2 and kind in {"P", "I"}:
        kind = ""
    return [simplified, "" if title == simplified else title, kind,
            "；".join(meanings), pinyin]


def build(source, baseline):
    check(source, "042d3f8189309ba31696496e3b5ed4a7d76a1888de264e2a326173f1551c5054")
    check(baseline, "7197c3211ddd98962b036cdf40324d1ea2bfaa12bd028e68faa70111a88e12a8")
    frequency = read_freq(baseline)
    dataset = {}
    with source.open(encoding="utf-8") as f:
        for line in f:
            item = entry(json.loads(line), frequency)
            if not item:
                continue
            simple, original, kind, gloss, pinyin = item
            key = original or simple
            if key in dataset:
                # Keep the first part of speech. Avoid joining unrelated senses or readings.
                continue
            dataset[key] = item
    # Jieba tags include ordinary four-character phrases. Never label these as
    # confirmed idioms or attribute a definition to Wiktionary for them.
    known = {r[0] for r in dataset.values()} | set(dataset)
    for word, (_, tag) in frequency.items():
        if tag == "i" and 4 <= len(word) <= 16 and WORD.fullmatch(word) and word not in known:
            dataset[word] = [word, "", "F", "", ""]
    rows = sorted(dataset.values())
    data = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode()
    output = HERE / "vendor/reading-zh.bin"
    with gzip.GzipFile(str(output), "wb", compresslevel=9, mtime=0) as f:
        f.write(data)
    print(len(rows), "headwords", Counter(r[2] or "other" for r in rows), output.stat().st_size, "bytes")


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]))
