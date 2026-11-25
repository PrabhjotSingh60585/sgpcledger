using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Drawing;
using System.Reflection;
using System.Threading;
using System.ComponentModel;
using System.Windows.Forms;
using Microsoft.Win32;

namespace SgpcLedger.Updater
{
    public class UpdateForm : Form
    {
        private Label lblTitle;
        private Label lblSubtitle;
        private Label lblStatus;
        private ProgressBar progressBar;
        private Button btnAction;
        private BackgroundWorker worker;

        public UpdateForm()
        {
            InitializeComponent();
        }

        private void InitializeComponent()
        {
            this.Text = "SGPC Institutional Ledger ERP - Rapid Patch & Feature Updater";
            this.Size = new Size(540, 260);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.MinimizeBox = false;
            this.BackColor = Color.FromArgb(14, 23, 38); // Deep Navy

            // Title
            lblTitle = new Label();
            lblTitle.Text = "SGPC Institutional Ledger ERP";
            lblTitle.Font = new Font("Segoe UI", 14, FontStyle.Bold);
            lblTitle.ForeColor = Color.FromArgb(245, 158, 11); // Amber / Gold
            lblTitle.Location = new Point(20, 20);
            lblTitle.AutoSize = true;
            this.Controls.Add(lblTitle);

            // Subtitle
            lblSubtitle = new Label();
            lblSubtitle.Text = "Rapid Delta Patch & Feature Updater (In-Place File Override)";
            lblSubtitle.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            lblSubtitle.ForeColor = Color.FromArgb(156, 163, 175); // Muted Silver
            lblSubtitle.Location = new Point(22, 50);
            lblSubtitle.AutoSize = true;
            this.Controls.Add(lblSubtitle);

            // Status label
            lblStatus = new Label();
            lblStatus.Text = "Initializing rapid updater...";
            lblStatus.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            lblStatus.ForeColor = Color.FromArgb(229, 231, 235);
            lblStatus.Location = new Point(22, 95);
            lblStatus.Size = new Size(480, 24);
            this.Controls.Add(lblStatus);

            // Progress bar
            progressBar = new ProgressBar();
            progressBar.Location = new Point(24, 125);
            progressBar.Size = new Size(475, 24);
            progressBar.Style = ProgressBarStyle.Marquee;
            progressBar.MarqueeAnimationSpeed = 30;
            this.Controls.Add(progressBar);

            // Action / Close Button (hidden initially)
            btnAction = new Button();
            btnAction.Text = "Close";
            btnAction.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            btnAction.BackColor = Color.FromArgb(245, 158, 11);
            btnAction.ForeColor = Color.Black;
            btnAction.FlatStyle = FlatStyle.Flat;
            btnAction.Location = new Point(400, 170);
            btnAction.Size = new Size(100, 32);
            btnAction.Visible = false;
            btnAction.Click += (s, e) => this.Close();
            this.Controls.Add(btnAction);

            // Setup worker
            worker = new BackgroundWorker();
            worker.WorkerReportsProgress = true;
            worker.DoWork += Worker_DoWork;
            worker.ProgressChanged += Worker_ProgressChanged;
            worker.RunWorkerCompleted += Worker_RunWorkerCompleted;

            this.Load += (s, e) => worker.RunWorkerAsync();
        }

        private void Worker_ProgressChanged(object sender, ProgressChangedEventArgs e)
        {
            if (e.UserState != null)
            {
                lblStatus.Text = e.UserState.ToString();
            }
            if (e.ProgressPercentage >= 0 && e.ProgressPercentage <= 100)
            {
                if (progressBar.Style != ProgressBarStyle.Blocks)
                {
                    progressBar.Style = ProgressBarStyle.Blocks;
                }
                progressBar.Value = e.ProgressPercentage;
            }
        }

