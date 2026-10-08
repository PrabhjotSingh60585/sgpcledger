'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, LayoutGrid, Download, Plus, Play, Sparkles } from 'lucide-react';

export function CustomReportBuilder() {
  return (
    <div className="space-y-6">
      <div className="rounded-3xl border-2 border-primary/20 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 text-white">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-5 w-5 text-indigo-400" />
            <h2 className="text-xl font-black tracking-tight">Custom Report Builder & Data Export</h2>
          </div>
          <p className="text-xs text-white/70">
            Design and generate complex multi-collection analytical reports. Export directly to CSV/Excel.
          </p>
        </div>
        <Button className="rounded-xl font-black text-xs h-10 px-5 gap-2 bg-indigo-600 hover:bg-indigo-700 text-white shadow-md">
          <Sparkles className="h-4 w-4 text-indigo-200" /> New AI Query
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-5 pb-3 border-b flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-black flex items-center gap-2">
                <Table className="h-4 w-4 text-primary" /> Query Visual Editor
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Select Primary Data Source</p>
                <Select defaultValue="salaries">
                  <SelectTrigger className="w-[240px] h-10 rounded-xl font-bold bg-muted/30">
                    <SelectValue placeholder="Select collection" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="salaries">Monthly Payroll (salaries)</SelectItem>
                    <SelectItem value="advances">Treasury Advances (advances)</SelectItem>
                    <SelectItem value="leaves">Leave Requests (leave_requests)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Apply Filters</p>
                <div className="flex items-center gap-2">
                  <Select defaultValue="year">
                    <SelectTrigger className="w-[120px] h-9 rounded-lg text-xs bg-muted/30">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent><SelectItem value="year">Year</SelectItem></SelectContent>
                  </Select>
                  <Select defaultValue="eq">
                    <SelectTrigger className="w-[100px] h-9 rounded-lg text-xs bg-muted/30">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent><SelectItem value="eq">Equals</SelectItem></SelectContent>
                  </Select>
                  <Badge variant="outline" className="h-9 px-3 rounded-lg font-mono">2026</Badge>
                  <Button variant="ghost" size="sm" className="h-9 w-9 p-0 rounded-lg"><Plus className="h-4 w-4" /></Button>
                </div>
              </div>

              <div className="pt-4 border-t flex justify-end">
                <Button className="rounded-xl text-xs font-bold gap-2">
                  <Play className="h-3 w-3" /> Execute Preview
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-4 pb-2 border-b">
              <CardTitle className="text-sm font-black">Saved Reports</CardTitle>
            </CardHeader>
            <CardContent className="p-0 divide-y">
              {[
                { name: 'Q1 Advance Register', date: '2 days ago' },
                { name: 'Monthly Arrears Summary', date: '1 week ago' },
                { name: 'Branch Expense Ledger', date: '2 weeks ago' },
              ].map(report => (
                <div key={report.name} className="p-4 hover:bg-muted/30 flex items-center justify-between group cursor-pointer">
                  <div>
                    <p className="text-sm font-bold">{report.name}</p>
                    <p className="text-[10px] text-muted-foreground">Generated: {report.date}</p>
                  </div>
                  <Download className="h-4 w-4 text-muted-foreground group-hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
