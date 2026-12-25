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

  const middle = (el) => el.offsetTop + el.offsetHeight / 2; // ignores running animations

  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    card.classList.add("dragging");
    const start = event.clientY;
    const grip = start - card.getBoundingClientRect().top;
    let pointer = start;
    let frame;

    const list = card.parentElement;

    // Keeps the card inside its list and moves it past as many neighbours as needed.
    const place = () => {
      const lowest = list.offsetTop + list.offsetHeight - card.offsetHeight;
      const top = Math.max(list.offsetTop, Math.min(pointer - grip + scrollY, lowest));
      for (;;) {
        const { previousElementSibling: prev, nextElementSibling: next } = card;
        if (prev && top < middle(prev)) swap(prev, () => card.after(prev));
        else if (next && top + card.offsetHeight > middle(next)) swap(next, () => card.before(next));
        else break;
      }
      card.style.transform = `translateY(${top - card.offsetTop}px)`;
    };
    const follow = () => {
      // Scroll only the way the card is being dragged (it may be picked up near an
      // edge), and only until the end of the list is in view.
      const view = list.getBoundingClientRect();
      const bottom = bottomBar.getBoundingClientRect().top;
      if (pointer < EDGE && pointer < start && view.top < EDGE) scrollBy(0, -8);
      else if (pointer > bottom - EDGE && pointer > start && view.bottom > bottom - EDGE) scrollBy(0, 8);

      place();
      frame = requestAnimationFrame(follow);
    };
    const move = (e) => { pointer = e.clientY; };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("lostpointercapture", () => {
      cancelAnimationFrame(frame);
      place();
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
