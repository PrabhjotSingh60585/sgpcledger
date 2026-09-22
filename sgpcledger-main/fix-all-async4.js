const fs = require('fs');
const path = require('path');

function walk(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(file => {
        file = path.join(dir, file);
        const stat = fs.statSync(file);
        if (stat && stat.isDirectory()) {
            results = results.concat(walk(file));
        } else {
            if (file.endsWith('.ts') || file.endsWith('.tsx')) {
                results.push(file);
            }
        }
    });
    return results;
}

const files = walk('./src');

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    if (content.includes('await generateSecurePdf')) {
        let lines = content.split('\n');
        let changed = false;
        
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].includes('await generateSecurePdf')) {
                // look backwards for the function declaration
                for (let j = i; j >= 0; j--) {
                    if (lines[j].includes('const handle') || lines[j].includes('const download') || lines[j].includes('const export') || lines[j].includes('const generate')) {
                        if (!lines[j].includes('async')) {
                            lines[j] = lines[j].replace(' = (', ' = async (');
                            lines[j] = lines[j].replace('() =>', 'async () =>');
                            changed = true;
                            console.log('Fixed:', file, 'line:', j+1, lines[j].trim());
                        }
                        break;
                    }
                    if (lines[j].match(/const \w+ = \([^)]*\) => \{/)) {
                        if (!lines[j].includes('async')) {
                            lines[j] = lines[j].replace(' = (', ' = async (');
                            changed = true;
                            console.log('Fixed regex:', file, 'line:', j+1, lines[j].trim());
                        }
                        break;
                    }
                }
            }
        }
        if (changed) {
            fs.writeFileSync(file, lines.join('\n'), 'utf8');
        }
    }
});
console.log('Done');

