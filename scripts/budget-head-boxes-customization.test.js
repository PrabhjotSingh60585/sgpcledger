const test = require('node:test');
const assert = require('node:assert/strict');

// Model the 5-box visibility and language logic from budget-builder-grid.tsx
const DEFAULT_VISIBLE_BOXES = {
  punjabiName: true,
  englishName: true,
  headCode: true,
  subCategory: true,
  notes: true,
};

function createBoxManager(initialBoxes = DEFAULT_VISIBLE_BOXES, initialLang = 'both') {
  let visibleBoxes = { ...initialBoxes };
  let languageMode = initialLang;
  const undoStack = [];

  const pushUndoState = (desc) => {
    undoStack.unshift({
      boxes: { ...visibleBoxes },
      langMode: languageMode,
      actionDescription: desc,
    });
    if (undoStack.length > 20) undoStack.pop();
  };

  const setLanguageMode = (mode) => {
    pushUndoState(`Switched to ${mode}`);
    languageMode = mode;
    if (mode === 'punjabi') {
      visibleBoxes.punjabiName = true;
      visibleBoxes.englishName = false;
    } else if (mode === 'english') {
      visibleBoxes.punjabiName = false;
      visibleBoxes.englishName = true;
    } else {
      visibleBoxes.punjabiName = true;
      visibleBoxes.englishName = true;
    }
  };

  const hideBox = (key) => {
    if (key === 'punjabiName' && !visibleBoxes.englishName && !visibleBoxes.headCode) {
      throw new Error('At least one identifier must remain visible.');
    }
    if (key === 'englishName' && !visibleBoxes.punjabiName && !visibleBoxes.headCode) {
      throw new Error('At least one identifier must remain visible.');
    }

    pushUndoState(`Hidden ${key}`);
    visibleBoxes[key] = false;

    if (!visibleBoxes.englishName && visibleBoxes.punjabiName) languageMode = 'punjabi';
    else if (!visibleBoxes.punjabiName && visibleBoxes.englishName) languageMode = 'english';
    else if (visibleBoxes.punjabiName && visibleBoxes.englishName) languageMode = 'both';
    else languageMode = 'custom';
  };

  const toggleBox = (key) => {
    if (visibleBoxes[key]) {
      hideBox(key);
    } else {
      pushUndoState(`Restored ${key}`);
      visibleBoxes[key] = true;
      if (visibleBoxes.punjabiName && visibleBoxes.englishName) languageMode = 'both';
      else if (visibleBoxes.punjabiName && !visibleBoxes.englishName) languageMode = 'punjabi';
      else if (!visibleBoxes.punjabiName && visibleBoxes.englishName) languageMode = 'english';
    }
  };

  const undoDelete = () => {
    if (undoStack.length === 0) return false;
    const top = undoStack.shift();
    visibleBoxes = { ...top.boxes };
    languageMode = top.langMode;
    return true;
  };

  const restoreAll = () => {
    pushUndoState('Restored all 5 boxes');
    visibleBoxes = {
      punjabiName: true,
      englishName: true,
      headCode: true,
      subCategory: true,
      notes: true,
    };
    languageMode = 'both';
  };

  const getVisibleCount = () => Object.values(visibleBoxes).filter(Boolean).length;

  return {
    getBoxes: () => ({ ...visibleBoxes }),
    getLangMode: () => languageMode,
    getUndoStack: () => [...undoStack],
    getVisibleCount,
    setLanguageMode,
    hideBox,
    toggleBox,
    undoDelete,
    restoreAll,
  };
}

test('1. Default state shows all 5 boxes in both languages', () => {
  const manager = createBoxManager();
  assert.equal(manager.getVisibleCount(), 5);
  const boxes = manager.getBoxes();
  assert.equal(boxes.punjabiName, true);
  assert.equal(boxes.englishName, true);
  assert.equal(boxes.headCode, true);
  assert.equal(boxes.subCategory, true);
  assert.equal(boxes.notes, true);
  assert.equal(manager.getLangMode(), 'both');
});

