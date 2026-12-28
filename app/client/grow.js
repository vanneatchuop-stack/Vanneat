// Text boxes grow with their text. Newer browsers do this in CSS (field-sizing); the
// iPhones and older Androids that cannot are helped here.
const native = CSS.supports("field-sizing", "content");

function grow(box) {
  box.style.height = "auto";
  box.style.height = `${box.scrollHeight}px`;
}

// Call this after changing text or showing a hidden part of the page.
export function growAll() {
  if (native) return;
  for (const box of document.querySelectorAll("textarea")) if (box.offsetParent) grow(box);
}

// For a text box, or all of them in a part of the page, that can take up several lines, but has no place for a line break.
export function keepOneLine(el) {
  el.addEventListener("input", ({ target }) => {
    if (target.value.includes("\n")) target.value = target.value.replace(/\s*\n\s*/g, " ");
  });
}

if (!native) {
  document.addEventListener("input", (event) => event.target.matches("textarea") && grow(event.target));
  addEventListener("resize", growAll);
  document.fonts?.ready.then(growAll);
}
