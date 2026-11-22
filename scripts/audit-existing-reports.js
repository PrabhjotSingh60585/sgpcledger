const fs = require('fs');
const path = require('path');

const registryFile = path.resolve(__dirname, '../src/lib/report-designer/report-registry.ts');
const content = fs.readFileSync(registryFile, 'utf8');

const regex = /id:\s*'([a-zA-Z0-9_-]+)',\s*moduleId:\s*'([a-zA-Z0-9_-]+)',[\s\S]*?title:\s*'([^']+)'/g;
let m;
const existingReports = [];
while ((m = regex.exec(content)) !== null) {
  existingReports.push({ id: m[1], moduleId: m[2], title: m[3] });
}

console.log('Total Existing Reports in Registry:', existingReports.length);
existingReports.forEach((r, i) => {
  console.log(`${(i + 1).toString().padStart(2, ' ')}. [${r.moduleId}] ${r.id} -> ${r.title}`);
});

fs.writeFileSync(path.join(__dirname, 'existing-reports-list.json'), JSON.stringify(existingReports, null, 2), 'utf8');
