// Small HTML + two ordered classic scripts (SDK first, application second).
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const file = resolve("dist", "index.html");
let html = await readFile(file, "utf8");
const modules = [...html.matchAll(/<script\b[^>]*type="module"[^>]*src="(\/assets\/[^"]+\.js)"[^>]*><\/script>/g)];
if (modules.length !== 1) throw new Error("Expected exactly one Vite JS entry");
html = html.replace(modules[0][0], "");
const classic = '<script defer src="' + modules[0][1] + '"></script>';
html = html.replace("</body>", classic + "\n</body>");
if (/type="module"/.test(html)) throw new Error("Unexpected module tag");
await writeFile(file, html);
