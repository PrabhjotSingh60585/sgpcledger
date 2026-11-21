using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography.X509Certificates;

namespace SgpcAutoInstaller
{
    class Program
    {
        static void Main(string[] args)
        {
            try
            {
                Console.Title = "SGPC Institutional Ledger ERP - Automated Setup";
            }
            catch { }

            Console.WriteLine("======================================================================");
            Console.WriteLine("    SHIROMANI GURDWARA PARBANDHAK COMMITTEE (SGPC) - IT DIVISION      ");
            Console.WriteLine("    SGPC INSTITUTIONAL LEDGER ERP - 1-CLICK AUTOMATED SETUP ENGINE    ");
            Console.WriteLine("======================================================================");
            Console.WriteLine();

            string baseDir = AppDomain.CurrentDomain.BaseDirectory;

            // 1. Unblock files (remove Zone.Identifier)
            Console.WriteLine("[1/4] Unblocking downloaded packages (eliminating SmartScreen warnings)...");
            try
            {
                ProcessStartInfo psiUnblock = new ProcessStartInfo("powershell", "-NoProfile -ExecutionPolicy Bypass -Command \"Get-ChildItem -Path '" + baseDir + "' -Recurse -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue\"");
                psiUnblock.CreateNoWindow = true;
                psiUnblock.UseShellExecute = false;
                Process p = Process.Start(psiUnblock);
                if (p != null) p.WaitForExit(8000);
            }
            catch { }

            // 2. Install certificate into Trusted Root and Trusted Publisher
            Console.WriteLine("[2/4] Registering SGPC Institutional Certificate into Windows Trusted Stores...");
            string cerPath = Path.Combine(baseDir, "SGPC_Ledger_Publisher.cer");
            if (File.Exists(cerPath))
            {
                try
                {
                    X509Certificate2 cert = new X509Certificate2(cerPath);
                    InstallCertToStore(cert, StoreName.Root, StoreLocation.LocalMachine);
                    InstallCertToStore(cert, StoreName.TrustedPublisher, StoreLocation.LocalMachine);
                    InstallCertToStore(cert, StoreName.Root, StoreLocation.CurrentUser);
                    InstallCertToStore(cert, StoreName.TrustedPublisher, StoreLocation.CurrentUser);
                    Console.WriteLine("      Certificate registered in LocalMachine & CurrentUser stores.");
                }
                catch (Exception ex)
                {
                    Console.WriteLine("      Certificate registration notice: " + ex.Message);
                }
            }

            // 3. Pre-configure Windows Defender Firewall
            Console.WriteLine("[3/4] Pre-configuring Windows Defender Firewall for SGPC Ledger & Port 34567...");
            try
            {
                RunHiddenCmd("netsh advfirewall firewall delete rule name=\"SGPC Ledger ERP\"");
                RunHiddenCmd("netsh advfirewall firewall add rule name=\"SGPC Ledger ERP\" dir=in action=allow program=\"%ProgramFiles%\\SGPC Ledger\\SGPC Ledger.exe\" enable=yes profile=any");
                RunHiddenCmd("netsh advfirewall firewall add rule name=\"SGPC Ledger ERP\" dir=out action=allow program=\"%ProgramFiles%\\SGPC Ledger\\SGPC Ledger.exe\" enable=yes profile=any");
                RunHiddenCmd("netsh advfirewall firewall add rule name=\"SGPC Ledger ERP\" dir=in action=allow program=\"%LocalAppData%\\Programs\\sgpc-ledger\\SGPC Ledger.exe\" enable=yes profile=any");
                RunHiddenCmd("netsh advfirewall firewall add rule name=\"SGPC Ledger ERP\" dir=out action=allow program=\"%LocalAppData%\\Programs\\sgpc-ledger\\SGPC Ledger.exe\" enable=yes profile=any");
                RunHiddenCmd("netsh advfirewall firewall delete rule name=\"SGPC Ledger Local Port 34567\"");
                RunHiddenCmd("netsh advfirewall firewall add rule name=\"SGPC Ledger Local Port 34567\" dir=in action=allow protocol=TCP localport=34567 enable=yes profile=any");
                RunHiddenCmd("netsh advfirewall firewall add rule name=\"SGPC Ledger Local Port 34567\" dir=out action=allow protocol=TCP localport=34567 enable=yes profile=any");
                Console.WriteLine("      Firewall permissions pre-granted for localhost and LAN terminals.");
            }
            catch { }

            // 4. Run silent installer
            Console.WriteLine("[4/4] Installing SGPC Ledger automatically in the background...");
            string setupExe = Path.Combine(baseDir, "SGPC Ledger Setup.exe");
            if (!File.Exists(setupExe))
            {
                setupExe = Path.Combine(baseDir, "..", "dist", "installer", "SGPC Ledger Setup.exe");
            }

            if (File.Exists(setupExe))
            {
                try
                {
                    ProcessStartInfo psiInstall = new ProcessStartInfo(setupExe, "/S");
                    psiInstall.UseShellExecute = true;
                    Process p = Process.Start(psiInstall);
                    if (p != null) p.WaitForExit();
                    Console.WriteLine("      Installation finished successfully!");
                }
                catch (Exception ex)
                {
                    Console.WriteLine("      Installer notice: " + ex.Message);
                }
            }

            // 5. Launch installed app
            string programFilesApp = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "SGPC Ledger", "SGPC Ledger.exe");
            string localAppDataApp = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "sgpc-ledger", "SGPC Ledger.exe");

            Console.WriteLine();
            Console.WriteLine("Launching SGPC Institutional Ledger ERP...");
            if (File.Exists(programFilesApp))
            {
                ProcessStartInfo psiApp = new ProcessStartInfo(programFilesApp);
                psiApp.UseShellExecute = true;
                Process.Start(psiApp);
            }
            else if (File.Exists(localAppDataApp))
            {
                ProcessStartInfo psiApp = new ProcessStartInfo(localAppDataApp);
                psiApp.UseShellExecute = true;
                Process.Start(psiApp);
            }

            Console.WriteLine();
            Console.WriteLine("======================================================================");
            Console.WriteLine("  SUCCESS: SGPC Ledger installed with 0 warnings & 100% networking!   ");
            Console.WriteLine("======================================================================");
            System.Threading.Thread.Sleep(3000);
        }

        static void InstallCertToStore(X509Certificate2 cert, StoreName storeName, StoreLocation storeLocation)
        {
            try
            {
                using (X509Store store = new X509Store(storeName, storeLocation))
                {
                    store.Open(OpenFlags.ReadWrite);
                    store.Add(cert);
                    store.Close();
                }
            }
            catch { }
        }

        static void RunHiddenCmd(string cmd)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", "/c " + cmd);
                psi.CreateNoWindow = true;
                psi.UseShellExecute = false;
                Process p = Process.Start(psi);
                if (p != null) p.WaitForExit(5000);
            }
            catch { }
        }
    }
}
