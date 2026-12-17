using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
// Targeted window messages only. Never moves the system cursor, activates a
// window, broadcasts input, or accepts an arbitrary message/command.
class NativePicker {
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int left,top,right,bottom; }
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window,out RECT rect);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
  delegate bool WindowVisitor(IntPtr window,IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumWindows(WindowVisitor visitor,IntPtr data);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr window,int command);
  [DllImport("user32.dll",SetLastError=true)] static extern bool PostMessage(IntPtr window,uint message,IntPtr wParam,IntPtr lParam);
  [StructLayout(LayoutKind.Sequential)] struct PLACEMENT {public int length,flags,show,minX,minY,maxX,maxY;public RECT normal;}
  [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr h,ref PLACEMENT p);
  static double Number(string value) { return double.Parse(value,CultureInfo.InvariantCulture); }
  static int Main(string[] args) {
    try {
      bool drawable=args.Length==4 && args[3]=="drawable";
      if(!drawable && args.Length!=7)throw new Exception("Invalid picker arguments.");
      int pid=int.Parse(args[0],CultureInfo.InvariantCulture);double started=Number(args[2]);
      double x=0,y=0,fw=100,fh=100;
      if(!drawable){x=Number(args[3]);y=Number(args[4]);fw=Number(args[5]);fh=Number(args[6]);}
      if(Double.IsNaN(x)||Double.IsNaN(y)||x<0||x>1||y<0||y>1||fw<100||fh<100||fw>16384||fh>16384)throw new Exception("Invalid viewer coordinates.");
      var process=Process.GetProcessById(pid);
      if(!String.Equals(Path.GetFullPath(process.MainModule.FileName),Path.GetFullPath(args[1]),StringComparison.OrdinalIgnoreCase))throw new Exception("Native renderer identity did not match.");
      double actualStart=(process.StartTime.ToUniversalTime()-new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc)).TotalMilliseconds;
      if(Math.Abs(actualStart-started)>5000)throw new Exception("Native renderer process record is stale.");
      try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch(EntryPointNotFoundException) {}
      // MainWindowHandle can be a zero-size Qt utility. Locate the actual
      // minimized top-level window by its saved normal placement instead.
      IntPtr primary=IntPtr.Zero;long best=0;
      EnumWindows(delegate(IntPtr h,IntPtr unused){uint owner;GetWindowThreadProcessId(h,out owner);
        if(owner!=pid||!IsWindowVisible(h))return true;
        RECT r;if(IsIconic(h)){PLACEMENT wp=new PLACEMENT();wp.length=Marshal.SizeOf(wp);if(!GetWindowPlacement(h,ref wp))return true;r=wp.normal;}else if(!GetClientRect(h,out r))return true;
        long size=(long)(r.right-r.left)*(r.bottom-r.top);if(size>best && r.right-r.left>=100 && r.bottom-r.top>=100){primary=h;best=size;}return true;
      },IntPtr.Zero);
      if(primary==IntPtr.Zero)throw new Exception("No owned renderer surface.");
      if(IsIconic(primary)){ShowWindowAsync(primary,4);for(int i=0;i<40&&IsIconic(primary);i++)Thread.Sleep(25);}
      if(IsIconic(primary))throw new Exception("Renderer did not restore.");
      if(drawable)return 0;
      // Qt also owns zero-size utility windows. Select the drawable top-level
      // window by verified process identity and client geometry, not title.
      IntPtr window=IntPtr.Zero;int largest=0;
      EnumWindows(delegate(IntPtr candidate,IntPtr unused) {
        uint owner;RECT area;GetWindowThreadProcessId(candidate,out owner);
        if(owner==pid&&GetClientRect(candidate,out area)) {
          int w=area.right-area.left,h=area.bottom-area.top;
          if(IsWindowVisible(candidate)&&w>=100&&h>=100&&w<=16384&&h<=16384&&w*h>largest){window=candidate;largest=w*h;}
        }
        return true;
      },IntPtr.Zero);
      RECT rect;if(window==IntPtr.Zero||!GetClientRect(window,out rect))throw new Exception("Native renderer window is unavailable. Keep Stellarium open and unminimized.");
      int width=rect.right-rect.left,height=rect.bottom-rect.top;
      if(width<100||height<100||width>16384||height>16384||Math.Abs((double)width/height-fw/fh)>.02)throw new Exception("Native view resized (window "+width+"x"+height+", frame "+fw+"x"+fh+"); wait for a fresh frame and click again.");
      int px=Math.Min(width-1,(int)Math.Round(x*(width-1))),py=Math.Min(height-1,(int)Math.Round(y*(height-1)));
      IntPtr position=new IntPtr((py<<16)|(px&65535));
      if(!PostMessage(window,0x0200,IntPtr.Zero,position)||!PostMessage(window,0x0201,new IntPtr(1),position))throw new Exception("Native click delivery failed.");
      Thread.Sleep(20);
      if(!PostMessage(window,0x0202,IntPtr.Zero,position))throw new Exception("Native click release failed.");
      Console.WriteLine("{\"ok\":true,\"width\":"+width+",\"height\":"+height+",\"x\":"+px+",\"y\":"+py+"}");return 0;
    } catch(Exception error) { Console.Error.WriteLine(error.Message);return 1; }
  }
}
