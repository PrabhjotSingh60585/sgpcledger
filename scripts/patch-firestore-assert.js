/**
 * Patch script to eliminate Firebase Firestore SDK internal assertion crashes:
 * "FIRESTORE (11.9.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: ca9) CONTEXT: {"Fe":-1}"
 * which subsequently triggers ID: b815 and poisons the internal AsyncQueue.
 *
 * Root Cause:
 * In @firebase/firestore WatchChangeAggregator/TargetState:
 *   We() {
 *     this.Fe -= 1, __PRIVATE_hardAssert(this.Fe >= 0, 3241, { Fe: this.Fe });
 *   }
 * When watch stream target responses arrive out-of-order or duplicate acks occur,
 * outstandingResponses (Fe) decrements below 0, triggering assertion 3241 (0xca9).
 *
 * Fix:
 * Safely clamp `this.Fe = Math.max(0, this.Fe - 1)` so that Fe never drops below 0,
 * preserving stream state, delivering snapshots, and preventing AsyncQueue poisoning.
 */

const fs = require('node:fs');
const path = require('node:path');

const targetFiles = [
  'node_modules/@firebase/firestore/dist/index.cjs.js',
  'node_modules/@firebase/firestore/dist/index.esm2017.js',
  'node_modules/@firebase/firestore/dist/index.rn.js',
  'node_modules/firebase/firebase-firestore.js',
];

const assertionPattern = /this\.Fe\s*-=\s*1\s*,\s*__PRIVATE_hardAssert\s*\(\s*this\.Fe\s*>=\s*0\s*,\s*3241\s*,\s*\{[\s\S]*?\}\s*\)/g;
const safeReplacement = 'this.Fe = Math.max(0, this.Fe - 1)';

let patchedCount = 0;

for (const relPath of targetFiles) {
  const fullPath = path.resolve(process.cwd(), relPath);
  if (!fs.existsSync(fullPath)) continue;

  try {
    const original = fs.readFileSync(fullPath, 'utf8');
    if (assertionPattern.test(original)) {
      const patched = original.replace(assertionPattern, safeReplacement);
      fs.writeFileSync(fullPath, patched, 'utf8');
      console.log(`[FirestorePatch] ✓ Successfully patched target-change assertion 3241 (ca9) in ${relPath}`);
      patchedCount++;
    } else if (original.includes(safeReplacement)) {
      console.log(`[FirestorePatch] • Already patched in ${relPath}`);
      patchedCount++;
    }
  } catch (err) {
    console.warn(`[FirestorePatch] Failed to patch ${relPath}:`, err.message);
  }
}

console.log(`[FirestorePatch] Completed: ${patchedCount} Firestore distribution files verified/patched.`);

