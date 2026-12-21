using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

public sealed class WindowsTray {
    [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint flags);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int n);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder title, int n);
    delegate bool Visit(IntPtr hwnd, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visit visit, IntPtr data);
    const uint Continuous = 0x80000000;
    readonly NotifyIcon icon = new NotifyIcon();
    readonly BlockingCollection<string> commands = new BlockingCollection<string>();
    readonly List<ToolStripMenuItem> choices = new List<ToolStripMenuItem>();
    readonly string[] words = Environment.GetEnvironmentVariable("GT_WORDS").Split('|');
    readonly string marker = Environment.GetEnvironmentVariable("GT_MARKER");
    readonly string consoleTitle = Environment.GetEnvironmentVariable("GT_CONSOLE");
    DateTime until;
    IntPtr window, terminal;
    uint browser;
    static void Send(string line) { try { Console.WriteLine(line); Console.Out.Flush(); } catch { Application.Exit(); } }
    void Alert(string text) { icon.ShowBalloonTip(5000,"GravityTavern",text,ToolTipIcon.Info); }
    void Wake(int hours) {
        // Always set and release the request on the same UI thread. Let the display sleep.
        if (SetThreadExecutionState(Continuous | (hours == 0 ? 0u : 1u)) == 0) {
            Alert(words[7]); Send("error"); return;
        }
        until = hours == 0 ? DateTime.MinValue : DateTime.UtcNow.AddHours(hours);
        foreach (var item in choices) item.Checked = (int)item.Tag == hours;
        icon.Text = "GravityTavern · " + (hours == 0 ? words[2] : words[1] + " " + until.ToLocalTime().ToString("HH:mm"));
        Send("wake " + (hours == 0 ? 0 : new DateTimeOffset(until).ToUnixTimeMilliseconds()));
    }
    void ShowConsole() {
        if (String.IsNullOrEmpty(consoleTitle)) return;
        var h = FindWindow("ConsoleWindowClass",consoleTitle);
        if (h != IntPtr.Zero) { ShowWindowAsync(h,9); SetForegroundWindow(h); }
        terminal = IntPtr.Zero;
    }
    bool Restore() {
        uint pid;
        var h = window;
        window = IntPtr.Zero;
        if (h == IntPtr.Zero || GetWindowThreadProcessId(h,out pid)==0 || pid!=browser) return false;
        ShowWindowAsync(h,9);
        SetForegroundWindow(h);
        return true;
    }
    void Open() { if (!Restore()) Send("open"); }
    void Hide() {
        // Only the dedicated --app window temporarily advertises the random marker.
        if (window != IntPtr.Zero) { Send("error"); return; }
        EnumWindows(delegate(IntPtr h, IntPtr data) {
            var text = new StringBuilder(256);
            GetWindowText(h,text,256);
            if (!text.ToString().Contains(marker)) return true;
            GetWindowThreadProcessId(h,out browser);
            try {
                using (var p = Process.GetProcessById((int)browser)) {
                    if (p.ProcessName!="msedge" && p.ProcessName!="chrome") return true;
                }
            } catch { return true; }
            if (ShowWindowAsync(h,0)) window = h;
            return window == IntPtr.Zero;
        },IntPtr.Zero);
        if (window == IntPtr.Zero) { Send("error"); return; }
        if (!String.IsNullOrEmpty(consoleTitle)) {
            terminal = FindWindow("ConsoleWindowClass",consoleTitle);
            if (terminal != IntPtr.Zero) ShowWindowAsync(terminal,0);
        }
        Send("hidden");
    }
    void Dispatch(string line) {
        switch (line) {
            case "hide": Hide(); break;
            case "open": Open(); break;
            case "pair": Alert(words[4]); break;
            case "busy": Alert(words[5]); break;
            case "quit": Application.Exit(); break;
            case "wake 0": Wake(0); break;
            case "wake 1": Wake(1); break;
            case "wake 2": Wake(2); break;
            case "wake 4": Wake(4); break;
        }
    }
    public static void Run(int pid) {
        Application.EnableVisualStyles();
        using (var parent = Process.GetProcessById(pid)) new WindowsTray().Start(parent);
    }
    void Start(Process parent) {
        var menu = new ContextMenuStrip();
        menu.Items.Add(words[0],null,delegate { Open(); });
        if (!String.IsNullOrEmpty(consoleTitle) && FindWindow("ConsoleWindowClass",consoleTitle)!=IntPtr.Zero)
            menu.Items.Add(words[6],null,delegate { ShowConsole(); });
        menu.Items.Add(new ToolStripSeparator());
        foreach (int n in new int[]{0,1,2,4}) {
            var item = new ToolStripMenuItem(n==0 ? words[2] : words[1]+" "+n+" h");
            item.Tag=n; item.Checked=n==0;
            item.Click += delegate { Wake((int)item.Tag); };
            choices.Add(item); menu.Items.Add(item);
        }
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(words[3],null,delegate {
            if (MessageBox.Show(words[8],"GravityTavern",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes) Send("exit");
        });
        icon.Text="GravityTavern";
        icon.ContextMenuStrip=menu;
        try { icon.Icon=new Icon("assets/app-icon.ico"); } catch { icon.Icon=SystemIcons.Application; }
        icon.DoubleClick += delegate { Open(); };
        icon.BalloonTipClicked += delegate { Open(); };
        icon.Visible=true;
        var reader = new Thread(new ThreadStart(delegate {
            try { string line; while ((line=Console.ReadLine())!=null) commands.Add(line); }
            catch { } finally { commands.Add("quit"); }
        }));
        reader.IsBackground=true; reader.Start();
        var timer=new System.Windows.Forms.Timer();
        timer.Interval=250;
        timer.Tick += delegate {
            if (parent.HasExited) { Application.Exit(); return; }
            string line;
            while(commands.TryTake(out line)) Dispatch(line);
            if (until!=DateTime.MinValue && DateTime.UtcNow>=until) Wake(0);
        };
        timer.Start();
        try { Send("ready"); Application.Run(); }
        finally {
            SetThreadExecutionState(Continuous);
            Restore();
            if (terminal!=IntPtr.Zero) ShowConsole();
            timer.Dispose(); icon.Visible=false; icon.Dispose(); menu.Dispose();
        }
    }
}
