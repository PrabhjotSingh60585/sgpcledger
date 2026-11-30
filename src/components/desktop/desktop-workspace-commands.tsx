'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BarChart3,
  CircleHelp,
  Compass,
  FileSearch,
  FolderOpen,
  LayoutTemplate,
  Maximize2,
  PanelsTopLeft,
  Wrench,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLanguage } from '@/context/language-context';
import { cn } from '@/lib/utils';

const COMMAND_PANELS = [
  { id: 'file', label: 'File', pa: 'ਫ਼ਾਈਲ', icon: FolderOpen, shortcut: 'Ctrl+N', action: 'New Record', actionPa: 'ਨਵਾਂ ਰਿਕਾਰਡ' },
  { id: 'navigate', label: 'Navigate', pa: 'ਨੇਵੀਗੇਸ਼ਨ', icon: Compass, shortcut: 'Ctrl+K', action: 'SGPC Gateway', actionPa: 'SGPC ਗੇਟਵੇ' },
  { id: 'reports', label: 'Reports', pa: 'ਰਿਪੋਰਟਾਂ', icon: BarChart3, shortcut: 'F10', action: 'Reports Hub', actionPa: 'ਰਿਪੋਰਟ ਕੇਂਦਰ' },
  { id: 'view', label: 'View', pa: 'ਦ੍ਰਿਸ਼', icon: LayoutTemplate, shortcut: 'Ctrl+F1', action: 'Focus Mode', actionPa: 'ਫੋਕਸ ਮੋਡ' },
  { id: 'tools', label: 'Tools', pa: 'ਟੂਲ', icon: Wrench, shortcut: 'Ctrl+Shift+E', action: 'SGPC Explorer', actionPa: 'SGPC ਐਕਸਪਲੋਰਰ' },
  { id: 'help', label: 'Help', pa: 'ਮਦਦ', icon: CircleHelp, shortcut: 'F1', action: 'Operations Manual', actionPa: 'ਕੰਮਕਾਜ ਦੀ ਹਦਾਇਤ ਪੁਸਤਕ' },
] as const;

type PanelId = (typeof COMMAND_PANELS)[number]['id'];

// Keep the lower toolbar focused on everyday workspace tools. The complete
// File/Navigate/Reports/View/Tools/Help palette remains available through the
// upper More button and the existing keyboard shortcuts.
const TOOLBAR_PANEL_IDS: PanelId[] = ['file', 'view', 'tools'];

export interface DesktopWorkspaceCommand {
  id: string;
  label: string;
  pa?: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  destructive?: boolean;
  run: () => void;
}

export interface DesktopWorkspaceCommandGroup {
  panel: PanelId;
  label: string;
  pa?: string;
  items: DesktopWorkspaceCommand[];
}

interface NativeCommand {
  id: string;
  label: string;
  accelerator?: string;
  enabled: boolean;
  checked?: boolean;
}

interface NativeGroup {
  label: string;
  items: NativeCommand[];
}

interface WorkspaceFunctionKey {
  key: string;
  label?: string;
  disabled?: boolean;
  disabledReason?: string;
}

interface NativeMenuApi {
  getMainMenuCommands?: () => Promise<NativeGroup[]>;
  runMainMenuCommand?: (id: string) => Promise<{ success: boolean; error?: string }>;
}

function getNativeMenuApi() {
  return (window as Window & { electronAPI?: NativeMenuApi }).electronAPI;
}

function panelForNativeGroup(label: string): PanelId {
  const name = label.replace(/&/g, '').trim().toLowerCase();
  if (name.startsWith('file')) return 'file';
  if (name.startsWith('navigat') || name === 'go to') return 'navigate';
  if (name.startsWith('report')) return 'reports';
  if (name.startsWith('view')) return 'view';
  if (name.startsWith('help')) return 'help';
  return 'tools';
}

