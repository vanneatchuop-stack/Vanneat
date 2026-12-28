const EDGE = 80; // how close to the edge of the screen a drag starts scrolling
const [SLOW, FAST] = [0.4, 2]; // pixels per millisecond: faster the closer it is
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// Makes a change that moves these rows, and lets them slide to their new place.
export function glide(rows, change) {
  const top = (row) => row.getBoundingClientRect().top;
  const before = rows.map(top);
  change();
  if (calm.matches) return;
  for (const [i, row] of rows.entries()) {
    const shift = before[i] - top(row);
    if (shift) row.animate([{ transform: `translateY(${shift}px)` }, { transform: "none" }], 150);
  }
}

// Lets a card be dragged up and down its list by its handle, or moved with the
// arrow keys. The neighbours move around the dragged card, because taking the
// card itself out of the page would end the drag. onDone(steps) says how many
// places down it went, or up if that is less than 0.
export function makeSortable(card, handle, { bottomBar, onStart, onStep, onDone }) {
  function swap(neighbour, place) {
    glide([neighbour], place);
    onStep();
  }

  const middle = (el) => el.offsetTop + el.offsetHeight / 2; // ignores running animations

  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    card.classList.add("dragging");
    onStart();
    const start = event.clientY;
    const grip = start - card.getBoundingClientRect().top;
    let pointer = start;
    let frame;

    const list = card.parentElement;
    const edge = EDGE + parseFloat(getComputedStyle(document.body, "::before").height); // below Telegram's own buttons
    const placeInList = () => [...list.children].indexOf(card);
    const from = placeInList();
    let last = performance.now();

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
    const follow = (now = last) => {
      // Scroll only the way the card is being dragged (it may be picked up near an
      // edge), and only until the end of the list is in view.
      const view = list.getBoundingClientRect();
      const bottom = bottomBar.getBoundingClientRect().top;
      const time = Math.max(0, Math.min(50, now - last));
      const by = (depth) => time * (SLOW + (FAST - SLOW) * Math.min(1, depth / EDGE));
      if (pointer < edge && pointer < start && view.top < edge) scrollBy(0, -by(edge - pointer));
      else if (pointer > bottom - EDGE && pointer > start && view.bottom > bottom - EDGE) scrollBy(0, by(pointer - bottom + EDGE));
      last = now;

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
      onDone(placeInList() - from);
    }, { once: true });
    follow();
  });

  handle.addEventListener("keydown", (event) => {
    const { previousElementSibling: prev, nextElementSibling: next } = card;
    const isUp = event.key === "ArrowUp";
    if (isUp && prev) swap(prev, () => card.after(prev));
    else if (event.key === "ArrowDown" && next) swap(next, () => card.before(next));
    else return;
    event.preventDefault();
    onDone(isUp ? -1 : 1);
  });
}
