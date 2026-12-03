const fs = require('fs');
const path = require('path');

/**
 * electron-builder msiProjectCreated hook:
 * Injects SGPC Ledger logo/banner, EULA & Hardware Permissions RTF,
 * and Publisher ("Prabhjot Singh") metadata into the WiX project.wxs.
 */
module.exports = async function msiProjectCreated(wxsPath) {
  const rootDir = path.resolve(__dirname, '..');
  const buildDir = path.join(rootDir, 'build');
  const licenseRtf = path.join(buildDir, 'license.rtf');
  const bannerBmp = path.join(buildDir, 'msi-banner.bmp');
  const dialogBmp = path.join(buildDir, 'msi-dialog.bmp');

  let xml = fs.readFileSync(wxsPath, 'utf8');

  const vars = [];
  if (fs.existsSync(licenseRtf)) {
    vars.push(`    <WixVariable Id="WixUILicenseRtf" Value="${licenseRtf.replace(/&/g, '&amp;')}"/>`);
  }
  if (fs.existsSync(bannerBmp)) {
    vars.push(`    <WixVariable Id="WixUIBannerBmp" Value="${bannerBmp.replace(/&/g, '&amp;')}"/>`);
  }
  if (fs.existsSync(dialogBmp)) {
    vars.push(`    <WixVariable Id="WixUIDialogBmp" Value="${dialogBmp.replace(/&/g, '&amp;')}"/>`);
  }

  // Add Windows Programs & Features details + Publisher metadata
  vars.push(`    <Property Id="ARPCONTACT" Value="Prabhjot Singh"/>`);
  vars.push(`    <Property Id="ARPCOMMENTS" Value="SGPC Institutional Ledger ERP — Accounting, Salary, Fee, Biometric, Scanner &amp; Printer Suite"/>`);
  vars.push(`    <Property Id="ARPHELPLINK" Value="https://sgpc.net"/>`);

  xml = xml.replace(
    '<Property Id="DISABLEADVTSHORTCUTS" Value="1"/>',
    `<Property Id="DISABLEADVTSHORTCUTS" Value="1"/>\n${vars.join('\n')}`
  );

  // WixUI_InstallDir already defines WelcomeDlg -> LicenseAgreementDlg and LicenseAgreementDlg -> Back -> WelcomeDlg.
  // Remove electron-builder's skip-to-InstallScopeDlg override and route LicenseAgreementDlg -> InstallScopeDlg.
  xml = xml.replace(
    '<Publish Dialog="WelcomeDlg" Control="Next" Event="NewDialog" Value="InstallScopeDlg" Order="2">NOT Installed</Publish>',
    '<Publish Dialog="LicenseAgreementDlg" Control="Next" Event="NewDialog" Value="InstallScopeDlg" Order="2">LicenseAccepted = "1"</Publish>'
  );
  xml = xml.replace(
    '<Publish Dialog="InstallScopeDlg" Control="Back" Event="NewDialog" Value="WelcomeDlg" Order="1">1</Publish>',
    '<Publish Dialog="InstallScopeDlg" Control="Back" Event="NewDialog" Value="LicenseAgreementDlg" Order="1">1</Publish>'
  );

  fs.writeFileSync(wxsPath, xml, 'utf8');
  console.log('[MSI Hook] Applied logo/brand, EULA & hardware permissions, and Publisher (Prabhjot Singh) to project.wxs');
};
