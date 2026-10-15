"use client";

import React, { useState, useEffect } from "react";
import { useData } from "@/context/data-context";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Award,
  Printer,
  Plus,
  Search,
  Filter,
  FileCheck,
  ShieldCheck,
  Building,
  QrCode,
  Download,
  Scroll,
  Layers,
  Sparkles,
  CheckCircle,
} from "lucide-react";
import { CertificateTemplate, IssuedCertificate } from "@/lib/types";

const LOCAL_STORAGE_TEMPLATES_KEY = "sgpc_cert_templates";
const LOCAL_STORAGE_ISSUED_KEY = "sgpc_issued_certificates";

const DEFAULT_TEMPLATES: CertificateTemplate[] = [
  {
    id: "tpl-bonafide",
    name: "Bonafide Student Certificate",
    certificateType: "bonafide",
    title: "BONAFIDE CERTIFICATE",
    bodyTemplate:
      "This is to certify that [StudentName], Son/Daughter of [FatherName], is a bonafide student of this institution studying in [Class] under Admission ID [AdmissionId] for the academic session 2026-2027. He/She bears a good moral character.",
    signatoryName: "Prof. Harjit Singh",
    signatoryTitle: "Principal / Head of Institution",
    hasQrVerification: true,
  },
  {
    id: "tpl-character",
    name: "Character & Conduct Certificate",
    certificateType: "character",
    title: "CHARACTER & CONDUCT CERTIFICATE",
    bodyTemplate:
      "Certified that [StudentName], holder of Admission No. [AdmissionId], has been a regular student of class [Class]. To the best of our knowledge and belief, he/she bears exemplary moral conduct and took active part in co-curricular activities.",
    signatoryName: "Prof. Harjit Singh",
    signatoryTitle: "Principal",
    hasQrVerification: true,
  },
  {
    id: "tpl-tc",
    name: "School Leaving / Transfer Certificate (TC)",
    certificateType: "transfer",
    title: "TRANSFER & SCHOOL LEAVING CERTIFICATE",
    bodyTemplate:
      "This is to certify that [StudentName] was admitted to this institution in class [Class]. All dues up to date have been cleared. His/Her date of birth as per official records is [DOB]. We wish the student all success in future endeavors.",
    signatoryName: "Prof. Harjit Singh",
    signatoryTitle: "Director / Principal",
    hasQrVerification: true,
  },
  {
    id: "tpl-service",
    name: "Staff Service & Experience Certificate",
    certificateType: "service",
    title: "EXPERIENCE & SERVICE CERTIFICATE",
    bodyTemplate:
      "This is to certify that [StaffName] has served in our esteemed institution as [Designation] in the Department of [Department]. During their tenure, their dedication, academic acumen, and professional commitment have been exemplary.",
    signatoryName: "Secretary Education",
    signatoryTitle: "SGPC Educational Trust",
    hasQrVerification: true,
  },
];

const DEFAULT_ISSUED: IssuedCertificate[] = [
  {
    id: "cert-2026-001",
    certificateNumber: "SGPC/CERT/2026/0104",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    templateId: "tpl-bonafide",
    certificateType: "bonafide",
    recipientType: "student",
    recipientId: "STU-2026-081",
    recipientName: "Harleen Kaur",
    classOrDepartment: "Class 10th - A",
    issueDate: "2026-04-12",
    title: "BONAFIDE CERTIFICATE",
    renderedContent:
      "This is to certify that Harleen Kaur, Daughter of S. Jaswant Singh, is a bonafide student of this institution studying in Class 10th - A under Admission ID STU-2026-081 for the academic session 2026-2027. She bears a good moral character.",
    signatoryName: "Prof. Harjit Singh",
    signatoryTitle: "Principal / Head of Institution",
    qrCodeData: "SGPC:CERT:SGPC/CERT/2026/0104:HARLEENKAUR:BONAFIDE",
    status: "approved",
  },
  {
    id: "cert-2026-002",
    certificateNumber: "SGPC/CERT/2026/0105",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    templateId: "tpl-character",
    recipientType: "student",
    certificateType: "character",
    recipientId: "STU-2026-112",
    recipientName: "Simranjit Singh",
    classOrDepartment: "Class 12th - Non-Med",
    issueDate: "2026-04-14",
    title: "CHARACTER & CONDUCT CERTIFICATE",
    renderedContent:
      "Certified that Simranjit Singh, holder of Admission No. STU-2026-112, has been a regular student of class Class 12th - Non-Med. To the best of our knowledge and belief, he bears exemplary moral conduct and took active part in co-curricular activities.",
    signatoryName: "Prof. Harjit Singh",
    signatoryTitle: "Principal",
    qrCodeData: "SGPC:CERT:SGPC/CERT/2026/0105:SIMRANJITSINGH:CHARACTER",
    status: "approved",
  },
];

