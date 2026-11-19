import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { SchoolProgramsHub } from '@/components/school-programs/school-programs-hub';
const allowed=['laboratory','sports','career','alumni','clubs','events','lost_found','canteen','scholarships','discipline','volunteering'];
export function generateStaticParams(){return allowed.map(module=>({module}));}
export default async function SchoolModulePage({params}:{params:Promise<{module:string}>}){
 const {module}=await params;
 if(!allowed.includes(module))notFound();
 return <Suspense fallback={<div>Loading module…</div>}><SchoolProgramsHub/></Suspense>;
}
