import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import {
  getWorkflowSmtpSettings,
  saveWorkflowSmtpSettings,
  getRecentWorkflowEmailLogs,
  editAndDispatchWorkflowMessage,
  interpolateWorkflowTemplate,
  DEFAULT_WORKFLOW_TEMPLATES,
  WorkflowSmtpTemplate,
} from '@/lib/workflow-smtp-manager';
import { dispatchRealLiveEmail, getActiveSmtpCredentialsAsync } from '@/lib/smtp';

export async function GET(req: Request) {
  const hosted = await forwardDesktopGoogleRequest(req);
  if (hosted) return hosted;
  try {
    const ctx = await getAdminRequestContext(req);
    if (!ctx || (!ctx.isSuperAdmin && !ctx.isDeveloper && !ctx.isAdmin)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Workflow SMTP settings require authenticated admin access.' },
        { status: ctx ? 403 : 401 }
      );
    }
    const settings = await getWorkflowSmtpSettings();
    const logs = await getRecentWorkflowEmailLogs(60);

    return NextResponse.json({
      success: true,
      globalSmtpEnabled: settings.globalSmtpEnabled,
      templates: settings.templates,
      logs,
      serverTime: new Date().toISOString(),
    });
  } catch (err: any) {
    console.warn('[WorkflowSmtp GET Warning]:', err?.message || err);
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to fetch workflow SMTP settings' },
      { status: 200 }
    );
  }
}

