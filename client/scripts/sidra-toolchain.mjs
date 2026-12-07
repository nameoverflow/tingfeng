import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const CLIENT_DIR = path.resolve(import.meta.dirname, "..");
export const REPO_ROOT = path.resolve(CLIENT_DIR, "..");
export const SDR_DIR = path.join(CLIENT_DIR, "sdr");

function firstExisting(paths) {
  for (const p of paths) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function whichCmd(cmd) {
  try {
    const out = execFileSync("sh", ["-c", `command -v ${cmd}`], { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
    return out && fs.existsSync(out) ? out : null;
  } catch (_) {
    return null;
  }
}

export function resolveSidraBin() {
  const home = process.env.HOME || "";
  const sidra =
    firstExisting([process.env.SIDRA]) ||
    whichCmd("sidra") ||
    firstExisting([
      path.join(home, ".sidra/bin/sidra"),
      path.join(home, ".local/bin/sidra"),
      path.resolve(REPO_ROOT, "../sidra.sdr/build/sidra3"),
      path.join(home, "code/sidra.sdr/build/sidra3"),
    ]);

  if (!sidra) {
    throw new Error("Sidra compiler not found. Install sidra into ~/.sidra/bin or set SIDRA=/path/to/sidra.");
  }
  return sidra;
}

export function buildNativeClientSpec() {
  const sidra = resolveSidraBin();
  const findBin = () =>
    firstExisting([
      path.join(SDR_DIR, "build/tests/test_0_spec"),
      path.join(SDR_DIR, "build/tests/test_spec"),
    ]);
  let bin = findBin();
  const watchFiles = [
    path.join(SDR_DIR, "sidra.toml"),
    path.join(SDR_DIR, "sidra.lock"),
  ];
  for (const sub of ["src", "tests"]) {
    const dir = path.join(SDR_DIR, sub);
    if (fs.existsSync(dir)) {
      for (const f of fs.readdirSync(dir)) {
        if (f.endsWith(".sdr")) watchFiles.push(path.join(dir, f));
      }
    }
  }

  let needsBuild = !bin;
  if (!needsBuild) {
    const binMtime = fs.statSync(bin).mtimeMs;
    for (const f of watchFiles) {
      if (fs.existsSync(f) && fs.statSync(f).mtimeMs > binMtime) {
        needsBuild = true;
        break;
      }
    }
  }

  if (needsBuild) {
    execFileSync(sidra, ["test"], {
      cwd: SDR_DIR,
      env: { ...process.env, MACOSX_DEPLOYMENT_TARGET: "14.0" },
      stdio: "inherit",
    });
    bin = findBin() || path.join(SDR_DIR, "build/tests/test_0_spec");
  }
  return bin;
}
