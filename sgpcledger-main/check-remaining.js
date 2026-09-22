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
        
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].includes('await generateSecurePdf')) {
                // look backwards for the function declaration
                let foundAsync = false;
                for (let j = i; j >= 0 && j >= i - 30; j--) {
                    if (lines[j].includes('async ')) {
                        foundAsync = true;
                        break;
                    }
                }
                if (!foundAsync) {
                    console.log('Unfixed in:', file);
                    for (let j = Math.max(0, i - 15); j <= i; j++) {
                        console.log(j+1 + ':', lines[j]);
                    }
                    console.log('----------------');
                }
            }
        }
    }
});

