#!/usr/bin/env node
/**
 * Starlight Gemini Pet v6.0.0 — Automatic Last-State Floating Pet Restorer.
 * Invoked both by Antigravity MCP server on initialize AND by hooks.json SessionStart,
 * so reopening Antigravity automatically restores Gemini-chan in her exact last state
 * without requiring the user to manually ask to open the pet.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { GLOBAL_DATA_DIR, readState } from "./pet-state.mjs";
import { isFloatingPetRunning, replaceOldFloatingPetIfNeeded } from "./music-service.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const TARGET_VERSION = "6.0.0";

export function ensureFloatingPetRestored(opts = {}) {
  const { forceLaunch = false, anchorOverride = null, targetVersion = TARGET_VERSION } = opts;

  if (process.env.GEMINI_PET_NO_AUTOLAUNCH === "1" && !forceLaunch) {
    return { ok: true, skipped: true, reason: "disabled_by_env" };
  }

  const st = readState();
  const fl = st.floating || {};
  if (fl.enabled === false && !forceLaunch) {
    return { ok: true, skipped: true, reason: "user_hidden" };
  }

  const scriptPath = path.join(PLUGIN_ROOT, "bin", "floating-pet.pyw");
  if (!fs.existsSync(scriptPath)) {
    return { ok: false, reason: "missing_script", scriptPath };
  }

  // Seamlessly replace any outdated <6.0 floating pet before checking liveness
  replaceOldFloatingPetIfNeeded(targetVersion);
  const running = isFloatingPetRunning();
  if (running.running && !anchorOverride) {
    return { ok: true, alreadyRunning: true, pid: running.pid, anchor: fl.anchor || "corner_br" };
  }

  try {
    const cmd = process.platform === "win32" ? "pythonw" : "python3";
    const args = [scriptPath];
    if (anchorOverride && ["corner_br", "composer_top", "free"].includes(anchorOverride)) {
      args.push(`--anchor=${anchorOverride}`);
    }
    const child = spawn(cmd, args, {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
      env: { ...process.env, GEMINI_PET_DATA_DIR: GLOBAL_DATA_DIR },
    });
    child.on("error", () => {
      if (process.platform === "win32") {
        try {
          const fb = spawn("python", args, {
            detached: true,
            stdio: "ignore",
            windowsHide: true,
            env: { ...process.env, GEMINI_PET_DATA_DIR: GLOBAL_DATA_DIR },
          });
          fb.unref();
        } catch (_) {}
      }
    });
    child.unref();
    return { ok: true, launched: true, anchor: anchorOverride || fl.anchor || "corner_br" };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

// Run cleanly as an Antigravity SessionStart hook when executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  try {
    ensureFloatingPetRestored();
  } catch (_) {}
  process.stdout.write("{}\n");
  process.exit(0);
}
