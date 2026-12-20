export async function downloadStage(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const image = clone.querySelector("image");
  if (image) {
    const url = image.getAttribute("href");
    if (!url) throw new Error("Gambar belum siap.");
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("Gambar tidak dapat diekspor.");
    const data = await response.blob();
    const src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(data);
    });
    for (const element of clone.querySelectorAll("image")) element.setAttribute("href", src);
  }
  const { width, height } = svg.viewBox.baseVal;
  const scale = 1600 / Math.max(width, height);
  clone.removeAttribute("style");
  clone.setAttribute("width", String(Math.round(width * scale)));
  clone.setAttribute("height", String(Math.round(height * scale)));
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(clone)], {
      type: "image/svg+xml;charset=utf-8",
    }),
  );
  try {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = picture.naturalWidth;
    canvas.height = picture.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Kanvas tidak tersedia.");
    ctx.drawImage(picture, 0, 0);
    const png = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!png) throw new Error("Ekspor PNG gagal.");
    const pngUrl = URL.createObjectURL(png);
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = "fitting-beauty-glam-by-alviqa.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
  } finally {
    URL.revokeObjectURL(url);
  }
}
