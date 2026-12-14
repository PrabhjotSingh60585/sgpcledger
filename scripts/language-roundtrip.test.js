const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { stripTypeScriptTypes } = require('node:module');

const read = path => fs.readFileSync(path, 'utf8');
const asModule = source => 'data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(source));
const dictionaryURL = asModule(read('src/lib/i18n/punjabi-dictionary.ts'));
const translatorModule = import(asModule(read('src/lib/i18n/punjabi-dom-translator.ts').replace("'./punjabi-dictionary'", JSON.stringify(dictionaryURL))));

// A dependency-free DOM fixture exercises actual translator methods and mutation delivery.
class ElementFixture {
  constructor(tagName, attrs = {}) {
    this.tagName = tagName; this.nodeType = 1;
    this.attributes = new Map(Object.entries(attrs)); this.children = [];
    this.parentElement = null; this.isConnected = true;
  }
  append(node) { node.parentElement = this; this.children.push(node); return node; }
  getAttribute(key) { return this.attributes.get(key) ?? null; }
  hasAttribute(key) { return this.attributes.has(key); }
  setAttribute(key, value) { this.attributes.set(key, value); }
  removeAttribute(key) { this.attributes.delete(key); }
  descendants() { return this.children.flatMap(n => n instanceof ElementFixture ? [n, ...n.descendants()] : [n]); }
  querySelectorAll(selector) {
    const names = selector.match(/\[[^\]]+\]/g).map(s => s.slice(1, -1));
    return this.descendants().filter(n => n instanceof ElementFixture && names.some(name => n.hasAttribute(name)));
  }
}
class TextFixture {
  constructor(value) { this.nodeType = 3; this.nodeValue = value; this.parentElement = null; this.isConnected = true; }
}
class ObserverFixture {
  static latest;
  constructor(callback) { this.callback = callback; ObserverFixture.latest = this; }
  observe() {}
  disconnect() {}
  takeRecords() { return []; }
  emit(...records) { this.callback(records); }
}
function fixture() {
  const body = new ElementFixture('BODY');
  global.Element = ElementFixture;
  global.Node = { TEXT_NODE: 3 };
  global.NodeFilter = { SHOW_TEXT: 4 };
  global.MutationObserver = ObserverFixture;
  global.document = { body, createTreeWalker(root) {
    const nodes = (root.descendants?.() || []).filter(n => n instanceof TextFixture);
    let index = 0; return { nextNode: () => nodes[index++] || null };
  } };
  return body;
}
const textMutation = target => ({ type: 'characterData', target });
const attrMutation = (target, attributeName) => ({ type: 'attributes', target, attributeName });
const addedMutation = (...addedNodes) => ({ type: 'childList', addedNodes });

test('English → Punjabi → English repeatedly restores the latest React labels, not initial snapshots', async () => {
  const { PunjabiDomTranslator } = await translatorModule;
  const body = fixture();
  const label = body.append(new ElementFixture('BUTTON', { title: 'Save', 'aria-label': 'Save' }));
  const text = label.append(new TextFixture('Save'));
  const translator = new PunjabiDomTranslator();
  for (let cycle = 0; cycle < 3; cycle++) {
    translator.enable();
    assert.equal(text.nodeValue, cycle === 0 ? 'ਸੁਰੱਖਿਅਤ ਕਰੋ' : 'ਸੋਧੋ');
    assert.equal(label.getAttribute('title'), cycle === 0 ? 'ਸੁਰੱਖਿਅਤ ਕਰੋ' : 'ਸੋਧੋ');
    text.nodeValue = 'Edit'; label.setAttribute('title', 'Edit');
    ObserverFixture.latest.emit(textMutation(text), attrMutation(label, 'title'));
    assert.equal(text.nodeValue, 'ਸੋਧੋ');
    assert.equal(label.getAttribute('title'), 'ਸੋਧੋ');
    translator.disable();
    assert.equal(text.nodeValue, 'Edit');
    assert.equal(label.getAttribute('title'), 'Edit');
    assert.equal(label.getAttribute('aria-label'), 'Save');
  }
});

test('new slides, dialogs, placeholders and dynamic text restore correctly; explicit translations are not overwritten', async () => {
  const { PunjabiDomTranslator } = await translatorModule;
  const body = fixture();
  const direct = body.append(new ElementFixture('SPAN')).append(new TextFixture('ਸੰਸਥਾ'));
  const control = body.append(new ElementFixture('INPUT', { placeholder: 'Search', value: 'Save' }));
  const translator = new PunjabiDomTranslator();
  translator.enable();
  assert.equal(control.getAttribute('placeholder'), 'ਖੋਜੋ');
  assert.equal(control.getAttribute('value'), 'Save');
  const dialog = body.append(new ElementFixture('DIV'));
  const text = dialog.append(new TextFixture('Fee Management'));
  ObserverFixture.latest.emit(addedMutation(dialog));
  assert.equal(text.nodeValue, 'ਫੀਸ ਪ੍ਰਬੰਧਨ');
  text.nodeValue = 'Attendance'; // React changes immediately before switching
  direct.nodeValue = 'Institution';
  control.removeAttribute('placeholder');
  translator.disable();
  assert.equal(text.nodeValue, 'Attendance');
  assert.equal(direct.nodeValue, 'Institution');
  assert.equal(control.getAttribute('placeholder'), null);
});

test('opt-outs, editable fields and implicit option values remain unchanged', async () => {
  const { PunjabiDomTranslator } = await translatorModule;
  const body = fixture();
  const skipped = body.append(new ElementFixture('DIV', { 'data-no-translate': 'true' }));
  const original = skipped.append(new TextFixture('Save'));
  const option = body.append(new ElementFixture('OPTION')).append(new TextFixture('Paid'));
  const editable = body.append(new ElementFixture('DIV', { contenteditable: 'true' })).append(new TextFixture('Name'));
  const translator = new PunjabiDomTranslator();
  translator.enable();
  assert.equal(original.nodeValue, 'Save');
  assert.equal(option.nodeValue, 'Paid');
  assert.equal(editable.nodeValue, 'Name');
  translator.disable();
});

test('all fifteen NextGen labels have Punjabi translations and numeric identifiers are preserved', async () => {
  const { translateTextToPunjabi } = await import(dictionaryURL);
  for (const label of ['Visual Workflow Builder', 'No-Code App Builder', 'Institutional Simulation Lab',
    'AI Document Scanner', 'Multilingual Voice Commands', 'Central Procurement Marketplace',
    'Digital Maintenance Desk', 'QR Asset Management', 'Regulatory Compliance Centre',
    'Digital Contract Management', 'Infrastructure Project Management', 'Institutional Benchmarking',
    'Digital Knowledge Centre', 'Internal Communication Hub', 'Alumni & Career Network']) {
    assert.match(translateTextToPunjabi(label), /[\u0A00-\u0A7F]/, label);
  }
  assert.equal(translateTextToPunjabi('00012'), '00012');
  assert.equal(translateTextToPunjabi('school@example.com'), 'school@example.com');
});
