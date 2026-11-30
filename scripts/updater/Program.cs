using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Management;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace SgpcLedger.Updater
{
    public class UpdaterOptions
    {
        public string ExplicitZipPath { get; set; }
        public string ExplicitTargetDir { get; set; }
        public bool NoRelaunch { get; set; }
        public bool Silent { get; set; }
    }

    public class UpdateForm : Form
    {
        private Label lblTitle;
        private Label lblSubtitle;
        private Label lblStatus;
        private ProgressBar progressBar;
        private Button btnAction;
        private BackgroundWorker worker;
        private readonly UpdaterOptions options;

        private static readonly HashSet<string> ProtectedFileNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "local_biometric_db.json",
            "biometric.config.json",
            ".env",
            ".env.local",
            ".env.production",
            "desktop-config.json",
            "smtp-config.json"
        };

        public UpdateForm(UpdaterOptions opts)
        {
            this.options = opts ?? new UpdaterOptions();
            InitializeComponent();
        }

        private void InitializeComponent()
        {
            this.Text = "SGPC Ledger Desktop 3.2 — Rapid Desktop Updater";
            this.Size = new Size(560, 290);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.MinimizeBox = false;
            this.BackColor = Color.FromArgb(10, 29, 55);
            try { this.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            lblTitle = new Label();
            lblTitle.Text = "SGPC LEDGER";
            lblTitle.Font = new Font("Segoe UI", 15, FontStyle.Bold);
            lblTitle.ForeColor = Color.FromArgb(212, 168, 67);
            lblTitle.Location = new Point(20, 18);
            lblTitle.AutoSize = true;
            this.Controls.Add(lblTitle);

            lblSubtitle = new Label();
            lblSubtitle.Text = "Professional Desktop Edition · In-Place Delta Patch Updater";
            lblSubtitle.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            lblSubtitle.ForeColor = Color.FromArgb(186, 204, 226);
            lblSubtitle.Location = new Point(22, 50);
            lblSubtitle.AutoSize = true;
            this.Controls.Add(lblSubtitle);

            lblStatus = new Label();
            lblStatus.Text = "Initializing rapid updater...";
            lblStatus.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            lblStatus.ForeColor = Color.FromArgb(229, 231, 235);
            lblStatus.Location = new Point(22, 92);
            lblStatus.Size = new Size(500, 32);
            this.Controls.Add(lblStatus);

            progressBar = new ProgressBar();
            progressBar.Location = new Point(24, 130);
            progressBar.Size = new Size(495, 24);
            progressBar.Style = ProgressBarStyle.Marquee;
            progressBar.MarqueeAnimationSpeed = 30;
            this.Controls.Add(progressBar);

            Label lblCredit = new Label();
            lblCredit.Text = "Developed by Prabhjot Singh";
            lblCredit.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            lblCredit.ForeColor = Color.FromArgb(212, 168, 67);
            lblCredit.Location = new Point(24, 182);
            lblCredit.AutoSize = true;
            this.Controls.Add(lblCredit);

            btnAction = new Button();
            btnAction.Text = "Close";
            btnAction.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            btnAction.BackColor = Color.FromArgb(212, 168, 67);
            btnAction.ForeColor = Color.FromArgb(10, 29, 55);
            btnAction.FlatStyle = FlatStyle.Flat;
            btnAction.Location = new Point(419, 175);
            btnAction.Size = new Size(100, 32);
            btnAction.Visible = false;
            btnAction.Click += (s, e) => this.Close();
            this.Controls.Add(btnAction);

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
                lblStatus.ForeColor = Color.FromArgb(239, 68, 68);
                lblStatus.Text = "Update failed: " + e.Error.Message;
                btnAction.Visible = true;
                if (!options.Silent)
                {
                    MessageBox.Show(
                        "Update encountered an issue:\n\n" + e.Error.Message,
                        "SGPC Ledger Updater",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                }
                Environment.ExitCode = 1;
                if (options.Silent) this.Close();
            }
            else
            {
                progressBar.Style = ProgressBarStyle.Blocks;
                progressBar.Value = 100;
                lblStatus.ForeColor = Color.FromArgb(34, 197, 94);
                lblStatus.Text = options.NoRelaunch
                    ? "Update completed successfully!"
                    : "Update completed successfully! Launching SGPC Ledger...";
                btnAction.Visible = true;

                System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
                timer.Interval = options.Silent ? 250 : 1200;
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
            // 1. Locate installation path first so we can close all app + child node processes inside it
            worker.ReportProgress(8, "Locating SGPC Ledger installation directory...");
            string installPath = LocateInstallation();
            if (string.IsNullOrEmpty(installPath) || !Directory.Exists(installPath))
            {
                throw new Exception(
                    "Could not locate the SGPC Ledger installation directory. " +
                    "Place 'SGPC Ledger Update.exe' in your SGPC Ledger folder or select the folder when prompted."
                );
            }

            string appDir = ResolveAppDirectory(installPath);

            // Ensure write permission for target folder BEFORE creating directories (self-elevate via UAC only when needed, e.g. C:\Program Files)
            string probeTarget = Directory.Exists(appDir) ? appDir : installPath;
            if (!HasDirectoryWriteAccess(probeTarget))
            {
                if (!options.Silent && SelfElevateWithArgs(installPath))
                {
                    worker.ReportProgress(100, "Continuing update in elevated administrator window...");
                    return;
                }
                throw new Exception("Administrator permission is required to update files inside:\n" + installPath);
            }
            Directory.CreateDirectory(appDir);

            // 2. Terminate Electron main process, child Node.js standalone servers, and bridge workers holding file locks
            worker.ReportProgress(18, "Stopping running SGPC Ledger & background engine processes...");
            CloseRunningProcesses(installPath);

            // 3. Resolve best OTA update ZIP payload (explicit --zip > newer adjacent ZIP > embedded payload)
            worker.ReportProgress(28, "Preparing verified OTA update payload...");
            string tempZip = null;
            bool deleteTempZip = false;
            try
            {
                string sourceZip = ResolveUpdateZipPayload(out deleteTempZip);
                tempZip = sourceZip;

                // 4. Pre-validate archive structure and check Zip Slip safety before modifying installed files
                worker.ReportProgress(36, "Verifying package integrity and runtime manifest...");
                string fullAppDir = Path.GetFullPath(appDir);
                string fullAppPrefix = fullAppDir.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
                    + Path.DirectorySeparatorChar;

                bool hasMainJs = false;
                bool hasStandaloneServer = false;
                bool hasStaticChunks = false;

                using (ZipArchive archive = ZipFile.OpenRead(sourceZip))
                {
                    if (archive.Entries.Count == 0)
                    {
                        throw new Exception("OTA package is empty.");
                    }

                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        string rawName = entry.FullName ?? string.Empty;
                        if (rawName.StartsWith("/") || rawName.StartsWith("\\") ||
                            (rawName.Length >= 2 && char.IsLetter(rawName[0]) && rawName[1] == ':'))
                        {
                            throw new Exception("Unsafe archive entry rejected: " + rawName);
                        }

                        string resolved = Path.GetFullPath(Path.Combine(fullAppDir, rawName));
                        if (!resolved.StartsWith(fullAppPrefix, StringComparison.OrdinalIgnoreCase) &&
                            !string.Equals(resolved, fullAppDir, StringComparison.OrdinalIgnoreCase))
                        {
                            throw new Exception("Path traversal entry rejected: " + rawName);
                        }

                        string norm = rawName.Replace('\\', '/');
                        if (norm.Equals("main.js", StringComparison.OrdinalIgnoreCase)) hasMainJs = true;
                        if (norm.Equals(".next/standalone/server.js", StringComparison.OrdinalIgnoreCase)) hasStandaloneServer = true;
                        if (norm.StartsWith(".next/static/", StringComparison.OrdinalIgnoreCase)) hasStaticChunks = true;
                    }

                    if (!hasMainJs && !hasStandaloneServer)
                    {
                        throw new Exception("Invalid OTA package: missing core desktop runtime files (main.js / .next/standalone/server.js).");
                    }

                    // 5. Clear stale compiled Next.js build folders before extracting new build so old chunks/routes cannot conflict
                    if (hasStandaloneServer && hasStaticChunks)
                    {
                        worker.ReportProgress(44, "Cleaning stale Next.js chunks & route caches...");
                        string[] staleDirs = new string[]
                        {
                            Path.Combine(fullAppDir, ".next", "static"),
                            Path.Combine(fullAppDir, ".next", "server"),
                            Path.Combine(fullAppDir, ".next", "standalone", ".next"),
                            Path.Combine(fullAppDir, ".next", "standalone", "sgpcledger", ".next")
                        };
                        foreach (string stale in staleDirs)
                        {
                            DeleteDirectoryWithRetries(stale);
                        }
                    }

                    // 6. Extract every updated file strictly (fail loudly if any runtime file remains locked)
                    int total = archive.Entries.Count;
                    int count = 0;
                    int applied = 0;
                    int skippedProtected = 0;
                    List<string> failedFiles = new List<string>();

                    foreach (ZipArchiveEntry entry in archive.Entries)
                    {
                        count++;
                        int pct = 45 + (int)(((double)count / total) * 45);
                        if (count % 35 == 0 || count == total)
                        {
                            worker.ReportProgress(pct, string.Format("Applying updates ({0} / {1} files)...", count, total));
                        }

                        string fullDestPath = Path.GetFullPath(Path.Combine(fullAppDir, entry.FullName));

                        if (string.IsNullOrEmpty(entry.Name))
                        {
                            Directory.CreateDirectory(fullDestPath);
                            continue;
                        }

                        string destDir = Path.GetDirectoryName(fullDestPath);
                        if (!string.IsNullOrEmpty(destDir) && !Directory.Exists(destDir))
                        {
                            Directory.CreateDirectory(destDir);
                        }

                        if (File.Exists(fullDestPath) && ProtectedFileNames.Contains(entry.Name))
                        {
                            skippedProtected++;
                            continue;
                        }

                        if (!ExtractEntryWithRetries(entry, fullDestPath, installPath))
                        {
                            failedFiles.Add(entry.FullName);
                        }
                        else
                        {
                            applied++;
                        }
                    }

                    if (failedFiles.Count > 0)
                    {
                        string sample = string.Join("\n", failedFiles.GetRange(0, Math.Min(8, failedFiles.Count)));
                        throw new Exception(string.Format(
                            "{0} file(s) could not be overwritten (close all SGPC Ledger windows or run as Administrator):\n{1}",
                            failedFiles.Count,
                            sample
                        ));
                    }

                    // 7. Synchronize preserved local configs into standalone directory if missing there
                    SyncLocalRuntimeConfigs(fullAppDir);

                    worker.ReportProgress(93, string.Format("Applied {0} updated files cleanly (preserved {1} local configs).", applied, skippedProtected));
                }
            }
            finally
            {
                if (deleteTempZip && !string.IsNullOrEmpty(tempZip))
                {
                    try { if (File.Exists(tempZip)) File.Delete(tempZip); } catch { }
                }
            }

            // 8. Relaunch SGPC Ledger unless --no-relaunch is specified
            if (!options.NoRelaunch)
            {
                worker.ReportProgress(96, "Relaunching SGPC Ledger...");
                string mainExe = Path.Combine(installPath, "SGPC Ledger.exe");
                if (File.Exists(mainExe))
                {
                    try
                    {
                        ProcessStartInfo psi = new ProcessStartInfo(mainExe);
                        psi.WorkingDirectory = installPath;
                        Process.Start(psi);
                    }
                    catch { }
                }
            }

            worker.ReportProgress(100, "Update completed successfully!");
        }

        private bool HasDirectoryWriteAccess(string dirPath)
        {
            try
            {
                string probe = Path.Combine(dirPath, ".sgpc-ota-write-probe-" + Process.GetCurrentProcess().Id + ".tmp");
                File.WriteAllText(probe, "ok");
                File.Delete(probe);
                return true;
            }
            catch
            {
                return false;
            }
        }

        private bool SelfElevateWithArgs(string installPath)
        {
            try
            {
                List<string> forwardArgs = new List<string>();
                if (!string.IsNullOrEmpty(options.ExplicitZipPath))
                {
                    forwardArgs.Add("--zip");
                    forwardArgs.Add("\"" + options.ExplicitZipPath + "\"");
                }
                forwardArgs.Add("--target");
                forwardArgs.Add("\"" + installPath + "\"");
                if (options.NoRelaunch) forwardArgs.Add("--no-relaunch");

                ProcessStartInfo psi = new ProcessStartInfo(Application.ExecutablePath);
                psi.Arguments = string.Join(" ", forwardArgs.ToArray());
                psi.Verb = "runas";
                psi.UseShellExecute = true;
                Process.Start(psi);
                return true;
            }
            catch
            {
                return false;
            }
        }

        private string ResolveAppDirectory(string installPath)
        {
            string resourcesApp = Path.Combine(installPath, "resources", "app");
            if (Directory.Exists(resourcesApp) || File.Exists(Path.Combine(installPath, "SGPC Ledger.exe")))
            {
                if (!File.Exists(Path.Combine(installPath, "main.js")))
                {
                    return resourcesApp;
                }
            }
            return installPath;
        }

        private string ResolveUpdateZipPayload(out bool isTempFile)
        {
            isTempFile = false;

            // 1. Explicit CLI --zip argument always wins
            if (!string.IsNullOrEmpty(options.ExplicitZipPath))
            {
                if (!File.Exists(options.ExplicitZipPath))
                {
                    throw new Exception("Specified OTA ZIP patch was not found: " + options.ExplicitZipPath);
                }
                return options.ExplicitZipPath;
            }

            // Extract embedded resource to temp if compiled inside SGPC Ledger Update.exe
            string embeddedTempZip = null;
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream resourceStream = asm.GetManifestResourceStream("ota-update.zip"))
            {
                if (resourceStream != null)
                {
                    embeddedTempZip = Path.Combine(Path.GetTempPath(), "sgpc-ota-embedded-" + Process.GetCurrentProcess().Id + ".zip");
                    using (FileStream fs = new FileStream(embeddedTempZip, FileMode.Create, FileAccess.Write))
                    {
                        resourceStream.CopyTo(fs);
                    }
                }
            }

            // Check adjacent sgpc-ledger-ota-update.zip next to executable
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string adjacentZip = Path.Combine(baseDir, "sgpc-ledger-ota-update.zip");

            if (File.Exists(adjacentZip) && IsValidZipHeader(adjacentZip))
            {
                if (string.IsNullOrEmpty(embeddedTempZip))
                {
                    return adjacentZip;
                }

                // Prefer adjacent ZIP ONLY if its version.json is strictly newer than embedded ZIP's version.json
                string adjVer = ReadVersionFromZip(adjacentZip);
                string embVer = ReadVersionFromZip(embeddedTempZip);
                if (CompareVersions(adjVer, embVer) > 0)
                {
                    try { File.Delete(embeddedTempZip); } catch { }
                    return adjacentZip;
                }
            }

            if (!string.IsNullOrEmpty(embeddedTempZip) && File.Exists(embeddedTempZip))
            {
                isTempFile = true;
                return embeddedTempZip;
            }

            throw new Exception("No OTA update payload found (missing embedded resource and sgpc-ledger-ota-update.zip).");
        }

        private bool IsValidZipHeader(string filePath)
        {
            try
            {
                using (FileStream fs = File.OpenRead(filePath))
                {
                    if (fs.Length < 1024) return false;
                    return fs.ReadByte() == 0x50 && fs.ReadByte() == 0x4B;
                }
            }
            catch
            {
                return false;
            }
        }

        private string ReadVersionFromZip(string zipPath)
        {
            try
            {
                using (ZipArchive arc = ZipFile.OpenRead(zipPath))
                {
                    ZipArchiveEntry entry = arc.GetEntry("version.json");
                    if (entry == null) return "0.0.0";
                    using (StreamReader sr = new StreamReader(entry.Open()))
                    {
                        string json = sr.ReadToEnd();
                        Match m = Regex.Match(json, "\"version\"\\s*:\\s*\"([^\"]+)\"");
                        if (m.Success) return m.Groups[1].Value.Trim();
                    }
                }
            }
            catch { }
            return "0.0.0";
        }

        private int CompareVersions(string left, string right)
        {
            string[] lParts = (left ?? "0").TrimStart('v', 'V').Split('.');
            string[] rParts = (right ?? "0").TrimStart('v', 'V').Split('.');
            int len = Math.Max(lParts.Length, rParts.Length);
            for (int i = 0; i < len; i++)
            {
                int lv = 0, rv = 0;
                if (i < lParts.Length) int.TryParse(lParts[i], out lv);
                if (i < rParts.Length) int.TryParse(rParts[i], out rv);
                if (lv > rv) return 1;
                if (lv < rv) return -1;
            }
            return 0;
        }

        private bool ExtractEntryWithRetries(ZipArchiveEntry entry, string fullDestPath, string installPath)
        {
            for (int attempt = 0; attempt < 6; attempt++)
            {
                try
                {
                    entry.ExtractToFile(fullDestPath, true);
                    return true;
                }
                catch
                {
                    if (attempt == 1)
                    {
                        CloseRunningProcesses(installPath);
                    }
                    Thread.Sleep(250 * (attempt + 1));
                }
            }
            return false;
        }

        private void DeleteDirectoryWithRetries(string dirPath)
        {
            if (!Directory.Exists(dirPath)) return;
            for (int attempt = 0; attempt < 4; attempt++)
            {
                try
                {
                    Directory.Delete(dirPath, true);
                    return;
                }
                catch
                {
                    Thread.Sleep(200);
                }
            }
        }

        private void SyncLocalRuntimeConfigs(string appDir)
        {
            string[] targets = new string[]
            {
                Path.Combine(appDir, ".next", "standalone"),
                Path.Combine(appDir, ".next", "standalone", "sgpcledger")
            };
            string[] configNames = new string[]
            {
                ".env.local",
                ".env",
                "biometric.config.json",
                "local_biometric_db.json"
            };

            foreach (string target in targets)
            {
                if (!Directory.Exists(target)) continue;
                foreach (string cfg in configNames)
                {
                    string src = Path.Combine(appDir, cfg);
                    string dst = Path.Combine(target, cfg);
                    if (File.Exists(src) && !File.Exists(dst))
                    {
                        try { File.Copy(src, dst, false); } catch { }
                    }
                }
            }
        }

        private void CloseRunningProcesses(string installPath)
        {
            int selfPid = Process.GetCurrentProcess().Id;
            string normInstall = string.IsNullOrEmpty(installPath)
                ? string.Empty
                : Path.GetFullPath(installPath).TrimEnd('\\').ToLowerInvariant();

            // 1. Kill Electron processes named SGPC Ledger (including ELECTRON_RUN_AS_NODE child processes)
            foreach (Process p in Process.GetProcesses())
            {
                try
                {
                    if (p.Id == selfPid) continue;
                    string pName = (p.ProcessName ?? string.Empty).ToLowerInvariant();
                    bool match = pName.Contains("sgpc ledger") || pName == "sgpc-ledger";

                    if (!match && !string.IsNullOrEmpty(normInstall))
                    {
                        try
                        {
                            string exePath = p.MainModule != null ? p.MainModule.FileName : null;
                            if (!string.IsNullOrEmpty(exePath) &&
                                exePath.ToLowerInvariant().StartsWith(normInstall, StringComparison.OrdinalIgnoreCase))
                            {
                                match = true;
                            }
                        }
                        catch { }
                    }

                    if (match)
                    {
                        try { p.CloseMainWindow(); } catch { }
                        if (!p.WaitForExit(2000))
                        {
                            p.Kill();
                            p.WaitForExit(3000);
                        }
                    }
                }
                catch { }
            }

            // 2. Kill any node.exe processes whose command line references this SGPC Ledger install path
            if (!string.IsNullOrEmpty(normInstall))
            {
                try
                {
                    using (ManagementObjectSearcher searcher = new ManagementObjectSearcher(
                        "SELECT ProcessId, CommandLine, Name FROM Win32_Process WHERE Name='node.exe' OR Name='electron.exe' OR Name='SGPC Ledger.exe'"))
                    {
                        foreach (ManagementObject obj in searcher.Get())
                        {
                            try
                            {
                                int pid = Convert.ToInt32(obj["ProcessId"]);
                                if (pid == selfPid) continue;
                                string cmd = obj["CommandLine"] != null ? obj["CommandLine"].ToString().ToLowerInvariant() : string.Empty;
                                if (cmd.Contains(normInstall) || cmd.Contains("realtime-api-local-bridge"))
                                {
                                    Process proc = Process.GetProcessById(pid);
                                    proc.Kill();
                                    proc.WaitForExit(3000);
                                }
                            }
                            catch { }
                        }
                    }
                }
                catch { }
            }

            Thread.Sleep(500);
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

        private bool IsValidInstallRoot(string dir)
        {
            if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) return false;
            bool hasElectronRuntime = File.Exists(Path.Combine(dir, "SGPC Ledger.exe")) &&
                (File.Exists(Path.Combine(dir, "icudtl.dat")) ||
                 File.Exists(Path.Combine(dir, "resources.pak")) ||
                 Directory.Exists(Path.Combine(dir, "resources", "app")));
            bool hasDevRoot = File.Exists(Path.Combine(dir, "main.js")) &&
                              File.Exists(Path.Combine(dir, "package.json")) &&
                              Directory.Exists(Path.Combine(dir, ".next"));
            return hasElectronRuntime || hasDevRoot;
        }

        private string LocateInstallation()
        {
            // 0. Explicit --target / --install-dir CLI flag
            if (!string.IsNullOrEmpty(options.ExplicitTargetDir) && Directory.Exists(options.ExplicitTargetDir))
            {
                return Path.GetFullPath(options.ExplicitTargetDir);
            }

            // 1. Check same directory as updater executable or its immediate parent ONLY if it is a complete Electron/app runtime root
            //    (prevents repo build folders like assets/ that only contain a standalone copy of SGPC Ledger.exe from being treated as installed root)
            string baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            if (IsValidInstallRoot(baseDir))
            {
                return baseDir;
            }
            DirectoryInfo parentDir = Directory.GetParent(baseDir);
            if (parentDir != null && IsValidInstallRoot(parentDir.FullName) &&
                !Directory.Exists(Path.Combine(parentDir.FullName, "src", "app")))
            {
                return parentDir.FullName;
            }

            // 2. Check Windows Registry Uninstall keys (HKCU + HKLM + WOW6432Node)
            string[] appIds = new string[] { "org.sgpcledger.app", "com.sgpcledger.app" };
            RegistryKey[] hives = new RegistryKey[] { Registry.CurrentUser, Registry.LocalMachine };
            string[] subPrefixes = new string[]
            {
                @"Software\Microsoft\Windows\CurrentVersion\Uninstall\",
                @"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\"
            };

            foreach (RegistryKey hive in hives)
            {
                foreach (string subPrefix in subPrefixes)
                {
                    foreach (string appId in appIds)
                    {
                        try
                        {
                            using (RegistryKey key = hive.OpenSubKey(subPrefix + appId))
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
                        catch { }
                    }
                }
            }

            // 3. Check standard & common custom directories
            string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string[] candidateDirs = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "SGPC Ledger"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "SGPC Ledger"),
                Path.Combine(localApp, "Programs", "SGPC Ledger"),
                Path.Combine(localApp, "Programs", "sgpc-ledger"),
                @"D:\SGPC Ledger",
                @"D:\sgpc ledger",
                @"C:\SGPC Ledger"
            };
            foreach (string dir in candidateDirs)
            {
                if (IsValidInstallRoot(dir))
                {
                    return dir;
                }
            }

            // 4. Interactive Folder Picker fallback so custom drive/directory installs always update cleanly
            if (!options.Silent)
            {
                string picked = null;
                this.Invoke((MethodInvoker)delegate
                {
                    using (FolderBrowserDialog fbd = new FolderBrowserDialog())
                    {
                        fbd.Description = "Select your SGPC Ledger installation folder (containing SGPC Ledger.exe)";
                        fbd.ShowNewFolderButton = false;
                        if (fbd.ShowDialog(this) == DialogResult.OK)
                        {
                            picked = fbd.SelectedPath;
                        }
                    }
                });
                if (!string.IsNullOrEmpty(picked) && Directory.Exists(picked))
                {
                    return picked;
                }
            }

            return null;
        }

        [STAThread]
        static void Main(string[] args)
        {
            UpdaterOptions opts = new UpdaterOptions();
            for (int i = 0; i < args.Length; i++)
            {
                string arg = args[i] ?? string.Empty;
                if ((arg == "--zip" || arg == "-z") && i + 1 < args.Length)
                {
                    opts.ExplicitZipPath = args[++i];
                }
                else if ((arg == "--target" || arg == "--install-dir" || arg == "-t") && i + 1 < args.Length)
                {
                    opts.ExplicitTargetDir = args[++i];
                }
                else if (arg == "--no-relaunch")
                {
                    opts.NoRelaunch = true;
                }
                else if (arg == "--silent")
                {
                    opts.Silent = true;
                }
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new UpdateForm(opts));
        }
    }
}
