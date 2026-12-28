import { cssColor, fileOf } from "./pdf-text.js";
import { t } from "./i18n.js";
import { loadImage } from "./photo.js";

// Shows the pages that createPdf made. Phones cannot show a PDF inside an app, so this
// repeats on a canvas every step that drew the PDF.
const SCALE = 2.5; // pixels per point, sharp enough to read when the page is made larger
const QUALITY = 0.92;

let latest = 0; // pages that are still being drawn are dropped when others are wanted

// In a PDF, y counts from the bottom of the page. Each of these starts with the canvas's
// origin at the step's x and y, and y counting down from there.
const steps = {
  drawText(ctx, [text, { size, font, color }]) {
    ctx.font = `${font.name.endsWith("Bold") ? "bold " : ""}${size}px "Google Sans", sans-serif`;
    ctx.fillStyle = cssColor(color);
    ctx.fillText(text, 0, 0);
  },
  async drawImage(ctx, [image, { width, height }]) {
    ctx.drawImage(await loadImage(fileOf(image)), 0, -height, width, height);
  },
  drawRectangle(ctx, [{ width, height, color, borderColor, borderWidth }]) {
    if (color) {
      ctx.fillStyle = cssColor(color);
      ctx.fillRect(0, -height, width, height);
    }
    if (borderColor) {
      ctx.strokeStyle = cssColor(borderColor);
      ctx.lineWidth = borderWidth;
      ctx.strokeRect(0, -height, width, height);
    }
  },
  drawLine(ctx, [{ start, end, thickness, color }]) {
    ctx.strokeStyle = cssColor(color);
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(end.x - start.x, start.y - end.y);
    ctx.stroke();
  },
  drawSvgPath(ctx, [path, { scale = 1, color, borderColor, borderWidth }]) {
    ctx.scale(scale, scale);
    if (color) {
      ctx.fillStyle = cssColor(color);
      ctx.fill(new Path2D(path));
    }
    ctx.strokeStyle = cssColor(borderColor);
    ctx.lineWidth = borderWidth;
    ctx.lineCap = "round";
    ctx.stroke(new Path2D(path));
  },
};

async function picture(canvas, page) {
  canvas.width = Math.round(page.width * SCALE);
  canvas.height = Math.round(page.height * SCALE);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // the page ends within the last row, which would be grey
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fontKerning = "none"; // as in the PDF
  ctx.textRendering = "optimizeSpeed"; // no joined letters such as fi
  for (const { name, args, edge } of page.steps) {
    const { x, y } = args.at(-1).start ?? args.at(-1);
    ctx.save();
    ctx.scale(SCALE, SCALE);
    if (edge) {
      ctx.beginPath();
      ctx.rect(edge.x, page.height - edge.y - edge.height, edge.width, edge.height);
      ctx.clip();
    }
    ctx.translate(x, page.height - y);
    await steps[name](ctx, args);
    ctx.restore();
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("page not drawn"))), "image/jpeg", QUALITY);
  });
}

export function clearPages(box) {
  latest++;
  for (const img of box.querySelectorAll("img")) URL.revokeObjectURL(img.src);
  box.replaceChildren();
  box.classList.remove("large");
}

// A button with an empty <img>, for one page.
export function pageButton(label) {
  const button = document.getElementById("sheet-page").content.firstElementChild.cloneNode(true);
  button.setAttribute("aria-label", label);
  return button;
}

export async function showPages(box, pages) {
  clearPages(box);
  const mine = latest;
  const buttons = pages.map((page, i) => {
    const button = pageButton(t("pageNumber", i + 1, pages.length));
    button.style.aspectRatio = `${page.width} / ${page.height}`;
    button.style.setProperty("--shape", page.width / page.height);
    button.addEventListener("click", (event) => resize(box, button, event));
    return button;
  });
  box.append(...buttons);
  await Promise.all(["", "bold "].map((weight) => document.fonts.load(`${weight}10px "Google Sans"`)));
  const canvas = document.createElement("canvas");
  for (const [i, page] of pages.entries()) {
    const file = await picture(canvas, page);
    if (mine !== latest) return;
    buttons[i].querySelector("img").src = URL.createObjectURL(file);
  }
  canvas.width = canvas.height = 0; // gives the memory back at once
}

// Makes the pages larger or smaller, and keeps the tapped point in the middle.
function resize(box, button, event) {
  const before = button.getBoundingClientRect();
  const byKeyboard = event.detail === 0;
  const x = byKeyboard ? 0 : (event.clientX - before.left) / before.width;
  const y = byKeyboard ? 0 : (event.clientY - before.top) / before.height;
  box.classList.toggle("large");
  const after = button.getBoundingClientRect();
  box.scrollLeft += after.left + x * after.width - box.getBoundingClientRect().left - box.clientWidth / 2;
  scrollBy(0, after.top + y * after.height - innerHeight / 2);
}