function displayAccelerator(accelerator?: string) {
  return accelerator
    ?.replace(/CommandOrControl|CmdOrCtrl|Control/gi, 'Ctrl')
    .replace(/\+Plus\b/gi, '++')
    .replace(/\bEscape\b/gi, 'Esc');
}

function CommandRows({
  items,
  onSelect,
  pending = false,
}: {
  items: Omit<DesktopWorkspaceCommand, 'run'>[];
  onSelect: (id: string) => void;
  pending?: boolean;
}) {
  return (
    <ul className="divide-y divide-[#DCE5EF] overflow-hidden rounded-md border border-[#CCD9E8] bg-white">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            aria-pressed={item.checked}
            disabled={item.disabled}
            aria-disabled={pending || undefined}
            onClick={() => onSelect(item.id)}
            className={cn(
              'flex min-h-10 w-full items-center gap-3 px-3 py-2 text-start text-sm font-medium text-[#172B45] hover:bg-[#EAF2FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563BA] disabled:cursor-not-allowed disabled:text-slate-500 aria-disabled:cursor-wait',
              item.destructive && 'text-rose-700'
            )}
          >
            <span className="min-w-0 flex-1 break-words">{item.label}</span>
            {item.shortcut && (
              <Kbd className="shrink-0 border-[#BDCDDE] bg-[#EDF3FA] text-[11px] text-[#173B66]">{item.shortcut}</Kbd>
            )}
            {item.checked !== undefined && (
              <span aria-hidden="true" className="w-4 shrink-0 text-center text-[#2563BA]">{item.checked ? '✓' : '○'}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function DesktopWorkspaceCommands({
  compact,
  open,
  onOpenChange,
  onOpenFilePreview,
  groups,
  functionKeys = [],
  onFunctionKey,
  children,
}: {
  compact: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenFilePreview: () => void;
  groups: DesktopWorkspaceCommandGroup[];
  functionKeys?: WorkspaceFunctionKey[];
  onFunctionKey?: (key: WorkspaceFunctionKey) => void;
  children?: ReactNode;
}) {
  const { isPunjabi } = useLanguage();
  const [panel, setPanel] = useState<PanelId>('file');
  const [nativeGroups, setNativeGroups] = useState<NativeGroup[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'unavailable' | 'error'>('loading');
  const [refresh, setRefresh] = useState(0);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState('');
  const openVersion = useRef(0);
  const opener = useRef<HTMLButtonElement | null>(null);
  const afterClose = useRef<(() => void) | null>(null);
  const commandsLabel = isPunjabi ? 'ਡੈਸਕਟਾਪ ਕਮਾਂਡਾਂ' : 'Desktop Commands';
  const previewLabel = isPunjabi ? 'ਫ਼ਾਈਲ ਝਲਕ' : 'File Preview';
  const actionClass = 'flex items-center gap-2 rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F8D26A]';

  useEffect(() => {
    if (!open) return;

    const { getMainMenuCommands, runMainMenuCommand } = getNativeMenuApi() ?? {};
    if (!getMainMenuCommands || !runMainMenuCommand) {
      setLoadState('unavailable');
      return;
    }

    let cancelled = false;
    const load = async () => {
      try {
        const result = await getMainMenuCommands();
        if (cancelled) return;
        setNativeGroups(result);
        setLoadState(result.length > 0 ? 'ready' : 'unavailable');
      } catch {
        if (!cancelled) setLoadState('error');
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [open, refresh]);

  useEffect(() => {
    if (!open) {
      setPanel('file');
      setRunError('');
    }
  }, [open]);

  const openPanel = (next: PanelId, trigger: HTMLButtonElement) => {
    openVersion.current += 1;
    opener.current = trigger;
    afterClose.current = null;
    setPanel(next);
    setNativeGroups([]);
    setLoadState('loading');
    setRunError('');
    setRunning(false);
    onOpenChange(true);
  };

  const runNative = async (id: string) => {
    const api = getNativeMenuApi();
    if (running || !api?.runMainMenuCommand) return;
    const version = openVersion.current;
    setRunning(true);
    setRunError('');
    const fallback = isPunjabi ? 'ਕਮਾਂਡ ਚਲਾਈ ਨਹੀਂ ਜਾ ਸਕੀ।' : 'The command could not be run.';
    try {
      const result = await api.runMainMenuCommand(id);
      if (openVersion.current !== version) return;
      if (result.success) onOpenChange(false);
      else setRunError(result.error || fallback);
    } catch {
      if (openVersion.current === version) setRunError(fallback);
    } finally {
      if (openVersion.current === version) setRunning(false);
    }
  };

  return (
    <>
      <div className={cn(
        'no-print flex shrink-0 items-center border-b border-[#C7D4E4] bg-white text-[#172B45]',
        compact ? 'min-h-8 justify-between gap-2 overflow-x-auto px-3 py-1' : 'min-h-10 gap-2 overflow-x-auto px-2 py-1'
      )}>
        {compact ? (
          <>
            <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
              <Maximize2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#D4A843]" />
              <span className="truncate">{isPunjabi ? 'ਫੋਕਸ ਮੋਡ' : 'Focus Mode'}</span>
            </span>
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2 overflow-x-auto">
              <button
                type="button"
                aria-label={commandsLabel}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={(event) => openPanel('file', event.currentTarget)}
                className={cn(actionClass, 'min-h-6 border-[#C7D4E4] bg-[#F1F4F8] px-2 text-xs font-semibold hover:bg-[#E2E9F2]')}
              >
                <PanelsTopLeft aria-hidden="true" className="h-3.5 w-3.5 text-[#2563BA]" />
                {isPunjabi ? 'ਕਮਾਂਡਾਂ' : 'Commands'}
              </button>
              <button
                type="button"
                onClick={onOpenFilePreview}
                title={`${previewLabel} (Ctrl+O)`}
                aria-label={previewLabel}
                aria-keyshortcuts="Control+O"
                className={cn(actionClass, 'min-h-6 border-[#E5BA55] bg-[#F4D37D] px-2 text-xs font-semibold text-[#102D50] hover:bg-[#FFE39C]')}
              >
                <FileSearch aria-hidden="true" className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{previewLabel}</span>
              </button>
              {functionKeys.length > 0 && onFunctionKey && (
                <div aria-label="Contextual function commands" className="flex min-w-0 items-center gap-1 overflow-x-auto border-l border-[#D5DFE9] pl-2">
                  {functionKeys.map((fk) => (
                    <button
                      key={fk.key}
                      type="button"
                      disabled={fk.disabled}
                      title={fk.disabled ? fk.disabledReason : `${fk.key}: ${fk.label || 'Command'}`}
                      aria-label={`${fk.key} ${fk.label || 'Command'}`}
                      onClick={() => onFunctionKey(fk)}
                      className={cn(
                        'inline-flex min-h-6 shrink-0 items-center gap-1 rounded-md border border-[#C7D4E4] bg-[#F1F4F8] px-1.5 text-[10px] font-semibold text-[#172B45] transition-colors hover:border-[#9FB3CC] hover:bg-[#E2E9F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563BA]',
                        fk.disabled && 'cursor-not-allowed opacity-45'
                      )}
                    >
                      <span className="rounded bg-[#102D50]/10 px-1 py-0.5 font-mono text-[9px] font-black text-[#102D50]">{fk.key}</span>
                      <span>{fk.label}</span>
                    </button>
                  ))}
                </div>
              )}
              {children}
            </div>
          </>
        ) : (
          <>
            <nav
              aria-label={commandsLabel}
              className="flex min-w-max shrink-0 items-center gap-1.5"
            >
              <button
                type="button"
                onClick={onOpenFilePreview}
                aria-label={previewLabel}
                aria-keyshortcuts="Control+O"
                className={cn(actionClass, 'min-h-8 border-[#E5BA55] bg-[#F4D37D] px-2 text-start text-[#102D50] hover:bg-[#FFE39C] focus-visible:ring-[#102D50]')}
              >
                <FileSearch aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span className="flex min-w-0 flex-col items-start gap-0.5 text-sm font-bold leading-tight">
                  {previewLabel}
                  <Kbd className="hidden h-4 border-[#AE8738] bg-[#FFF0C1] text-[10px] text-[#4C3711] sm:inline-flex">Ctrl+O</Kbd>
                </span>
              </button>
              {COMMAND_PANELS.filter(({ id }) => TOOLBAR_PANEL_IDS.includes(id)).map(({ id, label, pa, icon: Icon, shortcut, action, actionPa }) => (
                <button
                  key={id}
                  type="button"
                  title={`${isPunjabi ? actionPa : action} (${shortcut})`}
                  aria-label={isPunjabi ? pa : label}
                  aria-haspopup="dialog"
                  aria-expanded={open && panel === id}
                  onClick={(event) => openPanel(id, event.currentTarget)}
                  className={cn(actionClass, 'min-h-8 flex-row items-center gap-1.5 border-[#C7D4E4] bg-[#F1F4F8] px-2 text-start hover:border-[#9FB3CC] hover:bg-[#E2E9F2]')}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold leading-tight">
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[#2563BA]" />
                    {isPunjabi ? pa : label}
                  </span>
                  <Kbd className="hidden h-4 border-[#BDCDDE] bg-[#EDF3FA] text-[10px] text-[#173B66] sm:inline-flex">{shortcut}</Kbd>
                </button>
              ))}
            </nav>
            {functionKeys.length > 0 && onFunctionKey && (
              <div aria-label="Contextual function commands" className="flex min-w-max shrink-0 items-center gap-1.5 border-l border-[#D5DFE9] pl-2">
                {functionKeys.map((fk) => (
                  <button
                    key={fk.key}
                    type="button"
                    disabled={fk.disabled}
                    title={fk.disabled ? fk.disabledReason : `${fk.key}: ${fk.label || 'Command'}`}
                    aria-label={`${fk.key} ${fk.label || 'Command'}`}
                    onClick={() => onFunctionKey(fk)}
                    className={cn(
                      'inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border border-[#C7D4E4] bg-[#F1F4F8] px-2 text-xs font-semibold text-[#172B45] transition-colors hover:border-[#9FB3CC] hover:bg-[#E2E9F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563BA]',
                      fk.disabled && 'cursor-not-allowed opacity-45'
                    )}
                  >
                    <span className="rounded bg-[#102D50]/10 px-1 py-0.5 font-mono text-[10px] font-black text-[#102D50]">{fk.key}</span>
                    <span>{fk.label}</span>
                  </button>
                ))}
              </div>
            )}
            {children}
          </>
        )}
      </div>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="no-print max-h-[min(85dvh,44rem)] max-w-[42rem] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-xl border-[#9BB0C9] bg-[#F1F5FA] p-0 text-[#172B45] sm:rounded-xl sm:p-0"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (document.activeElement === document.body) {
              opener.current?.focus();
              if (!opener.current) document.querySelector<HTMLElement>('[data-desktop-more]')?.focus();
            }
            const run = afterClose.current;
            afterClose.current = null;
            run?.();
          }}
        >
          <DialogHeader className="border-b border-[#CCD9E8] px-4 pb-3 pt-4 text-start sm:px-5">
            <DialogTitle className="flex items-center gap-2 pr-8 text-[#102D50]">
              <PanelsTopLeft aria-hidden="true" className="h-5 w-5 text-[#2563BA]" />
              {commandsLabel}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {isPunjabi ? 'ਇੱਕ ਸ਼੍ਰੇਣੀ ਅਤੇ ਕਮਾਂਡ ਚੁਣੋ।' : 'Choose a category and command.'}
            </DialogDescription>
          </DialogHeader>
          <Tabs
            value={panel}
            onValueChange={(value) => {
              setRunError('');
              setPanel(value as PanelId);
            }}
            className="flex min-h-0 flex-col"
          >
            <div className="overflow-x-auto border-b border-[#CCD9E8]">
              <TabsList className="w-full min-w-max justify-start gap-1 rounded-none bg-transparent px-3 py-2 sm:px-4">
                {COMMAND_PANELS.map(({ id, label, pa }) => (
                  <TabsTrigger key={id} value={id} className="px-2.5 text-[#294664] data-[state=active]:bg-[#102D50] data-[state=active]:text-white">
                    {isPunjabi ? pa : label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            {COMMAND_PANELS.map(({ id }) => (
              <TabsContent key={id} value={id} className="m-0 min-h-0 space-y-4 overflow-y-auto p-4 focus-visible:ring-inset sm:p-5">
                {runError && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-2 text-sm text-rose-800">{runError}</p>}
                {running && <p role="status" className="text-sm text-[#38536E]">{isPunjabi ? 'ਕਮਾਂਡ ਚੱਲ ਰਹੀ ਹੈ…' : 'Running command…'}</p>}
                {groups.filter((group) => group.panel === id).map((group) => (
                  <section key={group.label} aria-label={isPunjabi ? group.pa || group.label : group.label}>
                    <h3 className="mb-1.5 text-xs font-bold text-[#38536E]">{isPunjabi ? group.pa || group.label : group.label}</h3>
                    <CommandRows
                      items={isPunjabi ? group.items.map((item) => ({ ...item, label: item.pa || item.label })) : group.items}
                      pending={running}
                      onSelect={(commandId) => {
                        if (running) return;
                        afterClose.current = group.items.find((item) => item.id === commandId)?.run ?? null;
                        onOpenChange(false);
                      }}
                    />
                  </section>
                ))}
                {nativeGroups.filter((group) => panelForNativeGroup(group.label) === id && group.items.length > 0).map((group) => (
                  <section key={group.label} aria-label={group.label}>
                    <h3 className="mb-1.5 text-xs font-bold text-[#38536E]">{group.label}</h3>
                    <CommandRows
                      items={group.items.map((item) => ({
                        ...item,
                        disabled: !item.enabled,
                        shortcut: displayAccelerator(item.accelerator),
                      }))}
                      pending={running}
                      onSelect={runNative}
                    />
                  </section>
                ))}
                {loadState === 'loading' && (
                  <p role="status" className="text-sm text-[#38536E]">{isPunjabi ? 'ਡੈਸਕਟਾਪ ਮੀਨੂ ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ…' : 'Loading desktop menu…'}</p>
                )}
                {loadState === 'unavailable' && (
                  <p className="text-sm text-[#38536E]">{isPunjabi ? 'ਇਸ ਵਰਜਨ ਵਿੱਚ ਨੇਟਿਵ ਮੀਨੂ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।' : 'The native menu is unavailable in this version.'}</p>
                )}
                {loadState === 'error' && (
                  <div className="flex flex-wrap items-center gap-2 text-sm text-rose-800">
                    <p role="alert">{isPunjabi ? 'ਡੈਸਕਟਾਪ ਮੀਨੂ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕਿਆ।' : 'The desktop menu could not be loaded.'}</p>
                    <button
                      type="button"
                      className="rounded border border-rose-300 bg-white px-2 py-1 font-semibold hover:bg-rose-50 focus-visible:outline focus-visible:outline-2"
                      onClick={() => {
                        setLoadState('loading');
                        setRefresh((value) => value + 1);
                      }}
                    >
                      {isPunjabi ? 'ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ' : 'Retry'}
                    </button>
                  </div>
                )}
              </TabsContent>
            ))}
          </Tabs>
        </DialogContent>
      </Dialog>
    </>
  );
}
