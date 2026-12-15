/**
 * Branch dashboard login regression: a stable Firestore reference must rebind
 * when the authenticated cache identity changes. No live Firebase required.
 * Run with Node 24: node --test scripts/branch-login-cache-scope.test.js
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { stripTypeScriptTypes } = require('node:module');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// These hook modules contain no JSX. Strip TypeScript and supply only their
// dependencies so the real hook implementations can be exercised offline.
function load(file, exported, deps = {}) {
  let js = stripTypeScriptTypes(read(file));
  js = js.replace(/^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];$/gm,
    (_, binding, name) => 'const ' +
      binding.replace(/^\* as /, '') + ' = require(' + JSON.stringify(name) + ');');
  js = js.replace(/^export\s+(?=(?:function|const|class)\b)/gm, '');
  const module = { exports: {} };
  new Function('require', 'module', js + '\nmodule.exports = {' + exported.join(',') + '};')(
    (name) => {
      assert.ok(Object.hasOwn(deps, name), 'Unexpected dependency: ' + name);
      return deps[name];
    }, module);
  return module.exports;
}

function hookHarness() {
  let slots = [], index = 0, pending = [], dirty = false;
  const next = () => index++;
  const same = (a, b) => a && b && a.length === b.length &&
    a.every((value, i) => Object.is(value, b[i]));
  const react = {
    useState(initial) {
      const i = next();
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], (update) => {
        slots[i] = typeof update === 'function' ? update(slots[i]) : update;
        dirty = true;
      }];
    },
    useRef(initial) {
      const i = next();
      if (!(i in slots)) slots[i] = { current: initial };
      return slots[i];
    },
    useMemo(factory, deps) {
      const i = next();
      if (!same(slots[i]?.deps, deps)) slots[i] = { deps, value: factory() };
      return slots[i].value;
    },
    useEffect(effect, deps) {
      const i = next();
      if (!same(slots[i]?.deps, deps)) pending.push(() => {
        slots[i]?.cleanup?.();
        slots[i] = { deps, cleanup: effect() };
      });
    },
    useSyncExternalStore(subscribe, getSnapshot) {
      react.useEffect(() => subscribe(() => { dirty = true; }), [subscribe]);
      return getSnapshot();
    },
  };
  return {
    react,
    get dirty() { return dirty; },
    render(fn) {
      index = 0; pending = []; dirty = false;
      const result = fn();
      pending.forEach((effect) => effect());
      return result;
    },
  };
}

const identityFile = 'src/firebase/firestore/cache-identity.ts';
function identityModule() {
  return load(identityFile, ['getCacheScopeToken', 'setCachePrincipal', 'subscribeCacheScope', 'bumpCacheGeneration']);
}

test('temporarily missing profile preserves permission epoch, and new user resets it', () => {
  const identity = identityModule();
  let notifications = 0;
  const unsubscribe = identity.subscribeCacheScope(() => notifications++);
  identity.setCachePrincipal('branch-A');
  identity.setCachePrincipal('branch-A', 'branch');
  const verified = identity.getCacheScopeToken();
  identity.setCachePrincipal('branch-A', undefined);
  assert.equal(identity.getCacheScopeToken(), verified);
  assert.equal(notifications, 2);
  identity.setCachePrincipal('branch-B');
  assert.match(identity.getCacheScopeToken(), /^branch-B\|1\|/);
  unsubscribe();
  identity.bumpCacheGeneration();
  assert.equal(notifications, 3);
  const layout = read('src/app/dashboard/layout.tsx');
  assert.match(layout, /const permissionEpoch = currentUserProfile[\s\S]*?: undefined;\s*setCachePrincipal\(currentUser\?\.uid, permissionEpoch\)/);
});

for (const kind of ['doc', 'collection']) {
  test(kind + ' listener rebinds after login and ignores callbacks from old scope', () => {
    const identity = identityModule();
    const harness = hookHarness();
    const listeners = [];
    const ref = {
      type: 'collection', path: kind === 'doc' ? 'users/branch-A' : 'students',
      __memo: true,
      firestore: { _databaseId: { projectId: 'test', database: '(default)' } },
    };
    const snapshot = (name) => kind === 'doc'
      ? { exists: () => true, data: () => ({ name }), id: 'branch-A' }
      : { docs: [{ data: () => ({ name }), id: 'student-A' }] };
    const nameOf = (data) => kind === 'doc' ? data?.name : data?.[0]?.name;
    const exportName = kind === 'doc' ? 'useDoc' : 'useCollection';
    const hook = load('src/firebase/firestore/use-' + kind + '.tsx', [exportName], {
      react: harness.react,
      'firebase/firestore': { onSnapshot: (_ref, _options, onNext) => {
        const listener = { onNext, unsubscribed: false };
        listeners.push(listener);
        return () => { listener.unsubscribed = true; };
      } },
      '@/firebase/error-emitter': { errorEmitter: { emit() {} } },
      '@/firebase/errors': { FirestorePermissionError: class extends Error {} },
      './cache-identity': identity,
    })[exportName];
    const render = () => harness.render(() => hook(ref));
    assert.equal(render().isLoading, true);
    listeners[0].onNext(snapshot('old'));
    assert.equal(nameOf(render().data), 'old');

    identity.setCachePrincipal('branch-A', 'branch');
    assert.equal(harness.dirty, true, 'scope change must trigger render');
    listeners[0].onNext(snapshot('late old'));
    const loading = render();
    assert.equal(loading.data, null);
    assert.equal(loading.isLoading, true);
    assert.equal(listeners.length, 2, 'same reference must get a new listener');
    listeners[1].onNext(snapshot('current'));
    assert.equal(nameOf(render().data), 'current');
    assert.equal(render().isLoading, false);

    // A momentary profile gap during the permission transition must not restart it.
    identity.setCachePrincipal('branch-A');
    assert.equal(harness.dirty, false);
    assert.equal(nameOf(render().data), 'current');
    assert.equal(listeners.length, 2);

    // Cache refresh also needs a new snapshot even with a stable reference.
    identity.bumpCacheGeneration();
    assert.equal(render().isLoading, true);
    assert.equal(listeners.length, 3);
    listeners[2].onNext(snapshot('fresh'));
    assert.equal(nameOf(render().data), 'fresh');
    assert.equal(render().isLoading, false);
  });
}
