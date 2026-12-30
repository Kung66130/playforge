import {createServer} from "node:http";
import {randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
const state=randomBytes(32).toString("hex");
const redirect_uri="http://localhost:3000/api/auth/google/callback";
const client_id=process.env.GOOGLE_CLIENT_ID;
const scope="https://www.googleapis.com/auth/drive.file";
const owner=process.env.PLAYFORGE_OWNER_EMAIL;
if(!client_id||!owner||!process.env.GOOGLE_CLIENT_SECRET) throw Error("Missing owner or OAuth settings");
const url="https://accounts.google.com/o/oauth2/v2/auth?"+new URLSearchParams({
  client_id,redirect_uri,response_type:"code",access_type:"offline",prompt:"consent",scope,state,login_hint:owner
});
const server=createServer(async(req,res)=>{
  const u=new URL(req.url,redirect_uri);
  if(req.headers.host!=="localhost:3000"||u.pathname!=="/api/auth/google/callback"||u.searchParams.get("state")!==state) return res.writeHead(404).end();
  res.setHeader("Cache-Control","no-store");
  try{
    const token=await (await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({
      client_id,client_secret:process.env.GOOGLE_CLIENT_SECRET,redirect_uri,code:u.searchParams.get("code"),grant_type:"authorization_code"
    })})).json();
    if(!token.refresh_token)throw Error("No offline authorization");
    const info=await (await fetch("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress),storageQuota",{headers:{Authorization:"Bearer "+token.access_token}})).json();
    if(info.user?.emailAddress!==owner)throw Error("Account mismatch or Drive unavailable");
    execFileSync("pwsh.exe",["-NoProfile","-Command",'$s=[Console]::In.ReadToEnd() | ConvertTo-SecureString -AsPlainText -Force; $s | ConvertFrom-SecureString | Set-Content "$env:LOCALAPPDATA/Playforge-drive.dpapi"'],{input:token.refresh_token,windowsHide:true});
    console.log("Drive connected",info.storageQuota?.limit,info.storageQuota?.usage);
    res.end("Playforge Drive connected. You can close this tab.");
  }catch{console.log("Authorization incomplete");res.end("Drive authorization incomplete.")}
  server.close();
});
server.listen(3000,"127.0.0.1",()=>execFileSync("rundll32.exe",["url.dll,FileProtocolHandler",url],{windowsHide:true}));
setTimeout(()=>server.close(),900000).unref();
