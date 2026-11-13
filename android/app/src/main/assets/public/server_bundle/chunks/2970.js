"use strict";exports.id=2970,exports.ids=[2970],exports.modules={14161:(a,b,c)=>{c.d(b,{g:()=>e});let d=new Set(["iipllkgaqdvflnwu","yourapppassword","your-app-password","changeme","password","testpassword"]);function e(a,b){let c=(a||"").trim(),e=(b||"").replace(/[\s"'-]+/g,"");return!(!c.includes("@")||c.length<6||e.length<8||/^[*x\u2022]+$/i.test(e))&&!d.has(e.toLowerCase())}},49796:(a,b,c)=>{c.d(b,{C:()=>d});let d={projectId:process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID||"studio-2642813347-1f8c4",appId:process.env.NEXT_PUBLIC_FIREBASE_APP_ID||"1:283737998394:web:155f380353b58b79c26103",apiKey:process.env.NEXT_PUBLIC_FIREBASE_API_KEY||"AIzaSyDZ1IXO6jIh0B1D2D6W1J9tdb6iohlXH9M",authDomain:process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN||"studio-2642813347-1f8c4.firebaseapp.com",measurementId:process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID||"",messagingSenderId:process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID||"283737998394",storageBucket:process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET||""};process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID,process.env.NEXT_PUBLIC_GOOGLE_OAUTH_PROJECT_ID},72970:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{A_:()=>T,BI:()=>v,CP:()=>s,G2:()=>G,Jq:()=>H,LH:()=>D,Mb:()=>t,Me:()=>z,Ph:()=>V,Qo:()=>L,Ut:()=>I,Xz:()=>J,Y0:()=>U,Zm:()=>N,dispatchRealLiveEmail:()=>C,em:()=>S,fY:()=>M,hi:()=>P,kJ:()=>X,kR:()=>Q,l3:()=>W,nP:()=>O,ry:()=>x,sV:()=>p,us:()=>K,v$:()=>F,vo:()=>E,xB:()=>o,zz:()=>R});var e=c(53982),f=c(29021),g=c.n(f),h=c(33873),i=c.n(h),j=c(49796),k=c(43513),l=c(79330),m=c(14161),n=a([e,k]);[e,k]=n.then?(await n)():n;let Y=null,Z=null;function o(a){Y={...Y||{},...a}}function p(a){Z=a}function q(){try{if("undefined"!=typeof process&&"function"==typeof process.cwd){let a=i().resolve(process.cwd(),".env.local");if(g().existsSync(a)){let b=g().readFileSync(a,"utf8"),c={};return b.split(/\r?\n/).forEach(a=>{let b=a.trim();if(!b||b.startsWith("#"))return;let d=b.indexOf("=");if(d>0){let a=b.substring(0,d).trim(),e=b.substring(d+1).trim();(e.startsWith('"')&&e.endsWith('"')||e.startsWith("'")&&e.endsWith("'"))&&(e=e.slice(1,-1)),c[a]=e}}),c}}}catch(a){}return{}}function r(){let a={user:(process.env.GMAIL_USER||process.env.SMTP_USER||l?.user||"").trim(),pass:(process.env.GMAIL_APP_PASSWORD||process.env.SMTP_PASS||l?.pass||"").replace(/[\s"'-]+/g,""),host:(process.env.SMTP_HOST||l?.host||"smtp.gmail.com").trim(),port:Number(process.env.SMTP_PORT||l?.port)||587,fromEmail:(process.env.SGPC_NOREPLY_EMAIL||l?.fromEmail||"").trim(),fromName:(process.env.SGPC_FROM_NAME||l?.fromName||"SGPC LEDGER").trim()};try{if("undefined"!=typeof process&&"function"==typeof process.cwd){let b=i().resolve(process.cwd(),"src","lib","smtp-config.json");if(g().existsSync(b)){let c=g().readFileSync(b,"utf8"),d=JSON.parse(c);return{...a,...d.user?{user:d.user.trim()}:{},...d.pass?{pass:d.pass.replace(/[\s"'-]+/g,"")}:{},...d.host?{host:d.host.trim()}:{},...d.port?{port:Number(d.port)}:{},...d.fromEmail?{fromEmail:d.fromEmail.trim()}:{},...d.fromName?{fromName:d.fromName.trim()}:{}}}}}catch(a){}return a}function s(a){try{if("undefined"==typeof process||"function"!=typeof process.cwd)return;let b=i().resolve(process.cwd(),"src","lib","smtp-config.json"),c={...r(),...a};g().writeFileSync(b,JSON.stringify(c,null,2),"utf8")}catch(a){}}function t(a){try{if("undefined"==typeof process||"function"!=typeof process.cwd)return;let b=i().resolve(process.cwd(),".env.local"),c="";try{g().existsSync(b)&&(c=g().readFileSync(b,"utf8"))}catch(a){}let d=c.split(/\r?\n/),e=new Set,f=d.map(b=>{let c=b.trim();if(!c||c.startsWith("#"))return b;let d=c.indexOf("=");if(d>0){let b=c.substring(0,d).trim();if(b in a)return e.add(b),`${b}=${a[b]}`}return b});Object.entries(a).forEach(([a,b])=>{e.has(a)||f.push(`${a}=${b}`)});try{g().writeFileSync(b,f.join("\n"),"utf8")}catch(a){console.warn("[Env Local Safe Notice]: Container filesystem is read-only. In-memory runtime applied.")}}catch(a){console.warn("[Env Local Update Warning]:",a)}}function u(){let a=Z,b=q(),c=r(),d=Y?.user||"",e=Y?.pass||"",f=Y?.host||"",g=Y?.port||0,h=Y?.fromEmail||"",i=Y?.fromName||"";"undefined"!=typeof process&&process.env&&(d||(d=process.env.GMAIL_USER||process.env.SMTP_USER||process.env.SMTP_USERNAME||process.env.APP_GMAIL_USER||process.env.EMAIL_USER||process.env.MAIL_USER||process.env.NEXT_PUBLIC_GMAIL_USER||process.env.NEXT_PUBLIC_SMTP_USER||""),e||(e=process.env.GMAIL_APP_PASSWORD||process.env.SMTP_PASS||process.env.SMTP_PASSWORD||process.env.GMAIL_PASS||process.env.EMAIL_PASS||process.env.EMAIL_PASSWORD||process.env.MAIL_PASS||process.env.MAIL_PASSWORD||process.env.NEXT_PUBLIC_GMAIL_APP_PASSWORD||process.env.NEXT_PUBLIC_SMTP_PASS||""),f||(f=process.env.SMTP_HOST||process.env.GMAIL_HOST||""),g||(g=Number(process.env.SMTP_PORT||process.env.GMAIL_PORT)||0),h||(h=process.env.SGPC_NOREPLY_EMAIL||process.env.GMAIL_USER||process.env.SMTP_USER||""),i||(i=process.env.SGPC_FROM_NAME||"SGPC LEDGER")),d||(d=b.GMAIL_USER||b.SMTP_USER||b.SMTP_USERNAME||b.APP_GMAIL_USER||b.EMAIL_USER||b.MAIL_USER||""),e||(e=b.GMAIL_APP_PASSWORD||b.SMTP_PASS||b.SMTP_PASSWORD||b.GMAIL_PASS||b.EMAIL_PASS||b.EMAIL_PASSWORD||b.MAIL_PASS||b.MAIL_PASSWORD||""),f||(f=b.SMTP_HOST||""),g||(g=Number(b.SMTP_PORT)||0),h||(h=b.SGPC_NOREPLY_EMAIL||b.GMAIL_USER||b.SMTP_USER||""),i||(i=b.SGPC_FROM_NAME||"SGPC LEDGER"),!d&&c?.user&&(d=c.user),!e&&c?.pass&&(e=c.pass),(!f||"smtp.gmail.com"===f)&&c?.host&&(f=c.host),!g&&c?.port&&(g=Number(c.port)),!h&&c?.fromEmail&&(h=c.fromEmail),(!i||"SGPC LEDGER"===i)&&c?.fromName&&(i=c.fromName),f||(f="smtp.gmail.com"),g||(g=587);let j=d.trim(),k=e.replace(/[\s"'-]+/g,""),l=!!(a?.accessToken||"undefined"!=typeof process&&(process.env?.GMAIL_ACCESS_TOKEN||process.env?.GOOGLE_ACCESS_TOKEN)||b.GMAIL_ACCESS_TOKEN||b.GOOGLE_ACCESS_TOKEN),n=j||"",o=k||"",p=g||587;return{user:n,pass:o,host:f||"smtp.gmail.com",port:p,fromEmail:h||n,fromName:i||"SGPC LEDGER",isConfigured:(0,m.g)(n,o),hasOAuthToken:l,oauthEmail:a?.email||"undefined"!=typeof process&&process.env?.APP_GMAIL_USER||b.APP_GMAIL_USER||""}}let $=null,_=Number(process.env.SMTP_CLOUD_SYNC_TTL_MS)||6e4;function v(){$=null}async function w(a=!1){let b=Date.now();if(!a&&$&&b-$.fetchedAt<_)return $.config;try{let a=(0,k.RA)(),c=null;if(a){let b=await a.collection("otps").doc("email_gateway").get();b.exists||(b=await a.collection("system_settings").doc("email_gateway").get()),b.exists||(b=await a.collection("system_settings").doc("smtp_config").get()),b.exists||(b=await a.collection("system_settings").doc("smtp_settings").get()),b.exists&&(c=b.data())}else{let a=j.C?.projectId||process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,b=j.C?.apiKey||process.env.NEXT_PUBLIC_FIREBASE_API_KEY;if(a&&b)try{for(let d of[`https://firestore.googleapis.com/v1/projects/${a}/databases/(default)/documents/otps/email_gateway?key=${b}`,`https://firestore.googleapis.com/v1/projects/${a}/databases/(default)/documents/system_settings/smtp_config?key=${b}`]){let a=await fetch(d,{headers:{"Content-Type":"application/json"},cache:"no-store"});if(a.ok){let b=await a.json();if(b?.fields){c={user:b.fields.user?.stringValue||"",pass:b.fields.pass?.stringValue||"",host:b.fields.host?.stringValue||"smtp.gmail.com",port:Number(b.fields.port?.integerValue||b.fields.port?.stringValue||587),fromEmail:b.fields.fromEmail?.stringValue||"",fromName:b.fields.fromName?.stringValue||"SGPC LEDGER"};break}}}}catch(a){console.warn("[SMTP REST Sync Warning]:",a?.message||a)}}if(!c)return $={fetchedAt:b,config:null},null;let d=String(c.user||"").trim(),e=String(c.pass||"").replace(/[\s"'-]+/g,""),f=String(c.host||"smtp.gmail.com").trim(),g=Number(c.port)||587,h=String(c.fromEmail||d).trim(),i=String(c.fromName||"SGPC LEDGER").trim();if(!(0,m.g)(d,e)||!f||g<1||g>65535)return console.warn(`[SMTP Cloud Sync]: Ignored invalid Firestore email_gateway record for "${d||"(no user)"}". Keeping locally resolved credentials.`),$={fetchedAt:b,config:null},null;let l={user:d,pass:e,host:f,port:g,fromEmail:h,fromName:i};o(l);let n=r();return((n?.user||"").trim()!==d||(n?.pass||"").replace(/[\s"'-]+/g,"")!==e||(n?.host||"").trim()!==f||Number(n?.port)!==g||(n?.fromEmail||"").trim()!==h)&&(s(l),t({GMAIL_USER:d,GMAIL_APP_PASSWORD:e,SMTP_HOST:f,SMTP_PORT:String(g),SGPC_NOREPLY_EMAIL:h,SGPC_FROM_NAME:i})),"undefined"!=typeof process&&process.env&&(process.env.GMAIL_USER=d,process.env.GMAIL_APP_PASSWORD=e,process.env.SMTP_HOST=f,process.env.SMTP_PORT=String(g),process.env.SGPC_NOREPLY_EMAIL=h,process.env.SGPC_FROM_NAME=i),$={fetchedAt:b,config:l},l}catch(a){return console.warn("[SMTP Cloud Sync Notice]:",a?.message),$={fetchedAt:b,config:null},null}}async function x(){return await w(),u()}function y(a){let b=(a.host||"smtp.gmail.com").trim(),c=Number(a.port)||587,d=465===c||void 0!==a.secure&&!!a.secure,f=Number(process.env.SMTP_CONNECTION_TIMEOUT_MS)||9e3,g=Number(process.env.SMTP_GREETING_TIMEOUT_MS)||9e3,h=Number(process.env.SMTP_SOCKET_TIMEOUT_MS)||12e3,i=(a.user||"").trim(),j=(a.pass||"").replace(/[\s"'-]+/g,"");return d||465===c?e.default.createTransport({host:b,port:465,secure:!0,auth:{user:i,pass:j},tls:{rejectUnauthorized:!1,minVersion:"TLSv1.2"},connectionTimeout:f,greetingTimeout:g,socketTimeout:h}):e.default.createTransport({host:b,port:c,secure:!1,requireTLS:587===c,auth:{user:i,pass:j},tls:{rejectUnauthorized:!1,minVersion:"TLSv1.2"},connectionTimeout:f,greetingTimeout:g,socketTimeout:h})}async function z(a){try{let b=u(),c=(a?.user||b.user||"").trim(),d=(a?.pass||b.pass||"").replace(/[\s"'-]+/g,""),e=(a?.host||b.host||"smtp.gmail.com").trim(),f=Number(a?.port)||b.port||587,g=Number(process.env.SMTP_CONNECTION_TIMEOUT_MS)||9e3;if(!(0,m.g)(c,d))return{success:!1,message:'Gmail address and 16-character Google App Password are required. Open Settings and click "Save & Connect SMTP" first.',error:"Incomplete or placeholder credentials"};try{let h={host:e,port:f,secure:465===f,user:c,pass:d,fromName:a?.fromName||b.fromName,fromEmail:a?.fromEmail||b.fromEmail},i=y(h);return await Promise.race([i.verify(),new Promise((a,b)=>setTimeout(()=>b(Error(`SMTP verify timed out after ${g}ms (${e}:${f}). The network may be blocking outbound SMTP — check firewall/Vercel egress or switch to port 465.`)),g))]),{success:!0,message:`Successfully connected to Gmail SMTP (${e}:${f}) as ${c}!`,error:null}}catch(j){let g=j?.message||"";if(g.includes("535")||g.includes("534")||g.toLowerCase().includes("bad credentials")||g.toLowerCase().includes("username and password not accepted")||g.toLowerCase().includes("please log in via your web browser"))return{success:!1,message:"Gmail Authentication Rejected (Error 534/535): Google strictly requires a 16-character Google App Password (e.g. abcd efgh ijkl mnop) generated from myaccount.google.com/apppasswords. Normal Gmail passwords are not accepted.",error:"Invalid Google App Password (534/535)"};let h=465===f?587:465;try{let f={host:e,port:h,secure:465===h,user:c,pass:d,fromName:a?.fromName||b.fromName,fromEmail:a?.fromEmail||b.fromEmail},g=y(f);return await g.verify(),{success:!0,message:`Successfully connected to Gmail SMTP via alternate port ${h} as ${c}!`,error:null}}catch(a){console.warn(`[SMTP Port ${h} Fallback Warning]:`,a?.message)}let i=g||"SMTP Connection failed";return(i.includes("ETIMEDOUT")||i.includes("ECONNREFUSED")||i.includes("ENOTFOUND"))&&(i="Network connection to Google SMTP servers (smtp.gmail.com) timed out. Settings saved in local profile and will be used when live network connection is available."),{success:!1,message:i,error:i}}}catch(a){return{success:!1,message:a?.message||"SMTP verification encountered an error.",error:a?.message||"SMTP Error"}}}async function A(a,b){let c=[],d=a=>{c.push(`[${new Date().toISOString().substring(11,19)}] ${a}`)};try{let e=(a.user||"").trim(),f=(a.pass||"").replace(/[\s"'-]+/g,""),g=b.to.trim().toLowerCase();if(!e||!f)return d("ERROR: Missing SMTP credentials."),{success:!1,diagnosticLog:c,error:"SMTP credentials missing: GMAIL_USER and GMAIL_APP_PASSWORD are required."};let h=b.fromName||a.fromName||"SGPC LEDGER",i=b.fromEmail||a.fromEmail||e,j=b.replyTo||`"${h} Support" <${i}>`,k=e.toLowerCase().endsWith("@gmail.com")||e.toLowerCase().endsWith("@googlemail.com")?`"${h} (No-Reply)" <${e}>`:`"${h}" <${i}>`,l=b.text||b.html.replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim(),m={from:k,to:g,replyTo:j,subject:b.subject,html:b.html,text:l,attachments:b.attachments,headers:{"X-Mailer":"SGPC Institutional LedgerLink Dispatcher v4.2","X-Priority":"3 (Normal)","Auto-Submitted":"auto-generated","X-Auto-Response-Suppress":"All","Feedback-ID":"SGPC-SECURITY:AUTH:SGPCLEDGER","List-Unsubscribe":`<mailto:${i}?subject=unsubscribe>`,...b.headers||{}}},n=a=>{let b=String(a?.code||"").toUpperCase(),c=String(a?.message||"").toUpperCase();return["ETIMEDOUT","ESOCKETTIMEDOUT","ECONNREFUSED","ECONNRESET","EAI_AGAIN","ENETUNREACH","EHOSTUNREACH"].some(a=>b===a||c.includes(a))},o=async a=>{let b;for(let c=1;c<=2;c+=1)try{return await a.sendMail(m)}catch(e){if(b=e,!n(e)||2===c)throw e;let a=500*c;d(`Transient SMTP failure on attempt ${c}; retrying in ${a}ms...`),await new Promise(b=>setTimeout(b,a))}throw b},p=Number(a.port)||587;d(`Initializing Nodemailer transport (${a.host||"smtp.gmail.com"}:${p})...`);let q={...a,port:p,secure:465===p},r=y(q);d(`Dispatching email to recipient: ${g}...`);try{let a=await o(r);return d(`SUCCESS: Accepted by Gmail SMTP server: ${a.response||a.messageId}`),{success:!0,messageId:a.messageId,response:a.response,diagnosticLog:c,error:null}}catch(f){let b=f?.message||"";d(`Primary Port ${p} error: ${b}`);let e=465===p?587:465;if(n(f)){d(`Attempting automatic fallback to Port ${e}...`);try{let b=y({...a,port:e,secure:465===e}),f=await o(b);return d(`SUCCESS: Accepted via Port ${e}: ${f.response||f.messageId}`),{success:!0,messageId:f.messageId,response:f.response,diagnosticLog:c,error:null}}catch(a){d(`Port ${e} fallback also failed: ${a.message}`)}}throw f}}catch(b){d(`ERROR: ${b.message||"SMTP delivery failed"}`);let a=b.message||"SMTP delivery failed";return(a.includes("535")||a.includes("534")||a.toLowerCase().includes("bad credentials")||a.toLowerCase().includes("username and password not accepted")||a.toLowerCase().includes("please log in via your web browser"))&&(a="Google SMTP Authentication Failed (Error 534/535): Invalid Gmail App Password. Make sure you generate a 16-character Google App Password (not your regular Gmail password) from myaccount.google.com/apppasswords."),{success:!1,diagnosticLog:c,error:a}}}async function B(){try{let a=(0,k.RA)();if(a){let b=await a.collection("system_settings").doc("super_admin_config").get();if(b.exists){let a=b.data();if(a?.globalSmtpEnabled!==void 0)return{globalSmtpEnabled:!!a.globalSmtpEnabled}}}}catch(a){}return{globalSmtpEnabled:!0}}async function C(a){let{toEmail:b,subject:c,html:d,text:e,fromName:f="SGPC LEDGER",fromEmail:g,replyTo:h,accessToken:i,user:j,pass:k,host:l,port:m,attachments:n}=a;if(!b||"string"!=typeof b||!b.trim()||!b.includes("@"))return console.warn(`[SMTP Live Dispatch]: Skipped dispatch because recipient email is missing or invalid: "${b}"`),{success:!1,isLiveEmailSent:!1,isConfigured:!0,transport:"none",diagnosticLog:[`Invalid recipient email provided: "${b}"`],error:"Valid recipient email address is required."};let p=b.trim().toLowerCase(),r=(j||"").trim(),s=(k||"").replace(/[\s"'-]+/g,""),t=(g||r||"").trim(),u=h||(t?`"SGPC LEDGER Support" <${t}>`:void 0),v=await B();if(!1===v.globalSmtpEnabled)return{success:!0,isLiveEmailSent:!0,isConfigured:!0,transport:"simulated_by_admin_toggle",diagnosticLog:["Simulated dispatch. Global SMTP is disabled in Super Admin settings."],error:null};if(r&&s&&s.length>=8&&!r.includes("***")){let a={host:l||"smtp.gmail.com",port:Number(m)||587,user:r,pass:s,fromName:f,fromEmail:r},b=await A(a,{to:p,subject:c,html:d,text:e,fromName:f,fromEmail:r,replyTo:u,attachments:n});return b.success?(o(a),{success:!0,isLiveEmailSent:!0,isConfigured:!0,messageId:b.messageId,transport:`gmail_smtp (${r})`,diagnosticLog:b.diagnosticLog,error:null}):(console.warn("[SMTP Live Dispatch Failed]:",b.error),{success:!1,isLiveEmailSent:!1,isConfigured:!0,transport:"gmail_smtp_error",diagnosticLog:b.diagnosticLog,error:b.error||"SMTP delivery failed."})}let w=await x();if(w.isConfigured||console.warn("[SMTP Live Dispatch]: No usable Gmail SMTP credentials resolved (checked runtime, env, .env.local, smtp-config.json and Firestore). Falling through to Resend / Gmail OAuth transports."),w.isConfigured&&w.pass&&w.pass.length>=8)try{let a=await A({host:w.host,port:w.port,user:w.user,pass:w.pass,fromName:f||w.fromName,fromEmail:w.fromEmail||t},{to:p,subject:c,html:d,text:e,fromName:f||w.fromName,fromEmail:w.fromEmail||t,replyTo:u||`"SGPC LEDGER Support" <${w.fromEmail||t}>`,attachments:n});if(a.success)return{success:!0,isLiveEmailSent:!0,isConfigured:!0,messageId:a.messageId,transport:`gmail_smtp (${w.user})`,diagnosticLog:a.diagnosticLog,error:null};{console.warn("[SMTP Live Dispatch Failed]:",a.error);let b=!!process.env.RESEND_API_KEY,c=!!(i||Z?.accessToken||process.env.GMAIL_ACCESS_TOKEN||process.env.GOOGLE_ACCESS_TOKEN||q().GMAIL_ACCESS_TOKEN);if(!b&&!c)return{success:!1,isLiveEmailSent:!1,isConfigured:!0,transport:"gmail_smtp_error",diagnosticLog:a.diagnosticLog,error:a.error||"SMTP delivery failed."}}}catch(a){console.warn("[SMTP Transport Exception]:",a.message)}let y=process.env.RESEND_API_KEY;if(y)try{let a=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${y}`,"Content-Type":"application/json"},body:JSON.stringify({from:`${f} <${t}>`,to:[p],subject:c,html:d,text:e})});if(a.ok){let b=await a.json();return{success:!0,isLiveEmailSent:!0,isConfigured:!0,messageId:b.id,transport:"resend_api",error:null}}}catch(a){console.warn("[Resend Transport Warning]:",a.message)}let z=q(),C=i||Z?.accessToken||process.env.GMAIL_ACCESS_TOKEN||process.env.GOOGLE_ACCESS_TOKEN||z.GMAIL_ACCESS_TOKEN;if(C)try{let a=`====_SGPC_LIVE_${Date.now()}_====`,b=Z?.email||t||z.APP_GMAIL_USER||"babaajapalsingh@gmail.com",g=[`From: "${f}" <${b}>`,`To: <${p}>`,`Subject: =?UTF-8?B?${Buffer.from(c).toString("base64")}?=`,`Date: ${new Date().toUTCString()}`,"MIME-Version: 1.0",`Content-Type: multipart/alternative; boundary="${a}"`,"",`--${a}`,'Content-Type: text/plain; charset="UTF-8"',"Content-Transfer-Encoding: base64","",Buffer.from(e||d.replace(/<[^>]+>/g," ")).toString("base64"),"",`--${a}`,'Content-Type: text/html; charset="UTF-8"',"Content-Transfer-Encoding: base64","",Buffer.from(d).toString("base64"),"",`--${a}--`].join("\r\n"),h=Buffer.from(g).toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""),i=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",{method:"POST",headers:{Authorization:`Bearer ${C}`,"Content-Type":"application/json"},body:JSON.stringify({raw:h})});if(i.ok){let a=await i.json();return{success:!0,isLiveEmailSent:!0,isConfigured:!0,messageId:a.id,transport:"gmail_api",error:null}}{let a=await i.json().catch(()=>({})),b=a?.error?.message||`Google API returned status ${i.status}`;return console.warn("[Gmail REST API Error]:",b),{success:!1,isLiveEmailSent:!1,isConfigured:!0,transport:"gmail_api_error",error:`Google Gmail API Authorization Error: ${b}. Please click "Re-Authorize Gmail" in Settings.`}}}catch(a){console.warn("[Gmail REST API Transport Warning]:",a.message)}let D=[`[${new Date().toISOString().substring(11,19)}] Recipient: ${p}`,`[${new Date().toISOString().substring(11,19)}] Status: No active Gmail App Password or Google OAuth token configured on server.`,`[${new Date().toISOString().substring(11,19)}] Action Required: Enter your 16-character Google App Password in Settings and click "Save & Connect SMTP".`];return{success:!1,isLiveEmailSent:!1,isConfigured:!1,messageId:`SGPC-MSG-${Date.now()}`,transport:"unconfigured",error:'No active Gmail SMTP credentials found. Please configure your 16-character Google App Password in Settings and click "Save & Connect SMTP".',diagnosticLog:D}}function D(a){let{employeeName:b,employeeCode:c="N/A",monthName:d,year:e,netSalary:f=0,reason:g,reviewerName:h,branchName:i="Central Administrative Branch",portalUrl:j="https://sgpcledger.org/dashboard/salary"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #7f1d1d 0%, #991b1b 50%, #b91c1c 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #fef2f2; color: #991b1b; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #fecaca; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .alert-card { background-color: #fff1f2; border: 1.5px solid #fecdd3; border-radius: 14px; padding: 18px 20px; margin-bottom: 22px; }
    .alert-title { font-size: 11px; font-weight: 900; color: #be123c; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .alert-reason { font-size: 14px; font-weight: 700; color: #881337; line-height: 1.5; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #991b1b; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(153, 27, 27, 0.25); }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Audit Variance / Action Required</div>
      <h1>Salary Record Rejection Notice</h1>
      <p>SGPC Institutional Payroll Audit Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        The salary draft submitted for <strong>${b}</strong> (${d} ${e}) has been <strong>returned / rejected</strong> by the audit authority for necessary corrections before clearance.
      </p>

      <div class="alert-card">
        <div class="alert-title">Rejection / Audit Reason</div>
        <div class="alert-reason">${g||"Discrepancy identified in attendance or deductions. Audit review required."}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Staff Name</td>
          <td class="details-value">${b} (Code: ${c})</td>
        </tr>
        <tr>
          <td class="details-label">Payroll Period</td>
          <td class="details-value">${d} ${e}</td>
        </tr>
        ${f>0?`
        <tr>
          <td class="details-label">Submitted Net Pay</td>
          <td class="details-value">₹${new Intl.NumberFormat("en-IN").format(f)}</td>
        </tr>`:""}
        <tr>
          <td class="details-label">Reviewed By</td>
          <td class="details-value">${h}</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${i}</td>
        </tr>
      </table>

      <p class="msg" style="font-size: 13px; color: #64748b;">
        <strong>Next Steps:</strong> Please sign in to the SGPC Ledger portal, open the <strong>Salary Desk &gt; My Drafts</strong> tab, apply the requested adjustments, and re-submit for audit approval.
      </p>

      <div class="cta-container">
        <a href="${j}" class="cta-btn" target="_blank">Open Salary Audit Desk</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT & Payroll Directorate<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Institutional Notification
    </div>
  </div>
  </div>
</body>
</html>
  `.trim()}function E(a){let{monthName:b,year:c,totalRecords:d,totalNetSalary:e,branchName:f="Central Administrative Branch",statusText:g,actionRequired:h,senderName:i,recipientName:j,portalUrl:k="https://sgpcledger.org/dashboard/salary"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .alert-card { background-color: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 14px; padding: 18px 20px; margin-bottom: 22px; }
    .alert-title { font-size: 11px; font-weight: 900; color: #334155; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .alert-reason { font-size: 14px; font-weight: 700; color: #0f172a; line-height: 1.5; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #2563eb; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25); }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Salary Workflow Status</div>
      <h1>${g}</h1>
      <p>SGPC Institutional Payroll Audit Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear ${j},<br><br>
        A payroll batch for <strong>${f}</strong> has been updated to: <strong>${g}</strong> by <strong>${i}</strong>.
      </p>

      <div class="alert-card">
        <div class="alert-title">Action Required</div>
        <div class="alert-reason">${h}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Payroll Period</td>
          <td class="details-value">${b} ${c}</td>
        </tr>
        <tr>
          <td class="details-label">Total Records</td>
          <td class="details-value">${d} Employees</td>
        </tr>
        <tr>
          <td class="details-label">Total Net Pay</td>
          <td class="details-value">₹${new Intl.NumberFormat("en-IN").format(e)}</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${f}</td>
        </tr>
      </table>

      <div class="cta-container">
        <a href="${k}" class="cta-btn" target="_blank">Open Salary Audit Desk</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT & Payroll Directorate<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Institutional Notification
    </div>
  </div>
</body>
</html>
  `.trim()}function F(a){let{employeeName:b,leaveType:c,startDate:d,endDate:e,totalDays:f,status:g,remarks:h,approverName:i,branchName:j="Central Administrative Branch",portalUrl:k="https://sgpcledger.org/dashboard/leaves"}=a,l="Approved"===g,m="Rejected"===g,n=l?"#047857":m?"#b91c1c":"#b45309";return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: ${l?"linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%)":m?"linear-gradient(135deg, #7f1d1d 0%, #991b1b 50%, #b91c1c 100%)":"linear-gradient(135deg, #78350f 0%, #b45309 50%, #d97706 100%)"}; padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: ${l?"#ecfdf5":m?"#fef2f2":"#fffbeb"}; color: ${n}; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: rgba(255,255,255,0.85); font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .remarks-box { background-color: #f1f5f9; border-left: 4px solid ${n}; padding: 14px 16px; border-radius: 0 10px 10px 0; margin-bottom: 24px; font-size: 13px; color: #334155; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #0f172a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">${l?"OFFICIALLY APPROVED":m?"REQUEST REJECTED":"POLICY WARNING: LWP / EXCESS"}</div>
      <h1>Leave Application Decision</h1>
      <p>SGPC Institutional Staff Registry</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${b}</strong>,<br>
        Your leave application submitted to the <strong>${j}</strong> administration has been officially processed.
      </p>

      <table class="details-table">
        <tr>
          <td class="details-label">Leave Category</td>
          <td class="details-value">${c}</td>
        </tr>
        <tr>
          <td class="details-label">Duration</td>
          <td class="details-value">${d} to ${e} (${f} ${1===f?"day":"days"})</td>
        </tr>
        <tr>
          <td class="details-label">Decision Status</td>
          <td class="details-value" style="color: ${n}; font-weight: 900;">${g.toUpperCase()}</td>
        </tr>
        <tr>
          <td class="details-label">Processed By</td>
          <td class="details-value">${i}</td>
        </tr>
      </table>

      ${h?`
      <div class="remarks-box">
        <strong>Administrative Remarks:</strong><br>
        ${h}
      </div>`:""}

      <div class="cta-container">
        <a href="${k}" class="cta-btn" target="_blank">View Leave Ledger in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Notification
    </div>
  </div>
</body>
</html>
  `.trim()}function G(a){let{employeeName:b,designation:c="Staff Member",cycleNumber:d=1,contractEndDate:e,breakStartDate:f,breakEndDate:g,nextCycleStartDate:h,branchName:i="Central Administrative Branch",portalUrl:j="https://sgpcledger.org/dashboard/salary"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .highlight-card { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; margin-bottom: 22px; }
    .highlight-title { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .highlight-val { font-size: 16px; font-weight: 900; color: #1e3a8a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 45%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Tenure Expiry & Break Advisory</div>
      <h1>89-Day Contract Break Reminder</h1>
      <p>SGPC Institutional Contractual Service Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${b}</strong> (${c}),<br>
        This is an automated administrative notification regarding your <strong>89-Day Contractual Tenure (Cycle #${d})</strong> at <strong>${i}</strong>.
      </p>

      <div class="highlight-card">
        <div class="highlight-title">89th Calendar Day Contract End</div>
        <div class="highlight-val">${e}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Active Cycle</td>
          <td class="details-value">Cycle #${d} (89 Calendar Days)</td>
        </tr>
        <tr>
          <td class="details-label">Mandatory Break Period</td>
          <td class="details-value" style="color: #b45309; font-weight: 900;">${f} to ${g}</td>
        </tr>
        <tr>
          <td class="details-label">Next Re-joining Date</td>
          <td class="details-value" style="color: #047857; font-weight: 900;">${h}</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${i}</td>
        </tr>
      </table>

      <p class="msg" style="font-size: 13px; color: #64748b;">
        <strong>Statutory Notice:</strong> In compliance with SGPC institutional service bylaws, a mandatory non-working break is scheduled between ${f} and ${g}. Please report for renewal on <strong>${h}</strong>.
      </p>

      <div class="cta-container">
        <a href="${j}" class="cta-btn" target="_blank">View Service Ledger in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Advisory
    </div>
  </div>
</body>
</html>
  `.trim()}function H(a){let{employeeName:b,designation:c="Staff Member",cycleNumber:d=2,nextCycleStartDate:e,reportingTime:f="09:00 AM",branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard/salary"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #ecfdf5; color: #047857; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #a7f3d0; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .highlight-card { background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border: 1.5px solid #a7f3d0; border-radius: 14px; padding: 18px 20px; margin-bottom: 22px; }
    .highlight-title { font-size: 11px; font-weight: 900; color: #065f46; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .highlight-val { font-size: 18px; font-weight: 900; color: #064e3b; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 45%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #047857; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Next Cycle Resumption</div>
      <h1>89-Day Contract Re-Joining Notice</h1>
      <p>SGPC Institutional Contractual Service Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${b}</strong> (${c}),<br>
        Following the completion of your mandatory break period, your <strong>Next 89-Day Contract Cycle (Cycle #${d})</strong> is scheduled to commence at <strong>${g}</strong>.
      </p>

      <div class="highlight-card">
        <div class="highlight-title">Resumption Date & Reporting Time</div>
        <div class="highlight-val">${e} at ${f}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">New Cycle</td>
          <td class="details-value">Cycle #${d} (89 Days)</td>
        </tr>
        <tr>
          <td class="details-label">Effective Joining Date</td>
          <td class="details-value" style="color: #047857; font-weight: 900;">${e}</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${g}</td>
        </tr>
      </table>

      <p class="msg" style="font-size: 13px; color: #64748b;">
        Please mark your biometric attendance promptly upon resumption. The administration will verify your joining ledger in the portal.
      </p>

      <div class="cta-container">
        <a href="${h}" class="cta-btn" target="_blank">Access Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Resumption Advisory
    </div>
  </div>
</body>
</html>
  `.trim()}function I(a){let{staffName:b,staffDesignation:c="Staff Member",requestType:d,summary:e,hrOfficerName:f="HR & Payroll Officer",branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard/leaves"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #334155 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #f1f5f9; color: #0f172a; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .summary-card { background-color: #f8fafc; border-left: 4px solid #3b82f6; padding: 16px 20px; border-radius: 0 12px 12px 0; margin-bottom: 24px; font-size: 13px; color: #1e293b; line-height: 1.6; border-top: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #0f172a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Stage 1: HR Verification Required</div>
      <h1>Staff ${d} Submitted</h1>
      <p>SGPC Institutional HR & Payroll Audit Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Respected ${f},</div>
      <p class="msg">
        A new <strong>${d}</strong> has been submitted by <strong>${b}</strong> (${c}) for audit verification before being forwarded to the Branch Administrator.
      </p>

      <div class="summary-card">
        <strong>Request Overview:</strong><br>
        ${e}
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Applicant Name</td>
          <td class="details-value">${b}</td>
        </tr>
        <tr>
          <td class="details-label">Designation</td>
          <td class="details-value">${c}</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${g}</td>
        </tr>
        <tr>
          <td class="details-label">Required Action</td>
          <td class="details-value" style="color: #2563eb; font-weight: 900;">Audit & Verify (Stage 1)</td>
        </tr>
      </table>

      <div class="cta-container">
        <a href="${h}" class="cta-btn" target="_blank">Audit & Verify in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Workflow Alert
    </div>
  </div>
</body>
</html>
  `.trim()}function J(a){let{staffName:b,staffDesignation:c="Staff Member",requestType:d,hrOfficerName:e,hrRemarks:f,summary:g,branchName:h="Central Administrative Branch",portalUrl:i="https://sgpcledger.org/dashboard/leaves"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 50%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .hr-box { background-color: #eff6ff; border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; margin-bottom: 22px; }
    .hr-box-title { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .hr-box-remarks { font-size: 13px; font-weight: 700; color: #1e3a8a; line-height: 1.5; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Stage 2: Final Admin Clearance</div>
      <h1>${d} Verified by HR</h1>
      <p>SGPC Institutional Executive Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Branch Administrator / Principal,</div>
      <p class="msg">
        The <strong>${d}</strong> for <strong>${b}</strong> (${c}) has been audited and <strong>verified by HR (${e})</strong>. It is now awaiting your final institutional approval.
      </p>

      <div class="hr-box">
        <div class="hr-box-title">HR Verification Remarks</div>
        <div class="hr-box-remarks">${f||"Verified against institutional quotas, biometric records, and supporting documents."}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Staff Member</td>
          <td class="details-value">${b} (${c})</td>
        </tr>
        <tr>
          <td class="details-label">Summary</td>
          <td class="details-value">${g}</td>
        </tr>
        <tr>
          <td class="details-label">Verified By</td>
          <td class="details-value">${e} (HR/Payroll Desk)</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${h}</td>
        </tr>
      </table>

      <div class="cta-container">
        <a href="${i}" class="cta-btn" target="_blank">Grant Final Approval in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Executive Clearance
    </div>
  </div>
</body>
</html>
  `.trim()}function K(a){let{employeeName:b,status:c,updatedFields:d,rejectionReason:e,approverName:f,branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard"}=a,i="Approved"===c,j=i?"#047857":"#b91c1c";return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: ${i?"linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%)":"linear-gradient(135deg, #7f1d1d 0%, #991b1b 50%, #b91c1c 100%)"}; padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: ${i?"#ecfdf5":"#fef2f2"}; color: ${j}; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: rgba(255,255,255,0.85); font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #0f172a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">${i?"PROFILE UPDATED":"UPDATE REQUEST REJECTED"}</div>
      <h1>Profile Change Request Decision</h1>
      <p>SGPC Institutional Staff Registry</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${b}</strong>,<br>
        Your requested profile / dossier updates have been <strong>${c.toUpperCase()}</strong> by the <strong>${g}</strong> administration.
      </p>

      <table class="details-table">
        <tr>
          <td class="details-label">Decision Status</td>
          <td class="details-value" style="color: ${j}; font-weight: 900;">${c.toUpperCase()}</td>
        </tr>
        <tr>
          <td class="details-label">Updated Categories</td>
          <td class="details-value">${d.join(", ")||"Personal / Dossier Information"}</td>
        </tr>
        <tr>
          <td class="details-label">Processed By</td>
          <td class="details-value">${f}</td>
        </tr>
        ${e?`
        <tr>
          <td class="details-label">Rejection Reason</td>
          <td class="details-value" style="color: #b91c1c;">${e}</td>
        </tr>`:""}
      </table>

      <div class="cta-container">
        <a href="${h}" class="cta-btn" target="_blank">View Profile in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Notification
    </div>
  </div>
</body>
</html>
  `.trim()}function L(a){let{initiatorName:b,poNumber:c,vendorName:d,receivedDate:e,grnNumber:f,branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard/bill-management"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 40px 20px; -webkit-font-smoothing: antialiased; }
    .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1d4ed8 0%, #1e3a8a 100%); padding: 30px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: rgba(255, 255, 255, 0.2); color: #ffffff; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: rgba(255,255,255,0.85); font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1d4ed8; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">ITEMS RECEIVED</div>
      <h1>PO Store Receipt Notification</h1>
      <p>SGPC Institutional Ledger</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${b}</strong>,<br>
        The items for your Purchase Order <strong>${c}</strong> have been formally received into the store by the <strong>${g}</strong> store keeper.
      </p>

      <table class="details-table">
        <tr>
          <td class="details-label">Purchase Order ID</td>
          <td class="details-value">${c}</td>
        </tr>
        <tr>
          <td class="details-label">Vendor / Supplier</td>
          <td class="details-value">${d}</td>
        </tr>
        <tr>
          <td class="details-label">Received Date</td>
          <td class="details-value">${new Date(e).toLocaleDateString("en-GB")}</td>
        </tr>
        <tr>
          <td class="details-label">GRN Number</td>
          <td class="details-value">${f||"N/A"}</td>
        </tr>
      </table>

      <div class="cta-container">
        <a href="${h}" class="cta-btn" target="_blank">View PO in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Notification
    </div>
  </div>
</body>
</html>
  `.trim()}function M(a){let{recipientName:b,poNumber:c,amount:d,paymentMode:e,transactionRef:f,paymentDate:g,branchName:h="Central Administrative Branch",portalUrl:i="https://sgpcledger.org/dashboard/bill-management"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 40px 20px; -webkit-font-smoothing: antialiased; }
    .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #047857 0%, #064e3b 100%); padding: 30px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: rgba(255, 255, 255, 0.2); color: #ffffff; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: rgba(255,255,255,0.85); font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #166534; font-weight: 800; margin-bottom: 4px; }
    .amount-value { font-size: 32px; font-weight: 900; color: #14532d; letter-spacing: -1px; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #047857; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">PAYMENT SUCCESSFUL</div>
      <h1>Payment Confirmation Notification</h1>
      <p>SGPC Institutional Ledger</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${b}</strong>,<br>
        This is a formal notification that a payment has been successfully recorded for Purchase Order <strong>${c}</strong> by the <strong>${h}</strong> administration.
      </p>

      <div class="amount-display">
        <div class="amount-label">Amount Paid</div>
        <div class="amount-value">₹${Number(d||0).toLocaleString("en-IN",{minimumFractionDigits:2})}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Purchase Order ID</td>
          <td class="details-value">${c}</td>
        </tr>
        <tr>
          <td class="details-label">Payment Date</td>
          <td class="details-value">${new Date(g).toLocaleDateString("en-GB")}</td>
        </tr>
        <tr>
          <td class="details-label">Payment Mode</td>
          <td class="details-value">${e}</td>
        </tr>
        <tr>
          <td class="details-label">Transaction Ref / Cheque No</td>
          <td class="details-value">${f||"N/A"}</td>
        </tr>
      </table>

      <div class="cta-container">
        <a href="${i}" class="cta-btn" target="_blank">View Ledger in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Notification
    </div>
  </div>
</body>
</html>
  `.trim()}function N(a){let{headName:b,category:c="General Fund",preapprovedAmount:d,branchName:e="Central Administrative Branch",fiscalYear:f="2026-2027",allocatingAuthority:g="Central Finance Directorate",portalUrl:h="https://sgpcledger.org/dashboard/budgets"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 50%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #1e3a8a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Institutional Budget Sanction</div>
      <h1>Official Budget Allotment Notice</h1>
      <p>SGPC Central Finance &amp; Budget Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        This is an official intimation that a <strong>Budget Head Allotment</strong> has been sanctioned and recorded in the institutional ledger for <strong>${e}</strong>.
      </p>
      <div class="amount-display">
        <div class="amount-label">Sanctioned Annual Allotment</div>
        <div class="amount-value">₹${Number(d||0).toLocaleString("en-IN",{minimumFractionDigits:0})}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Budget Head Name</td><td class="details-value">${b}</td></tr>
        <tr><td class="details-label">Classification</td><td class="details-value">${c}</td></tr>
        <tr><td class="details-label">Financial Year</td><td class="details-value">${f}</td></tr>
        <tr><td class="details-label">Sanctioning Body</td><td class="details-value">${g}</td></tr>
        <tr><td class="details-label">Branch Context</td><td class="details-value">${e}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${h}" class="cta-btn" target="_blank">Access Budget Ledger in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Financial Sanction
    </div>
  </div>
</body>
</html>
  `.trim()}function O(a){let{periodName:b,branchName:c="Central Administrative Branch",totalRequisitions:d,totalSanctionedAmount:e,sanctionedBy:f,portalUrl:g="https://sgpcledger.org/dashboard/advances"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #ecfdf5; color: #047857; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #a7f3d0; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border: 1.5px solid #a7f3d0; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #065f46; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #064e3b; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #047857; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Advance Summary Sanction</div>
      <h1>Batch Advance Sanction Order</h1>
      <p>SGPC Accounts &amp; Audit Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Branch Accounts Desk,</div>
      <p class="msg">
        The consolidated <strong>Institutional Advance Summary (${b})</strong> for <strong>${c}</strong> has been batch-sanctioned by the Executive Administration.
      </p>
      <div class="amount-display">
        <div class="amount-label">Total Sanctioned Advances Corpus</div>
        <div class="amount-value">₹${Number(e||0).toLocaleString("en-IN",{minimumFractionDigits:2})}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Reporting Period</td><td class="details-value">${b}</td></tr>
        <tr><td class="details-label">Total Requisitions Approved</td><td class="details-value">${d} Staff / Department Requisitions</td></tr>
        <tr><td class="details-label">Sanctioning Officer</td><td class="details-value">${f}</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${c}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${g}" class="cta-btn" target="_blank">View Sanctioned Advances Summary</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Executive Sanction Advisory
    </div>
  </div>
</body>
</html>
  `.trim()}function P(a){let{employeeName:b,advanceId:c,purpose:d,adjustedAmount:e,remainingBalance:f,settledBy:g,branchName:h="Central Administrative Branch",portalUrl:i="https://sgpcledger.org/dashboard/advances"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0b2545 0%, #134074 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #e2e8f0; color: #0f172a; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #475569; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 24px; font-weight: 900; color: #0f172a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #0b2545; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Advance Settlement Voucher</div>
      <h1>Official Advance Settlement Notice</h1>
      <p>SGPC Accounts Audit Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${b}</strong>,<br>
        A settlement adjustment has been registered against your institutional advance in <strong>${h}</strong>.
      </p>
      <div class="amount-display">
        <div class="amount-label">Settled / Adjusted Amount</div>
        <div class="amount-value">₹${Number(e||0).toLocaleString("en-IN",{minimumFractionDigits:2})}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Advance Reference ID</td><td class="details-value">${c}</td></tr>
        <tr><td class="details-label">Purpose / Budget Head</td><td class="details-value">${d}</td></tr>
        <tr><td class="details-label">Remaining Balance</td><td class="details-value" style="color: #047857; font-weight: 900;">₹${Number(f||0).toLocaleString("en-IN",{minimumFractionDigits:2})}</td></tr>
        <tr><td class="details-label">Settled By</td><td class="details-value">${g}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${i}" class="cta-btn" target="_blank">View Settlement Ledger in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Audit Intimation
    </div>
  </div>
</body>
</html>
  `.trim()}function Q(a){let{monthName:b,year:c,branchName:d="Central Administrative Branch",totalStaff:e,totalNetSalary:f,sanctionedBy:g,portalUrl:h="https://sgpcledger.org/dashboard/salary"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #1e3a8a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Official Payroll Sanction Order</div>
      <h1>Monthly Salary Disbursal Clearance</h1>
      <p>SGPC Central Payroll &amp; Audit Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Cashier &amp; Accounts Officers,</div>
      <p class="msg">
        The monthly institutional payroll for <strong>${b} ${c}</strong> at <strong>${d}</strong> has been scrutinized, verified, and officially sanctioned for bank credit.
      </p>
      <div class="amount-display">
        <div class="amount-label">Net Disbursable Salary Corpus</div>
        <div class="amount-value">₹${Number(f||0).toLocaleString("en-IN",{minimumFractionDigits:2})}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Payroll Period</td><td class="details-value">${b} ${c}</td></tr>
        <tr><td class="details-label">Total Staff Beneficiaries</td><td class="details-value">${e} Employees</td></tr>
        <tr><td class="details-label">Sanctioning Authority</td><td class="details-value">${g} (Administrator)</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${d}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${h}" class="cta-btn" target="_blank">Export Bank Transfer List</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Official Payroll Sanction
    </div>
  </div>
</body>
</html>
  `.trim()}function R(a){let{poNumber:b,vendorName:c,estimatedTotal:d,itemsCount:e,createdBy:f,branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard/bill-management"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0f172a 0%, #334155 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #f1f5f9; color: #0f172a; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #475569; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 24px; font-weight: 900; color: #0f172a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #0f172a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Level 1: Requisition Submitted</div>
      <h1>Purchase Order Indent Created</h1>
      <p>SGPC Institutional Procurement Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Branch Incharge &amp; Accounts Desk,</div>
      <p class="msg">
        A new Purchase Order Indent (<strong>${b}</strong>) has been prepared and submitted for your scrutiny and branch authorization.
      </p>
      <div class="amount-display">
        <div class="amount-label">Estimated Indent Total</div>
        <div class="amount-value">₹${Number(d||0).toLocaleString("en-IN",{minimumFractionDigits:2})}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Purchase Order ID</td><td class="details-value">${b}</td></tr>
        <tr><td class="details-label">Target Vendor</td><td class="details-value">${c}</td></tr>
        <tr><td class="details-label">Item Count</td><td class="details-value">${e} Line Items</td></tr>
        <tr><td class="details-label">Initiated By</td><td class="details-value">${f}</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${g}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${h}" class="cta-btn" target="_blank">Scrutinize &amp; Authorize in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Indent Tracking
    </div>
  </div>
</body>
</html>
  `.trim()}function S(a){let{poNumber:b,vendorName:c,totalAmount:d,authorizedBy:e,branchName:f="Central Administrative Branch",portalUrl:g="https://sgpcledger.org/dashboard/bill-management"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 24px; font-weight: 900; color: #1e3a8a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Level 2: Branch Incharge Authorized</div>
      <h1>PO Cleared &amp; Forwarded to Secretariat</h1>
      <p>SGPC Executive Sanctioning Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Sanctioning Authority / Secretariat,</div>
      <p class="msg">
        Purchase Order <strong>${b}</strong> has been audited and authorized by the Branch Incharge. It is now awaiting final executive sanction by the President / General Secretary.
      </p>
      <div class="amount-display">
        <div class="amount-label">Sanction Requested Amount</div>
        <div class="amount-value">₹${Number(d||0).toLocaleString("en-IN",{minimumFractionDigits:2})}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Purchase Order ID</td><td class="details-value">${b}</td></tr>
        <tr><td class="details-label">Vendor Name</td><td class="details-value">${c}</td></tr>
        <tr><td class="details-label">Authorized By</td><td class="details-value">${e} (Branch Incharge)</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${f}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${g}" class="cta-btn" target="_blank">Grant Final Executive Sanction</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Executive Workflow Desk
    </div>
  </div>
</body>
</html>
  `.trim()}function T(a){let{poNumber:b,vendorName:c,vendorEmail:d,totalAmount:e,presidentSecretaryName:f,branchName:g="Central Administrative Branch",deliveryTerms:h="Prompt supply in accordance with institutional specifications.",portalUrl:i="https://sgpcledger.org/dashboard/bill-management"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #ecfdf5; color: #047857; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #a7f3d0; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border: 1.5px solid #a7f3d0; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #065f46; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #064e3b; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #047857; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Official Institutional Sanction Order</div>
      <h1>Purchase Order Executive Sanction</h1>
      <p>Shiromani Gurdwara Parbandhak Committee Secretariat</p>
    </div>
    <div class="content">
      <div class="salutation">Respected ${c},</div>
      <p class="msg">
        The competent executive authority (President / General Secretary) of the <strong>Shiromani Gurdwara Parbandhak Committee</strong> has officially granted final sanction for Purchase Order <strong>${b}</strong>.
      </p>
      <div class="amount-display">
        <div class="amount-label">Sanctioned Order Value</div>
        <div class="amount-value">₹${Number(e||0).toLocaleString("en-IN",{minimumFractionDigits:2})}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Purchase Order ID</td><td class="details-value">${b}</td></tr>
        <tr><td class="details-label">Vendor Name</td><td class="details-value">${c} ${d?`(${d})`:""}</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${g}</td></tr>
        <tr><td class="details-label">Executive Sanction By</td><td class="details-value">${f}</td></tr>
        <tr><td class="details-label">Delivery Terms</td><td class="details-value">${h}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${i}" class="cta-btn" target="_blank">View Official PO Voucher</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Official Executive Sanction
    </div>
  </div>
</body>
</html>
  `.trim()}function U(a){let{itemName:b,quantity:c,issuedTo:d,balanceRemaining:e,issuedBy:f,branchName:g="Central Store Directorate",remarks:h,portalUrl:i="https://sgpcledger.org/dashboard/store"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #334155 0%, #1e293b 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #f1f5f9; color: #0f172a; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e293b; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Store Stock Issuance</div>
      <h1>Goods Issuance Voucher</h1>
      <p>SGPC Central Store &amp; Inventory Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Goods have been issued from the institutional store at <strong>${g}</strong>.
      </p>
      <table class="details-table">
        <tr><td class="details-label">Item Description</td><td class="details-value">${b}</td></tr>
        <tr><td class="details-label">Issued Quantity</td><td class="details-value" style="color: #2563eb; font-weight: 900;">${c} Units</td></tr>
        <tr><td class="details-label">Recipient / Department</td><td class="details-value">${d}</td></tr>
        <tr><td class="details-label">Balance Remaining in Store</td><td class="details-value">${e} Units</td></tr>
        <tr><td class="details-label">Issued By (Storekeeper)</td><td class="details-value">${f}</td></tr>
        ${h?`<tr><td class="details-label">Remarks / Purpose</td><td class="details-value">${h}</td></tr>`:""}
      </table>
      <div class="cta-container">
        <a href="${i}" class="cta-btn" target="_blank">Access Store Stock Ledger</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Inventory Voucher
    </div>
  </div>
</body>
</html>
  `.trim()}function V(a){let{itemName:b,currentQuantity:c,minStockLevel:d,branchName:e="Central Store Directorate",storeKeeperName:f="Store Incharge",portalUrl:g="https://sgpcledger.org/dashboard/store"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #7f1d1d 0%, #b91c1c 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #fef2f2; color: #b91c1c; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #fecaca; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .warning-box { background-color: #fef2f2; border: 1.5px solid #fecaca; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .warning-label { font-size: 11px; font-weight: 900; color: #991b1b; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .warning-value { font-size: 26px; font-weight: 900; color: #7f1d1d; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #b91c1c; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">URGENT INVENTORY DEFICIT WARNING</div>
      <h1>Critical Low Stock Warning</h1>
      <p>SGPC Central Store &amp; Procurement Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Attention: Procurement Officer &amp; ${f},</div>
      <p class="msg">
        The inventory balance for <strong>${b}</strong> at <strong>${e}</strong> has dropped below the mandatory safety threshold. An immediate procurement indent is required.
      </p>
      <div class="warning-box">
        <div class="warning-label">Current Available Units</div>
        <div class="warning-value">${c} Units Remaining</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Stock Item</td><td class="details-value">${b}</td></tr>
        <tr><td class="details-label">Minimum Safety Level</td><td class="details-value">${d} Units</td></tr>
        <tr><td class="details-label">Deficit Gap</td><td class="details-value" style="color: #b91c1c; font-weight: 900;">${Math.max(0,d-c)} Units Required</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${e}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${g}" class="cta-btn" target="_blank">Generate Procurement Indent</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Stock Level Monitor
    </div>
  </div>
</body>
</html>
  `.trim()}function W(a){let{grantName:b,sanctionedAmount:c,branchName:d="Central Administrative Branch",sanctionedBy:e,purpose:f="Institutional Scheme & Relief Corpus",portalUrl:g="https://sgpcledger.org/dashboard/admin-grant-management"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #1e3a8a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Official Grant Sanction Order</div>
      <h1>Institutional Grant Sanction</h1>
      <p>SGPC Directorate of Grants &amp; Welfare Schemes</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        The Central Secretariat has officially sanctioned the grant allotment for <strong>${b}</strong> at <strong>${d}</strong>.
      </p>
      <div class="amount-display">
        <div class="amount-label">Sanctioned Grant Corpus</div>
        <div class="amount-value">₹${Number(c||0).toLocaleString("en-IN",{minimumFractionDigits:0})}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Grant Scheme / Head</td><td class="details-value">${b}</td></tr>
        <tr><td class="details-label">Intended Purpose</td><td class="details-value">${f}</td></tr>
        <tr><td class="details-label">Sanctioning Authority</td><td class="details-value">${e}</td></tr>
        <tr><td class="details-label">Beneficiary Branch</td><td class="details-value">${d}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${g}" class="cta-btn" target="_blank">Access Grant Audit Ledger</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Official Welfare Sanction
    </div>
  </div>
</body>
</html>
  `.trim()}function X(a){let{permissionId:b,grantName:c,allowedAmount:d,sanctionedBy:e,validUntil:f="End of Current Financial Year",branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard/grant"}=a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #ecfdf5; color: #047857; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #a7f3d0; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border: 1.5px solid #a7f3d0; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #065f46; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #064e3b; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #047857; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Expenditure Clearance</div>
      <h1>Grant Purchase Permission Sanction</h1>
      <p>SGPC Central Procurement &amp; Grant Audit Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Branch Administrator,</div>
      <p class="msg">
        Purchase permission against Grant Scheme <strong>${c}</strong> has been scrutinized and officially approved.
      </p>
      <div class="amount-display">
        <div class="amount-label">Permitted Purchase Limit</div>
        <div class="amount-value">₹${Number(d||0).toLocaleString("en-IN",{minimumFractionDigits:2})}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Permission Reference</td><td class="details-value">${b}</td></tr>
        <tr><td class="details-label">Associated Grant Scheme</td><td class="details-value">${c}</td></tr>
        <tr><td class="details-label">Sanctioning Officer</td><td class="details-value">${e}</td></tr>
        <tr><td class="details-label">Validity Window</td><td class="details-value">${f}</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${g}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${h}" class="cta-btn" target="_blank">View Permission in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Sanction Clearance
    </div>
  </div>
</body>
</html>
  `.trim()}d()}catch(a){d(a)}})},79330:a=>{a.exports=JSON.parse('{"user":"","pass":"","host":"smtp.gmail.com","port":587,"fromEmail":"","fromName":"SGPC LEDGER"}')}};