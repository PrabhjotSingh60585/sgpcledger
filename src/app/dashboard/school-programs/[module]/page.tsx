import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { SchoolProgramsHub } from '@/components/school-programs/school-programs-hub';
const allowed=['academic-enrichment','student-services','campus-events','alumni-relations'];
export function generateStaticParams(){return allowed.map(module=>({module}));}
export default async function SchoolModulePage({params}:{params:Promise<{module:string}>}){
 const {module}=await params;
 if(!allowed.includes(module))notFound();
 return <Suspense fallback={<div>Loading school programs…</div>}><SchoolProgramsHub/></Suspense>;
}
