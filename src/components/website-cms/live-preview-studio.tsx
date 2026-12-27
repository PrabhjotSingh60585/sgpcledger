'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ExternalLink, Monitor, RefreshCw, Send, Smartphone, Tablet } from 'lucide-react';

type ViewportMode = 'desktop' | 'tablet' | 'mobile';
type PreviewLang = 'en' | 'pa';

interface Props {
  websiteUrl: string;
  workflowStatus: string;
  publishedVersion: number;
  seoPassed: number;
  seoTotal: number;
  publishedNotices: number;
  activeBanners: number;
  visibleGallery: number;
  saving?: boolean;
  onPublish?: () => void;
}

const VIEWPORT_WIDTH: Record<ViewportMode, string> = {
  desktop: '100%',
  tablet: '768px',
  mobile: '390px',
};

export function LivePreviewStudio({
  websiteUrl,
  workflowStatus,
  publishedVersion,
  seoPassed,
  seoTotal,
  publishedNotices,
  activeBanners,
  visibleGallery,
  saving = false,
  onPublish,
}: Props) {
  const [viewport, setViewport] = React.useState<ViewportMode>('desktop');
  const [lang, setLang] = React.useState<PreviewLang>('en');
  const [reloadKey, setReloadKey] = React.useState(0);

  const safeBaseUrl = React.useMemo(() => {
    const trimmed = String(websiteUrl || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed.replace(/\/+$/, '') : 'https://baskps.vercel.app';
  }, [websiteUrl]);

  const previewUrl = `${safeBaseUrl}/?lang=${lang}&preview_ts=${reloadKey}`;

  return (
    <Card className="rounded-2xl">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Monitor className="w-4 h-4 text-[#0056a3]" />
              Website Live Preview Studio
              <Badge variant="outline" className="text-[10px]">v{publishedVersion}</Badge>
              <Badge className="text-[10px] capitalize bg-slate-100 text-slate-900 border">
                {workflowStatus}
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              Inspect the live connected school website across desktop, tablet, and mobile viewports in English or Punjabi.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setReloadKey((k) => k + 1)} className="h-8 text-xs gap-1">
              <RefreshCw className="w-3.5 h-3.5" /> Reload
            </Button>
            <a href={previewUrl} target="_blank" rel="noopener noreferrer">
              <Button size="sm" variant="outline" className="h-8 text-xs gap-1">
                <ExternalLink className="w-3.5 h-3.5" /> Open Tab
              </Button>
            </a>
            {onPublish && (
              <Button
                size="sm"
                disabled={saving}
                onClick={onPublish}
                className="h-8 text-xs gap-1 bg-[#0056a3] hover:bg-[#004482] text-white font-bold"
              >
                <Send className="w-3.5 h-3.5" /> {saving ? 'Publishing…' : 'Submit & Publish'}
              </Button>
            )}
          </div>
        </div>

        {/* Readiness Snapshot Bar */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <Badge variant="outline">SEO: {seoPassed}/{seoTotal}</Badge>
          <Badge variant="outline">Notices: {publishedNotices}</Badge>
          <Badge variant="outline">Banners: {activeBanners}</Badge>
          <Badge variant="outline">Gallery: {visibleGallery}</Badge>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <div className="flex items-center rounded-lg border p-0.5 bg-muted/40">
              <Button
                size="sm"
                variant={lang === 'en' ? 'default' : 'ghost'}
                className="h-7 px-2.5 text-[11px]"
                onClick={() => setLang('en')}
              >
                EN
              </Button>
              <Button
                size="sm"
                variant={lang === 'pa' ? 'default' : 'ghost'}
                className="h-7 px-2.5 text-[11px]"
                onClick={() => setLang('pa')}
              >
                ਪੰਜਾਬੀ
              </Button>
            </div>
            <div className="flex items-center rounded-lg border p-0.5 bg-muted/40">
              <Button
                size="sm"
                variant={viewport === 'desktop' ? 'default' : 'ghost'}
                className="h-7 px-2"
                aria-label="Desktop preview"
                onClick={() => setViewport('desktop')}
              >
                <Monitor className="w-3.5 h-3.5" />
              </Button>
              <Button
                size="sm"
                variant={viewport === 'tablet' ? 'default' : 'ghost'}
                className="h-7 px-2"
                aria-label="Tablet preview"
                onClick={() => setViewport('tablet')}
              >
                <Tablet className="w-3.5 h-3.5" />
              </Button>
              <Button
                size="sm"
                variant={viewport === 'mobile' ? 'default' : 'ghost'}
                className="h-7 px-2"
                aria-label="Mobile preview"
                onClick={() => setViewport('mobile')}
              >
                <Smartphone className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="w-full overflow-x-auto rounded-xl border bg-slate-100 dark:bg-slate-950 p-3 flex justify-center">
          <iframe
            key={`${viewport}-${lang}-${reloadKey}`}
            src={previewUrl}
            title={`Website Live Preview (${viewport}, ${lang})`}
            style={{ width: VIEWPORT_WIDTH[viewport], height: '640px', maxWidth: '100%' }}
            className="rounded-lg border bg-white shadow-sm transition-all duration-200"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Tip: If the connected website restricts iframe embedding (`X-Frame-Options`), use <strong>Open Tab</strong> to inspect directly.
        </p>
      </CardContent>
    </Card>
  );
}
