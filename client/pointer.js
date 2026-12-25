// Where a finger is, in the coordinates of an <svg>.
export function pointIn(svg, { clientX, clientY }) {
  const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(svg.getScreenCTM().inverse());
  return [x, y];
}

// Follows one finger, or the mouse while its button is down, from where it lands on el. start(event)
// returns { move(event), end() }, or nothing if there is nothing to do at that place.
export function onPress(el, start) {
  el.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    const gesture = start(event);
    if (!gesture) return;
    el.setPointerCapture(event.pointerId);
    const move = (e) => e.pointerId === event.pointerId && gesture.move(e);
    const end = (e) => {
      if (e.pointerId !== event.pointerId) return;
      el.removeEventListener("pointermove", move);
      el.removeEventListener("lostpointercapture", end);
      gesture.end();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("lostpointercapture", end);
  });
}
