export async function normalizeCover(
  source: string,
  fit: "contain" | "cover" = "contain",
) {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("图片读取超时，请换一张图片")),
      15000,
    );
    image.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    image.onerror = () => {
      clearTimeout(timer);
      reject(new Error("图片无法读取，请使用有效的 PNG、JPG 或 WebP"));
    };
    image.src = source;
  });
  if (
    !image.naturalWidth ||
    !image.naturalHeight ||
    image.naturalWidth * image.naturalHeight > 40000000
  )
    throw new Error("图片尺寸过大，请使用不超过 4000 万像素的图片");
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 900;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器无法处理封面图片");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, 600, 900);
  const scale = (fit === "cover" ? Math.max : Math.min)(
    600 / image.naturalWidth,
    900 / image.naturalHeight,
  );
  const width = image.naturalWidth * scale,
    height = image.naturalHeight * scale;
  context.drawImage(
    image,
    (600 - width) / 2,
    (900 - height) / 2,
    width,
    height,
  );
  return canvas.toDataURL("image/jpeg", 0.9);
}
