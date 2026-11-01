const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { jsPDF } = require('jspdf');
require('jspdf-autotable');

test('Punjabi Gurmukhi Fonts Installation & PDF Rendering Verification', async (t) => {
  const fontsDir = path.resolve(__dirname, '../public/fonts');

  await t.test('1. Verify static TTF font files exist in public/fonts', () => {
    const requiredFonts = [
      'raavi.ttf',
      'raavib.ttf',
      'NotoSansGurmukhi-Static-Regular.ttf',
      'NotoSansGurmukhi-Static-Bold.ttf'
    ];
    for (const file of requiredFonts) {
      const fullPath = path.join(fontsDir, file);
      assert.ok(fs.existsSync(fullPath), `Font file ${file} must exist`);
      const stat = fs.statSync(fullPath);
      assert.ok(stat.size > 20000, `Font file ${file} must be a valid font binary (>20KB), got ${stat.size} bytes`);
    }
  });

  await t.test('2. Verify jsPDF can load and render Raavi in normal, bold, italic, and bolditalic', () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const raaviReg = fs.readFileSync(path.join(fontsDir, 'raavi.ttf')).toString('base64');
    const raaviBld = fs.readFileSync(path.join(fontsDir, 'raavib.ttf')).toString('base64');

    doc.addFileToVFS('Raavi.ttf', raaviReg);
    doc.addFont('Raavi.ttf', 'Raavi', 'normal');
    doc.addFont('Raavi.ttf', 'Raavi', 'italic');

    doc.addFileToVFS('Raavi-Bold.ttf', raaviBld);
    doc.addFont('Raavi-Bold.ttf', 'Raavi', 'bold');
    doc.addFont('Raavi-Bold.ttf', 'Raavi', 'bolditalic');

    // Test bold invocation heading (from user screenshot)
    doc.setFont('Raavi', 'bold');
    doc.setFontSize(13);
    doc.text('ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥', 100, 50);

    // Test bold signature block labels (from user screenshot)
    const sigTitles = [
      'ਤਿਆਰ ਕਰਤਾ (ਲੇਖਾਕਾਰ)',
      'ਪੜਤਾਲ ਕਰਤਾ (ਪ੍ਰਿੰਸੀਪਲ / ਮੈਨੇਜਰ)',
      'ਆਡਿਟ ਸ਼ਾਖਾ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ)',
      'ਪ੍ਰਵਾਨਗੀ (ਡਾਇਰੈਕਟਰ / ਸਕੱਤਰ ਸਾਹਿਬ)'
    ];
    sigTitles.forEach((title, idx) => {
      doc.text(title, 100, 100 + idx * 30);
    });

    const output = doc.output();
    assert.ok(output.length > 5000, 'PDF output must be non-empty');
  });

  await t.test('3. Verify Noto Sans Gurmukhi static bold & regular in jsPDF', () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const notoReg = fs.readFileSync(path.join(fontsDir, 'NotoSansGurmukhi-Static-Regular.ttf')).toString('base64');
    const notoBld = fs.readFileSync(path.join(fontsDir, 'NotoSansGurmukhi-Static-Bold.ttf')).toString('base64');

    doc.addFileToVFS('NotoSansGurmukhi.ttf', notoReg);
    doc.addFont('NotoSansGurmukhi.ttf', 'NotoSansGurmukhi', 'normal');

    doc.addFileToVFS('NotoSansGurmukhi-Bold.ttf', notoBld);
    doc.addFont('NotoSansGurmukhi-Bold.ttf', 'NotoSansGurmukhi', 'bold');

    doc.setFont('NotoSansGurmukhi', 'bold');
    doc.text('ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ', 100, 50);
    doc.setFont('NotoSansGurmukhi', 'normal');
    doc.text('ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ', 100, 80);

    const output = doc.output();
    assert.ok(output.length > 5000, 'PDF output must be non-empty');
  });

  await t.test('4. Verify CSS & Tailwind configure Gurmukhi fonts', () => {
    const globalsCss = fs.readFileSync(path.resolve(__dirname, '../src/app/globals.css'), 'utf8');
    const tailwindCfg = fs.readFileSync(path.resolve(__dirname, '../tailwind.config.ts'), 'utf8');

    assert.ok(globalsCss.includes("font-family: 'Raavi'"), 'globals.css must declare Raavi @font-face');
    assert.ok(globalsCss.includes("font-family: 'Noto Sans Gurmukhi'"), 'globals.css must declare Noto Sans Gurmukhi @font-face');
    assert.ok(tailwindCfg.includes("'Raavi'"), 'tailwind.config.ts must include Raavi in fontFamily');
    assert.ok(tailwindCfg.includes("'Noto Sans Gurmukhi'"), 'tailwind.config.ts must include Noto Sans Gurmukhi in fontFamily');
  });
});

