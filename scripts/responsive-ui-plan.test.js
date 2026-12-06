const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('1. Responsive Design Tokens: tailwind.config.ts configures all target screen categories', () => {
  const tailwindPath = path.resolve('tailwind.config.ts');
  const content = fs.readFileSync(tailwindPath, 'utf8');

  // Verify all target breakpoints exist
  assert(content.includes("'xs': '480px'"), 'Small mobile breakpoint (480px) configured');
  assert(content.includes("'sm': '640px'"), 'Mobile breakpoint (640px) configured');
  assert(content.includes("'md': '768px'"), 'Tablet breakpoint (768px) configured');
  assert(content.includes("'lg': '1024px'"), 'Laptop breakpoint (1024px) configured');
  assert(content.includes("'xl': '1280px'"), 'Desktop breakpoint (1280px) configured');
  assert(content.includes("'2xl': '1536px'"), 'Large desktop breakpoint (1536px) configured');
  assert(content.includes("'3xl': '1920px'"), 'Full HD breakpoint (1920px) configured');
  assert(content.includes("'ultrawide': '2560px'"), '34-inch Ultrawide breakpoint (2560px) configured');
});

test('2. Breakpoint Architecture: use-mobile.tsx exports mobile (768px) and tablet (1024px) detectors', () => {
  const hookPath = path.resolve('src/hooks/use-mobile.tsx');
  const content = fs.readFileSync(hookPath, 'utf8');

  assert(content.includes('MOBILE_BREAKPOINT = 768'), 'Mobile breakpoint is 768px');
  assert(content.includes('TABLET_BREAKPOINT = 1024'), 'Tablet breakpoint is 1024px');
  assert(content.includes('export function useIsMobile()'), 'useIsMobile hook exported');
  assert(content.includes('export function useIsMobileOrTablet()'), 'useIsMobileOrTablet hook exported');
});

test('3. Tablet & Mobile Navigation: Sidebar switches to drawer on screens < 1024px', () => {
  const sidebarPath = path.resolve('src/components/ui/sidebar.tsx');
  const content = fs.readFileSync(sidebarPath, 'utf8');

  assert(content.includes('useIsMobileOrTablet'), 'Sidebar imports and uses useIsMobileOrTablet');
  assert(content.includes('<Sheet open={openMobile} onOpenChange={setOpenMobile}'), 'Drawer Sheet used for mobile and tablet');
});

test('4. Universal Data Table Safety: Table component enforces horizontal scroll and min-width containment', () => {
  const tablePath = path.resolve('src/components/ui/table.tsx');
  const content = fs.readFileSync(tablePath, 'utf8');

  assert(content.includes('overflow-x-auto min-w-0'), 'Table component wrapper prevents table horizontal page blowout');
});

test('5. Viewport-Aware Dialogs: DialogContent enforces dynamic viewport height and edge padding', () => {
  const dialogPath = path.resolve('src/components/ui/dialog.tsx');
  const content = fs.readFileSync(dialogPath, 'utf8');

  assert(content.includes('max-h-[90dvh]'), 'DialogContent enforces 90dvh dynamic viewport height to prevent overflow');
  assert(content.includes('overflow-y-auto'), 'DialogContent allows vertical scrolling when content exceeds viewport');
  assert(content.includes('w-[calc(100%-2rem)]'), 'DialogContent enforces minimum margin on small screens');
});

test('6. Adaptive Header Controls: Secondary buttons hidden on smaller screens while preserving full access in dropdown', () => {
  const headerPath = path.resolve('src/components/layout/header.tsx');
  const content = fs.readFileSync(headerPath, 'utf8');

  // Verify responsive hiding for top bar buttons
  assert(content.includes('hidden sm:inline-flex h-10 w-10 rounded-2xl border transition-all'), 'Refresh slide hidden on small mobile');
  assert(content.includes('hidden md:inline-flex h-10 w-10 rounded-2xl border border-primary/20'), 'Settings button hidden on mobile');
  assert(content.includes('hidden lg:inline-flex h-10 w-10 rounded-2xl border border-primary/20 bg-card hover:bg-primary/10'), 'Fullscreen toggles hidden on mobile/tablet');
  assert(content.includes('hidden xl:inline-flex h-10 w-10 rounded-2xl border border-sky-500/20'), 'Help desk button hidden on small screens');
  assert(content.includes('ADMIN / EXECUTIVE BRANCH FILTER') && content.includes('SelectTrigger'), 'Branch filter selector remains available with responsive compact sizing');

  // Verify mobile menu item fallbacks in user avatar dropdown
  assert(content.includes('Settings & Preferences'), 'Settings accessible via avatar dropdown on mobile');
  assert(content.includes('Refresh Slide (Re-sync)'), 'Refresh accessible via avatar dropdown on mobile');
  assert(content.includes('Help Desk & User Manual'), 'Help desk accessible via avatar dropdown on mobile');
});

test('7. Mobile Touch Safety: Floating action buttons hidden on < md to prevent collision with MobileNavDock', () => {
  const layoutPath = path.resolve('src/app/dashboard/layout.tsx');
  const content = fs.readFileSync(layoutPath, 'utf8');

  assert(content.includes('hidden md:flex flex-col gap-3 pointer-events-none'), 'Floating buttons hidden on mobile to avoid MobileNavDock collision');
});

test('8. Global CSS Responsive System: Refined mobile grid stacking and 34-inch ultrawide expansion', () => {
  const cssPath = path.resolve('src/app/globals.css');
  const content = fs.readFileSync(cssPath, 'utf8');

  assert(content.includes('@media (max-width: 479px)'), 'Mobile grid stacking scoped to narrow mobile viewports');
  assert(content.includes('min(95vw, 680px)'), 'Dialog CSS enforces responsive width and viewport bounds');
  assert(content.includes('@media (min-width: 1720px)'), 'Ultrawide 34-inch display expansion preserved');
});

