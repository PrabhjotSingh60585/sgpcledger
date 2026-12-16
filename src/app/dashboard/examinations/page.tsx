import React from 'react';
import { ExaminationCentre } from '@/components/academics/examination-centre';
import { AcademicPortalGuard } from '@/components/academics/academic-portal-guard';

export default function ExaminationsPage() {
  return (
    <AcademicPortalGuard>
      <ExaminationCentre />
    </AcademicPortalGuard>
  );
}
