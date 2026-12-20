using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;

namespace GravityTavernSetup
{
    internal static class Program
    {
        private static string FindNodeExe()
        {
            string pf = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
            if (File.Exists(pf)) return pf;

            string pf86 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "nodejs", "node.exe");
            if (File.Exists(pf86)) return pf86;

            try
            {
                var psi = new ProcessStartInfo("where.exe", "node")
                {
                    UseShellExecute = false,
                    RedirectStandardOutput = true,
                    CreateNoWindow = true
                };
                using (var p = Process.Start(psi))
                {
                    string outStr = p.StandardOutput.ReadToEnd();
                    p.WaitForExit(3000);
                    if (p.ExitCode == 0 && !string.IsNullOrWhiteSpace(outStr))
                    {
                        string first = outStr.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries)[0].Trim();
                        if (File.Exists(first)) return first;
                    }
                }
            }
            catch { }
            return null;
        }

        private static void CopyDirectory(string sourceDir, string destDir)
        {
            Directory.CreateDirectory(destDir);
            foreach (string file in Directory.GetFiles(sourceDir))
            {
                string destFile = Path.Combine(destDir, Path.GetFileName(file));
                File.Copy(file, destFile, true);
            }
            foreach (string subDir in Directory.GetDirectories(sourceDir))
            {
                string destSub = Path.Combine(destDir, Path.GetFileName(subDir));
                CopyDirectory(subDir, destSub);
            }
        }

        [STAThread]
        private static int Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string tempWork = Path.Combine(Path.GetTempPath(), "gt-exe-" + Guid.NewGuid().ToString("N").Substring(0, 8));
            string extractDir = Path.Combine(tempWork, "pkg");
            try
            {
                Directory.CreateDirectory(extractDir);
                string zipTmp = Path.Combine(tempWork, "GravityTavern.zip");

                using (Stream resStream = Assembly.GetExecutingAssembly().GetManifestResourceStream("GravityTavern.zip"))
                {
                    if (resStream == null)
                    {
                        MessageBox.Show("Embedded GravityTavern package not found.", "GravityTavern Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
                        return 1;
                    }
                    using (var fs = File.Create(zipTmp))
                    {
                        resStream.CopyTo(fs);
                    }
                }

                ZipFile.ExtractToDirectory(zipTmp, extractDir);

                if (args.Length >= 2 && args[0] == "--extract-only")
                {
                    CopyDirectory(extractDir, args[1]);
                    return 0;
                }

                string nodeExe = FindNodeExe();
                if (string.IsNullOrEmpty(nodeExe))
                {
                    var ans = MessageBox.Show(
                        "GravityTavern requires Node.js 18+ (no npm install needed).\n\nClick YES to install Node.js LTS automatically via winget, or NO to open https://nodejs.org/.",
                        "GravityTavern Setup - Node.js Required",
                        MessageBoxButtons.YesNoCancel,
                        MessageBoxIcon.Information
                    );
                    if (ans == DialogResult.Cancel) return 1;
                    if (ans == DialogResult.Yes)
                    {
                        var wingetPsi = new ProcessStartInfo("winget", "install OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements")
                        {
                            UseShellExecute = true
                        };
                        using (var wp = Process.Start(wingetPsi))
                        {
                            if (wp != null) wp.WaitForExit();
                        }
                        nodeExe = FindNodeExe();
                        if (string.IsNullOrEmpty(nodeExe))
                        {
                            MessageBox.Show("Please finish Node.js installation and run GravityTavern-Setup.exe again.", "GravityTavern Setup");
                            return 1;
                        }
                    }
                    else
                    {
                        Process.Start("https://nodejs.org/");
                        return 1;
                    }
                }

                string installRoot = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "GravityTavern"
                );
                Directory.CreateDirectory(installRoot);

                bool isExistingInstall = File.Exists(Path.Combine(installRoot, "web", "server.mjs"));
                if (isExistingInstall)
                {
                    // Existing installation: update ONLY app code via scripts/update.mjs while preserving all personal saves
                    string updaterScript = Path.Combine(extractDir, "scripts", "update.mjs");
                    var updPsi = new ProcessStartInfo(nodeExe, "\"" + updaterScript + "\" --installed --from \"" + extractDir + "\"")
                    {
                        WorkingDirectory = installRoot,
                        UseShellExecute = false
                    };
                    using (var up = Process.Start(updPsi))
                    {
                        if (up == null) throw new Exception("Updater did not start.");
                        up.WaitForExit();
                        if (up.ExitCode != 0) throw new Exception("Update failed. Your previous files may need restoring.");
                    }

                    string desktopScript = Path.Combine(installRoot, "start-desktop.mjs");
                    Process.Start(new ProcessStartInfo(nodeExe, "\"" + desktopScript + "\"")
                    {
                        WorkingDirectory = installRoot,
                        UseShellExecute = true
                    });
                    return 0;
                }

                CopyDirectory(extractDir, installRoot);
                string setupScript = Path.Combine(installRoot, "scripts", "setup.mjs");
                Process.Start(new ProcessStartInfo(nodeExe, "\"" + setupScript + "\"")
                {
                    WorkingDirectory = installRoot,
                    UseShellExecute = true
                });
                return 0;
            }
            catch (Exception ex)
            {
                MessageBox.Show("Setup failed:\n" + ex.Message, "GravityTavern Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 1;
            }
            finally
            {
                try { if (Directory.Exists(tempWork)) Directory.Delete(tempWork, true); } catch { }
            }
        }
    }
}
