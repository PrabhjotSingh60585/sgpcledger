const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function walk(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, results);
    } else {
      results.push(full);
    }
  }
  return results;
}

const KNOWN_PUBLIC_OR_BOOTSTRAP_APIS = new Set([
  'src/app/api/app-version/route.ts',
  'src/app/api/auth/2fa/complete/route.ts',
  'src/app/api/auth/2fa/totp/route.ts',
  'src/app/api/auth/branch-lookup/route.ts',
  'src/app/api/auth/otp/route.ts',
  'src/app/api/auth/staff-lookup/route.ts',
  'src/app/api/auth/staff-repair/route.ts',
  'src/app/api/auth/staff-signup/route.ts',
  'src/app/api/auth/student-access/route.ts',
  'src/app/api/desktop-releases/route.ts',
  'src/app/api/ota/check/route.ts',
  'src/app/api/ota/download/route.ts',
  'src/app/api/ota/version/route.ts',
  'src/app/api/public/verify-certificate/route.ts',
  'src/app/api/public/school-enquiry/route.ts',
  'src/app/api/payments/coupi/webhook/route.ts',
  'src/app/api/payments/razorpay/webhook/route.ts',
]);

function classifyApiRoute(relPath, content) {
  const methods = [];
  for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    if (new RegExp(`export\\s+(?:async\\s+)?function\\s+${m}\\b`).test(content)) {
      methods.push(m);
    }
  }

  const hasAdminCtx = /getAdminRequestContext/.test(content);
  const hasPrincipal = /getRequestPrincipal/.test(content);
  const hasGmailOrPosAuth = /authorizeGmailBranch|verifyPosSession|requireStaffAuth|verifySuperAdmin/.test(content);
  const hasTokenVerify = /verifyIdToken|verifyBearer|x-setup-bootstrap-secret|x-biometric|x-cron|authorization/i.test(content);
  const hasWebhookSig = /hmac|timingSafeEqual|x-razorpay-signature|verifyCoupi/i.test(content);
  const isKnownPublicOrBootstrap = KNOWN_PUBLIC_OR_BOOTSTRAP_APIS.has(relPath);

  let authStatus = 'PROTECTED';
  if (hasAdminCtx || hasPrincipal || hasGmailOrPosAuth) {
    authStatus = 'AUTH_CONTEXT';
  } else if (hasWebhookSig) {
    authStatus = 'WEBHOOK_HMAC';
  } else if (hasTokenVerify) {
    authStatus = 'CUSTOM_TOKEN_OR_HEADER';
  } else if (isKnownPublicOrBootstrap) {
    authStatus = 'PUBLIC_OR_BOOTSTRAP';
  } else {
    authStatus = 'UNCLASSIFIED_UNGUARDED';
  }

  return { path: relPath, methods, authStatus };
}

function scanMainIpc(mainPath) {
  const src = fs.readFileSync(mainPath, 'utf8');
  const handlers = [];
  const regex = /ipcMain\.(handle|on)\(\s*['"]([^'"]+)['"]\s*,([\s\S]*?)(?=\n(?:ipcMain\.|app\.on|function |$))/g;
  let match;
  while ((match = regex.exec(src)) !== null) {
    const channel = match[2];
    const body = match[3].slice(0, 600);
    const hasSenderGuard = /getDesktopIpcWindow|splashWindow/.test(body) || match[1] === 'on';
    handlers.push({
      kind: match[1],
      channel,
      hasSenderGuard,
    });
  }
  return handlers;
}

function main() {
  const appDir = path.join(ROOT, 'src', 'app');
  const allAppFiles = walk(appDir);
  const pages = allAppFiles
    .filter((f) => f.endsWith(`${path.sep}page.tsx`))
    .map((f) => path.relative(ROOT, f).replace(/\\/g, '/'))
    .sort();

  const apiRoutes = allAppFiles
    .filter((f) => f.includes(`${path.sep}api${path.sep}`) && f.endsWith(`${path.sep}route.ts`))
    .map((f) => {
      const rel = path.relative(ROOT, f).replace(/\\/g, '/');
      return classifyApiRoute(rel, fs.readFileSync(f, 'utf8'));
    })
    .sort((a, b) => a.path.localeCompare(b.path));

  const unguarded = apiRoutes.filter((r) => r.authStatus === 'UNCLASSIFIED_UNGUARDED');
  const ipcHandlers = scanMainIpc(path.join(ROOT, 'main.js'));

  const manifest = {
    generatedAt: new Date().toISOString(),
    counts: {
      pages: pages.length,
      apiRoutes: apiRoutes.length,
      unguardedApiRoutes: unguarded.length,
      ipcHandlers: ipcHandlers.length,
    },
    unguardedApiRoutes: unguarded,
    apiRoutes,
    pages,
    ipcHandlers,
  };

  const outPath = path.join(ROOT, 'docs', 'coverage-manifest-batch2.json');
  fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log('Coverage Manifest Summary:', JSON.stringify(manifest.counts, null, 2));
  if (unguarded.length > 0) {
    console.log('Unclassified / Unguarded API routes found:');
    for (const u of unguarded) {
      console.log(` - ${u.path} [${u.methods.join(', ')}]`);
    }
  }
}

if (require.main === module) {
  main();
}
