import Link from 'next/link';
import { ArrowLeft, ClipboardList, FileText, CalendarDays } from 'lucide-react';

const recordLinks = [
  {
    title: 'Staff Management & Documents',
    description: 'Open staff profiles and their existing document records.',
    href: '/dashboard/staff-documents',
    icon: FileText,
  },
  {
    title: 'Leave Management',
    description: 'Review staff leave records and requests.',
    href: '/dashboard/leaves',
    icon: CalendarDays,
  },
];

export default function StaffPerformanceRecordsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-8">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold hover:bg-muted"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <section className="rounded-2xl border bg-card p-6 md:p-8">
        <div className="flex items-start gap-4">
          <div className="rounded-xl bg-primary/10 p-3 text-primary">
            <ClipboardList className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Staff Performance &amp; Records</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              Staff record access hub. Use the links below to open existing staff records and leave history.
              This page does not create sample data or modify existing records.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {recordLinks.map(({ title, description, href, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-2xl border bg-card p-5 transition-colors hover:bg-muted/50"
          >
            <div className="flex items-center gap-3">
              <Icon className="h-5 w-5 text-primary" />
              <h2 className="font-semibold">{title}</h2>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{description}</p>
            <span className="mt-4 inline-block text-sm font-semibold text-primary">Open records →</span>
          </Link>
        ))}
      </section>
    </main>
  );
}
