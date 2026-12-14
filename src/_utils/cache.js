import fs from "fs";
import path from "path";

export function writeToCache(data, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
  console.log("write to " + file);
}

/** Returns the parsed JSON file, or `fallback` if it doesn't exist. */
export function readFromCache(file, fallback = false) {
  return fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : fallback;
}
