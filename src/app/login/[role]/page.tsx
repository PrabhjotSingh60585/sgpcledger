import { RolePortalType } from '@/components/auth/login-constants';
import { LoginForm } from '@/components/auth/login-form';
import { redirect } from 'next/navigation';

const validRoles: RolePortalType[] = ['branch', 'admin', 'staff', 'super-admin', 'executive'];

export default function RoleLoginPage({ params }: { params: { role: string } }) {
  if (!validRoles.includes(params.role as RolePortalType)) {
    redirect('/login');
  }
  
  return <LoginForm selectedRole={params.role as RolePortalType} />;
}