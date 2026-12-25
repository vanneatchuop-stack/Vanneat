const EDGE = 80; // how close to the edge of the screen a drag starts scrolling
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// Lets a card be dragged up and down its list by its handle, or moved with the
// arrow keys. The neighbours move around the dragged card, because taking the
// card itself out of the page would end the drag.
export function makeSortable(card, handle, { bottomBar, onStep, onDone }) {
  function swap(neighbour, place) {
    const before = neighbour.getBoundingClientRect().top;
    place();
    const shift = before - neighbour.getBoundingClientRect().top;
    if (!calm.matches) {
      neighbour.animate([{ transform: `translateY(${shift}px)` }, { transform: "none" }], 150);
    }
    onStep();
  }

  const middle = (el) => {
    const box = el.getBoundingClientRect();
    return box.top + box.height / 2;
  };

  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    card.classList.add("dragging");
    const grip = event.clientY - card.getBoundingClientRect().top;
    let pointer = event.clientY;
    let frame;

    const follow = () => {
      if (pointer < EDGE) scrollBy(0, -8);
      else if (pointer > bottomBar.getBoundingClientRect().top - EDGE) scrollBy(0, 8);

      card.style.transform = "";
      const top = pointer - grip;
      const { previousElementSibling: prev, nextElementSibling: next } = card;
      if (prev && top < middle(prev)) swap(prev, () => card.after(prev));
      else if (next && top + card.offsetHeight > middle(next)) swap(next, () => card.before(next));
      card.style.transform = `translateY(${top - card.getBoundingClientRect().top}px)`;
      frame = requestAnimationFrame(follow);
    };
    const move = (e) => { pointer = e.clientY; };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("lostpointercapture", () => {
      cancelAnimationFrame(frame);
      handle.removeEventListener("pointermove", move);
      card.classList.remove("dragging");
      card.style.transform = "";
      onDone();
    }, { once: true });
    follow();
  });

  handle.addEventListener("keydown", (event) => {
    const { previousElementSibling: prev, nextElementSibling: next } = card;
    if (event.key === "ArrowUp" && prev) swap(prev, () => card.after(prev));
    else if (event.key === "ArrowDown" && next) swap(next, () => card.before(next));
    else return;
    event.preventDefault();
    onDone();
  });
}
