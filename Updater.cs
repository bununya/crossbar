using System;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Collections.Generic;
using System.Threading;
using J = System.Collections.Generic.Dictionary<string,object>;

class Updater {
 static readonly JavaScriptSerializer Json=new JavaScriptSerializer();
 static readonly string Root=AppDomain.CurrentDomain.BaseDirectory;
 static J Package(string folder){
  J p=Json.Deserialize<J>(File.ReadAllText(Path.Combine(folder,"package.json")));
  if((string)p["name"]!="crossbar" || !File.Exists(Path.Combine(folder,"main.cjs")))throw new Exception("Invalid Crossbar package.");
  return p;
 }
 static string Hash(string file){
  using(var h=SHA256.Create())using(var f=File.OpenRead(file))
   return "sha256:"+BitConverter.ToString(h.ComputeHash(f)).Replace("-","").ToLowerInvariant();
 }
 static void Install(string app,string zip,string digest,string version){
  if(Hash(zip)!=digest)throw new Exception("The download failed its SHA-256 check. Try again.");
  string stage=app+"-stage-"+Guid.NewGuid().ToString("N"),old=app+"-backup-"+Guid.NewGuid().ToString("N");
  try{
   ZipFile.ExtractToDirectory(zip,stage);
   var p=Package(stage);
   if((string)p["version"]!=version)throw new Exception("Package version mismatch.");
   foreach(string f in new[]{"index.html","view.mjs","game.mjs","physics.mjs","models.mjs","preload.cjs","three.module.js","three.core.js"})
    if(!File.Exists(Path.Combine(stage,f)))throw new Exception("Missing game file: "+f);
   Directory.Move(app,old);
   try{Directory.Move(stage,app);}
   catch{Directory.Move(old,app);throw;}
   try{Directory.Delete(old,true);}catch(IOException){Console.WriteLine("Old backup retained at "+old);}
  }finally{if(Directory.Exists(stage))Directory.Delete(stage,true);}
 }
 static int Main(string[] args){
  bool test=args.Length==2 && args[0]=="--test";
  try{
   if(test){
    var temp=Path.Combine(Path.GetTempPath(),"crossbar-test-"+Guid.NewGuid().ToString("N"));
    Directory.CreateDirectory(temp);
    try{
     string dummy=Path.Combine(temp,"app");Directory.CreateDirectory(dummy);
     bool rejected=false;
     try{Install(dummy,args[1],"invalid","0.0.0");}catch(Exception e){rejected=e.Message.Contains("SHA-256");}
     if(!rejected)throw new Exception("Invalid digest accepted");
     Install(dummy,args[1],Hash(args[1]),(string)Package(Path.Combine(Root,"resources","app"))["version"]);
     Console.WriteLine("Checksum rejection and staged upgrade passed.");return 0;
    }finally{Directory.Delete(temp,true);}
   }
   using(var mutex=new Mutex(false,"Local\\CrossbarPortableUpdater")){
    if(!mutex.WaitOne(0))throw new Exception("An update is already running.");
    string app=Path.Combine(Root,"resources","app"),exe=Path.Combine(Root,"Crossbar.exe");
    var current=Package(app);
    ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
    using(var web=new WebClient()){
     web.Headers["User-Agent"]="CrossbarUpdater";
     Console.WriteLine("Crossbar "+current["version"]+"   Checking for updates...");
     var latest=Json.Deserialize<J>(web.DownloadString("https://api.github.com/repos/bununya/crossbar/releases/latest"));
     var tag=(string)latest["tag_name"];
     if(!System.Text.RegularExpressions.Regex.IsMatch(tag,@"^v[0-9]+\.[0-9]+\.[0-9]+$"))throw new Exception("Unknown release version.");
     var version=tag.Substring(1);
     if(new Version(version)>new Version((string)current["version"])){
      var runtime=(string)((J)current["devDependencies"])["electron"];
      string asset="Crossbar-Update-"+runtime+".zip",digest=null;
      foreach(J a in (object[])latest["assets"])if((string)a["name"]==asset)digest=(string)a["digest"];
      if(String.IsNullOrEmpty(digest))throw new Exception("This release needs a new runtime or lacks a verified patch. Download the full ZIP from github.com/bununya/crossbar/releases.");
      var zip=Path.Combine(Path.GetTempPath(),"crossbar-"+Guid.NewGuid().ToString("N")+".zip");
      try{
       Console.WriteLine("Downloading game files for "+tag+"...");
       web.Headers["User-Agent"]="CrossbarUpdater";
       web.DownloadFile("https://github.com/bununya/crossbar/releases/download/"+tag+"/"+asset,zip);
       for(int i=0;i<40&&Process.GetProcessesByName("Crossbar").Length>0;i++){
        if(i==0)Console.WriteLine("Close Crossbar to continue.");
        Thread.Sleep(500);
       }
       if(Process.GetProcessesByName("Crossbar").Length>0)throw new Exception("Close Crossbar and try again.");
       Install(app,zip,digest,version);
       Console.WriteLine("Installed "+version);
      }finally{File.Delete(zip);}
     }else Console.WriteLine("Already up to date.");
    }
    if(Process.GetProcessesByName("Crossbar").Length==0)Process.Start(new ProcessStartInfo(exe){WorkingDirectory=Root});
   }
   return 0;
  }catch(Exception e){
   Console.WriteLine(e.Message);
   if(!test){Console.WriteLine("Press Enter to close.");Console.ReadLine();}
   return 1;
  }
 }
}
