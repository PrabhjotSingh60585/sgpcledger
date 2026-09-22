const fs = require('fs');
const path = require('path');

function walk(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(function(file) {
        file = path.join(dir, file);
        const stat = fs.statSync(file);
        if (stat && stat.isDirectory()) {
            results = results.concat(walk(file));
        } else {
            if (file.endsWith('.tsx') || file.endsWith('.ts')) {
                results.push(file);
            }
        }
    });
    return results;
}

const files = walk('src');
let changed = 0;

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    
    // Replace ", ," with ","
    let newContent = content.replace(/,\s*,/g, ',');
    
    if (newContent !== content) {
        fs.writeFileSync(file, newContent, 'utf8');
        console.log(`Fixed ${file}`);
        changed++;
    }
});

console.log(`Fixed ${changed} files.`);
