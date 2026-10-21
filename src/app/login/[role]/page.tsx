import { RolePortalType } from '@/components/auth/login-constants';
import { LoginForm } from '@/components/auth/login-form';
import { redirect } from 'next/navigation';

const validRoles: RolePortalType[] = ['executive', 'assistant-director', 'head-office', 'admin', 'branch', 'staff', 'student', 'super-admin'];

export default async function RoleLoginPage({ params }: { params: Promise<{ role: string }> }) {
  const resolvedParams = await params;
  if (!validRoles.includes(resolvedParams.role as RolePortalType)) {
    redirect('/login');
  }
  
  return <LoginForm selectedRole={resolvedParams.role as RolePortalType} />;
}