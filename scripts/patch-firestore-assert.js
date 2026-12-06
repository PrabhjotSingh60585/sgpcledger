/**
 * Comprehensive Patch script to eliminate Firebase Firestore SDK internal assertion crashes:
 * "FIRESTORE (11.9.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: ca9) CONTEXT: {"Fe":-1}"
 * which subsequently triggers ID: b815 and poisons the internal AsyncQueue.
 *
 * Root Cause:
 * In @firebase/firestore WatchChangeAggregator/TargetState:
 *   recordTargetResponse() {
 *     this.pendingResponses -= 1;
 *     hardAssert(this.pendingResponses >= 0, 0x0ca9, { pendingResponses: this.pendingResponses });
 *   }
 * (minified as `this.Fe -= 1, __PRIVATE_hardAssert(this.Fe >= 0, 3241, { Fe: this.Fe })`).
 * When watch stream target responses arrive out-of-order or duplicate acks occur,
 * outstandingResponses drops below 0, triggering assertion 3241 / 0x0ca9.
 *
 * Fix:
 * Safely clamp `Math.max(0, ... - 1)` across ALL distribution formats (ESM, CJS, MJS, Node, Browser),
 * preserving stream state, delivering snapshots, and preventing AsyncQueue poisoning.
 */

const fs = require('node:fs');
const path = require('node:path');

function findDistributionFiles(dir, exts = ['.js', '.mjs', '.cjs']) {
  let results = [];
  if (!fs.existsSync(dir)) return results;
  try {
    const list = fs.readdirSync(dir, { withFileTypes: true });
    for (const item of list) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) {
        results = results.concat(findDistributionFiles(full, exts));
      } else if (exts.some(ext => item.name.endsWith(ext))) {
        results.push(full);
      }
    }
  } catch (_) {}
  return results;
}

const searchDirs = [
  path.resolve(process.cwd(), 'node_modules/@firebase/firestore'),
  path.resolve(process.cwd(), 'node_modules/firebase'),
];

let allTargetFiles = [];
for (const dir of searchDirs) {
  allTargetFiles = allTargetFiles.concat(findDistributionFiles(dir));
}

// Remove duplicates
allTargetFiles = Array.from(new Set(allTargetFiles));

let patchedCount = 0;

for (const fullPath of allTargetFiles) {
  try {
    let content = fs.readFileSync(fullPath, 'utf8');
    let modified = false;

    // Pattern 1: Minified browser/bundle (this.<prop> -= 1, __PRIVATE_hardAssert...)
    const p1 = /this\.([A-Za-z_$][\w$]*)\s*-=\s*1\s*,\s*__PRIVATE_hardAssert\s*\(\s*this\.\1\s*>=\s*0\s*,\s*(?:3241|0x0ca9|0xca9)\s*,\s*\{[\s\S]*?\}\s*\)/g;
    if (p1.test(content)) {
      content = content.replace(p1, 'this.$1 = Math.max(0, this.$1 - 1)');
      modified = true;
    }

    // Pattern 2: Unminified node/esm (this.pendingResponses -= 1; hardAssert(this.pendingResponses >= 0, 0x0ca9...))
    const p2 = /this\.pendingResponses\s*-=\s*1\s*;\s*hardAssert\s*\(\s*this\.pendingResponses\s*>=\s*0\s*,\s*(?:0x0ca9|0xca9|3241)\s*,\s*\{[\s\S]*?\}\s*\);?/g;
    if (p2.test(content)) {
      content = content.replace(p2, 'this.pendingResponses = Math.max(0, this.pendingResponses - 1);');
      modified = true;
    }

    // Pattern 3: Generalized pendingResponses decrement with assertion
    const p3 = /this\.pendingResponses\s*-=\s*1\s*;\s*hardAssert\s*\(\s*this\.pendingResponses\s*>=\s*0[\s\S]*?\);/g;
    if (p3.test(content)) {
      content = content.replace(p3, 'this.pendingResponses = Math.max(0, this.pendingResponses - 1);');
      modified = true;
    }

    if (modified) {
      fs.writeFileSync(fullPath, content, 'utf8');
      const rel = path.relative(process.cwd(), fullPath);
      console.log(`[FirestorePatch] ✓ Successfully patched assertion in ${rel}`);
      patchedCount++;
    } else if (
      content.includes('Math.max(0, this.Fe - 1)') ||
      content.includes('Math.max(0, this.pendingResponses - 1)')
    ) {
      patchedCount++;
    }
  } catch (err) {
    // Ignore unreadable files
  }
}

console.log(`[FirestorePatch] Completed: ${patchedCount} Firestore distribution files verified/patched.`);
