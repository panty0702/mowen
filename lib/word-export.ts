import { cloudFont, type Placed } from "./cloud-layout";

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function encodeRows(rows: (number | string)[][]) {
  const field = (value: number | string) => {
    const text = String(value).replace(/"/g, '""');
    const prefix = /^\s*[=+\-@\t\r]/.test(text) ? "'" : "";
    return '"' + prefix + text + '"';
  };
  return "\uFEFF" + rows.map((row) => row.map(field).join(",")).join("\r\n");
}

export function exportRows(rows: (number | string)[][], name: string) {
  download(
    new Blob([encodeRows(rows)], { type: "text/csv;charset=utf-8" }),
    name + ".csv",
  );
}

export async function exportCloud(
  places: Placed[],
  width: number,
  height: number,
  name = "墨文-关键词云",
) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(4, 3500 / Math.max(width, height));
  canvas.width = (width + 40) * scale;
  canvas.height = (height + 40) * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.translate(20, 20);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const p of places) {
    ctx.fillStyle = p.color;
    ctx.font = p.weight + " " + p.size + "px " + cloudFont;
    const cx = p.x + p.width / 2,
      cy = p.y + p.height / 2;
    if (p.vertical) {
      const chars = Array.from(p.term.word);
      chars.forEach((ch, i) =>
        ctx.fillText(ch, cx, cy + (i - (chars.length - 1) / 2) * p.size),
      );
    } else ctx.fillText(p.term.word, cx, cy);
  }
  const png = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/png"),
  );
  if (!png) throw new Error("图片导出失败");
  download(png, name + ".png");
}
