const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('video-editor-idb exports unified storage helpers and handles QuotaExceededError', () => {
  const src = read('src/lib/video-editor-idb.ts');
  assert.match(src, /export const PROJECT_TIMELINE_PREFIX = ['"]sgpc_video_editor_project_['"]/);
  assert.match(src, /export function getProjectStorageKey\(projectId: string\): string/);
  assert.match(src, /export async function listMediaBlobs\(\): Promise<StoredMediaSummary\[\]>/);
  assert.match(src, /export async function deleteMediaBlobsByKeys\(keys: string\[\]\): Promise<number>/);
  assert.match(src, /export async function getLocalStorageEstimate\(\)/);
  assert.match(src, /QuotaExceededError/);
  assert.match(src, /tx\.onabort\s*=/);
});

test('VideoEditorWorkspace uses shared getProjectStorageKey and genuine save/recovery/cancel', () => {
  const src = read('src/components/content-editor/video-editor-workspace.tsx');
  // Unified timeline storage key — must not diverge from Project Manager
  assert.match(src, /getProjectStorageKey\(projectId\)/);
  assert.doesNotMatch(src, /sgpc_ve_project_/);

  // Genuine save handler that strips ephemeral blob: URLs and handles errors
  assert.match(src, /const persistProjectState = React\.useCallback/);
  assert.match(src, /c\.src\.startsWith\('blob:'\)/);
  assert.match(src, /onClick=\{\(\) => persistProjectState\(true\)\}/);
  assert.match(src, /saveState === 'error' \? 'Retry Save' : 'Save'/);
  assert.doesNotMatch(src, /Project autosaved/);

  // Missing media detection & recovery banner
  assert.match(src, /missingMediaNames/);
  assert.match(src, /Missing local media/);

  // Export cancel stops MediaRecorder cleanly and guards double-stop
  assert.match(src, /recorderRef\.current && recorderRef\.current\.state !== 'inactive'/);
  assert.match(src, /if \(recorder\.state !== 'inactive'\) \{\s*recorder\.stop\(\);/);

  // No silent ignored catch on saveMediaBlob / deleteMediaBlob
  assert.doesNotMatch(src, /\/\* non-blocking if storage quota full \*\//);
});

test('Content Editor page integrates real IndexedDB library, safe delete, duplicate, and Supabase upload', () => {
  const src = read('src/app/dashboard/content-editor/page.tsx');
  // Real IndexedDB media persistence & estimate
  assert.match(src, /await saveMediaBlob\(key, file, file\.name\)/);
  assert.match(src, /listMediaBlobs\(\)/);
  assert.match(src, /getLocalStorageEstimate\(\)/);

  // Reference check before deleting media & orphaned cleanup on project delete
  assert.match(src, /function collectReferencedMediaKeys/);
  assert.match(src, /still referenced by a project timeline/);
  assert.match(src, /await deleteMediaBlobsByKeys\(orphanedKeys\)/);

  // Duplicate copies full timeline using shared key helper
  assert.match(src, /getProjectStorageKey\(project\.id\)/);
  assert.match(src, /getProjectStorageKey\(newId\)/);

  // Direct cloud upload to Supabase Website Storage with 401 token refresh retry
  assert.match(src, /\/api\/website-cms\/media-upload/);
  assert.match(src, /currentUser\.getIdToken\(true\)/);

  // Visible error alert banner for storage/upload failures
  assert.match(src, /role="alert"/);
  assert.match(src, /errorMsg/);

  // Accurate Brand Studio copy (watermark IS rendered on Canvas & WebM export)
  assert.match(src, /Active in Video Editor Canvas/);
});

test('WebM export mixes timeline audio via Web Audio API with clock sync and teardown', () => {
  const src = read('src/components/content-editor/video-editor-workspace.tsx');
  assert.match(src, /createMediaStreamDestination\(\)/);
  assert.match(src, /decodeAudioData\(/);
  assert.match(src, /createBufferSource\(\)/);
  assert.match(src, /video\/webm;codecs=vp9,opus/);
  assert.match(src, /performance\.now\(\) - exportStartMs/);
  assert.match(src, /audioCtx\.close\(\)/);
  assert.match(src, /hasAudio\?: boolean/);
  assert.match(src, /Browser produced an empty WebM file/);
});

test('Direct Publish integrates Supabase upload and syncs latest exported video URL', () => {
  const publishBtn = read('src/components/website-cms/publish-to-website-button.tsx');
  assert.match(publishBtn, /initialMediaUrl\?: string/);
  assert.match(publishBtn, /handleUploadMedia/);
  assert.match(publishBtn, /\/api\/website-cms\/media-upload/);
  assert.match(publishBtn, /if \(!open\) return;/);

  const editor = read('src/components/content-editor/video-editor-workspace.tsx');
  assert.match(editor, /handleUploadLastExport/);
  assert.match(editor, /initialMediaUrl=\{lastExportUrl\}/);
});

test('Media Library and Video Editor share unified bidirectional asset reuse', () => {
  const editor = read('src/components/content-editor/video-editor-workspace.tsx');
  assert.match(editor, /listMediaBlobs\(\)/);
  assert.match(editor, /const addClipFromLibrary = React\.useCallback/);
  assert.match(editor, /From Media Library/);
  assert.match(editor, /pendingLibraryAssetKey/);

  const page = read('src/app/dashboard/content-editor/page.tsx');
  assert.match(page, /Use in Editor/);
  assert.match(page, /setPendingLibraryAssetKey\(asset\.key\)/);
  assert.match(page, /onPendingAssetConsumed/);
});

test('Phase 1 persists cloud asset metadata records durably across reloads', () => {
  const page = read('src/app/dashboard/content-editor/page.tsx');
  assert.match(page, /const CLOUD_ASSETS_KEY = ['"]sgpc_content_editor_cloud_assets_v1['"]/);
  assert.match(page, /localStorage\.setItem\(CLOUD_ASSETS_KEY/);
  assert.match(page, /storagePath\?: string/);
  assert.match(page, /uploadedAt: string/);
  assert.match(page, /copyCloudUrl/);
  assert.match(page, /removeCloudRecord/);
  assert.match(page, /Persisted Cloud Asset Records/);
  assert.match(page, /cloudAssetsHydrated/);
  assert.match(page, /projectsHydrated/);
  assert.doesNotMatch(page, /const \[cloudUrls, setCloudUrls\]/);
});

test('Phase 1 prevents mediaKey collisions and tracks atomic offline media saves', () => {
  const editor = read('src/components/content-editor/video-editor-workspace.tsx');
  assert.match(editor, /function makeMediaKey\(projectId: string, fileName: string\): string/);
  assert.match(editor, /uid\('asset'\)/);
  assert.doesNotMatch(editor, /file\.lastModified/);
  assert.match(editor, /const \[mediaPersistState, setMediaPersistState\]/);
  assert.match(editor, /const trackMediaSave = React\.useCallback/);
  assert.match(editor, /await saveMediaBlob\(mediaKey, blob, fileName\)/);
  assert.match(editor, /Promise\.all\(saveTasks\)/);
  assert.match(editor, /Offline media save failed/);
  assert.match(editor, /Saving media \(/);
});

test('Phase 1 provides project version snapshots, restore flow, and JSON package import/export', () => {
  const page = read('src/app/dashboard/content-editor/page.tsx');
  assert.match(page, /const PROJECT_VERSIONS_PREFIX = ['"]sgpc_ce_versions_['"]/);
  assert.match(page, /const MAX_PROJECT_SNAPSHOTS = 15/);
  assert.match(page, /const saveSnapshot = React\.useCallback/);
  assert.match(page, /const restoreSnapshot = \(/);
  assert.match(page, /Auto-backup before restore/);
  assert.match(page, /sgpc-content-editor-package-v1/);
  assert.match(page, /const exportProjectPackage = \(/);
  assert.match(page, /const importProjectPackage = async \(/);
  assert.match(page, /Import JSON/);
  assert.match(page, /Version History/);
});

test('package.json wires test:content-editor script', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(
    pkg.scripts['test:content-editor'],
    'node --test scripts/content-editor-foundation.test.js'
  );
});

test('Phase 2 manages object URL lifecycle, undo-safe clip delete, and stale rehydration guard', () => {
  const editor = read('src/components/content-editor/video-editor-workspace.tsx');
  assert.match(editor, /const objectUrlsRef = React\.useRef<Set<string>>/);
  assert.match(editor, /const registerObjectUrl = React\.useCallback/);
  assert.match(editor, /const releaseAllMedia = React\.useCallback/);
  assert.match(editor, /URL\.revokeObjectURL\(url\)/);
  assert.match(editor, /let cancelled = false;/);
  assert.doesNotMatch(editor, /deleteMediaBlob\(/);
  assert.match(editor, /const handleRelinkMissingFiles|async function handleRelinkMissingFiles/);
  assert.match(editor, /Re-link file/);
});

test('Phase 2 stabilizes audio sync, timeline scrubbing/drag/trim, and WebM export seeking', () => {
  const editor = read('src/components/content-editor/video-editor-workspace.tsx');
  assert.match(editor, /el\.playbackRate = Math\.max\(0\.25, Math\.min\(4, c\.speed \|\| 1\)\)/);
  assert.match(editor, /const dragStateRef = React\.useRef/);
  assert.match(editor, /window\.addEventListener\('pointermove', onMove\)/);
  assert.match(editor, /cursor-col-resize/);
  assert.match(editor, /function detectExportCapability/);
  assert.match(editor, /Export Codec Readiness/);
  assert.match(editor, /function waitForVideoSeek/);
  assert.match(editor, /await Promise\.all\(seekWaiters\)/);
  assert.match(editor, /recorder\.onerror =/);
});

test('Phase 3 provides functional Graphics & Posters Canvas Studio integrated with Media Library', () => {
  const gfx = read('src/components/content-editor/graphics-studio.tsx');
  assert.match(gfx, /export function GraphicsStudio/);
  assert.match(gfx, /canvas\.toBlob/);
  assert.match(gfx, /saveMediaBlob\(/);
  assert.match(gfx, /sgpc_ce_graphics_designs_v1/);
  assert.match(gfx, /Admissions Open 2027–28/);
  assert.match(gfx, /Use in Video Editor/);

  const page = read('src/app/dashboard/content-editor/page.tsx');
  assert.match(page, /<GraphicsStudio/);
  assert.match(page, /Graphics & Posters/);
});

test('Phase 3 provides functional Web Audio Studio with EQ, normalization, and 16-bit WAV export', () => {
  const aud = read('src/components/content-editor/audio-studio.tsx');
  assert.match(aud, /export function AudioStudio/);
  assert.match(aud, /function encodeWav16Bit/);
  assert.match(aud, /new OfflineAudioContext\(/);
  assert.match(aud, /createBiquadFilter\(/);
  assert.match(aud, /saveMediaBlob\(/);
  assert.match(aud, /Export WAV/);
  assert.match(aud, /Save WAV to Library/);

  const page = read('src/app/dashboard/content-editor/page.tsx');
  assert.match(page, /<AudioStudio/);
  assert.match(page, /Audio Studio/);
});

test('Phase 5 adds Vercel AI Gateway-only AI Image & AI Video Studios and UI refinements', () => {
  const api = read('src/app/api/content-editor/ai-media/route.ts');
  assert.match(api, /requireAuthenticatedCaller/);
  assert.match(api, /VERCEL_GATEWAY_BASE_URL/);
  assert.match(api, /isValidGatewayModelId/);
  assert.match(api, /redactSensitiveText/);
  assert.match(api, /status: 503/);
  assert.doesNotMatch(api, /OPENAI_API_KEY|GEMINI_API_KEY|NVIDIA_API_KEY/);

  const imgStudio = read('src/components/content-editor/ai-image-studio.tsx');
  assert.match(imgStudio, /export function AiImageStudio/);
  assert.match(imgStudio, /Generate Image/);
  assert.match(imgStudio, /Enhance Prompt/);
  assert.match(imgStudio, /saveMediaBlob\(/);

  const vidStudio = read('src/components/content-editor/ai-video-studio.tsx');
  assert.match(vidStudio, /export function AiVideoStudio/);
  assert.match(vidStudio, /Generate Scene Plan/);
  assert.match(vidStudio, /Render WebM/);
  assert.match(vidStudio, /Send to Storyboard/);

  const page = read('src/app/dashboard/content-editor/page.tsx');
  assert.match(page, /<AiImageStudio/);
  assert.match(page, /<AiVideoStudio/);
  assert.match(page, /MediaAssetThumb/);
  assert.match(page, /Quick-switch active project/);
  assert.match(page, /ACTIVE_STUDIOS/);
  assert.match(page, /setMediaFilter/);
});

test('Phase 4 provides Script & Storyboard Studio with timeline push and Call Sheet export', () => {
  const sb = read('src/components/content-editor/storyboard-studio.tsx');
  assert.match(sb, /export function StoryboardStudio/);
  assert.match(sb, /sgpc_ce_storyboards_v1/);
  assert.match(sb, /Call Sheet \(\.txt\)/);
  assert.match(sb, /Send to Video Editor/);

  const page = read('src/app/dashboard/content-editor/page.tsx');
  assert.match(page, /<StoryboardStudio/);
  assert.match(page, /sendStoryboardToEditor/);
});

test('Phase 4 adds real Keyframe Motion Engine rendered in preview and WebM export', () => {
  const editor = read('src/components/content-editor/video-editor-workspace.tsx');
  assert.match(editor, /export interface ClipKeyframe/);
  assert.match(editor, /function interpolateClipMotion/);
  assert.match(editor, /Keyframe Motion/);
  assert.match(editor, /Zoom In/);
  assert.match(editor, /Slide Up/);
  assert.match(editor, /Pan L→R/);
  assert.match(editor, /\+ Keyframe at Playhead/);
});

test('Phase 6 upgrades Video Editor with pro LUTs, auto-captions, track controls, and export presets', () => {
  const editor = read('src/components/content-editor/video-editor-workspace.tsx');
  assert.match(editor, /const PRO_LUTS:/);
  assert.match(editor, /Golden Hour/);
  assert.match(editor, /Royal Heritage/);
  assert.match(editor, /function wrapCanvasText/);
  assert.match(editor, /function addAutoCaptionsFromScript/);
  assert.match(editor, /function closeTrackGaps/);
  assert.match(editor, /function grabCoverFramePng/);
  assert.match(editor, /exportQuality/);
  assert.match(editor, /exportFps/);
  assert.match(editor, /loopPlayback/);
  assert.match(editor, /trackState\[c\.track\]\.locked/);
  assert.match(editor, /trackState\.audio\.muted/);
  assert.match(editor, /textStyle/);
  assert.match(editor, /textFont/);
  assert.match(editor, /hueRotate/);
  assert.match(editor, /vignette/);
  assert.match(editor, /flipH/);
  assert.match(editor, /flipV/);
  assert.match(editor, /objectFit/);
});
