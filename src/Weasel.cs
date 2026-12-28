using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;

// Read the active TSF profile before touching the foreground Code window.
internal static class Weasel {
    [StructLayout(LayoutKind.Sequential)]
    struct Profile {
        public uint type;
        public ushort language;
        public Guid clsid, profile, category;
        public IntPtr substitute;
        public uint caps;
        public IntPtr layout;
        public uint flags;
    }

    [ComImport, Guid("71c6e74c-0f28-11d8-a82a-00065b84435c"),
     InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ProfileManager {
        void ActivateProfile();
        void DeactivateProfile();
        void GetProfile();
        void EnumProfiles();
        void ReleaseInputProcessor();
        void RegisterProfile();
        void UnregisterProfile();
        [PreserveSig] int GetActiveProfile(ref Guid category, out Profile profile);
    }

    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern IntPtr GetKeyboardLayout(uint thread);
    [DllImport("imm32.dll")] static extern IntPtr ImmGetDefaultIMEWnd(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeoutW(
        IntPtr hwnd, uint message, int command, int value, uint flags, uint timeout, out IntPtr result);

    static readonly Guid WeaselId = new Guid("a3f4cded-b1e9-41ee-9ca6-7b4d0de6cb0a");
    static Guid keyboard = new Guid("34745c63-b2f0-4784-8b67-5e12c8701a31");
    static readonly HashSet<IntPtr> restore = new HashSet<IntPtr>();
    static uint codePid;
    const int GetConversion = 1, Native = 1;

    // Weasel updates its own ASCII state on a standalone left Shift tap.
    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);

    // Modifiers, Escape, and the I/A/O/C insert-mode keys.
    static readonly int[] ModeKeys = { 0x10, 0x11, 0x12, 0x5B, 0x5C, 0x1B, 'I', 'A', 'O', 'C' };

    static bool TapShift(IntPtr window, uint thread, IntPtr ime, bool chinese) {
        // Wait for the mode key to be released so Shift is a standalone tap.
        for (int attempt = 0; ; attempt++) {
            bool held = false;
            foreach (int key in ModeKeys) {
                if (GetAsyncKeyState(key) < 0) held = true;
            }
            if (!held) break;
            if (attempt >= 35 || window != GetForegroundWindow()) return false;
            Thread.Sleep(5);
        }
        if ((GetKeyboardLayout(thread).ToInt64() & 65535) != 0x0804 ||
            ((Control(ime, GetConversion, 0) & Native) != 0) != chinese ||
            window != GetForegroundWindow()) return false;
        keybd_event(0xA0, 0x2A, 0, UIntPtr.Zero);
        try {
            Thread.Sleep(40);
        } finally {
            keybd_event(0xA0, 0x2A, 2, UIntPtr.Zero);
        }
        return true;
    }

    static int Control(IntPtr ime, int command, int value) {
        IntPtr result;
        if (SendMessageTimeoutW(ime, 0x283, command, value, 2, 80, out result) == IntPtr.Zero)
            throw new TimeoutException();
        return result.ToInt32();
    }

    // A separate TSF client may see its own US layout. Only fall back
    // when the foreground layout is zh-CN and has exactly one provider.
    static bool OnlyWeasel() {
        using (var key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(
            @"Software\Microsoft\CTF\SortOrder\AssemblyItem\0x00000804\{34745C63-B2F0-4784-8B67-5E12C8701A31}")) {
            if (key == null || key.SubKeyCount != 1) return false;
            using (var item = key.OpenSubKey(key.GetSubKeyNames()[0])) {
                Guid id;
                return item != null && Guid.TryParse(item.GetValue("CLSID") as string, out id) && id == WeaselId;
            }
        }
    }

    static string Sync(string command) {
        IntPtr window = GetForegroundWindow();
        uint pid;
        uint thread = GetWindowThreadProcessId(window, out pid);
        if (pid != codePid || thread == 0) return "background";
        var managerType = Type.GetTypeFromCLSID(new Guid("33c53a50-f456-4884-b049-85fd643ecfed"));
        var manager = (ProfileManager)Activator.CreateInstance(managerType);
        Profile active;
        try {
            if (manager.GetActiveProfile(ref keyboard, out active) != 0) return "unknown";
        } finally { Marshal.ReleaseComObject(manager); }
        if ((GetKeyboardLayout(thread).ToInt64() & 65535) != 0x0804 ||
            (active.clsid != WeaselId && (active.language == 0x0804 || !OnlyWeasel())))
            return "other";
        IntPtr ime = ImmGetDefaultIMEWnd(window);
        if (command == "check") return "weasel";
        if (ime == IntPtr.Zero) return "unknown";
        int before = Control(ime, GetConversion, 0);
        bool chinese = (before & Native) != 0;
        bool insert = command == "restore";
        if (insert && !restore.Contains(window)) return "weasel";
        if (chinese != insert) {
            if (!TapShift(window, thread, ime, chinese)) return "unchanged";
            for (int attempt = 0; ; attempt++) {
                Thread.Sleep(8);
                if (window != GetForegroundWindow()) return "background";
                if (((Control(ime, GetConversion, 0) & Native) != 0) == insert) break;
                if (attempt >= 14) return "unchanged";
            }
            if (!insert) restore.Add(window);
        }
        if (insert) restore.Remove(window);
        return "weasel";
    }

    [STAThread]
    static void Main(string[] args) {
        codePid = uint.Parse(args[0]);
        string command;
        while ((command = Console.ReadLine()) != null) {
            try { Console.WriteLine(Sync(command)); }
            catch (Exception e) { Console.WriteLine("error " + e.Message); }
        }
    }
}