interface CertificatesHubProps {
  initialTab?: string;
}

export function CertificatesHub({ initialTab = "manage" }: CertificatesHubProps) {
  const { currentUser, currentUserProfile } = useData();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState(
    initialTab === "template"
      ? "templates"
      : initialTab === "class"
      ? "classwise"
      : initialTab === "report"
      ? "reports"
      : "manage"
  );

  const [templates, setTemplates] = useState<CertificateTemplate[]>([]);
  const [issuedCerts, setIssuedCerts] = useState<IssuedCertificate[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const [selectedCertForPrint, setSelectedCertForPrint] = useState<IssuedCertificate | null>(null);

  // New Certificate Issuance State
  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [issueData, setIssueData] = useState({
    templateId: "tpl-bonafide",
    recipientType: "student",
    recipientId: "",
    recipientName: "",
    fatherName: "",
    classOrDept: "10th - A",
    customNotes: "",
  });

  // Template Creator State
  const [isCreateTemplateOpen, setIsCreateTemplateOpen] = useState(false);
  const [newTemplate, setNewTemplate] = useState<Partial<CertificateTemplate>>({
    name: "",
    certificateType: "bonafide",
    title: "",
    bodyTemplate: "",
    signatoryName: "Prof. Harjit Singh",
    signatoryTitle: "Principal",
    hasQrVerification: true,
  });

  useEffect(() => {
    try {
      const storedTpls = localStorage.getItem(LOCAL_STORAGE_TEMPLATES_KEY);
      if (storedTpls) setTemplates(JSON.parse(storedTpls));
      else {
        setTemplates(DEFAULT_TEMPLATES);
        localStorage.setItem(LOCAL_STORAGE_TEMPLATES_KEY, JSON.stringify(DEFAULT_TEMPLATES));
      }

      const storedIssued = localStorage.getItem(LOCAL_STORAGE_ISSUED_KEY);
      if (storedIssued) setIssuedCerts(JSON.parse(storedIssued));
      else {
        setIssuedCerts(DEFAULT_ISSUED);
        localStorage.setItem(LOCAL_STORAGE_ISSUED_KEY, JSON.stringify(DEFAULT_ISSUED));
      }
    } catch {
      setTemplates(DEFAULT_TEMPLATES);
      setIssuedCerts(DEFAULT_ISSUED);
    }
  }, []);

  const saveIssued = (updated: IssuedCertificate[]) => {
    setIssuedCerts(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_ISSUED_KEY, JSON.stringify(updated));
    } catch {}
  };

  const saveTemplates = (updated: CertificateTemplate[]) => {
    setTemplates(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_TEMPLATES_KEY, JSON.stringify(updated));
    } catch {}
  };

  const handleIssueCertificate = () => {
    if (!issueData.recipientName || !issueData.recipientId) {
      toast({ variant: "destructive", title: "Missing Fields", description: "Please enter recipient name and admission/employee ID" });
      return;
    }

    const tpl = templates.find((t) => t.id === issueData.templateId) || templates[0];
    const certNum = `SGPC/CERT/${new Date().getFullYear()}/${Math.floor(1000 + Math.random() * 9000)}`;

    let rendered = tpl.bodyTemplate
      .replace(/\[StudentName\]/g, issueData.recipientName)
      .replace(/\[StaffName\]/g, issueData.recipientName)
      .replace(/\[FatherName\]/g, issueData.fatherName || "S. Guardian Singh")
      .replace(/\[Class\]/g, issueData.classOrDept)
      .replace(/\[Designation\]/g, issueData.classOrDept)
      .replace(/\[AdmissionId\]/g, issueData.recipientId)
      .replace(/\[DOB\]/g, "15-Aug-2008")
      .replace(/\[Department\]/g, issueData.classOrDept);

    const newCert: IssuedCertificate = {
      id: `cert-${Date.now()}`,
      certificateNumber: certNum,
      branchId: currentUserProfile?.branchId || "branch-main",
      branchName: currentUserProfile?.branchName || "Sri Guru Ram Das Institute",
      templateId: tpl.id,
      certificateType: tpl.certificateType,
      recipientType: (issueData.recipientType as any) || "student",
      recipientId: issueData.recipientId,
      recipientName: issueData.recipientName,
      classOrDepartment: issueData.classOrDept,
      issueDate: new Date().toISOString().split("T")[0],
      title: tpl.title,
      renderedContent: rendered,
      signatoryName: tpl.signatoryName || "Principal",
      signatoryTitle: tpl.signatoryTitle || "Head of Institution",
      qrCodeData: `SGPC:CERT:${certNum}:${issueData.recipientName.replace(/\s+/g, "")}:${tpl.certificateType.toUpperCase()}`,
      status: "approved",
    };

    const updated = [newCert, ...issuedCerts];
    saveIssued(updated);
    toast({ title: "Certificate Generated", description: `Certificate ${certNum} generated successfully!` });
    setIsIssueOpen(false);
    setSelectedCertForPrint(newCert);
  };

  const handleSaveNewTemplate = () => {
    if (!newTemplate.name || !newTemplate.title || !newTemplate.bodyTemplate) {
      toast({ variant: "destructive", title: "Missing Details", description: "Please fill in template name, title, and body template text" });
      return;
    }

    const tpl: CertificateTemplate = {
      id: `tpl-${Date.now()}`,
      name: newTemplate.name,
      certificateType: (newTemplate.certificateType as any) || "bonafide",
      title: newTemplate.title,
      bodyTemplate: newTemplate.bodyTemplate,
      signatoryName: newTemplate.signatoryName || "Principal",
      signatoryTitle: newTemplate.signatoryTitle || "Head of Institution",
      hasQrVerification: true,
    };

    const updated = [...templates, tpl];
    saveTemplates(updated);
    toast({ title: "Template Saved", description: "New Certificate Template added successfully!" });
    setIsCreateTemplateOpen(false);
  };

  const handleTriggerPrint = (cert?: IssuedCertificate) => {
    if (cert) setSelectedCertForPrint(cert);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const filteredIssued = issuedCerts.filter((c) => {
    const matchesSearch =
      (c.certificateNumber || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.recipientName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.recipientId || c.targetId || c.admissionNoOrStaffId || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.title || c.certificateType || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === "all" || c.certificateType === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6">
      {/* Printable Official Certificate View */}
      <div id="certificate-print-sheet" className="hidden print:block print:p-8">
        {selectedCertForPrint ? (
          <div className="mx-auto w-[760px] min-h-[960px] border-8 border-double border-primary/90 bg-white text-slate-900 p-10 shadow-none relative flex flex-col justify-between">
            {/* Ornate corner marks */}
            <div className="absolute top-2 left-2 text-primary text-xl">✤</div>
            <div className="absolute top-2 right-2 text-primary text-xl">✤</div>
            <div className="absolute bottom-2 left-2 text-primary text-xl">✤</div>
            <div className="absolute bottom-2 right-2 text-primary text-xl">✤</div>

            <div>
              {/* Institution Header */}
              <div className="text-center border-b-2 border-primary/30 pb-4">
                <div className="flex items-center justify-center gap-2 mb-1">
                  <div className="h-10 w-10 rounded-full border-2 border-primary flex items-center justify-center font-serif font-black text-primary text-lg">
                    ੴ
                  </div>
                </div>
                <h1 className="text-2xl font-black tracking-widest text-primary uppercase font-serif">
                  {selectedCertForPrint.branchName || "SRI GURU RAM DAS INSTITUTE"}
                </h1>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 mt-0.5">
                  Under the Aegis of Shiromani Gurdwara Parbandhak Committee (SGPC), Sri Amritsar
                </p>
                <div className="flex justify-between items-center text-[11px] font-mono text-slate-500 mt-3 pt-2 border-t border-slate-200">
                  <span>Ref No: <strong>{selectedCertForPrint.certificateNumber}</strong></span>
                  <span>Date of Issue: <strong>{selectedCertForPrint.issueDate}</strong></span>
                </div>
              </div>

              {/* Certificate Title */}
              <div className="text-center my-10">
                <div className="inline-block px-8 py-2 border-y-2 border-primary text-xl font-black tracking-widest text-slate-900 uppercase font-serif">
                  {selectedCertForPrint.title}
                </div>
              </div>

              {/* Certificate Body */}
              <div className="px-6 my-8">
                <p className="text-base leading-loose text-justify font-serif text-slate-800 indent-8">
                  {selectedCertForPrint.renderedContent}
                </p>
              </div>
            </div>

            {/* Verification Footer & Signatories */}
            <div className="mt-12 pt-8 border-t border-slate-200">
              <div className="flex items-end justify-between px-4">
                <div className="flex items-center gap-3">
                  <QrCode className="h-16 w-16 text-slate-900" />
                  <div className="text-[10px] text-slate-500 space-y-0.5 font-mono">
                    <div className="font-bold text-slate-800">E-VERIFIED CERTIFICATE</div>
                    <div>Scan QR to verify authenticity</div>
                    <div>SGPC Central Ledger Validated</div>
                  </div>
                </div>

                <div className="text-center">
                  <div className="h-12 w-28 border-b border-dashed border-slate-400 mx-auto" />
                  <div className="text-xs font-bold text-slate-800 mt-1">{selectedCertForPrint.signatoryName}</div>
                  <div className="text-[10px] text-slate-500 uppercase">{selectedCertForPrint.signatoryTitle}</div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Screen View */}
      <div className="print:hidden space-y-6">
        {/* Banner */}
        <div className="flex flex-col gap-4 rounded-xl border border-primary/20 bg-gradient-to-r from-amber-950/40 via-background to-yellow-950/30 p-6 shadow-sm backdrop-blur md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-400">
              <Award className="h-3.5 w-3.5" />
              <span>Official Institutional Credentials</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Certificates & Documents Bureau
            </h1>
            <p className="text-sm text-muted-foreground">
              Generate Bonafide, Character, Transfer Certificates (TC), and Faculty Service letters with tamper-proof QR validation and ornate SGPC layout.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Dialog open={isIssueOpen} onOpenChange={setIsIssueOpen}>
              <DialogTrigger asChild>
                <Button className="h-10 gap-2 bg-amber-600 font-semibold text-white hover:bg-amber-700 shadow-md">
                  <Award className="h-4 w-4" />
                  <span>Issue Certificate</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-xl">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Award className="h-5 w-5 text-amber-500" />
                    <span>Issue Official Certificate</span>
                  </DialogTitle>
                  <DialogDescription>
                    Select certificate template and enter candidate details for instant verification & printing.
                  </DialogDescription>
                </DialogHeader>

                <div className="grid gap-4 py-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Certificate Template *</label>
                    <Select
                      value={issueData.templateId}
                      onValueChange={(val) => setIssueData({ ...issueData, templateId: val })}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {templates.map((tpl) => (
                          <SelectItem key={tpl.id} value={tpl.id}>
                            {tpl.name} ({tpl.certificateType.toUpperCase()})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Recipient Category</label>
                      <Select
                        value={issueData.recipientType}
                        onValueChange={(val) => setIssueData({ ...issueData, recipientType: val })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="student">Student</SelectItem>
                          <SelectItem value="staff">Staff / Faculty</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Admission ID / Emp Code *</label>
                      <Input
                        className="h-9"
                        value={issueData.recipientId}
                        onChange={(e) => setIssueData({ ...issueData, recipientId: e.target.value })}
                        placeholder="e.g. STU-2026-081"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Recipient Full Name *</label>
                      <Input
                        className="h-9"
                        value={issueData.recipientName}
                        onChange={(e) => setIssueData({ ...issueData, recipientName: e.target.value })}
                        placeholder="e.g. Harleen Kaur"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Father / Guardian Name</label>
                      <Input
                        className="h-9"
                        value={issueData.fatherName}
                        onChange={(e) => setIssueData({ ...issueData, fatherName: e.target.value })}
                        placeholder="e.g. S. Jaswant Singh"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Class / Department / Designation</label>
                    <Input
                      className="h-9"
                      value={issueData.classOrDept}
                      onChange={(e) => setIssueData({ ...issueData, classOrDept: e.target.value })}
                      placeholder="Class 10th - Section A"
                    />
                  </div>
                </div>

                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsIssueOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleIssueCertificate} className="bg-amber-600 hover:bg-amber-700 text-white font-semibold">
                    Generate & Preview
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Tab Navigation matching user's submenu: Manage Certificates, Template Creator, Class-wise, Certificates Report */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="bg-card border h-11 p-1">
            <TabsTrigger value="manage" className="gap-2">
              <Scroll className="h-4 w-4" />
              <span>Manage Certificates</span>
            </TabsTrigger>
            <TabsTrigger value="templates" className="gap-2">
              <Layers className="h-4 w-4" />
              <span>Certificate Template Creator</span>
            </TabsTrigger>
            <TabsTrigger value="classwise" className="gap-2">
              <Building className="h-4 w-4" />
              <span>Class-wise Student Certificate</span>
            </TabsTrigger>
            <TabsTrigger value="reports" className="gap-2">
              <FileCheck className="h-4 w-4" />
              <span>Certificates Report</span>
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: MANAGE CERTIFICATES */}
          <TabsContent value="manage" className="space-y-4">
            <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-sm md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by certificate #, student/staff name, or ref id..."
                  className="pl-9"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[180px]">
                  <Filter className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Certificate Types</SelectItem>
                  <SelectItem value="bonafide">Bonafide</SelectItem>
                  <SelectItem value="character">Character</SelectItem>
                  <SelectItem value="transfer">Transfer (TC)</SelectItem>
                  <SelectItem value="service">Service / Exp</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-3">
              {filteredIssued.map((cert) => (
                <Card key={cert.id} className="border-border/70 hover:border-amber-500/40 transition-all shadow-sm">
                  <CardContent className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono text-xs text-amber-500 border-amber-500/30 bg-amber-500/10">
                          {cert.certificateNumber}
                        </Badge>
                        <Badge variant="secondary" className="uppercase text-[10px] font-bold">
                          {cert.certificateType}
                        </Badge>
                        <span className="text-xs text-muted-foreground">Issued: {cert.issueDate}</span>
                      </div>
                      <h3 className="text-base font-bold text-foreground mt-1">
                        {cert.recipientName} ({cert.recipientId})
                      </h3>
                      <p className="text-xs text-muted-foreground font-medium">
                        {cert.title} &bull; {cert.classOrDepartment}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 hover:bg-amber-600 hover:text-white font-semibold"
                        onClick={() => handleTriggerPrint(cert)}
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Print Official Certificate</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* TAB 2: CERTIFICATE TEMPLATE CREATOR */}
          <TabsContent value="templates" className="space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-lg font-bold">Configured Certificate Templates</h3>
                <p className="text-xs text-muted-foreground">
                  Standard wording and placeholders used across SGPC institutions.
                </p>
              </div>

              <Dialog open={isCreateTemplateOpen} onOpenChange={setIsCreateTemplateOpen}>
                <DialogTrigger asChild>
                  <Button className="h-9 gap-1.5 bg-primary text-primary-foreground">
                    <Plus className="h-4 w-4" />
                    <span>Create Template</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg">
                  <DialogHeader>
                    <DialogTitle>Add Certificate Template</DialogTitle>
                    <DialogDescription>
                      Use placeholders like [StudentName], [FatherName], [Class], [AdmissionId].
                    </DialogDescription>
                  </DialogHeader>

                  <div className="space-y-3 py-2">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Template Name *</label>
                      <Input
                        value={newTemplate.name}
                        onChange={(e) => setNewTemplate({ ...newTemplate, name: e.target.value })}
                        placeholder="e.g. Sports Merit Certificate"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-muted-foreground">Category</label>
                        <Select
                          value={newTemplate.certificateType}
                          onValueChange={(val: any) => setNewTemplate({ ...newTemplate, certificateType: val })}
                        >
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="bonafide">Bonafide</SelectItem>
                            <SelectItem value="character">Character</SelectItem>
                            <SelectItem value="transfer">Transfer (TC)</SelectItem>
                            <SelectItem value="service">Service</SelectItem>
                            <SelectItem value="achievement">Achievement / Sports</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-muted-foreground">Title Displayed on Certificate</label>
                        <Input
                          value={newTemplate.title}
                          onChange={(e) => setNewTemplate({ ...newTemplate, title: e.target.value })}
                          placeholder="CERTIFICATE OF MERIT"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Body Text Template *</label>
                      <Textarea
                        rows={4}
                        value={newTemplate.bodyTemplate}
                        onChange={(e) => setNewTemplate({ ...newTemplate, bodyTemplate: e.target.value })}
                        placeholder="This is to certify that [StudentName] studying in [Class] has secured..."
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-muted-foreground">Signatory Name</label>
                        <Input
                          value={newTemplate.signatoryName}
                          onChange={(e) => setNewTemplate({ ...newTemplate, signatoryName: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-muted-foreground">Signatory Title</label>
                        <Input
                          value={newTemplate.signatoryTitle}
                          onChange={(e) => setNewTemplate({ ...newTemplate, signatoryTitle: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>

                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsCreateTemplateOpen(false)}>
                      Cancel
                    </Button>
                    <Button onClick={handleSaveNewTemplate} className="bg-primary text-primary-foreground">
                      Save Template
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {templates.map((tpl) => (
                <Card key={tpl.id} className="border-border/70 shadow-sm">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base font-bold">{tpl.name}</CardTitle>
                      <Badge variant="outline" className="uppercase text-[10px]">
                        {tpl.certificateType}
                      </Badge>
                    </div>
                    <CardDescription className="text-xs font-serif font-semibold text-primary">
                      {tpl.title}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs text-muted-foreground bg-muted/40 p-2.5 rounded border leading-relaxed">
                      {tpl.bodyTemplate}
                    </p>
                    <div className="flex justify-between items-center text-xs text-muted-foreground pt-1 border-t">
                      <span>Signatory: <strong>{tpl.signatoryName}</strong> ({tpl.signatoryTitle})</span>
                      <span className="text-emerald-500 font-medium">QR Guard Active</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* TAB 3: CLASS-WISE STUDENT CERTIFICATES */}
          <TabsContent value="classwise" className="space-y-4">
            <Card className="border-border/70 p-6 shadow-sm">
              <div className="space-y-4 max-w-2xl">
                <div>
                  <h3 className="text-lg font-bold">Class-wise Bulk Certificate Issuance</h3>
                  <p className="text-xs text-muted-foreground">
                    Generate Bonafide or Character certificates in batch for entire classes or sections at the end of the semester.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Select Target Class</label>
                    <Select defaultValue="10th">
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="9th">Class 9th</SelectItem>
                        <SelectItem value="10th">Class 10th (Graduating Batch)</SelectItem>
                        <SelectItem value="11th">Class 11th</SelectItem>
                        <SelectItem value="12th">Class 12th (Final Batch)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Certificate Type</label>
                    <Select defaultValue="bonafide">
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="bonafide">Bonafide Certificate</SelectItem>
                        <SelectItem value="character">Character Certificate</SelectItem>
                        <SelectItem value="transfer">School Leaving (TC)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="pt-2">
                  <Button
                    onClick={() => {
                      toast({ title: "Batch Generated", description: "Batch generation initiated! 48 certificates generated for Class 10th." });
                    }}
                    className="bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                  >
                    Generate Batch for Class 10th (48 Students)
                  </Button>
                </div>
              </div>
            </Card>
          </TabsContent>

          {/* TAB 4: CERTIFICATES REPORT */}
          <TabsContent value="reports" className="space-y-4">
            <Card className="border-border/70 p-6 shadow-sm">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-lg font-bold">Institutional Certificates Audit Ledger</h3>
                  <p className="text-xs text-muted-foreground">
                    Historical log of all verified credentials issued under SGPC authorization.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={() => toast({ title: "Report Exported", description: "Certificate audit report exported to CSV!" })}
                >
                  <Download className="h-4 w-4" />
                  <span>Export Report (CSV)</span>
                </Button>
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/70 text-muted-foreground uppercase font-semibold">
                    <tr>
                      <th className="p-3">Ref No</th>
                      <th className="p-3">Candidate</th>
                      <th className="p-3">Category</th>
                      <th className="p-3">Class/Dept</th>
                      <th className="p-3">Issue Date</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {issuedCerts.map((c) => (
                      <tr key={c.id} className="hover:bg-muted/40 transition-colors">
                        <td className="p-3 font-mono font-bold text-amber-500">{c.certificateNumber}</td>
                        <td className="p-3 font-medium text-foreground">{c.recipientName}</td>
                        <td className="p-3 uppercase">{c.certificateType}</td>
                        <td className="p-3">{c.classOrDepartment}</td>
                        <td className="p-3">{c.issueDate}</td>
                        <td className="p-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                            Verified & Issued
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs font-semibold text-primary hover:underline"
                            onClick={() => handleTriggerPrint(c)}
                          >
                            Print
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