        private void Worker_RunWorkerCompleted(object sender, RunWorkerCompletedEventArgs e)
        {
            if (e.Error != null)
            {
                progressBar.Visible = false;
                lblStatus.ForeColor = Color.FromArgb(239, 68, 68); // Red
                lblStatus.Text = "Update failed: " + e.Error.Message;
                btnAction.Visible = true;
                MessageBox.Show("Update encountered an issue:\n" + e.Error.Message, "SGPC Ledger Updater", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            else
            {
                progressBar.Style = ProgressBarStyle.Blocks;
                progressBar.Value = 100;
                lblStatus.ForeColor = Color.FromArgb(34, 197, 94); // Emerald Green
                lblStatus.Text = "Update completed successfully! SGPC Ledger is launching...";
                btnAction.Visible = true;

                // Auto-close after brief delay to let user see success
                System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
                timer.Interval = 1200;
                timer.Tick += (s, ev) =>
                {
                    timer.Stop();
                    this.Close();
                };
                timer.Start();
            }
        }

        private void Worker_DoWork(object sender, DoWorkEventArgs e)
        {
            // 1. Detect and close running SGPC Ledger instances
            worker.ReportProgress(10, "Checking for running SGPC Ledger processes...");
            CloseRunningProcesses();

            // 2. Locate installation path
            worker.ReportProgress(25, "Locating SGPC Ledger installation directory...");
            string installPath = LocateInstallation();
            if (string.IsNullOrEmpty(installPath) || !Directory.Exists(installPath))
            {
                throw new Exception("Could not automatically locate the SGPC Ledger installation directory. Please install SGPC Ledger first.");
            }

            // Target app folder (where resources/app or .next lives)
            string appDir = Path.Combine(installPath, "resources", "app");
            if (!Directory.Exists(appDir))
            {
                // In unpacked or custom layout, check if installPath itself has main.js
                if (File.Exists(Path.Combine(installPath, "main.js")))
                {
                    appDir = installPath;
                }
                else
                {
                    Directory.CreateDirectory(appDir);
                }
            }

            worker.ReportProgress(40, "Preparing update payload...");

            // 3. Extract embedded or adjacent delta zip
            string tempZip = Path.Combine(Path.GetTempPath(), "sgpc_ota_patch_" + Guid.NewGuid().ToString("N") + ".zip");
            try
            {
                bool extractedStream = false;
                Assembly assembly = Assembly.GetExecutingAssembly();
                string[] resNames = assembly.GetManifestResourceNames();
                foreach (string rName in resNames)
                {
                    if (rName.EndsWith(".zip") || rName.Contains("ota-update"))
                    {
                        using (Stream s = assembly.GetManifestResourceStream(rName))
                        using (FileStream fs = new FileStream(tempZip, FileMode.Create, FileAccess.Write))
                        {
                            byte[] buffer = new byte[65536];
                            int read;
                            while ((read = s.Read(buffer, 0, buffer.Length)) > 0)
                            {
                                fs.Write(buffer, 0, read);
                            }
                        }
                        extractedStream = true;
                        break;
                    }
                }

                // If no embedded resource, look for adjacent zip file
                if (!extractedStream)
                {
                    string currentDir = AppDomain.CurrentDomain.BaseDirectory;
                    string adjacentZip = Path.Combine(currentDir, "sgpc-ledger-ota-update.zip");
                    if (File.Exists(adjacentZip))
                    {
                        File.Copy(adjacentZip, tempZip, true);
                        extractedStream = true;
                    }
                }

                if (!extractedStream || !File.Exists(tempZip))
                {
                    throw new Exception("Update delta package (ota-update.zip) not found inside or alongside updater.");
                }

                // 4. Extract and overwrite files in appDir
                worker.ReportProgress(60, "Overwriting files with latest fixes and features...");

                using (ZipArchive archive = ZipFile.OpenRead(tempZip))
                {
                    int total = archive.Entries.Count;
                    int count = 0;
                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        count++;
                        int pct = 60 + (int)((count / (float)total) * 30);

                        string fullDestPath = Path.Combine(appDir, entry.FullName.Replace('/', '\\'));

                        // If directory
                        if (string.IsNullOrEmpty(entry.Name))
                        {
                            Directory.CreateDirectory(fullDestPath);
                            continue;
                        }

                        Directory.CreateDirectory(Path.GetDirectoryName(fullDestPath));

                        // Preserve existing user databases & local configs to prevent data loss
                        if (File.Exists(fullDestPath))
                        {
                            string fileName = entry.Name.ToLowerInvariant();
                            if (fileName == "local_biometric_db.json" || fileName == ".env.local" || fileName == "desktop-config.json")
                            {
                                // Skip overwriting existing user data
                                continue;
                            }
                        }

                        // Overwrite file
                        try
                        {
                            entry.ExtractToFile(fullDestPath, true);
                        }
                        catch (Exception ex)
                        {
                            // If locked, attempt retry
                            Thread.Sleep(200);
                            try { entry.ExtractToFile(fullDestPath, true); } catch {}
                        }

                        if (count % 20 == 0 || count == total)
                        {
                            worker.ReportProgress(pct, string.Format("Updating: {0} ({1}/{2})", entry.Name, count, total));
                        }
                    }
                }
            }
            finally
            {
                try { if (File.Exists(tempZip)) File.Delete(tempZip); } catch {}
            }

            // 5. Relaunch SGPC Ledger
            worker.ReportProgress(95, "Relaunching SGPC Ledger...");
            string mainExe = Path.Combine(installPath, "SGPC Ledger.exe");
            if (File.Exists(mainExe))
            {
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo(mainExe);
                    psi.WorkingDirectory = installPath;
                    Process.Start(psi);
                }
                catch (Exception ex)
                {
                    Console.WriteLine("Could not start main exe: " + ex.Message);
                }
            }

            worker.ReportProgress(100, "Update completed successfully!");
        }

