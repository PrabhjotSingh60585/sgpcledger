'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Compass, Keyboard, Search, Sparkles, Star } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import { useAuthorizedDesktopCommands } from '@/hooks/use-authorized-desktop-commands';
import {
  WORKFLOW_SEQUENCES,
  getAuthorizedSmartTasks,
  readGuidedMode,
  readPinnedTasks,
  togglePinnedTask,
  writeGuidedMode,
} from '@/lib/smart-navigation';

export function SmartNavigationLauncher() {
  const { currentUser } = useData();
  const { isPunjabi } = useLanguage();
  const authorizedCommands = useAuthorizedDesktopCommands();
  const uid = currentUser?.uid || null;

  const [pinned, setPinned] = React.useState<string[]>([]);
  const [guided, setGuided] = React.useState(false);

  React.useEffect(() => {
    setPinned(readPinnedTasks(uid));
    setGuided(readGuidedMode(uid));
  }, [uid]);

  const authorizedPaths = React.useMemo(
    () => new Set(authorizedCommands.map((cmd) => cmd.path)),
    [authorizedCommands]
  );

  const tasks = React.useMemo(() => {
    const allowed = getAuthorizedSmartTasks(authorizedPaths);
    return [...allowed].sort((a, b) => {
      const ap = pinned.includes(a.id) ? 0 : 1;
      const bp = pinned.includes(b.id) ? 0 : 1;
      return ap - bp;
    });
  }, [authorizedPaths, pinned]);

  if (tasks.length === 0) return null;

  const openUniversalSearch = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
  };

  const openAltGuide = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', altKey: true, bubbles: true }));
  };

  return (
    <section
      aria-labelledby="smart-nav-heading"
      className="space-y-3 rounded-xl border bg-card p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass aria-hidden="true" className="h-4 w-4 text-teal-700 dark:text-teal-400" />
          <h2 id="smart-nav-heading" className="text-base font-semibold tracking-tight">
            {isPunjabi ? 'ਤੁਸੀਂ ਅੱਜ ਕੀ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?' : 'What would you like to do?'}
          </h2>
          {pinned.length > 0 && (
            <Badge variant="outline" className="text-[10px]">
              {pinned.length} {isPunjabi ? 'ਪਸੰਦੀਦਾ' : 'pinned'}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" variant="outline" className="h-7 gap-1.5 text-xs" onClick={openUniversalSearch}>
            <Search className="h-3.5 w-3.5" />
            {isPunjabi ? 'ਖੋਜ' : 'Search'} (Ctrl+K)
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-7 gap-1.5 text-xs" onClick={openAltGuide}>
            <Keyboard className="h-3.5 w-3.5" />
            {isPunjabi ? 'ਸ਼ਾਰਟਕੱਟ' : 'KeyGuide'} (Alt)
          </Button>
          <Button
            type="button"
            size="sm"
            variant={guided ? 'default' : 'outline'}
            className="h-7 gap-1.5 text-xs"
            onClick={() => {
              const next = !guided;
              setGuided(next);
              writeGuidedMode(uid, next);
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isPunjabi ? 'ਗਾਈਡਡ ਮੋਡ' : 'Guided Mode'}
          </Button>
        </div>
      </div>

      <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {tasks.map((task) => {
          const isPinned = pinned.includes(task.id);
          return (
            <li
              key={task.id}
              className={`group flex flex-col justify-between gap-2 rounded-lg border p-3 transition-colors hover:border-primary/50 hover:bg-muted/30 ${
                isPinned ? 'border-amber-300 bg-amber-50/30 dark:border-amber-700/60 dark:bg-amber-950/10' : 'bg-background'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <Link href={task.href} className="min-w-0 flex-1 focus-visible:outline-none">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-card-foreground group-hover:text-primary">
                      {isPunjabi ? task.punjabiLabel : task.label}
                    </span>
                    {task.shortcut && (
                      <kbd className="rounded border bg-muted px-1 py-0.5 text-[10px] font-mono text-muted-foreground">
                        {task.shortcut}
                      </kbd>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{task.description}</p>
                </Link>
                <button
                  type="button"
                  onClick={() => setPinned(togglePinnedTask(uid, task.id))}
                  aria-label={isPinned ? `Unpin ${task.label}` : `Pin ${task.label}`}
                  className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-amber-600"
                >
                  <Star className={`h-3.5 w-3.5 ${isPinned ? 'fill-amber-500 text-amber-500' : ''}`} />
                </button>
              </div>
              {task.relatedHrefs.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t pt-1.5 text-[11px]">
                  <span className="text-muted-foreground">{isPunjabi ? 'ਅੱਗੇ:' : 'Related:'}</span>
                  {task.relatedHrefs.map((rel) => (
                    <Link key={rel.href} href={rel.href} className="font-medium text-teal-700 hover:underline dark:text-teal-400">
                      {rel.label}
                    </Link>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {guided && (
        <div className="space-y-3 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/20">
          <p className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
            {isPunjabi ? 'ਕਦਮ-ਦਰ-ਕਦਮ ਵਰਕਫਲੋ ਨੈਵੀਗੇਸ਼ਨ' : 'Guided Workflow Navigation (Preserves All Approval Gates)'}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {WORKFLOW_SEQUENCES.map((seq) => (
              <div key={seq.id} className="space-y-2 rounded-md border bg-background p-2.5">
                <div className="text-xs font-semibold">{isPunjabi ? seq.punjabiTitle : seq.title}</div>
                <ol className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {seq.steps.map((step, idx) => (
                    <li key={step.id} className="flex items-center gap-1">
                      <Link
                        href={step.href}
                        title={step.hint}
                        className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium hover:border-primary hover:bg-muted"
                      >
                        <span className="text-[10px] text-muted-foreground">{idx + 1}.</span>
                        {isPunjabi ? step.punjabiLabel : step.label}
                      </Link>
                      {idx < seq.steps.length - 1 && <ArrowRight aria-hidden="true" className="h-3 w-3 text-muted-foreground" />}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
