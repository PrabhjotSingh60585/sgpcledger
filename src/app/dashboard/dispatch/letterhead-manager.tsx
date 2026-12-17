'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Building2, Upload, FileText, CheckCircle2, ShieldCheck, Sparkles, RefreshCw, Eye, ArrowRight, AlertCircle, Layers } from 'lucide-react';
import type { BranchLetterheadTemplate } from '@/lib/types';

export function LetterheadManager() {
  const { currentUserProfile, currentUserRole, safeNonAdminUsers, currentUser } = useData();
  const { toast } = useToast();

  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'super-admin' || currentUserRole === 'superadmin';
  const branchId = currentUserProfile?.branchId || currentUser?.uid || 'default-branch';
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>(branchId);

  const [templates, setTemplates] = React.useState<BranchLetterheadTemplate[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isDialogOpen, setIsDialogOpen] = React.useState(false);

  // Form State
  const [branchName, setBranchName] = React.useState('');
  const [institutionHeader, setInstitutionHeader] = React.useState('Shiromani Gurdwara Parbandhak Committee');
  const [subHeader, setSubHeader] = React.useState('');
  const [addressLine, setAddressLine] = React.useState('');
  const [contactPhone, setContactPhone] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [authorizedSignatory, setAuthorizedSignatory] = React.useState('');
  const [signatoryDesignation, setSignatoryDesignation] = React.useState('Secretary / In-Charge');
  const [templateType, setTemplateType] = React.useState<'pdf' | 'image' | 'digital_config'>('digital_config');
  const [logoUrl, setLogoUrl] = React.useState('');
  const [headerImageUrl, setHeaderImageUrl] = React.useState('');
  const [footerImageUrl, setFooterImageUrl] = React.useState('');
  const [marginTopMm, setMarginTopMm] = React.useState(35);
  const [marginBottomMm, setMarginBottomMm] = React.useState(25);
  const [marginLeftMm, setMarginLeftMm] = React.useState(25);
  const [marginRightMm, setMarginRightMm] = React.useState(25);
  const [isSaving, setIsSaving] = React.useState(false);

  const fetchLetterheads = React.useCallback(async (targetBranch: string) => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/communication/letterhead?branchId=${encodeURIComponent(targetBranch)}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.templates)) {
        setTemplates(json.templates);
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Fetch Error', description: (e instanceof Error ? e.message : String(e)) || 'Failed to fetch letterheads' });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    fetchLetterheads(selectedBranchId);
  }, [selectedBranchId, fetchLetterheads]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, setter: (val: string) => void) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast({ variant: 'destructive', title: 'File Too Large', description: 'Maximum file size is 2MB for letterhead assets.' });
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        setter(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveLetterhead = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const payload: Partial<BranchLetterheadTemplate> = {
        branchId: selectedBranchId,
        branchName: branchName || currentUserProfile?.branchName || 'Official Branch',
        institutionHeader,
        subHeader,
        addressLine,
        contactPhone,
        contactEmail,
        authorizedSignatory,
        signatoryDesignation,
        templateType,
        logoUrl: logoUrl || undefined,
        headerImageUrl: headerImageUrl || undefined,
        footerImageUrl: footerImageUrl || undefined,
        marginTopMm: Number(marginTopMm),
        marginBottomMm: Number(marginBottomMm),
        marginLeftMm: Number(marginLeftMm),
        marginRightMm: Number(marginRightMm),
        isActive: true,
      };

      const res = await fetch('/api/communication/letterhead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save letterhead');
      }

      toast({
        title: 'Letterhead Registered',
        description: `Version ${data.template?.version || 1} has been activated as the official branch document identity.`,
      });
      setIsDialogOpen(false);
      fetchLetterheads(selectedBranchId);
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Save Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-primary font-black uppercase text-xs tracking-wider">
            <Building2 className="h-4 w-4" />
            Official Letterhead &amp; Document Identity
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
            Branch Letterhead Registry &amp; Versioning
          </h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-2xl font-medium">
            Manage authenticated institutional headers, authorised signatories, paper margins, and official logos.
            Every generated letter will automatically link to the active letterhead version for legal auditability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-muted-foreground">Branch:</span>
              <Select value={selectedBranchId} onValueChange={(val) => setSelectedBranchId(val)}>
                <SelectTrigger className="w-[180px] h-9 text-xs font-bold rounded-xl bg-white dark:bg-slate-800">
                  <SelectValue placeholder="Select Branch" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value={branchId}>My Branch ({currentUserProfile?.branchName || 'Current'})</SelectItem>
                  {safeNonAdminUsers.map((u) => (
                    <SelectItem key={u.uid} value={u.uid}>
                      {u.displayName || u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <Button
            onClick={() => {
              setBranchName(currentUserProfile?.branchName || '');
              setIsDialogOpen(true);
            }}
            className="rounded-2xl font-bold text-xs h-10 px-5 gap-2 bg-primary text-white shadow-md active:scale-95"
          >
            <Upload className="h-4 w-4" />
            Upload / Configure Letterhead
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-xs font-bold text-muted-foreground flex items-center justify-center gap-2">
          <RefreshCw className="h-4 w-4 animate-spin text-primary" /> Fetching letterhead templates...
        </div>
      ) : templates.length === 0 ? (
        <Card className="rounded-3xl border-dashed border-2 text-center p-12 bg-muted/10">
          <Building2 className="h-10 w-10 mx-auto text-muted-foreground opacity-40 mb-3" />
          <h3 className="text-base font-black text-slate-800 dark:text-slate-200">No Custom Letterhead Configured Yet</h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1 mb-6">
            This branch is currently using the SGPC standardized institutional default letterhead. Upload your branch-specific official template or configure your authorized signatory.
          </p>
          <Button
            onClick={() => {
              setBranchName(currentUserProfile?.branchName || '');
              setIsDialogOpen(true);
            }}
            variant="outline"
            className="rounded-2xl font-bold text-xs px-6"
          >
            Create Branch Template
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {templates.map((tpl) => (
            <Card key={tpl.id} className="rounded-3xl border shadow-md bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between">
              <div>
                <CardHeader className="bg-slate-50/50 dark:bg-slate-800/30 border-b pb-4">
                  <div className="flex items-center justify-between">
                    <Badge variant={tpl.isActive ? 'default' : 'secondary'} className="text-[10px] font-black uppercase">
                      {tpl.isActive ? 'Active Official Version' : 'Historical Version'}
                    </Badge>
                    <span className="text-[10px] font-bold text-muted-foreground">v{tpl.version}</span>
                  </div>
                  <CardTitle className="text-base font-black text-slate-900 dark:text-white mt-2">
                    {tpl.branchName}
                  </CardTitle>
                  <CardDescription className="text-xs font-medium line-clamp-1">
                    {tpl.institutionHeader}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-4 space-y-3 text-xs">
                  {tpl.headerImageUrl && (
                    <div className="rounded-xl overflow-hidden border h-20 bg-slate-100 flex items-center justify-center">
                      <img src={tpl.headerImageUrl} alt="Header" className="h-full object-contain" />
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
                    <div>
                      <span className="font-bold text-slate-700 dark:text-slate-300">Format:</span> {tpl.templateType.toUpperCase()}
                    </div>
                    <div>
                      <span className="font-bold text-slate-700 dark:text-slate-300">Paper:</span> {tpl.paperSize}
                    </div>
                    <div>
                      <span className="font-bold text-slate-700 dark:text-slate-300">Top Margin:</span> {tpl.marginTopMm}mm
                    </div>
                    <div>
                      <span className="font-bold text-slate-700 dark:text-slate-300">Side Margins:</span> {tpl.marginLeftMm}mm
                    </div>
                  </div>
                  {tpl.authorizedSignatory && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border text-[11px]">
                      <div className="font-black text-slate-800 dark:text-slate-200">{tpl.authorizedSignatory}</div>
                      <div className="text-muted-foreground text-[10px] font-semibold">{tpl.signatoryDesignation}</div>
                    </div>
                  )}
                </CardContent>
              </div>
              <CardFooter className="border-t pt-3 pb-3 bg-slate-50/50 dark:bg-slate-800/20 flex items-center justify-between text-[10px] text-muted-foreground font-semibold">
                <span>Effective: {tpl.effectiveDate ? new Date(tpl.effectiveDate).toLocaleDateString() : 'Active'}</span>
                <span className="flex items-center gap-1 text-emerald-600 font-bold">
                  <ShieldCheck className="h-3.5 w-3.5" /> Verified
                </span>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Upload / Config Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-black flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              Configure Official Branch Letterhead
            </DialogTitle>
            <DialogDescription className="text-xs">
              Every document generated by this branch will inherit these legal headers, margins, and credentials.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveLetterhead} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Branch / Office Name</Label>
                <Input
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="e.g. Guru Ram Das Institute / Accounts Branch"
                  className="rounded-xl h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Template Type</Label>
                <Select value={templateType} onValueChange={(val: any) => setTemplateType(val)}>
                  <SelectTrigger className="rounded-xl h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="digital_config">Digital High-Precision SGPC Layout</SelectItem>
                    <SelectItem value="image">Uploaded Graphic Letterhead (PNG/JPG)</SelectItem>
                    <SelectItem value="pdf">Pre-printed PDF Background Template</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Main Institution Header</Label>
              <Input
                required
                value={institutionHeader}
                onChange={(e) => setInstitutionHeader(e.target.value)}
                placeholder="Shiromani Gurdwara Parbandhak Committee"
                className="rounded-xl h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Sub Header / Tagline</Label>
                <Input
                  value={subHeader}
                  onChange={(e) => setSubHeader(e.target.value)}
                  placeholder="e.g. Directorate of Education"
                  className="rounded-xl h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Address Line</Label>
                <Input
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="Teja Singh Samundri Hall, Sri Amritsar"
                  className="rounded-xl h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Contact Phone / EPABX</Label>
                <Input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91-183-2553956"
                  className="rounded-xl h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Official Email</Label>
                <Input
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="info@sgpc.net"
                  className="rounded-xl h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Authorized Signatory Name</Label>
                <Input
                  value={authorizedSignatory}
                  onChange={(e) => setAuthorizedSignatory(e.target.value)}
                  placeholder="e.g. S. Partap Singh"
                  className="rounded-xl h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Signatory Designation</Label>
                <Input
                  value={signatoryDesignation}
                  onChange={(e) => setSignatoryDesignation(e.target.value)}
                  placeholder="Secretary / Officer In-Charge"
                  className="rounded-xl h-9 text-xs"
                />
              </div>
            </div>

            {/* Asset Uploads */}
            <div className="space-y-3 p-4 rounded-2xl bg-muted/40 border">
              <div className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Official Letterhead Artwork Assets
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">Header Artwork / Pre-printed Banner</Label>
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,application/pdf"
                    onChange={(e) => handleFileUpload(e, setHeaderImageUrl)}
                    className="rounded-xl h-9 text-xs"
                  />
                  {headerImageUrl && <span className="text-[10px] text-emerald-600 font-bold">✓ Header graphic loaded</span>}
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] font-bold">Branch Crest / Logo</Label>
                  <Input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => handleFileUpload(e, setLogoUrl)}
                    className="rounded-xl h-9 text-xs"
                  />
                  {logoUrl && <span className="text-[10px] text-emerald-600 font-bold">✓ Logo loaded</span>}
                </div>
              </div>
            </div>

            {/* Margins */}
            <div className="grid grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-bold">Top Margin (mm)</Label>
                <Input
                  type="number"
                  value={marginTopMm}
                  onChange={(e) => setMarginTopMm(Number(e.target.value))}
                  className="rounded-xl h-8 text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold">Bottom Margin (mm)</Label>
                <Input
                  type="number"
                  value={marginBottomMm}
                  onChange={(e) => setMarginBottomMm(Number(e.target.value))}
                  className="rounded-xl h-8 text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold">Left Margin (mm)</Label>
                <Input
                  type="number"
                  value={marginLeftMm}
                  onChange={(e) => setMarginLeftMm(Number(e.target.value))}
                  className="rounded-xl h-8 text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold">Right Margin (mm)</Label>
                <Input
                  type="number"
                  value={marginRightMm}
                  onChange={(e) => setMarginRightMm(Number(e.target.value))}
                  className="rounded-xl h-8 text-xs font-bold"
                />
              </div>
            </div>

            <DialogFooter className="pt-3">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)} className="rounded-xl text-xs font-bold">
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving} className="rounded-xl text-xs font-black bg-primary text-white">
                {isSaving ? 'Registering Version...' : 'Save & Activate Letterhead'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
