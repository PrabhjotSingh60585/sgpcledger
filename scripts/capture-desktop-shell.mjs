import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronExe = process.env.SGPC_ELECTRON_EXE || path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
const smokeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sgpc-desktop-capture-'));
const mainFile = path.join(smokeDir, 'capture-desktop-main.js');
const outputDir = path.join(root, 'docs', 'ui-evidence');
const captureName = process.env.SGPC_CAPTURE_NAME || 'desktop-shell-6.0-after';
if (!/^[a-z0-9.-]+$/i.test(captureName) || captureName.includes('..')) throw new Error('SGPC_CAPTURE_NAME must be a simple filename without path segments');
const baseUrl = process.env.SGPC_CAPTURE_URL || 'http://127.0.0.1:3000';
const parsedBaseUrl = new URL(baseUrl);
if (parsedBaseUrl.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(parsedBaseUrl.hostname) || parsedBaseUrl.username || parsedBaseUrl.password || parsedBaseUrl.pathname !== '/' || parsedBaseUrl.search || parsedBaseUrl.hash) {
  throw new Error('SGPC_CAPTURE_URL must be a local loopback HTTP origin; the synthetic review session must not be sent externally');
}
const appOrigin = parsedBaseUrl.origin;
const loginUrlLiteral = JSON.stringify(`${appOrigin}/login/branch`);
const captureRoute = process.env.SGPC_CAPTURE_ROUTE || '/dashboard';
const captureUrl = new URL(captureRoute, appOrigin);
const isApprovedCaptureRoute = captureUrl.pathname === '/desktop-launcher' || captureUrl.pathname === '/dashboard' || captureUrl.pathname.startsWith('/dashboard/');
if (captureUrl.origin !== appOrigin || !isApprovedCaptureRoute) {
  throw new Error('SGPC_CAPTURE_ROUTE must be /desktop-launcher or a same-origin dashboard route');
}
const dashboardUrlLiteral = JSON.stringify(captureUrl.href);
const expectWorkspaceSemantics = process.env.SGPC_EXPECT_WORKSPACE_SEMANTICS !== '0';
const contextSmokeEnabled = process.env.SGPC_CAPTURE_CONTEXT_SMOKE === '1';
const captureWidth = Number(process.env.SGPC_CAPTURE_WIDTH || 1440);
const captureHeight = Number(process.env.SGPC_CAPTURE_HEIGHT || 900);
const captureSelector = process.env.SGPC_CAPTURE_SELECTOR || '';
const captureActivateSelector = process.env.SGPC_CAPTURE_ACTIVATE_SELECTOR || '';
const captureActivateTexts = (process.env.SGPC_CAPTURE_ACTIVATE_TEXTS || '').split('||').map((value) => value.trim()).filter(Boolean);
const captureActivateTabTexts = (process.env.SGPC_CAPTURE_ACTIVATE_TAB_TEXTS || '').split('||').map((value) => value.trim()).filter(Boolean);
const captureActivationDelayMs = Number(process.env.SGPC_CAPTURE_ACTIVATION_DELAY_MS || 600);
if (!Number.isInteger(captureActivationDelayMs) || captureActivationDelayMs < 0 || captureActivationDelayMs > 10000) {
  throw new Error('SGPC_CAPTURE_ACTIVATION_DELAY_MS must be an integer between 0 and 10000');
}
const captureProfileRole = process.env.SGPC_CAPTURE_PROFILE_ROLE || 'branch';
if (!['branch', 'principal', 'developer'].includes(captureProfileRole)) throw new Error('Capture profile role must be branch, principal, or developer');
if (!Number.isInteger(captureWidth) || captureWidth < 1024 || captureWidth > 3840 || !Number.isInteger(captureHeight) || captureHeight < 700 || captureHeight > 2160) {
  throw new Error('Capture viewport must be an integer width from 1024–3840 and height from 700–2160');
}
const contextSmokePreferences = {
  savedTabs: [
    { path: '/dashboard', label: 'Executive Dashboard', portalId: 'branch', branchId: 'desktop-ui-review-branch', financialYear: '2026-2027' },
    { path: '/dashboard/reports', label: 'Reports', portalId: 'branch', branchId: 'desktop-ui-review-branch', financialYear: '2025-2026' },
  ],
};
const outputFile = path.join(outputDir, `${captureName}.png`);
const outputManifest = path.join(outputDir, `${captureName}.json`);

