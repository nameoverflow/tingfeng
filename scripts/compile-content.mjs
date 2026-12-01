import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "../client/node_modules/yaml/dist/index.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcRoot = path.join(rootDir, "resources", "scripts");
const outRoot = path.join(rootDir, "resources", "compiled");

function dedupeFirst(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node.items)) {
        if (node.items.length && node.items[0] && "key" in node.items[0]) {
            const seen = new Set();
            node.items = node.items.filter((pair) => {
                const k = pair.key?.value ?? String(pair.key);
                if (seen.has(k)) return false;
                seen.add(k);
                dedupeFirst(pair.value);
                return true;
            });
        } else {
            for (const item of node.items) dedupeFirst(item);
        }
    }
}

function compileDir(relDir) {
    const srcDir = path.join(srcRoot, relDir);
    const outDir = path.join(outRoot, relDir);
    fs.mkdirSync(outDir, { recursive: true });
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
        const rel = relDir ? path.join(relDir, entry.name) : entry.name;
        if (entry.isDirectory()) {
            compileDir(rel);
        } else if (entry.isFile() && /\.(ya?ml|json)$/i.test(entry.name)) {
            const srcPath = path.join(srcRoot, rel);
            const isYaml = /\.ya?ml$/i.test(entry.name);
            const outRel = isYaml ? rel.replace(/\.ya?ml$/i, ".json") : rel;
            const outPath = path.join(outRoot, outRel);
            const srcStat = fs.statSync(srcPath);
            if (fs.existsSync(outPath) && fs.statSync(outPath).mtimeMs >= srcStat.mtimeMs) continue;
            if (isYaml) {
                const doc = YAML.parseDocument(fs.readFileSync(srcPath, "utf8"), { uniqueKeys: false });
                dedupeFirst(doc.contents);
                fs.writeFileSync(outPath, JSON.stringify(doc.toJS()));
            } else {
                fs.copyFileSync(srcPath, outPath);
            }
        }
    }
}

compileDir("");
