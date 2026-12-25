function segments(text, granularity) {
  if (!Intl.Segmenter) return granularity === "word" ? text.split(/(\s+)/) : [...text];
  return [...new Intl.Segmenter(undefined, { granularity }).segment(text)].map((s) => s.segment);
}

// Draws text with the browser, which knows how to shape Khmer and other scripts.
export async function rasterText(text, { size, width, bold, right, color }) {
  const scale = 4;
  const leading = size * 1.6;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = `${bold ? "bold " : ""}${size}px Kantumruy, sans-serif`;
  await document.fonts.load(font, text);
  ctx.font = font;
  const fits = (s) => ctx.measureText(s.trimEnd()).width <= width;

  const lines = [];
  let line = "";
  for (const word of segments(text, "word")) {
    for (const part of fits(word) ? [word] : segments(word, "grapheme")) {
      if (line && !fits(line + part)) {
        lines.push(line.trim());
        line = "";
      }
      line += part;
    }
  }
  lines.push(line.trim());

  // Khmer vowels and subscripts can reach far above and below the line.
  const first = ctx.measureText(lines[0]).actualBoundingBoxAscent;
  const last = ctx.measureText(lines[lines.length - 1]).actualBoundingBoxDescent;
  const baseline = Math.max(size * 1.1, first + 1);
  const below = Math.max(leading - size * 1.1, last + 1);
  const height = baseline + (lines.length - 1) * leading + below;
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  ctx.scale(scale, scale);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = right ? "right" : "left";
  lines.forEach((l, n) => ctx.fillText(l, right ? width : 0, baseline + n * leading));
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return { png: await blob.arrayBuffer(), height, textWidth: Math.max(...lines.map((l) => ctx.measureText(l).width)) };
}