export async function POST(req: Request) {
  const hosted = await forwardDesktopGoogleRequest(req);
  if (hosted) return hosted;
  try {
    const ctx = await getAdminRequestContext(req);
    if (!ctx || (!ctx.isSuperAdmin && !ctx.isDeveloper)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Workflow SMTP mutation requires verified Developer / Super Admin.' },
        { status: ctx ? 403 : 401 }
      );
    }
    const body = await req.json();
    const { action, payload } = body;

    if (!action) {
      return NextResponse.json({ success: false, error: 'Missing action parameter.' }, { status: 400 });
    }

    switch (action) {
      case 'save_template': {
        const { templateId, template } = payload as { templateId: string; template: WorkflowSmtpTemplate };
        if (!templateId || !template) {
          return NextResponse.json({ success: false, error: 'Invalid template payload' }, { status: 400 });
        }

        const currentSettings = await getWorkflowSmtpSettings();
        const updatedTemplates = {
          ...currentSettings.templates,
          [templateId]: {
            ...currentSettings.templates[templateId],
            ...template,
          },
        };

        const saved = await saveWorkflowSmtpSettings(
          { templates: updatedTemplates },
          payload.updatedBy || 'super-admin'
        );

        return NextResponse.json({
          success: true,
          message: `Template '${template.name || templateId}' saved successfully.`,
          template: saved.templates[templateId],
        });
      }

      case 'toggle_global_smtp': {
        const { enabled } = payload as { enabled: boolean };
        const saved = await saveWorkflowSmtpSettings({ globalSmtpEnabled: Boolean(enabled) });
        return NextResponse.json({
          success: true,
          globalSmtpEnabled: saved.globalSmtpEnabled,
          message: `Global SMTP notifications ${saved.globalSmtpEnabled ? 'ENABLED' : 'PAUSED'} across all workflows.`,
        });
      }

      case 'toggle_template': {
        const { templateId, enabled } = payload as { templateId: string; enabled: boolean };
        const currentSettings = await getWorkflowSmtpSettings();
        if (!currentSettings.templates[templateId]) {
          return NextResponse.json({ success: false, error: `Template '${templateId}' not found.` }, { status: 404 });
        }

        const updatedTemplates = {
          ...currentSettings.templates,
          [templateId]: {
            ...currentSettings.templates[templateId],
            enabled: Boolean(enabled),
          },
        };

        const saved = await saveWorkflowSmtpSettings({ templates: updatedTemplates });
        return NextResponse.json({
          success: true,
          template: saved.templates[templateId],
          message: `Workflow email for '${saved.templates[templateId].name}' set to ${enabled ? 'ENABLED' : 'DISABLED'}.`,
        });
      }

      case 'edit_and_dispatch': {
        const { logId, toEmail, subject, html, text, editedBy } = payload as {
          logId?: string;
          toEmail: string;
          subject: string;
          html: string;
          text?: string;
          editedBy?: string;
        };

        if (!toEmail || !toEmail.includes('@')) {
          return NextResponse.json({ success: false, error: 'Valid recipient email is required.' }, { status: 400 });
        }
        if (!subject || !html) {
          return NextResponse.json({ success: false, error: 'Subject and HTML message content are required.' }, { status: 400 });
        }

        const result = await editAndDispatchWorkflowMessage({
          logId,
          toEmail,
          subject,
          html,
          text,
          editedBy: editedBy || 'Super Admin',
        });

        return NextResponse.json({
          success: result.success,
          messageId: result.messageId,
          error: result.error,
          log: result.log,
          message: result.success
            ? 'Edited workflow message successfully dispatched through root SMTP gateway.'
            : `Dispatch failed: ${result.error || 'Unknown transport error'}`,
        });
      }

      case 'test_template': {
        const { templateId, testEmail, sampleParams } = payload as {
          templateId: string;
          testEmail: string;
          sampleParams?: Record<string, string>;
        };

        if (!testEmail || !testEmail.includes('@')) {
          return NextResponse.json({ success: false, error: 'Valid test recipient email required.' }, { status: 400 });
        }

        const currentSettings = await getWorkflowSmtpSettings();
        const template = currentSettings.templates[templateId] || DEFAULT_WORKFLOW_TEMPLATES[templateId];

        if (!template) {
          return NextResponse.json({ success: false, error: 'Template not found' }, { status: 404 });
        }

        // Build sample dictionary from variable examples
        const mockData: Record<string, string> = {};
        template.variables.forEach((v) => {
          mockData[v.key] = sampleParams?.[v.key] || v.example;
        });

        const interpolatedSubject = `[TEST] ` + interpolateWorkflowTemplate(template.subject, mockData);
        const interpolatedHtml = interpolateWorkflowTemplate(template.bodyHtml, mockData);

        const activeCreds = await getActiveSmtpCredentialsAsync();
        const dispatchRes = await dispatchRealLiveEmail({
          toEmail: testEmail,
          subject: interpolatedSubject,
          html: interpolatedHtml,
          text: interpolatedSubject,
          fromName: 'SGPC Ledger Test Dispatch',
          fromEmail: activeCreds.fromEmail || activeCreds.user,
          user: activeCreds.user,
          pass: activeCreds.pass,
          host: activeCreds.host,
          port: activeCreds.port,
        });

        return NextResponse.json({
          success: dispatchRes.success,
          messageId: dispatchRes.messageId,
          error: dispatchRes.error,
          message: dispatchRes.success
            ? `Test email for '${template.name}' delivered to ${testEmail}.`
            : `Test dispatch failed: ${dispatchRes.error || 'Check SMTP credentials.'}`,
        });
      }

      case 'reset_template': {
        const { templateId } = payload as { templateId: string };
        const defaultTmpl = DEFAULT_WORKFLOW_TEMPLATES[templateId];
        if (!defaultTmpl) {
          return NextResponse.json({ success: false, error: 'Default template not found.' }, { status: 404 });
        }

        const currentSettings = await getWorkflowSmtpSettings();
        const updatedTemplates = {
          ...currentSettings.templates,
          [templateId]: { ...defaultTmpl },
        };

        const saved = await saveWorkflowSmtpSettings({ templates: updatedTemplates });
        return NextResponse.json({
          success: true,
          template: saved.templates[templateId],
          message: `Template '${defaultTmpl.name}' reset to institutional defaults.`,
        });
      }

      case 'refresh_logs': {
        const logs = await getRecentWorkflowEmailLogs(80);
        return NextResponse.json({ success: true, logs });
      }

      default:
        return NextResponse.json({ success: false, error: `Unsupported action: ${action}` }, { status: 400 });
    }
  } catch (err: any) {
    console.warn('[WorkflowSmtp POST Warning]:', err?.message || err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error processing workflow SMTP action.' },
      { status: 200 }
    );
  }
}
