"""Check the standalone CC BY-SA data or reproduce it from a pinned wheel.

Use Python 3.9+ and msgpack only when rebuilding. No installed wordfreq code,
network access, source books or user data are needed.
"""
import gzip
import hashlib
import io
from pathlib import Path
import re
import sys
import zipfile

OUTPUT = Path(__file__).resolve().parents[1] / "vendor" / "wordfreq-zh.bin"
WHEEL = "4b1c6ecffc6198be3396d5cf871c4423ca71c907c231348d352dd54d62b97473"
CONTENT = "d0d9676a9631355c27db8f7bcef350fc19af874815a357e91290cedbec7bec75"


def check(data, expected):
    digest = hashlib.sha256(data).hexdigest()
    if digest != expected:
        raise ValueError(f"Unexpected SHA-256 {digest}")


def build(path):
    import msgpack

    check(path.read_bytes(), WHEEL)
    with zipfile.ZipFile(path) as wheel:
        raw = gzip.decompress(wheel.read("wordfreq/data/large_zh.msgpack.gz"))
    header, *buckets = msgpack.unpackb(raw, raw=False)
    if header != {"format": "cB", "version": 1}:
        raise ValueError(header)
    # -i centibels = -i/100 log10 probability. Zipf adds 9 to that value.
    lines = [f"{word}\t{900 - i}\n"
             for i, bucket in enumerate(buckets)
             for word in bucket if re.fullmatch(r"[\u3400-\u9fff]{1,8}", word)]
    data = "".join(lines).encode("utf-8")
    check(data, CONTENT)
    target = io.BytesIO()
    with gzip.GzipFile(fileobj=target, mode="wb", mtime=0, compresslevel=9) as f:
        f.write(data)
    OUTPUT.write_bytes(target.getvalue())


if __name__ == "__main__":
    if len(sys.argv) == 2:
        build(Path(sys.argv[1]))
    data = OUTPUT.read_bytes()
    table = gzip.decompress(data)
    check(table, CONTENT)
    print(len(table.splitlines()), "verified wordfreq rows", hashlib.sha256(data).hexdigest())
