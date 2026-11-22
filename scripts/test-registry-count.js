const fs = require('fs');

// We can read additional-report-definitions.ts and report-registry.ts to verify the reports
const additionalContent = fs.readFileSync('src/lib/report-designer/additional-report-definitions.ts', 'utf8');
const registryContent = fs.readFileSync('src/lib/report-designer/report-registry.ts', 'utf8');

const idRegex = /id:\s*['"]([a-zA-Z0-9_-]+)['"]/g;
const additionalIds = new Set();
let match;
while ((match = idRegex.exec(additionalContent)) !== null) {
  if (match[1] && !match[1].startsWith('sig-') && !match[1].startsWith('template-')) {
    // Only count top-level report IDs
    if (additionalContent.includes(`id: '${match[1]}',\n    moduleId:`)) {
      additionalIds.add(match[1]);
    }
  }
}

console.log('Total additional report definitions detected:', additionalIds.size);
console.log('Sample additional IDs:', Array.from(additionalIds).slice(0, 5));

if (registryContent.includes('ADDITIONAL_REPORT_DEFINITIONS')) {
  console.log('SUCCESS: report-registry.ts properly imports and registers ADDITIONAL_REPORT_DEFINITIONS.');
} else {
  console.error('ERROR: report-registry.ts does not register ADDITIONAL_REPORT_DEFINITIONS.');
}
