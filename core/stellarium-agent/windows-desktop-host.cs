using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
// A private Win32 desktop, never made the input desktop. No shell / virtual desktop API.
class DesktopHost {
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct Startup {public int cb;public string reserved,desktop,title;public int x,y,w,h,cx,cy,attr,flags;public short show,reserved2;public IntPtr data,input,output,error;}
 [StructLayout(LayoutKind.Sequential)] struct ProcessInfo {public IntPtr process,thread;public uint pid,tid;}
 [DllImport("user32",CharSet=CharSet.Unicode,SetLastError=true)]static extern IntPtr CreateDesktop(string name,IntPtr device,IntPtr mode,int flags,int access,IntPtr security);
 [DllImport("user32")]static extern bool CloseDesktop(IntPtr desktop);
 [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)]static extern bool CreateProcess(string app,StringBuilder cmd,IntPtr pa,IntPtr ta,bool inherit,uint flags,IntPtr env,string cwd,ref Startup startup,out ProcessInfo p);
 [DllImport("kernel32")]static extern IntPtr CreateJobObject(IntPtr attr,string name);
 [DllImport("kernel32")]static extern bool SetInformationJobObject(IntPtr job,int kind,IntPtr buffer,int size);
 [DllImport("kernel32")]static extern bool AssignProcessToJobObject(IntPtr job,IntPtr p);
 [DllImport("kernel32")]static extern bool TerminateProcess(IntPtr p,uint code);
 [DllImport("kernel32")]static extern uint ResumeThread(IntPtr t);
 [DllImport("kernel32")]static extern uint WaitForSingleObject(IntPtr p,uint ms);
 [DllImport("kernel32")]static extern bool GetExitCodeProcess(IntPtr p,out int code);
 [DllImport("kernel32")]static extern bool CloseHandle(IntPtr p);
 [DllImport("kernel32")]static extern IntPtr GetStdHandle(int n);
 static int Main(string[] args){IntPtr desk=IntPtr.Zero,job=IntPtr.Zero;ProcessInfo pi=new ProcessInfo();try{
  if(IntPtr.Size!=8||args.Length!=2)throw new Exception("Expected x64 and executable/script arguments");
  string name="Celestial-"+Guid.NewGuid().ToString("N");desk=CreateDesktop(name,IntPtr.Zero,IntPtr.Zero,0,0x1ff,IntPtr.Zero);if(desk==IntPtr.Zero)throw new Exception("CreateDesktop failed");
  job=CreateJobObject(IntPtr.Zero,null);var buf=Marshal.AllocHGlobal(144);try{Marshal.Copy(new byte[144],0,buf,144);Marshal.WriteInt32(buf,16,0x2000);if(job==IntPtr.Zero||!SetInformationJobObject(job,9,buf,144))throw new Exception("Job containment unavailable");}finally{Marshal.FreeHGlobal(buf);}
  Startup si=new Startup();si.cb=Marshal.SizeOf(si);si.desktop=name;si.flags=0x100;si.input=IntPtr.Zero;si.output=GetStdHandle(-11);si.error=GetStdHandle(-12);
  var cmd=new StringBuilder("\""+args[0]+"\" \""+args[1]+"\"");if(!CreateProcess(args[0],cmd,IntPtr.Zero,IntPtr.Zero,true,0x08000004,IntPtr.Zero,Environment.CurrentDirectory,ref si,out pi))throw new Exception("CreateProcess failed: "+Marshal.GetLastWin32Error());
  if(!AssignProcessToJobObject(job,pi.process)){TerminateProcess(pi.process,1);throw new Exception("Could not contain host");}if(ResumeThread(pi.thread)==0xffffffff)throw new Exception("Could not resume host");Console.WriteLine("Private desktop: "+name+" host PID: "+pi.pid);Console.Out.Flush();
  var watch=new Thread(delegate(){try{while(Console.OpenStandardInput().ReadByte()!=-1){} }finally{Environment.Exit(1);}});watch.IsBackground=true;watch.Start();
  WaitForSingleObject(pi.process,0xffffffff);int code;GetExitCodeProcess(pi.process,out code);return code;
 }catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}finally{if(job!=IntPtr.Zero)CloseHandle(job);if(pi.process!=IntPtr.Zero)CloseHandle(pi.process);if(pi.thread!=IntPtr.Zero)CloseHandle(pi.thread);if(desk!=IntPtr.Zero)CloseDesktop(desk);}}
}
