const fs = require('fs');
const path = require('path');
const { prepareMsiAssets } = require('./prepare-msi-assets');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const VERIFIED_PUBLISHER = 'Prabhjot Singh';

function escapeXmlAttr(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildCustomUiAndMetadataXml({ licenseRtf, bannerPath, dialogPath }) {
  const escRtf = escapeXmlAttr(licenseRtf);
  const escBanner = escapeXmlAttr(bannerPath);
  const escDialog = escapeXmlAttr(dialogPath);

  return `
    <!-- Verified Publisher & Windows Apps/Uninstaller Branding -->
    <Property Id="ARPPUBLISHER" Value="${VERIFIED_PUBLISHER}"/>
    <Property Id="ARPCONTACT" Value="${VERIFIED_PUBLISHER}"/>
    <Property Id="ARPURLINFOABOUT" Value="https://sgpcledger.org"/>
    <Property Id="ARPURLUPDATEINFO" Value="https://sgpcledger.org/download"/>
    <Property Id="ARPCOMMENTS" Value="SGPC Ledger Desktop 5.1 Institutional ERP — Verified Publisher: ${VERIFIED_PUBLISHER}"/>

    <!-- Custom Branded Logo Graphics & End-User License Agreement -->
    <WixVariable Id="WixUILicenseRtf" Value="${escRtf}"/>
    <WixVariable Id="WixUIBannerBmp" Value="${escBanner}"/>
    <WixVariable Id="WixUIDialogBmp" Value="${escDialog}"/>

    <!-- Custom FeatureTree + InstallScope + Agreement Wizard (shows Logo in Installer & Uninstaller) -->
    <UIRef Id="WixUI_FeatureTree"/>

    <UI>
      <DialogRef Id="InstallScopeDlg"/>
      <DialogRef Id="InstallDirDlg"/>
      <!-- Welcome -> Agreement -> Scope -> InstallDir (if All Users) -> Feature Details -> VerifyReady -->
      <!-- Note: WixUI_FeatureTree already defines Welcome->LicenseAgreement, LicenseAgreement->Back, Customize->Back(Installed), and Customize->Next(VerifyReady) -->
      <Publish Dialog="WelcomeDlg" Control="Next" Event="SpawnWaitDialog" Value="WaitForCostingDlg" Order="3">1 OR CostingComplete = 1</Publish>

      <Publish Dialog="LicenseAgreementDlg" Control="Next" Event="NewDialog" Value="InstallScopeDlg" Order="3">LicenseAccepted = "1"</Publish>

      <Publish Dialog="InstallScopeDlg" Control="Back" Event="NewDialog" Value="LicenseAgreementDlg" Order="3">1</Publish>
      <Publish Dialog="InstallScopeDlg" Control="Next" Property="WixAppFolder" Value="WixPerUserFolder" Order="3">!(wix.WixUISupportPerUser) AND NOT Privileged</Publish>
      <Publish Dialog="InstallScopeDlg" Control="Next" Property="WixAppFolder" Value="WixPerMachineFolder" Order="4">NOT !(wix.WixUISupportPerUser)</Publish>
      <Publish Dialog="InstallScopeDlg" Control="Next" Property="ALLUSERS" Value="{}" Order="5">WixAppFolder = "WixPerUserFolder"</Publish>
      <Publish Dialog="InstallScopeDlg" Control="Next" Property="ALLUSERS" Value="1" Order="6">WixAppFolder = "WixPerMachineFolder"</Publish>
      <Publish Dialog="InstallScopeDlg" Control="Next" Event="DoAction" Value="FindRelatedProducts" Order="7">1</Publish>
      <Publish Dialog="InstallScopeDlg" Control="Next" Event="NewDialog" Value="CustomizeDlg" Order="8">WixAppFolder = "WixPerUserFolder"</Publish>
      <Publish Dialog="InstallScopeDlg" Control="Next" Event="NewDialog" Value="InstallDirDlg" Order="9">WixAppFolder = "WixPerMachineFolder"</Publish>

      <Publish Dialog="InstallDirDlg" Control="Back" Event="NewDialog" Value="InstallScopeDlg" Order="3">1</Publish>
      <Publish Dialog="InstallDirDlg" Control="Next" Event="SetTargetPath" Value="[WIXUI_INSTALLDIR]" Order="2">1</Publish>
      <Publish Dialog="InstallDirDlg" Control="Next" Event="NewDialog" Value="CustomizeDlg" Order="3">1</Publish>
      <Publish Dialog="InstallDirDlg" Control="ChangeFolder" Property="_BrowseProperty" Value="[WIXUI_INSTALLDIR]" Order="1">1</Publish>
      <Publish Dialog="InstallDirDlg" Control="ChangeFolder" Event="SpawnDialog" Value="BrowseDlg" Order="2">1</Publish>

      <Publish Dialog="CustomizeDlg" Control="Back" Event="NewDialog" Value="InstallDirDlg" Order="4">NOT Installed AND WixAppFolder = "WixPerMachineFolder"</Publish>
      <Publish Dialog="CustomizeDlg" Control="Back" Event="NewDialog" Value="InstallScopeDlg" Order="5">NOT Installed AND WixAppFolder = "WixPerUserFolder"</Publish>

      <Publish Dialog="VerifyReadyDlg" Control="Back" Event="NewDialog" Value="CustomizeDlg" Order="3">NOT Installed</Publish>

      <!-- Live Progress Step Labels during Animated Windows Progress Bar -->
      <ProgressText Action="InstallValidate">Verifying Verified Publisher (${VERIFIED_PUBLISHER}) &amp; system readiness...</ProgressText>
      <ProgressText Action="InstallFiles">Installing SGPC Ledger Desktop 5.1 ERP Core &amp; Encrypted Vault...</ProgressText>
      <ProgressText Action="WriteRegistryValues">Configuring TallyPrime Live Sync &amp; Biometric Bridge capabilities...</ProgressText>
      <ProgressText Action="CreateShortcuts">Creating SGPC Ledger Desktop &amp; Start Menu shortcuts...</ProgressText>
      <ProgressText Action="RegisterProduct">Registering SGPC Ledger Desktop 5.1 (${VERIFIED_PUBLISHER}) in Windows...</ProgressText>
      <ProgressText Action="RemoveFiles">Removing SGPC Ledger Desktop application files cleanly...</ProgressText>
    </UI>
`;
}

function buildFeatureTreeXml() {
  return `
    <!-- Detailed Selectable Institutional Features & Descriptions -->
    <Feature
      Id="ProductFeature"
      Title="SGPC Ledger Desktop 5.1 ERP Core"
      Description="Core Electron institutional ERP, General Ledger, Salary Matrix, Budget Control, Fee Desk, and Advanced PDF/Excel Print Workspace. Verified Publisher: ${VERIFIED_PUBLISHER}."
      Level="1"
      Display="expand"
      Absent="disallow"
      ConfigurableDirectory="APPLICATIONFOLDER"
    >
      <ComponentGroupRef Id="ProductComponents"/>

      <Feature
        Id="TallyLiveSyncFeature"
        Title="TallyPrime Live XML Sync Bridge"
        Description="Real-time two-way ledger, voucher, cost-centre, and trial balance synchronization engine for TallyPrime and Tally.ERP 9."
        Level="1"
        AllowAdvertise="no"
      >
        <ComponentRef Id="TallyFeatureRegistryComponent"/>
      </Feature>

      <Feature
        Id="BiometricBridgeFeature"
        Title="Biometric Hardware &amp; ADMS Connector"
        Description="Direct LAN TCP/IP and ADMS biometric punch ingestion with offline attendance queue for schools and colleges."
        Level="1"
        AllowAdvertise="no"
      >
        <ComponentRef Id="BiometricFeatureRegistryComponent"/>
      </Feature>

      <Feature
        Id="OfflineVaultFeature"
        Title="Encrypted SafeStorage Offline Vault"
        Description="OS hardware-backed AES-256-GCM encryption for offline vouchers, audit logs, and automated encrypted backups."
        Level="1"
        AllowAdvertise="no"
      >
        <ComponentRef Id="VaultFeatureRegistryComponent"/>
      </Feature>
    </Feature>
`;
}

function buildFeatureComponentsXml() {
  return `
    <ComponentGroup Id="FeatureCapabilityComponents" Directory="APPLICATIONFOLDER">
      <Component Id="TallyFeatureRegistryComponent" Guid="A91F8D01-4B2C-4E11-8B01-510C9A2B3D77">
        <RegistryValue Root="HKCU" Key="Software\\SGPC Ledger\\Features" Name="TallyLiveSync" Type="integer" Value="1" KeyPath="yes"/>
      </Component>
      <Component Id="BiometricFeatureRegistryComponent" Guid="A91F8D02-4B2C-4E11-8B02-510C9A2B3D77">
        <RegistryValue Root="HKCU" Key="Software\\SGPC Ledger\\Features" Name="BiometricBridge" Type="integer" Value="1" KeyPath="yes"/>
      </Component>
      <Component Id="VaultFeatureRegistryComponent" Guid="A91F8D03-4B2C-4E11-8B03-510C9A2B3D77">
        <RegistryValue Root="HKCU" Key="Software\\SGPC Ledger\\Features" Name="OfflineVault" Type="integer" Value="1" KeyPath="yes"/>
      </Component>
    </ComponentGroup>
`;
}

function enhanceWixProjectXml(rawXml) {
  const assets = prepareMsiAssets();
  let xml = String(rawXml);

  // 1. Force Verified Publisher as Manufacturer on <Product ...>
  xml = xml.replace(/(<Product\b[^>]*\bManufacturer=")[^"]*(")/, `$1${VERIFIED_PUBLISHER}$2`);

  // 2. Customize ExitDialog checkbox text to highlight animated launch
  xml = xml.replace(
    /(<Property\s+Id="WIXUI_EXITDIALOGOPTIONALCHECKBOXTEXT"\s+Value=")[^"]*(")/,
    '$1Launch SGPC Ledger Desktop 5.1 (Animated Startup Splash)$2'
  );

  // 3. Replace default WixUI_InstallDir block with custom Agreement + Scope + Dir + FeatureTree + Logo + ProgressText
  const uiBlockRegex = /<UIRef\s+Id="WixUI_InstallDir"\s*\/>\s*<UI>[\s\S]*?<\/UI>/;
  const customUiXml = buildCustomUiAndMetadataXml(assets);
  if (uiBlockRegex.test(xml)) {
    xml = xml.replace(uiBlockRegex, customUiXml);
  } else {
    xml = xml.replace(/(<Directory\s+Id="TARGETDIR")/, `${customUiXml}\n    $1`);
  }

  // 4. Replace minimal ProductFeature with full detailed Feature Tree
  const featureRegex = /<Feature\s+Id="ProductFeature"[\s\S]*?<\/Feature>/;
  const featureTreeXml = buildFeatureTreeXml();
  if (featureRegex.test(xml)) {
    xml = xml.replace(featureRegex, featureTreeXml);
  }

  // 5. Inject lightweight capability registry components for sub-features
  const componentGroupRegex = /<ComponentGroup\s+Id="ProductComponents"[\s\S]*?<\/ComponentGroup>/;
  const capabilityXml = buildFeatureComponentsXml();
  if (componentGroupRegex.test(xml)) {
    xml = xml.replace(componentGroupRegex, (m) => `${m}\n${capabilityXml}`);
  }

  // Note: WixUI_FeatureTree resolves ProductFeature component refs automatically
  xml = xml.replace(
    /<Feature\s+Id="OfflineVaultFeature"/,
    '<!-- Vault capability component -->\n      <Feature Id="OfflineVaultFeature"'
  );

  // Attach FeatureCapabilityComponents implicitly via Feature ComponentRefs above.
  // Wrap ProductComponents ref without ComponentGroup container around unused ref IDs:
  xml = xml.replace(
    /<ComponentGroup\s+Id="FeatureCapabilityComponents"\s+Directory="APPLICATIONFOLDER">([\s\S]*?)<\/ComponentGroup>/,
    '<DirectoryRef Id="APPLICATIONFOLDER">$1</DirectoryRef>'
  );

  return xml;
}

async function msiProjectCreated(projectFilePath) {
  const original = fs.readFileSync(projectFilePath, 'utf8');
  const enhanced = enhanceWixProjectXml(original);
  fs.writeFileSync(projectFilePath, enhanced, 'utf8');
  console.log('[MSI Custom UI] Enhanced WiX project with License Agreement, Feature Details, Crest Logo & Publisher:', VERIFIED_PUBLISHER);
}

module.exports = {
  msiProjectCreated,
  enhanceWixProjectXml,
  default: msiProjectCreated,
};
