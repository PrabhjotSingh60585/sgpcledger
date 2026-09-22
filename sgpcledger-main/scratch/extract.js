const fs = require('fs');
let code = fs.readFileSync('src/app/login/page.bak.tsx', 'utf8');

// 1. Remove Constants (since they are in login-constants.ts)
code = code.replace(/type RolePortalType = [\s\S]*?(?=export default function LoginPage)/, 'import { ROLE_PORTAL_DETAILS, type RolePortalType } from \'@/components/auth/login-constants\';\n\n');

// 2. Change signature
code = code.replace('export default function LoginPage() {', 'export function LoginForm({ selectedRole }: { selectedRole: RolePortalType }) {');

// 3. Remove selectedRole state
code = code.replace(/const \[selectedRole, setSelectedRole\] = useState<RolePortalType>\('branch'\);\n/g, '');

// 4. Strip out the landing page JSX. Find the main return and replace everything until '{/* 8. INTERACTIVE LOGIN DIALOG'
const mainReturnStr = '  return (\n    <div className=\"min-h-screen';
const returnIndex = code.indexOf(mainReturnStr) !== -1 ? code.indexOf(mainReturnStr) : code.indexOf('  return (\n    <main className=\"');
const dialogIndex = code.indexOf('{/* 8. INTERACTIVE LOGIN DIALOG MODAL');
if (returnIndex !== -1 && dialogIndex !== -1) {
    const beforeReturn = code.substring(0, returnIndex + '  return (\n'.length);
    const afterDialog = code.substring(dialogIndex);
    code = beforeReturn + '    <div className=\"min-h-screen flex items-center justify-center p-4 bg-transparent\">\n      <div className="w-full max-w-lg relative z-50 shadow-2xl rounded-[2.5rem] overflow-hidden border border-white/10 bg-slate-950/80 backdrop-blur-3xl flex flex-col">\n' + afterDialog;
}

// 5. Remove Dialog wrappers
code = code.replace(/<Dialog open=\{isLoginModalOpen\} onOpenChange=\{setIsLoginModalOpen\}>/g, '');
code = code.replace(/<DialogContent className=\"[^>]*\">/g, '');
code = code.replace(/<\/DialogContent>/g, '');
code = code.replace(/<\/Dialog>/g, '');
code = code.replace(/<\/main>/g, '</div>\n</div>');

// Remove DialogHeader entirely and replace with a custom header
code = code.replace(/<DialogHeader[\s\S]*?<\/DialogHeader>/, `
          <div className={cn("p-6 pb-4 bg-gradient-to-br border-b border-white/10", currentPortal.bgAccent)}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-400 shadow-sm">
                  <PortalIcon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black uppercase text-white tracking-tight">
                    {currentPortal.portalName}
                  </h2>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
                    {currentPortal.scope}
                  </p>
                </div>
              </div>
              <Badge className={cn("text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full border-none shadow-sm", currentPortal.badgeColor)}>
                {currentPortal.badge}
              </Badge>
            </div>
          </div>
`);

// 7. Remove isLoginModalOpen usage
code = code.replace(/setIsLoginModalOpen\(false\);/g, '');
code = code.replace(/const \[isLoginModalOpen, setIsLoginModalOpen\] = useState\(false\);\n/g, '');

// 8. Add role enforcement logic inside the success flow
const profileCheckStr = 'if (userDocSnap.exists()) {\n            const profile = userDocSnap.data();';
const newLogic = `
            if (userDocSnap.exists()) {
              const profile = userDocSnap.data();
              // Strict Role Validation
              let isAuthorized = false;
              if (selectedRole === 'admin') {
                isAuthorized = profile.role === 'admin' || normalizedEmail === 'iadesgpc@gmail.com';
              } else if (selectedRole === 'branch') {
                isAuthorized = profile.role === 'branch' || normalizedEmail === 'babaajapalsingh@gmail.com';
              } else if (selectedRole === 'staff') {
                isAuthorized = profile.role === 'user' || profile.role === 'staff';
              } else if (selectedRole === 'super-admin') {
                isAuthorized = profile.role === 'superadmin' || profile.role === 'super-admin' || ['8zH7VYp5CzOTFTowKJiwcPf9f023', 'qfNmMOdLBFcvGv5whZusePkRSpF2', 'prabhjotsinghmusic-superadmin'].includes(user.uid) || ['babaajapalsingh@gmail.com', 'prabhjotsinghmusic@gmail.com'].includes(normalizedEmail);
              }
              
              if (!isAuthorized) {
                await import('firebase/auth').then(({ signOut }) => signOut(auth));
                toast({
                  variant: 'destructive',
                  title: 'Access Denied',
                  description: \`Your actual role is \${profile.role || 'Unknown'}. You cannot log in through the \${selectedRole.toUpperCase()} portal. Please use the correct login page.\`,
                });
                setIsSubmitting(false);
                return;
              }
`;
code = code.replace(profileCheckStr, newLogic);

fs.writeFileSync('src/components/auth/login-form.tsx', code);
console.log('Extraction complete');
