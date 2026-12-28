"""Verify all packed fields independently, straight from the Office XML.
python scripts/verify-reading-moe.py /path/containing/download
Does not require openpyxl or OpenCC.
"""
import gzip
import hashlib
from io import BytesIO
import json
from pathlib import Path
import struct
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1] / "vendor/moe"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def unzip(data):
    return json.loads(gzip.decompress(data))


def rows(book):
    with book.open("xl/sharedStrings.xml") as f:
        strings = []
        for _, item in ET.iterparse(f):
            if item.tag == NS + "si":
                strings.append("".join(t.text or "" for t in item.iter(NS + "t")))
                item.clear()
    with book.open("xl/worksheets/sheet1.xml") as f:
        for _, row in ET.iterparse(f):
            if row.tag != NS + "row":
                continue
            values = {}
            for c in row.iter(NS + "c"):
                column = ord(c.attrib["r"][0])-65
                tag = c.get("t", "n")
                value = c.findtext(NS + "v") or ""
                if tag == "s":
                    value = strings[int(value)]
                elif tag not in {"str", "n"}:
                    raise ValueError(f"Unexpected cell type {tag}")
                values[column] = value.replace("_x000D_", "\r")
            yield int(row.attrib["r"]), values
            row.clear()


def verify(key, data, source):
    blob = (ROOT / (key+".bin")).read_bytes()
    assert hashlib.sha256(blob).hexdigest() == data["sha256"]
    start = 4 + struct.unpack("<I", blob[:4])[0]
    index = unzip(blob[4:start])
    assert index["book"] == key and index["version"] == data["version"]
    archive = source / "download" / data["archive"]
    assert hashlib.sha256(archive.read_bytes()).hexdigest() == data["archiveSha256"]
    assert (ROOT/data["license"]).read_bytes() == (source/data["license"]).read_bytes()
    with ZipFile(archive) as z:
        with ZipFile(BytesIO(z.read(archive.stem+".xlsx"))) as book:
            it = rows(book)
            number, fields = next(it)
            assert number == 1 and index["headers"] == list(fields.values())
            for size in index["sizes"]:
                block = unzip(blob[start:start+size])
                start += size
                for record in block:
                    n, values = next(it)
                    number += 1
                    assert n == number
                    assert len(record) == data["columns"]
                    assert record[index["head"]] == index["titles"][n-2]
                    for i, cell in enumerate(record):
                        assert cell == values.get(i, ""), f"Mismatch in {key} {chr(i+65)}{n}"
            assert next(it, None) is None
    assert number-1 == data["rows"] == len(index["titles"])
    assert start == len(blob)
    print(f"{key}: {number-1} rows x {data['columns']} columns, verified", flush=True)


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Use Python without -O, verification uses assertions")
    for k, info in json.loads((ROOT/"books.json").read_text(encoding="utf8")).items():
        verify(k, info, Path(sys.argv[1]))