if (!fs.existsSync(electronExe)) throw new Error(`Electron executable not found: ${electronExe}`);
fs.mkdirSync(smokeDir, { recursive: true });
fs.mkdirSync(outputDir, { recursive: true });

const preloadPath = path.join(root, 'preload.js').replace(/\\/g, '\\\\');
const outputPath = outputFile.replace(/\\/g, '\\\\');
fs.writeFileSync(mainFile, `
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
app.commandLine.appendSwitch('disable-gpu');
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: ${captureWidth},
    height: ${captureHeight},
    webPreferences: {
      preload: '${preloadPath}',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  await win.loadURL(${loginUrlLiteral});
  const profile = {
    uid: 'desktop-ui-review-user',
    email: 'desktop.review@example.test',
    displayName: 'Desktop UI Review',
    name: 'Desktop UI Review',
    role: ${JSON.stringify(captureProfileRole)},
    status: 'active',
    designation: 'Institution Administrator',
    branchId: 'desktop-ui-review-branch',
    twoFactorEnabled: false,
  };
  const session = JSON.stringify({ profile, timestamp: Date.now() });
  await win.webContents.executeJavaScript("sessionStorage.setItem('sgpc_active_offline_session', " + JSON.stringify(session) + ");");
  if (${contextSmokeEnabled}) {
    await win.webContents.executeJavaScript("localStorage.setItem('sgpc_selected_financial_year_v1', '2026-2027'); for (const key of ['sgpc_desktop_prefs_v3_default', 'sgpc_desktop_prefs_v3_desktop-ui-review-user']) localStorage.setItem(key, " + JSON.stringify(${JSON.stringify(JSON.stringify(contextSmokePreferences))}) + ");");
  }
  await win.loadURL(${dashboardUrlLiteral});
  await new Promise((resolve) => setTimeout(resolve, 7000));
  let contextSmoke;
  let contextSmokeInitial;
  let contextSmokeClose;
  let contextSmokeRestore;
  let contextSmokeStartup;
  if (${contextSmokeEnabled}) {
    contextSmokeInitial = await win.webContents.executeJavaScript("(() => { const parseTabs = (key) => { try { return JSON.parse(localStorage.getItem(key) || '{}').savedTabs?.map(({ path, financialYear }) => ({ path, financialYear })) || []; } catch { return []; } }; return { preferenceKeys: Object.keys(localStorage).filter((key) => key.startsWith('sgpc_desktop_prefs_v3_')), savedTabContexts: parseTabs('sgpc_desktop_prefs_v3_desktop-ui-review-user'), tabLabels: Array.from(document.querySelectorAll('[role=tablist]')).find((node) => node.getAttribute('aria-label') === 'Open workspace tabs')?.innerText || '' }; })()");
    contextSmoke = [];
    for (const expected of [
      { label: 'Reports', year: '2025-26' },
      { label: 'Executive Dashboard', year: '2026-27' },
    ]) {
      const found = await win.webContents.executeJavaScript("(() => { const list = Array.from(document.querySelectorAll('[role=tablist]')).find((node) => node.getAttribute('aria-label') === 'Open workspace tabs'); const tabs = Array.from(list?.querySelectorAll('[role=tab]') || []); const target = tabs.find((tab) => tab.innerText.trim().includes(" + JSON.stringify(expected.label) + ")); if (!target) return false; target.click(); return true; })()").catch(() => false);
      let visibleState;
      for (let attempt = 0; attempt < 20; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        visibleState = await win.webContents.executeJavaScript("(() => { const list = Array.from(document.querySelectorAll('[role=tablist]')).find((node) => node.getAttribute('aria-label') === 'Open workspace tabs'); const selected = list?.querySelector('[role=tab][aria-selected=true]'); let preference; try { preference = JSON.parse(localStorage.getItem('sgpc_desktop_prefs_v3_desktop-ui-review-user') || '{}').savedTabs; } catch {} return { selected: selected?.innerText?.trim() || null, financialYear: document.querySelector('[data-fy-selector]')?.innerText?.trim() || '', persistedFinancialYear: localStorage.getItem('sgpc_selected_financial_year_v1'), savedTabs: preference }; })()");
        if (visibleState.selected?.includes(expected.label) && visibleState.financialYear.includes(expected.year)) break;
      }
      contextSmoke.push({ expected, found, ...visibleState });
    }
    const closeFound = await win.webContents.executeJavaScript("(() => { const list = Array.from(document.querySelectorAll('[role=tablist]')).find((node) => node.getAttribute('aria-label') === 'Open workspace tabs'); const closeButton = Array.from(list?.querySelectorAll('button') || []).find((button) => button.getAttribute('aria-label') === 'Close Reports'); if (!closeButton) return false; closeButton.click(); return true; })()").catch(() => false);
    for (let attempt = 0; attempt < 12; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      contextSmokeClose = await win.webContents.executeJavaScript("(() => { const list = Array.from(document.querySelectorAll('[role=tablist]')).find((node) => node.getAttribute('aria-label') === 'Open workspace tabs'); let savedTabs = []; try { savedTabs = JSON.parse(localStorage.getItem('sgpc_desktop_prefs_v3_desktop-ui-review-user') || '{}').savedTabs || []; } catch {} return { tabLabels: list?.innerText || '', tabCount: list?.querySelectorAll('[role=tab]').length || 0, savedPaths: savedTabs.map((tab) => tab.path) }; })()");
      if (contextSmokeClose.tabCount === 1) break;
    }
    contextSmokeClose.closeFound = closeFound;
    const restoreFound = await win.webContents.executeJavaScript("window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true })); true").catch(() => false);
    for (let attempt = 0; attempt < 20; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      contextSmokeRestore = await win.webContents.executeJavaScript("(() => { const list = Array.from(document.querySelectorAll('[role=tablist]')).find((node) => node.getAttribute('aria-label') === 'Open workspace tabs'); const selected = list?.querySelector('[role=tab][aria-selected=true]'); return { tabLabels: list?.innerText || '', tabCount: list?.querySelectorAll('[role=tab]').length || 0, selected: selected?.innerText?.trim() || null, financialYear: document.querySelector('[data-fy-selector]')?.innerText?.trim() || '' }; })()");
      if (contextSmokeRestore.selected?.includes('Reports') && contextSmokeRestore.financialYear.includes('2025-26')) break;
    }
    contextSmokeRestore.restoreFound = restoreFound;
    await win.loadURL(${dashboardUrlLiteral});
    for (let attempt = 0; attempt < 20; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      contextSmokeStartup = await win.webContents.executeJavaScript("(() => { const list = Array.from(document.querySelectorAll('[role=tablist]')).find((node) => node.getAttribute('aria-label') === 'Open workspace tabs'); const selected = list?.querySelector('[role=tab][aria-selected=true]'); let savedTabs = []; try { savedTabs = JSON.parse(localStorage.getItem('sgpc_desktop_prefs_v3_desktop-ui-review-user') || '{}').savedTabs || []; } catch {} return { selected: selected?.innerText?.trim() || null, financialYear: document.querySelector('[data-fy-selector]')?.innerText?.trim() || '', savedTabs: savedTabs.map(({ path, financialYear }) => ({ path, financialYear })) }; })()");
      if (contextSmokeStartup.selected?.includes('Executive Dashboard') && contextSmokeStartup.financialYear.includes('2026-27')) break;
    }
  }
  // Keep Next's development-only status badge out of product screenshots.
  await win.webContents.executeJavaScript("document.querySelectorAll('nextjs-portal').forEach((node) => { node.style.display = 'none'; });");
  const captureSelector = ${JSON.stringify(captureSelector)};
  const captureActivateSelector = ${JSON.stringify(captureActivateSelector)};
  const captureActivateTexts = ${JSON.stringify(captureActivateTexts)};
  const captureActivateTabTexts = ${JSON.stringify(captureActivateTabTexts)};
  const captureActivationDelayMs = ${captureActivationDelayMs};
  const captureTextActivations = captureActivateTexts.length ? await win.webContents.executeJavaScript('(async (labels, delayMs) => { const results = []; for (const label of labels) { const nodes = Array.from(document.querySelectorAll("button,[role=tab],a")); const target = nodes.find((node) => ((node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim()).includes(label)); if (!target) { results.push({ label, activated: false, candidates: nodes.map((node) => (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim()).filter(Boolean).slice(-80) }); continue; } target.focus(); target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); target.click(); await new Promise((resolve) => setTimeout(resolve, delayMs)); const selected = document.querySelector("[role=tab][aria-selected=true]"); results.push({ label, activated: true, role: target.getAttribute("role"), tag: target.tagName, selectedLabel: selected?.innerText?.trim() || null, selectedValue: selected?.getAttribute("data-value") || null }); } return results; })(' + JSON.stringify(captureActivateTexts) + ', ' + captureActivationDelayMs + ')') : [];
  const captureTabActivations = captureActivateTabTexts.length ? await win.webContents.executeJavaScript('(async (labels, delayMs) => { const results = []; for (const label of labels) { const nodes = Array.from(document.querySelectorAll("[role=tab]")); const target = nodes.find((node) => ((node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim()).includes(label)); if (!target) { results.push({ label, activated: false, candidates: nodes.map((node) => (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim()).filter(Boolean).slice(-80) }); continue; } target.focus(); target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); target.click(); await new Promise((resolve) => setTimeout(resolve, delayMs)); const selected = document.querySelector("[role=tab][aria-selected=true]"); results.push({ label, activated: true, role: target.getAttribute("role"), tag: target.tagName, selectedLabel: selected?.innerText?.trim() || null, selectedValue: selected?.getAttribute("data-value") || null }); } return results; })(' + JSON.stringify(captureActivateTabTexts) + ', ' + captureActivationDelayMs + ')') : [];
  const captureActivated = captureActivateSelector ? await win.webContents.executeJavaScript('(() => { const target = document.querySelector(' + JSON.stringify(captureActivateSelector) + '); if (!target) return false; target.click(); return true; })()') : [...captureTextActivations, ...captureTabActivations].length > 0 && [...captureTextActivations, ...captureTabActivations].every((step) => step.activated);
  await win.webContents.executeJavaScript('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  await new Promise((resolve) => setTimeout(resolve, 500));
  const captureScrollState = captureSelector ? await win.webContents.executeJavaScript('(() => { const target = document.querySelector(' + JSON.stringify(captureSelector) + '); if (!target) return { found: false }; target.scrollIntoView({ block: "start" }); return { found: true, scrollY: window.scrollY, targetTop: target.getBoundingClientRect().top }; })()') : null;
  await win.webContents.executeJavaScript('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  const state = await win.webContents.executeJavaScript('({url: location.href, title: document.title, text: document.body?.innerText?.slice(0, 700) || "", tabLists: Array.from(document.querySelectorAll("[role=tablist]")).map((list) => ({ label: list.getAttribute("aria-label"), tabs: Array.from(list.querySelectorAll("[role=tab]")).map((tab) => ({ label: (tab.innerText || tab.textContent || "").replace(/\\s+/g, " ").trim(), selected: tab.getAttribute("aria-selected") === "true", value: tab.getAttribute("data-value") })) })), workspaceSemantics: (() => { const list = Array.from(document.querySelectorAll("[role=tablist]")).find((node) => node.getAttribute("aria-label") === "Open workspace tabs"); const tabs = list ? Array.from(list.querySelectorAll("[role=tab]")) : []; const selected = tabs.find((tab) => tab.getAttribute("aria-selected") === "true"); const panel = document.getElementById("desktop-workspace-panel"); return { tabCount: tabs.length, selectedLabel: selected?.innerText?.trim() || null, panelRole: panel?.getAttribute("role") || null, panelLabelMatches: Boolean(selected && panel?.getAttribute("aria-labelledby") === selected.id) }; })()})');
  const image = await win.webContents.capturePage();
  fs.writeFileSync('${outputPath}', image.toPNG());
  console.log('DESKTOP_CAPTURE:' + JSON.stringify({ ...state, width: image.getSize().width, height: image.getSize().height, contextSmoke, contextSmokeInitial, contextSmokeClose, contextSmokeRestore, contextSmokeStartup, captureScrollState, captureActivated, captureTextActivations, captureTabActivations }));
  app.quit();
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
  app.quit();
});
setTimeout(() => { console.error('Desktop capture timed out'); app.exit(2); }, 90000);
`, 'utf8');

