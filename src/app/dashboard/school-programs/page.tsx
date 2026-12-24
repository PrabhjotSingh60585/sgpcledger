import { Suspense } from 'react';
import { SchoolProgramsHub } from '@/components/school-programs/school-programs-hub';
export const metadata = {title:'School Programs & Services | SGPC Ledger'};
export default function SchoolProgramsPage(){return <Suspense fallback={<div>Loading school programs…</div>}><SchoolProgramsHub/></Suspense>;}
