import React from 'react';
import { ExaminationCentre } from '@/components/academics/examination-centre';
import { AcademicPortalGuard } from '@/components/academics/academic-portal-guard';
import { ModulePublishButton } from '@/components/website-cms/publish-to-website-button';

export default function ExaminationsPage() {
  return (
    <AcademicPortalGuard>
      <div className="space-y-3">
        <div className="flex justify-end px-4 pt-3 md:px-8">
          <ModulePublishButton module="examination" label="Publish Exam / Result" />
        </div>
        <ExaminationCentre />
      </div>
    </AcademicPortalGuard>
  );
}