const childEnv = { ...process.env };
delete childEnv.ELECTRON_RUN_AS_NODE;
try {
  const result = spawnSync(electronExe, [mainFile], { cwd: root, encoding: 'utf8', timeout: contextSmokeEnabled ? 60000 : 100000, windowsHide: true, env: childEnv });
  if (result.error) throw new Error(`${result.error.message}\n${result.stdout || ''}\n${result.stderr || ''}`);
  if (result.status !== 0) throw new Error(`Electron capture exited ${result.status}:\n${result.stderr}\n${result.stdout}`);
  const match = (result.stdout || '').match(/DESKTOP_CAPTURE:(.+)/);
  if (!match) throw new Error(`Electron capture did not report page state:\n${result.stdout}\n${result.stderr}`);
  const state = JSON.parse(match[1]);
  if (expectWorkspaceSemantics && (!state.workspaceSemantics?.tabCount || state.workspaceSemantics.panelRole !== 'tabpanel' || !state.workspaceSemantics.panelLabelMatches)) {
    throw new Error(`Workspace tab semantics failed in Electron: ${JSON.stringify(state.workspaceSemantics)}`);
  }
  if (contextSmokeEnabled && (!Array.isArray(state.contextSmoke) || state.contextSmoke.length !== 2 || state.contextSmoke.some((step) =>
    !step.selected?.includes(step.expected.label) || !step.financialYear.includes(step.expected.year)
  ))) {
    throw new Error(`Workspace financial-year restoration failed in Electron: ${JSON.stringify({ initial: state.contextSmokeInitial, steps: state.contextSmoke })}`);
  }
  if (contextSmokeEnabled && (!state.contextSmokeClose?.closeFound || state.contextSmokeClose.tabCount !== 1 || state.contextSmokeClose.savedPaths.includes('/dashboard/reports') || !state.contextSmokeRestore?.restoreFound || state.contextSmokeRestore.tabCount !== 2 || !state.contextSmokeRestore.selected?.includes('Reports') || !state.contextSmokeRestore.financialYear.includes('2025-26'))) {
    throw new Error(`Workspace canonical close/reopen failed in Electron: ${JSON.stringify({ close: state.contextSmokeClose, restore: state.contextSmokeRestore })}`);
  }
  if (contextSmokeEnabled && (!state.contextSmokeStartup?.selected?.includes('Executive Dashboard') || !state.contextSmokeStartup.financialYear.includes('2026-27') || state.contextSmokeStartup.savedTabs.find((tab) => tab.path === '/dashboard')?.financialYear !== '2026-2027' || state.contextSmokeStartup.savedTabs.find((tab) => tab.path === '/dashboard/reports')?.financialYear !== '2025-2026')) {
      throw new Error(`Workspace startup context restore failed in Electron: ${JSON.stringify(state.contextSmokeStartup)}`);
  }
  if (!fs.existsSync(outputFile) || fs.statSync(outputFile).size < 10000) {
    throw new Error(`Electron capture image is missing or unexpectedly small: ${outputFile}`);
  }
  const manifest = {
    capturedAt: new Date().toISOString(),
    route: state.url,
    title: state.title,
    tabLists: state.tabLists || [],
    viewport: { width: state.width, height: state.height },
    account: 'synthetic offline UI review account; no live identity or record data',
    image: path.basename(outputFile),
    sampleText: state.text,
    workspaceSemantics: state.workspaceSemantics,
    workspaceSemanticsVerified: Boolean(state.workspaceSemantics?.tabCount && state.workspaceSemantics.panelRole === 'tabpanel' && state.workspaceSemantics.panelLabelMatches),
    contextSmoke: state.contextSmoke || null,
    contextSmokeInitial: state.contextSmokeInitial || null,
    contextSmokeClose: state.contextSmokeClose || null,
    contextSmokeRestore: state.contextSmokeRestore || null,
    contextSmokeStartup: state.contextSmokeStartup || null,
    captureScrollState: state.captureScrollState || null,
    captureActivated: state.captureActivated || false,
    captureTextActivations: state.captureTextActivations || [],
    captureTabActivations: state.captureTabActivations || [],
    developmentIndicatorSuppressed: true,
  };
  fs.writeFileSync(outputManifest, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(JSON.stringify({ image: outputFile, ...manifest }, null, 2));
} finally {
  fs.rmSync(smokeDir, { recursive: true, force: true });
}