        private void CloseRunningProcesses()
        {
            Process[] procs = Process.GetProcesses();
            foreach (Process p in procs)
            {
                try
                {
                    string pName = p.ProcessName.ToLowerInvariant();
                    if (pName.Contains("sgpc ledger") || pName == "sgpc ledger")
                    {
                        p.CloseMainWindow();
                        if (!p.WaitForExit(3000))
                        {
                            p.Kill();
                        }
                    }
                }
                catch {}
            }
            Thread.Sleep(600);
        }

        private string ExtractDirFromRegistryPath(object val)
        {
            if (val == null) return null;
            string raw = val.ToString().Trim().Trim('"');
            int commaIdx = raw.IndexOf(',');
            if (commaIdx > 0) raw = raw.Substring(0, commaIdx).Trim().Trim('"');
            if (raw.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
            {
                string parent = Path.GetDirectoryName(raw);
                if (!string.IsNullOrEmpty(parent) && Directory.Exists(parent) && File.Exists(Path.Combine(parent, "SGPC Ledger.exe")))
                {
                    return parent;
                }
            }
            if (Directory.Exists(raw) && File.Exists(Path.Combine(raw, "SGPC Ledger.exe")))
            {
                return raw;
            }
            return null;
        }

        private string LocateInstallation()
        {
            // 1. Check if updater is in same directory as SGPC Ledger.exe
            string baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            if (File.Exists(Path.Combine(baseDir, "SGPC Ledger.exe")))
            {
                return baseDir;
            }

            // 2. Check Windows Registry Uninstall keys (org.sgpcledger.app & legacy com.sgpcledger.app)
            string[] appIds = new string[] { "org.sgpcledger.app", "com.sgpcledger.app" };
            foreach (string appId in appIds)
            {
                try
                {
                    using (RegistryKey key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + appId))
                    {
                        if (key != null)
                        {
                            string found = ExtractDirFromRegistryPath(key.GetValue("InstallLocation"))
                                ?? ExtractDirFromRegistryPath(key.GetValue("DisplayIcon"))
                                ?? ExtractDirFromRegistryPath(key.GetValue("UninstallString"));
                            if (!string.IsNullOrEmpty(found)) return found;
                        }
                    }
                    using (RegistryKey key = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\" + appId))
                    {
                        if (key != null)
                        {
                            string found = ExtractDirFromRegistryPath(key.GetValue("InstallLocation"))
                                ?? ExtractDirFromRegistryPath(key.GetValue("DisplayIcon"))
                                ?? ExtractDirFromRegistryPath(key.GetValue("UninstallString"));
                            if (!string.IsNullOrEmpty(found)) return found;
                        }
                    }
                }
                catch {}
            }

            // 3. Check custom drive & standard directories
            string[] candidateDirs = new string[]
            {
                @"D:\sgpc ledger",
                @"C:\Program Files\SGPC Ledger",
                @"C:\Program Files (x86)\SGPC Ledger",
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "SGPC Ledger"),
                @"c:\sgpcledger-main\sgpcledger\dist\installer\win-unpacked"
            };
            foreach (string dir in candidateDirs)
            {
                if (Directory.Exists(dir) && File.Exists(Path.Combine(dir, "SGPC Ledger.exe")))
                {
                    return dir;
                }
            }

            return null;
        }

        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new UpdateForm());
        }
    }
}
