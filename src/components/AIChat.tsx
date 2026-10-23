'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Sparkles, Loader2, Send } from 'lucide-react';
import { useData } from '@/context/data-context';
import { streamFirebaseAIText } from '@/lib/firebase-ai';

export default function AIChat() {
  const { currentBranchId, currentUserRole } = useData();
  const [prompt, setPrompt] = React.useState('');
  const [response, setResponse] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;

    setLoading(true);
    setResponse('');
    
    try {
      const context = `Institutional role: ${currentUserRole || 'staff'}; selected branch: ${currentBranchId || 'current institution'}.`;
      await streamFirebaseAIText(`${context}\n\n${prompt}`, (chunk) => {
        setResponse((prev) => prev + chunk);
      }, {
        systemInstruction: 'You are an institutional finance assistant. Analyze only information supplied in the conversation. Do not claim to read private account records unless the user includes them. State uncertainty clearly and do not invent figures.',
      });
    } catch (err) {
      setResponse(err instanceof Error ? err.message : 'Firebase AI request failed. Please check the connection and Firebase AI Logic setup.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-2xl mx-auto rounded-3xl shadow-xl overflow-hidden border-none bg-white/50 backdrop-blur-md text-slate-900">
      <CardHeader className="bg-primary/5 border-b py-6">
        <CardTitle className="text-xl font-black flex items-center gap-2 text-slate-900">
          <Sparkles className="h-5 w-5 text-primary" />
          Institutional Finance Assistant
        </CardTitle>
      </CardHeader>
      <CardContent className="p-8 space-y-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask anything about institutional finance..."
              className="w-full min-h-[120px] p-4 rounded-2xl bg-muted/50 border-none shadow-inner focus:ring-2 focus:ring-primary/20 font-medium resize-none text-slate-900"
            />
          </div>
          <Button 
            type="submit" 
            className="w-full h-12 rounded-xl font-black uppercase text-xs tracking-widest shadow-lg bg-primary text-white"
            disabled={loading || !prompt.trim()}
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Streaming Analysis...
              </>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" />
                Generate Audit
              </>
            )}
          </Button>
        </form>

        {response && (
          <div className="p-6 rounded-2xl bg-primary/5 border-2 border-dashed border-primary/10 animate-in fade-in slide-in-from-top-2 duration-500">
            <p className="text-sm font-medium leading-relaxed text-slate-800 whitespace-pre-wrap">
              {response}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
