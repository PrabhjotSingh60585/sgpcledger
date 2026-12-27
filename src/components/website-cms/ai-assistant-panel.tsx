'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Sparkles, Send } from 'lucide-react';

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

const QUICK_PROMPTS = [
  'Find pages with missing SEO',
  'Find duplicate images',
  'Show unpublished pages',
  'Prepare announcement',
  'Show campaigns',
];

export function AiAssistantPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const [command, setCommand] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [response, setResponse] = React.useState<{
    mode: string;
    summary: string;
    items: string[];
    notice: string;
  } | null>(null);

  const runCommand = async (text: string) => {
    const query = text.trim();
    if (!query) return;
    setLoading(true);
    setCommand(query);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/website-cms/ai-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ schoolSlug, command: query }),
      });
      const json = await res.json();
      if (res.ok && json?.success) {
        setResponse({
          mode: json.mode || 'read',
          summary: json.summary || '',
          items: Array.isArray(json.items) ? json.items : [],
          notice: json.notice || '',
        });
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="rounded-2xl border-indigo-200 dark:border-indigo-900">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-600" />
          AI Website Assistant
          <Badge variant="outline" className="text-[10px]">Read / Prepare Only</Badge>
        </CardTitle>
        <CardDescription className="text-xs">
          Safe read/prepare helper for SEO audits, duplicate media checks, unpublished drafts, and bilingual notice prep. Never publishes or invents seat/fee data.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((q) => (
            <Button key={q} size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => void runCommand(q)} disabled={loading}>
              {q}
            </Button>
          ))}
        </div>

        <div className="flex gap-2">
          <Input
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void runCommand(command);
            }}
            placeholder="Ask e.g. Find pages with missing SEO..."
            className="text-xs"
          />
          <Button size="sm" disabled={loading || !command.trim()} onClick={() => void runCommand(command)} className="gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white">
            <Send className="w-3.5 h-3.5" /> Ask
          </Button>
        </div>

        {response && (
          <div className="rounded-xl border bg-muted/30 p-3 space-y-2 text-xs">
            <div className="flex items-center gap-2">
              <Badge className="text-[10px] uppercase">{response.mode}</Badge>
              <span className="font-bold">{response.summary}</span>
            </div>
            {response.items.length > 0 && (
              <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-muted-foreground">
                {response.items.map((item, idx) => (
                  <li key={`${idx}-${item.slice(0, 20)}`}>{item}</li>
                ))}
              </ul>
            )}
            <div className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">{response.notice}</div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