test('2. Language Mode Punjabi Only hides English Name box', () => {
  const manager = createBoxManager();
  manager.setLanguageMode('punjabi');
  const boxes = manager.getBoxes();
  assert.equal(boxes.punjabiName, true);
  assert.equal(boxes.englishName, false);
  assert.equal(boxes.headCode, true);
  assert.equal(manager.getVisibleCount(), 4);
  assert.equal(manager.getLangMode(), 'punjabi');
});

test('3. Language Mode English Only hides Punjabi Name box', () => {
  const manager = createBoxManager();
  manager.setLanguageMode('english');
  const boxes = manager.getBoxes();
  assert.equal(boxes.punjabiName, false);
  assert.equal(boxes.englishName, true);
  assert.equal(boxes.headCode, true);
  assert.equal(manager.getVisibleCount(), 4);
  assert.equal(manager.getLangMode(), 'english');
});

test('4. Hide individual boxes (Notes and Subcategory)', () => {
  const manager = createBoxManager();
  manager.hideBox('notes');
  assert.equal(manager.getBoxes().notes, false);
  assert.equal(manager.getVisibleCount(), 4);

  manager.hideBox('subCategory');
  assert.equal(manager.getBoxes().subCategory, false);
  assert.equal(manager.getVisibleCount(), 3);
});

test('5. Undo Delete restores previously hidden/deleted box', () => {
  const manager = createBoxManager();
  assert.equal(manager.getVisibleCount(), 5);

  manager.hideBox('notes');
  assert.equal(manager.getBoxes().notes, false);
  assert.equal(manager.getVisibleCount(), 4);
  assert.equal(manager.getUndoStack().length, 1);

  const undid = manager.undoDelete();
  assert.equal(undid, true);
  assert.equal(manager.getBoxes().notes, true);
  assert.equal(manager.getVisibleCount(), 5);
  assert.equal(manager.getUndoStack().length, 0);
});

test('6. Multi-step Undo Delete restores sequential box deletions', () => {
  const manager = createBoxManager();
  manager.hideBox('notes');
  manager.hideBox('subCategory');
  manager.setLanguageMode('punjabi'); // hides englishName

  assert.equal(manager.getVisibleCount(), 2); // only punjabiName & headCode
  assert.equal(manager.getUndoStack().length, 3);

  // Undo 1: restores englishName
  manager.undoDelete();
  assert.equal(manager.getBoxes().englishName, true);
  assert.equal(manager.getVisibleCount(), 3);

  // Undo 2: restores subCategory
  manager.undoDelete();
  assert.equal(manager.getBoxes().subCategory, true);
  assert.equal(manager.getVisibleCount(), 4);

  // Undo 3: restores notes
  manager.undoDelete();
  assert.equal(manager.getBoxes().notes, true);
  assert.equal(manager.getVisibleCount(), 5);
});

test('7. Restore All 5 Boxes resets all boxes to visible and language to both', () => {
  const manager = createBoxManager();
  manager.setLanguageMode('punjabi');
  manager.hideBox('notes');
  manager.hideBox('headCode');
  assert.equal(manager.getVisibleCount(), 2);

  manager.restoreAll();
  assert.equal(manager.getVisibleCount(), 5);
  assert.equal(manager.getLangMode(), 'both');
  const boxes = manager.getBoxes();
  assert.equal(boxes.punjabiName, true);
  assert.equal(boxes.englishName, true);
  assert.equal(boxes.headCode, true);
  assert.equal(boxes.subCategory, true);
  assert.equal(boxes.notes, true);
});

test('8. Safety Guard: Prevents hiding all identifying names/code', () => {
  const manager = createBoxManager();
  manager.hideBox('headCode');
  manager.hideBox('englishName');
  // Attempting to hide punjabiName now should throw because englishName & headCode are already hidden
  assert.throws(() => {
    manager.hideBox('punjabiName');
  }, /At least one identifier must remain visible/);
});

