import { Metadata } from 'next';
import { TasksNotesHub } from '@/components/office/tasks-notes-hub';

export const metadata: Metadata = {
  title: 'Tasks & Office Notes | SGPC Ledger',
  description: 'Manage institutional office notes, Secretary approvals, action tasks and quick notes.',
};

export default function TasksNotesPage() {
  return (
    <div className="flex-1 space-y-6 p-4 md:p-8 pt-6">
      <TasksNotesHub />
    </div>
  );
}
