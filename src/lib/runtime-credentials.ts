/**
 * Central runtime credential resolution for BOTH the packaged desktop app and the
 * hosted web app.
 *
 * Why this module exists
 * ----------------------
 * The desktop shell boots the Next.js standalone engine in-process:
 *
 *   main.js -> process.chdir(path.dirname(serverPath))  // .next/standalone
 *           -> require(serverPath)
 *
 * That `chdir` means `process.cwd()` is the *standalone build output* directory,
 * NOT the application root. Every helper that resolved configuration with
 * `path.resolve(process.cwd(), '.env.local')` therefore looked in a directory
 * that never contains the file, so SMTP and Firebase credentials silently
 * resolved to "unconfigured" on the desktop while working fine on the web.
 *
 * Resolution order for every credential:
 *   1. process.env                       - platform env (Vercel, CI, ...)
 *   2. <SGPC_USER_DATA_DIR>/.env.local   - per-institution, writable
 *   3. <SGPC_APP_ROOT>/.env.local        - the application root
 *   4. process.cwd()/.env.local          - last-resort (dev servers)
 *
 * Writes always target the per-institution userData directory when known, never
 * the read-only install directory and never the git working tree, so secrets are
 * not committed to the repository.
 */
import * as fs from 'fs';
import * as path from 'path';

const ENV_FILE_NAME = '.env.local';

/** Directories that may contain an `.env.local`, most specific first. */
function candidateRoots(): string[] {
  const roots: string[] = [];

  const userDataDir = process.env.SGPC_USER_DATA_DIR;
  if (userDataDir) roots.push(userDataDir);

  const appRoot = process.env.SGPC_APP_ROOT;
  if (appRoot) roots.push(appRoot);

  const initCwd = process.env.INIT_CWD;
  if (initCwd) roots.push(initCwd);

  try {
    if (typeof process.cwd === 'function') roots.push(process.cwd());
  } catch (_) {
    // process.cwd() throws if the directory was removed underneath us.
  }

  return roots.filter((dir, idx) => dir && roots.indexOf(dir) === idx);
}

/**
 * The directory that should receive credential writes. The per-install userData
 * directory is preferred so an installed app under Program Files (not writable
 * without elevation) never needs to be modified.
 */
export function writableRoot(): string {
  const userDataDir = process.env.SGPC_USER_DATA_DIR;
  if (userDataDir) {
    try {
      if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });
      fs.accessSync(userDataDir, fs.constants.W_OK);
      return userDataDir;
    } catch (_) {
      // Fall through to the application root.
    }
  }
  try {
    return process.cwd();
  } catch (_) {
    return path.resolve('.');
  }
}

/** Parses a single `.env.local` file into a plain object. */
function parseEnvFile(filePath: string): Record<string, string> {
  const result: Record<string, string> = {};
  let content = '';
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch (_) {
    return result;
  }

  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) return;
    const key = trimmed.substring(0, eqIdx).trim();
    if (!key) return;
    let val = trimmed.substring(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    // PEM private keys are stored with escaped newlines.
    if (val.includes('\\n')) val = val.replace(/\\n/g, '\n');
    result[key] = val;
  });

  return result;
}

/** Merged contents of every readable `.env.local`; earlier roots win. */
export function readMergedEnvFile(): Record<string, string> {
  const merged: Record<string, string> = {};
  for (const root of candidateRoots()) {
    const file = path.join(root, ENV_FILE_NAME);
    try {
      if (!fs.existsSync(file)) continue;
      const parsed = parseEnvFile(file);
      for (const key of Object.keys(parsed)) {
        if (merged[key] === undefined) merged[key] = parsed[key];
      }
    } catch (_) {
      // Unreadable file: keep looking at the remaining roots.
    }
  }
  return merged;
}

/** Absolute paths of the `.env.local` files that were actually found. */
export function discoverEnvFiles(): string[] {
  return candidateRoots()
    .map((root) => path.join(root, ENV_FILE_NAME))
    .filter((file) => {
      try {
        return fs.existsSync(file);
      } catch (_) {
        return false;
      }
    });
}


/**
 * Resolves a single credential. `process.env` always wins so a platform secret
 * manager (or a Settings screen that just wrote to it) takes effect immediately
 * without a restart.
 */
export function getEnvValue(key: string): string | undefined {
  const fromProcess = process.env[key];
  if (fromProcess !== undefined && fromProcess !== '') return fromProcess;
  return readMergedEnvFile()[key];
}

/** True when a non-empty value exists for every one of the supplied keys. */
export function hasAllEnvValues(keys: string[]): boolean {
  return keys.every((key) => {
    const value = getEnvValue(key);
    return typeof value === 'string' && value.length > 0;
  });
}

/**
 * Persists credentials to the writable `.env.local` and mirrors them into
 * `process.env` so the change takes effect without restarting the app.
 */
export function setEnvValues(updates: Record<string, string>, sourceDir?: string): string {
  Object.keys(updates).forEach((key) => {
    const val = updates[key];
    if (val === undefined || val === null) return;
    process.env[key] = String(val);
  });

  const targetDir = sourceDir || writableRoot();
  const envPath = path.join(targetDir, ENV_FILE_NAME);

  let content = '';
  try {
    if (fs.existsSync(envPath)) content = fs.readFileSync(envPath, 'utf8');
  } catch (_) {}

  const seen = new Set<string>();
  const lines = content.split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return line;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) return line;
    const key = trimmed.substring(0, eqIdx).trim();
    if (!(key in updates)) return line;
    seen.add(key);
    // Quote values containing whitespace or '#' so the parser round-trips them.
    const next = updates[key];
    const needsQuotes = /[\s#]/.test(next);
    return `${key}=${needsQuotes ? `"${next.replace(/"/g, '\\"')}"` : next}`;
  });

  Object.keys(updates).forEach((key) => {
    if (seen.has(key)) return;
    const next = updates[key];
    if (next === undefined || next === null) return;
    lines.push(`${key}=${next}`);
  });

  try {
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(envPath, lines.join('\n'), 'utf8');
  } catch (err: any) {
    // The in-memory values above are still applied, so a read-only filesystem
    // degrades to "works until restart" rather than "silently unconfigured".
    console.warn(`[Credentials] Could not persist to ${envPath}: ${err?.message}`);
  }

  return envPath;
}

/**
 * Locates a bundled non-secret config file (e.g. `src/lib/smtp-config.json`)
 * across every known root, since `process.cwd()` is unreliable on the desktop.
 */
export function resolveAppFile(...segments: string[]): string | null {
  for (const root of candidateRoots()) {
    const candidate = path.join(root, ...segments);
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch (_) {}
  }
  return null;
}
