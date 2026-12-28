// Where a sample photo lies, by its name.
import { fileURLToPath } from "node:url";

export const sample = (name) => fileURLToPath(new URL(`../../samples/${name}.jpg`, import.meta.url));
