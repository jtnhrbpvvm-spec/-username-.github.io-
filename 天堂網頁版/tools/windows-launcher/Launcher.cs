using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

internal static class Launcher
{
    internal const string GameUrl = "https://k559610142-art.github.io/-username-.github.io-/%E5%A4%A9%E5%A0%82%E7%B6%B2%E9%A0%81%E7%89%88/";

    [STAThread]
    private static void Main()
    {
        try
        {
            string edge = FindEdge();
            if (edge != null && TryLaunchEdge(edge))
                return;

            Process.Start(new ProcessStartInfo(GameUrl) { UseShellExecute = true });
        }
        catch (Exception)
        {
            MessageBox.Show("無法開啟天堂網頁版。請確認電腦已安裝瀏覽器。",
                "天堂桌面登入器", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static bool TryLaunchEdge(string edge)
    {
        try
        {
            Process.Start(new ProcessStartInfo(edge, "--app=" + GameUrl) { UseShellExecute = false });
            return true;
        }
        catch (System.ComponentModel.Win32Exception)
        {
            return false;
        }
    }

    private static string FindEdge()
    {
        const string appPath = @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe";
        foreach (RegistryKey hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            using (RegistryKey key = hive.OpenSubKey(appPath))
            {
                string path = key == null ? null : key.GetValue(null) as string;
                if (File.Exists(path))
                    return path;
            }
        }

        foreach (Environment.SpecialFolder folder in new[] {
            Environment.SpecialFolder.ProgramFilesX86,
            Environment.SpecialFolder.ProgramFiles,
            Environment.SpecialFolder.LocalApplicationData })
        {
            string root = Environment.GetFolderPath(folder);
            if (string.IsNullOrEmpty(root))
                continue;

            string path = Path.Combine(root, @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(path))
                return path;
        }
        return null;
    }
}
