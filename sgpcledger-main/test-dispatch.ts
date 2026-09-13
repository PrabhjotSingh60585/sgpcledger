import { sendEmailInvitationAction } from './src/app/actions';
(async () => {
    const res = await sendEmailInvitationAction({
        recipientEmail: 'babaajapalsingh@gmail.com',
        recipientName: 'Test',
        designation: 'Test',
        role: 'admin',
        branchName: 'Test Branch',
        presetName: 'Test Preset',
        inviterName: 'System',
        temporaryPassword: 'TempPassword123',
        portalUrl: 'https://sgpcledger.app/login'
    });
    console.log('Result:', res);
})();
