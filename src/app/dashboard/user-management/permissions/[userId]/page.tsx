import { Metadata } from 'next';
import { PermissionEditorClient } from './permission-editor-client';

export const metadata: Metadata = {
  title: 'Full-Screen Staff Permission Management | SGPC LedgerLink',
  description: 'Configure granular Slide, Read, Write, and Edit permissions for staff personnel with branch scoping and boundary enforcement.',
};

export default async function PermissionEditorPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  return <PermissionEditorClient userId={userId} />;
}
