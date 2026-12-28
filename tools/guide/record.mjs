// Films what a finger does in the real app. Each step is really done there, and then a picture is taken of what comes of it.
// So the times of the film follow from the steps, and nobody has to count seconds.
import { ease, fill, FPS, growing, SCREEN } from "./reel.mjs";

const MOVE = 0.45; // seconds that the finger takes to its next place
const CALM = 450; // milliseconds until the app stands still

// page is the app. Its pictures go to <folder>, and scenes gets { shots, path, clips, length } for each scene by its name:
// the times in there count from the start of the scene (reel.mjs says what the rest means).
export function recorder(page, folder, scenes) {
  let scene, name;
  const shoot = (picture) => page.screenshot({ path: `${folder}/${picture}.png` });
  const next = () => `${name}-${scene.shots.length}`;

  // Where the finger goes: the middle of an element, or another part of it, or a place on the screen
  async function placeOf(target, [across, down] = [0.5, 0.5], view = page) {
    const box = Array.isArray(target) ? { x: target[0], y: target[1], width: 0, height: 0 } : await view.locator(target).first().boundingBox();
    const [x, y] = [box.x + box.width * across, box.y + box.height * down];
    if (x < 0 || x > SCREEN.width || y < 0 || y > SCREEN.height) console.log("FAIL not on the screen:", name, target, Math.round(x), Math.round(y));
    return [x, y];
  }
  const drag = (to, move) => scene.path.push({ at: scene.length, to, move, press: true });

  const film = {
    page,
    calm: () => page.waitForTimeout(CALM),

    // Starts a scene with what the phone shows now.
    async scene(called, { hold = 0.55, how = "fade" } = {}) {
      name = called;
      scene = scenes[name] = { shots: [], path: [], clips: {}, length: 0 };
      await film.calm();
      await film.look({ how, hold });
    },

    // What the phone shows now, for this many seconds
    async look({ how = "fade", hold = 0.8 } = {}) {
      const picture = next();
      await shoot(picture);
      scene.shots.push({ from: scene.length, name: picture, how });
      scene.length += hold;
    },

    // Taps there and shows what happens. until waits for that. act does something else instead of the tap.
    async tap(target, { act, until, at, view = page, ...shown } = {}) {
      const place = await placeOf(target, at, view);
      scene.length += MOVE;
      scene.path.push({ at: scene.length, to: place, move: MOVE, tap: true });
      scene.length += 0.06;
      await (act ? act() : page.touchscreen.tap(...place));
      await until?.();
      await film.calm();
      await film.look(shown);
    },

    // Letter by letter
    async write(query, text, { seconds = 0.8, hold = 0.5, view = page } = {}) {
      const picture = next(), steps = growing(text);
      for (const [i, words] of steps.entries()) {
        await fill(view, query, words);
        await shoot(`${picture}-${i}`);
      }
      scene.clips[picture] = steps.length;
      scene.shots.push({ from: scene.length, name: picture, wait: 0.1, length: seconds });
      scene.length += 0.1 + seconds + hold;
    },

    // Draws lines, each a list of places [x, y], as fast as a hand does.
    async draw(lines, { seconds = 1, hold = 0.3 } = {}) {
      const lengths = lines.map((line) => line.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]), 0));
      for (const [k, line] of lines.entries()) {
        const start = k ? 0.2 : MOVE;
        scene.length += start;
        scene.path.push({ at: scene.length, to: line[0], move: start });
        await page.mouse.move(...line[0]);
        await page.mouse.down();
        const picture = next(), frames = Math.max(3, Math.round((seconds * FPS * lengths[k]) / lengths.reduce((sum, length) => sum + length)));
        scene.shots.push({ from: scene.length, name: picture, length: frames / FPS });
        scene.clips[picture] = frames;
        for (let i = 1; i <= frames; i++) {
          const place = along(line, (lengths[k] * i) / frames);
          await page.mouse.move(...place);
          await shoot(`${picture}-${i - 1}`);
          scene.length += 1 / FPS;
          drag(place, 1 / FPS);
        }
        await page.mouse.up();
      }
      await film.calm();
      await film.look({ hold });
    },

    // Moves the page so that this element is y pixels below the top.
    async scroll(query, y, { seconds = 0.7, hold = 0.3 } = {}) {
      const { from, to } = await page.locator(query).first().evaluate((e, y) => ({ from: scrollY, to: Math.max(0, Math.min(scrollY + e.getBoundingClientRect().top - y, document.documentElement.scrollHeight - innerHeight)) }), y);
      const by = Math.max(-420, Math.min(from - to, 420)), start = [190, by < 0 ? 510 : 90];
      scene.length += MOVE;
      scene.path.push({ at: scene.length, to: start, move: MOVE });
      const picture = next(), last = Math.round(seconds * FPS) - 1;
      for (let i = 0; i <= last; i++) {
        await page.evaluate((y) => scrollTo(0, y), from + (to - from) * ease(i / last));
        await shoot(`${picture}-${i}`);
      }
      scene.shots.push({ from: scene.length, name: picture, length: seconds });
      scene.clips[picture] = last + 1;
      scene.length += seconds;
      drag([start[0], start[1] + by], seconds);
      scene.length += hold;
    },

    // What the app does by itself until isDone() is true there: a picture whenever the words of this element change
    async follow(query, isDone, { seconds, view = page, ...shown }) {
      const picture = next();
      let count = 0;
      for (let words = ""; !(await page.evaluate(isDone)); ) {
        const now = await view.locator(query).first().textContent().catch(() => words);
        if (now !== words) await shoot(`${picture}-${count++}`);
        words = now;
      }
      if (count) {
        scene.shots.push({ from: scene.length, name: picture, length: seconds });
        scene.clips[picture] = count;
        scene.length += seconds;
      }
      await film.calm();
      await film.look(shown);
    },

    // So that there is time for a picture of everything that the app does by itself
    slowly: () => page.evaluate(() => {
      const set = setTimeout;
      window.setTimeout = (f, ms, ...more) => set(f, ms * 4, ...more);
    }),

    // Something that belongs to the phone or to Telegram, in front of the app. Without it, the app is seen again.
    cover: (html = "") => page.evaluate((html) => {
      document.querySelector("#cover-all")?.remove();
      if (!html) return;
      const cover = Object.assign(document.createElement("div"), { id: "cover-all", innerHTML: html });
      cover.style.cssText = "position: fixed; inset: 0; z-index: 99; overflow: hidden; background: #e9ebe5; color: #12140f";
      document.body.append(cover);
    }, html),
  };
  return film;
}

// The place on a line that is this far from its start
function along(line, far) {
  for (const [i, [x, y]] of line.slice(1).entries()) {
    const [a, b] = line[i], length = Math.hypot(x - a, y - b);
    if (far <= length && length) return [a + ((x - a) * far) / length, b + ((y - b) * far) / length];
    far -= length;
  }
  return line.at(-1);
}
