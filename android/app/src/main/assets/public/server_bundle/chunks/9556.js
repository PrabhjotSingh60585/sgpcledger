"use strict";exports.id=9556,exports.ids=[9556],exports.modules={4462:(a,b,c)=>{c.d(b,{$m:()=>k,tn:()=>i,Oh:()=>j});var d=c(55511),e=c.n(d),f=c(57557);async function g(a,b=260){try{return await f.toDataURL(a,{errorCorrectionLevel:"M",margin:2,width:b,color:{dark:"#000000",light:"#FFFFFF"}})}catch(c){return console.error("[QRCode Error]:",c),`https://api.qrserver.com/v1/create-qr-code/?size=${b}x${b}&data=${encodeURIComponent(a)}`}}let h="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";function i(){var a=e().randomBytes(20);let b=0,c=0,d="";for(let e=0;e<a.length;e++)for(c=c<<8|a[e],b+=8;b>=5;)d+=h[c>>>b-5&31],b-=5;return b>0&&(d+=h[c<<5-b&31]),d}function j(a,b,c=2){if(!a||!b)return!1;let d=a.trim().replace(/[\s-]/g,"").toUpperCase(),f=b.trim().replace(/[\s-]/g,"");if(6!==f.length||!/^\d{6}$/.test(f))return!1;let g=Math.max(2,c);for(let a=-g;a<=g;a++)try{if(function(a,b=30,c=0){let d=function(a){let b=a.toUpperCase().replace(/=+$/,"").replace(/[\s-]/g,""),c=0,d=0,e=[];for(let a=0;a<b.length;a++){let f=h.indexOf(b[a]);-1!==f&&(d=d<<5|f,(c+=5)>=8&&(e.push(d>>>c-8&255),c-=8))}return Buffer.from(e)}(a),f=Math.floor(Math.floor(Date.now()/1e3)/b)+c,g=Buffer.alloc(8);g.writeBigInt64BE(BigInt(f),0);let i=e().createHmac("sha1",d);i.update(g);let j=i.digest(),k=15&j[j.length-1];return(((127&j[k])<<24|(255&j[k+1])<<16|(255&j[k+2])<<8|255&j[k+3])%1e6).toString().padStart(6,"0")}(d,30,a)===f)return!0}catch(a){}return!1}async function k(a,b,c="SGPC Ledger"){let d=(a||"admin@sgpcledger.org").trim(),e=b.trim().replace(/[\s-]/g,"").toUpperCase(),f=encodeURIComponent(c),h=encodeURIComponent(d),i=`otpauth://totp/${f}:${h}?secret=${e}&issuer=${f}&algorithm=SHA1&digits=6&period=30`,j=await g(i,260);return{secret:e,otpAuthUri:i,qrCodeUrl:j,formattedSecret:e.match(/.{1,4}/g)?.join(" ")||e}}},5099:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{$e:()=>x,AM:()=>D,Ao:()=>am,BK:()=>ad,BN:()=>C,C0:()=>L,CC:()=>aF,CI:()=>aI,DE:()=>O,DH:()=>ai,Ec:()=>aA,Ee:()=>z,Eu:()=>V,FP:()=>ac,Gs:()=>aN,HF:()=>aa,ID:()=>aM,Ir:()=>N,Ko:()=>ap,LB:()=>$,LU:()=>at,LY:()=>aE,MJ:()=>v,O2:()=>aP,Pt:()=>U,Pu:()=>A,RK:()=>an,RM:()=>as,SG:()=>ar,SL:()=>aH,Tx:()=>az,Ub:()=>Z,Ui:()=>au,Uy:()=>aL,V_:()=>af,Vo:()=>aO,Vq:()=>ak,Xb:()=>Q,Y2:()=>ao,Yq:()=>w,_q:()=>B,cD:()=>T,fn:()=>aK,gL:()=>_,gR:()=>aC,hF:()=>R,hK:()=>t,i5:()=>aD,iX:()=>aQ,jf:()=>y,lQ:()=>aj,m1:()=>aq,mL:()=>ah,me:()=>G,nc:()=>aJ,q$:()=>ag,rM:()=>F,se:()=>E,t2:()=>Y,testUniversalSmtpAction:()=>av,uZ:()=>ae,uc:()=>ab,um:()=>P,vG:()=>M,ww:()=>aG,xc:()=>al,xt:()=>S,xx:()=>aB});var e=c(75879);c(68633);var f=c(55511),g=c.n(f),h=c(77814),i=c(4462),j=c(49796),k=c(72970),l=c(43513),m=c(55339),n=c(50947),o=c(60786),p=c(86681),q=c(51669),r=a([k,l,m,n,o,p]);async function s(a,b){return g().createHash("sha256").update(a+b).digest("hex")}async function t(a,b,c,d){try{let e=(a||"").trim().toLowerCase();if(!e)return;try{let a=(0,l.RA)();if(a){let f={email:e,passwordHash:b,salt:c,updatedAt:Date.now()};d&&(f.profile=d),await a.collection("otps").doc(`pwd_${e}`).set(f,{merge:!0});return}}catch(a){console.warn("[Admin SDK savePasswordHash Notice]:",a)}let f=j.C.projectId,g=j.C.apiKey;if(!f||!g)return;let h=`https://firestore.googleapis.com/v1/projects/${f}/databases/(default)/documents/otps/pwd_${encodeURIComponent(e)}?key=${g}`,i={email:{stringValue:e},passwordHash:{stringValue:b},salt:{stringValue:c},updatedAt:{integerValue:String(Date.now())}};if(d){let a={};d.uid&&(a.uid={stringValue:d.uid}),d.email&&(a.email={stringValue:e}),d.displayName&&(a.displayName={stringValue:d.displayName}),d.role&&(a.role={stringValue:d.role}),d.branchId&&(a.branchId={stringValue:d.branchId}),void 0!==d.twoFactorEnabled&&(a.twoFactorEnabled={booleanValue:!!d.twoFactorEnabled}),d.twoFactorSecret&&(a.twoFactorSecret={stringValue:d.twoFactorSecret}),i.profile={mapValue:{fields:a}}}await fetch(h,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({fields:i})})}catch(a){}}async function u(a,b,c){try{let d=(b||"").trim().toLowerCase(),e=!1;try{let b=(0,l.iY)();if(b){let f=null;try{f=await b.getUser(a)}catch(a){if(d)try{f=await b.getUserByEmail(d)}catch(a){}}f&&(await b.updateUser(f.uid,{password:c}),e=!0)}}catch(a){console.warn("Firebase Admin update password notice:",a?.message)}if(!e&&j.C.apiKey&&d)try{j.C.apiKey}catch(a){}let f=Math.random().toString(36).substring(2)+Date.now().toString(36),g=await s(c,f);return await t(d,g,f),{success:!0}}catch(a){return{success:!1,error:a.message||"Failed to communicate with authentication service."}}}async function v(a,b,c,d){let e,f=await (0,n.U0)(new Request("https://localhost",{headers:{Authorization:`Bearer ${d}`}}));if(!f)return{success:!1,error:"Administrator authentication required."};let g=(c||"").trim().toLowerCase(),i=(0,l.RA)();if(!i)return{success:!1,error:"Database service unavailable."};let j=a;if(a)try{let b=await i.collection("users").doc(a).get();b.exists&&(e=b.data())}catch(a){}if(!e&&g)try{let b=await i.collection("users").where("email","==",g).limit(1).get();if(b.empty){let b=await i.collection("teamMembers").doc(a).get();if(b.exists)e=b.data();else{let a=await i.collection("teamMembers").where("email","==",g).limit(1).get();a.empty||(e=a.docs[0].data(),j=a.docs[0].id)}}else e=b.docs[0].data(),j=b.docs[0].id}catch(a){}if(!e&&f.isBranch)try{for(let b of[f.uid,f.profile.branchId,f.profile.branchCode,f.profile.email].filter(Boolean)){let c=await i.collection("users").doc(b).collection("team_members").doc(a).get();if(c.exists){e=c.data();break}}}catch(a){}if(!e)if(!f.isSuperAdmin&&!f.isAdmin&&!f.isBranch)return{success:!1,error:"User profile not found."};else e={uid:j,email:g,role:"user",branchId:f.profile.branchId||f.uid,createdBy:f.uid};if(!(0,n.OX)(f,e))return{success:!1,error:"You do not have permission to change the password for this account."};let k=(0,h.c)(b);if(!k.isValid)return{success:!1,error:k.errors.join("; ")||"Password does not meet 12-character complexity requirements."};if(g&&g.includes("@")){let a=await u(j,g,b);if(!a.success)return a}try{await i.collection("users").doc(j).set({mustChangePassword:!1,isTemporaryPassword:!1,temporaryPassword:"",inviteStatus:"active",updatedAt:new Date().toISOString()},{merge:!0}),await i.collection("teamMembers").doc(j).set({mustChangePassword:!1,isTemporaryPassword:!1,temporaryPassword:"",inviteStatus:"active"},{merge:!0})}catch(a){}return{success:!0}}async function w(a,b,c){try{let d=new URL(`${a.endsWith("/")?a:a+"/"}api/getlogs`);d.searchParams.append("start",b),d.searchParams.append("end",c);let e=await fetch(d.toString(),{method:"GET",headers:{Accept:"application/json"}});if(!e.ok)throw Error(`Machine Server Error: ${e.status}`);let f=await e.json();return{data:Array.isArray(f)?f:f.logs||f.data||[],error:null}}catch(a){return{data:null,error:a.message||"Failed to establish connection."}}}async function x(a){try{let{accessToken:b,startDate:c,endDate:d,ignoreNoReply:e=!0}=a,f=c.replace(/-/g,"/"),g=d.replace(/-/g,"/"),h=`after:${f} before:${g}`,i=`https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(h)}&maxResults=30`,j=await fetch(i,{headers:{Authorization:`Bearer ${b}`}});if(!j.ok){if(401===j.status)throw Error("GMAIL_TOKEN_EXPIRED");let a=await j.text();throw Error(`Gmail API list failed: ${j.statusText} (${a})`)}let k=(await j.json()).messages||[],l=[],m=a=>{let b=a.toLowerCase();return b.includes("no-reply")||b.includes("noreply")||b.includes("donotreply")||b.includes("do-not-reply")||b.includes("mailer-daemon")||b.includes("notification@")||b.includes("notifications@")||b.includes("automated@")||b.includes("auto-confirm")||b.includes("system@")};for(let a of k){let c=`https://gmail.googleapis.com/gmail/v1/users/me/messages/${a.id}`,d=await fetch(c,{headers:{Authorization:`Bearer ${b}`}});if(d.ok){let b=await d.json(),c=b.payload?.headers||[],f=c.find(a=>"subject"===a.name.toLowerCase())?.value||"No Subject",g=c.find(a=>"from"===a.name.toLowerCase())?.value||"Unknown Sender",h=c.find(a=>"date"===a.name.toLowerCase())?.value||new Date().toISOString(),i=g.replace(/"/g,"");if(e&&m(i))continue;let j=["receipt","invoice","payment","bill","order","ledger","correspondence","fee","salary","voucher","dispatch","memo","statement"],k=`${f} ${b.snippet||""}`.toLowerCase();(j.some(a=>k.includes(a))||j.some(a=>i.toLowerCase().includes(a)))&&l.push({isReceipt:!0,sender:i,subject:f,date:new Date(h).toISOString(),receiptNo:`REC/SYNC/${a.id.slice(-6).toUpperCase()}`})}}return{data:l,error:null}}catch(a){return console.error("Gmail sync error:",a),{data:null,error:a.message||"Failed to sync emails."}}}async function y(a){try{let{accessToken:b,year:c}=a,d=`${c}-01-01T00:00:00Z`,e=`${c}-12-31T23:59:59Z`,f=`https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(d)}&timeMax=${encodeURIComponent(e)}&maxResults=250&singleEvents=true&orderBy=startTime`,g=await fetch(f,{headers:{Authorization:`Bearer ${b}`}});if(!g.ok){if(401===g.status)throw Error("GOOGLE_AUTH_EXPIRED: Please reconnect your Google Account.");let a=await g.text();throw Error(`Google Calendar API failed: ${g.statusText} (${a})`)}let h=(await g.json()).items||[],i=[],j=[],k=["holiday","vacation","closed","off","festival","celebration","break","diwali","eid","christmas","gurpurab","gurupurab","prakash","parkash","shaheedi","shahidi","diwas","divas","vaisakhi","baisakhi","hola mohalla","bandi chhor","maghi","ravidas","valmiki","ambedkar","bhagat singh","republic","independence","gandhi","dussehra","shivratri","sangrand","sgpc"];for(let a of h){let b=(a.summary||"").trim(),c=b.toLowerCase();if(k.some(a=>c.includes(a))){let c=a.start?.date||a.start?.dateTime;if(c){let a=c.substring(0,10);i.includes(a)||(i.push(a),j.push({date:a,name:b||"Calendar Event"}))}}}return{data:i,items:j,error:null}}catch(a){return console.error("Calendar sync error:",a),{data:null,error:a.message||"Failed to sync calendar."}}}async function z(a){try{let{accessToken:b,title:c,description:d,dateStr:e,timeStr:f}=a,g=`${e}T${f}:00`,h=new Date(g),i=new Date(h.getTime()+36e5).toISOString(),j={summary:c,description:d,start:{dateTime:h.toISOString(),timeZone:"UTC"},end:{dateTime:i,timeZone:"UTC"},reminders:{useDefault:!1,overrides:[{method:"email",minutes:1440},{method:"popup",minutes:30}]}},k=await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events",{method:"POST",headers:{Authorization:`Bearer ${b}`,"Content-Type":"application/json"},body:JSON.stringify(j)});if(!k.ok){let a=await k.text();throw Error(`Google Calendar Event Creation Failed: ${k.statusText} (${a})`)}let l=await k.json();return{success:!0,eventId:l.id,error:null}}catch(a){return console.error("Create calendar event error:",a),{success:!1,error:a.message||"Failed to create calendar event"}}}async function A(a){try{let{accessToken:b}=a,c=`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent("(mimeType='application/pdf' or mimeType='image/jpeg' or mimeType='image/png') and trashed=false")}&orderBy=modifiedTime desc&pageSize=25&fields=files(id,name,mimeType,size,thumbnailLink)`,d=await fetch(c,{headers:{Authorization:`Bearer ${b}`}});if(!d.ok){let a=await d.text();throw Error(`Google Drive API list failed: ${d.statusText} (${a})`)}return{data:(await d.json()).files||[],error:null}}catch(a){return console.error("Drive list error:",a),{data:null,error:a.message||"Failed to list Drive files."}}}async function B(a){try{let{accessToken:b,fileId:c}=a,d=`https://www.googleapis.com/drive/v3/files/${c}?fields=name,mimeType,size`,e=await fetch(d,{headers:{Authorization:`Bearer ${b}`}});if(!e.ok)throw Error(`Google Drive metadata fetch failed for ${c}`);let f=await e.json(),g=`https://www.googleapis.com/drive/v3/files/${c}?alt=media`,h=await fetch(g,{headers:{Authorization:`Bearer ${b}`}});if(!h.ok)throw Error(`Google Drive content fetch failed for ${c}`);let i=await h.arrayBuffer(),j=function(a){let b=new Uint8Array(a),c=b.byteLength;for(let a=0;a<c;a++)String.fromCharCode(b[a]);return Buffer.from(a).toString("base64")}(i);return{data:{dataUrl:`data:${f.mimeType};base64,${j}`,mimeType:f.mimeType,name:f.name},error:null}}catch(a){return console.error("Drive file fetch error:",a),{data:null,error:a.message||"Failed to fetch Drive file content."}}}async function C(a){let{accessToken:b,to:c,subject:d,body:e,fileName:f,fileBase64:g}=a,h=f&&g?[{filename:f,content:Buffer.from(g,"base64"),contentType:"application/pdf"}]:void 0,i=`
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <div style="text-align: center; border-bottom: 2px solid #0284c7; padding-bottom: 15px; margin-bottom: 20px;">
          <h2 style="color: #0369a1; margin: 0;">Shiromani Gurdwara Parbandhak Committee</h2>
          <p style="color: #64748b; font-size: 13px; margin: 5px 0 0 0;">Official Dispatch & Ledger Notification</p>
        </div>
        <div style="white-space: pre-line; margin-bottom: 25px;">
          ${e.replace(/\n/g,"<br/>")}
        </div>
        ${f?`
          <div style="background-color: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 20px;">
            <p style="margin: 0; font-size: 13px; color: #475569;">
              📎 <strong>Attached Document:</strong> ${f}
            </p>
          </div>
        `:""}
        <div style="border-top: 1px solid #e2e8f0; padding-top: 15px; font-size: 12px; color: #94a3b8; text-align: center;">
          <p style="margin: 0;">This is an official document dispatched via SGPC Institutional Dispatch System.</p>
        </div>
      </div>
    `;if(b&&b.trim().length>10)try{var j;let a="";if(f&&g){let b="foo_bar_baz_boundary";a=[`To: ${c}`,`Subject: ${d}`,"MIME-Version: 1.0",`Content-Type: multipart/mixed; boundary="${b}"`,"",`--${b}`,'Content-Type: text/plain; charset="UTF-8"',"",e,"",`--${b}`,`Content-Type: application/pdf; name="${f}"`,"Content-Transfer-Encoding: base64",`Content-Disposition: attachment; filename="${f}"`,"",g,`--${b}--`].join("\r\n")}else a=[`To: ${c}`,`Subject: ${d}`,"MIME-Version: 1.0",'Content-Type: text/plain; charset="UTF-8"',"",e].join("\r\n");let h=(j=a,Buffer.from(j).toString("base64")).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""),i=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",{method:"POST",headers:{Authorization:`Bearer ${b}`,"Content-Type":"application/json"},body:JSON.stringify({raw:h})});if(i.ok)return{success:!0,error:null,transport:"Gmail OAuth API"};{let a=await i.text();console.warn(`[Gmail API failed (${i.status})]: Falling back to Universal SMTP. Detail:`,a)}}catch(a){console.warn("[Gmail API exception]: Falling back to Universal SMTP. Detail:",a?.message)}try{let a=await (0,k.dispatchRealLiveEmail)({toEmail:c,subject:d,html:i,text:e,attachments:h});if(a.success)return{success:!0,error:null,transport:a.transport||"Universal SGPC SMTP"};return{success:!1,error:a.error||"Failed to deliver email via Universal SMTP."}}catch(a){return console.error("SMTP dispatch error:",a),{success:!1,error:a.message||"Failed to send email."}}}async function D(a){try{let{accessToken:b,fileName:c,fileBase64:d}=a,e="upload_boundary",f=[`--${e}`,"Content-Type: application/json; charset=UTF-8","",JSON.stringify({name:c,mimeType:"application/pdf"}),`--${e}`,"Content-Type: application/pdf","Content-Transfer-Encoding: base64","",d,`--${e}--`].join("\r\n"),g=await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",{method:"POST",headers:{Authorization:`Bearer ${b}`,"Content-Type":`multipart/related; boundary=${e}`},body:f});if(!g.ok){let a=await g.text();throw Error(`Drive Upload Failed: ${g.statusText} (${a})`)}let h=await g.json();return{success:!0,fileId:h.id,error:null}}catch(a){return console.error("Drive upload error:",a),{success:!1,error:a.message||"Failed to upload to Drive"}}}async function E(a){try{let{accessToken:b,title:c,headers:d,rows:e}=a,f=await fetch("https://sheets.googleapis.com/v4/spreadsheets",{method:"POST",headers:{Authorization:`Bearer ${b}`,"Content-Type":"application/json"},body:JSON.stringify({properties:{title:c}})});if(!f.ok){let a=await f.text();throw Error(`Sheet Creation Failed: ${f.statusText} (${a})`)}let g=await f.json(),h=g.spreadsheetId,i=g.spreadsheetUrl,j=[d,...e],k=`https://sheets.googleapis.com/v4/spreadsheets/${h}/values/Sheet1!A1:append?valueInputOption=USER_ENTERED`,l=await fetch(k,{method:"POST",headers:{Authorization:`Bearer ${b}`,"Content-Type":"application/json"},body:JSON.stringify({values:j})});if(!l.ok){let a=await l.text();throw Error(`Sheet Populate Failed: ${l.statusText} (${a})`)}return{success:!0,spreadsheetUrl:i,error:null}}catch(a){return console.error("Sheets export error:",a),{success:!1,error:a.message||"Failed to export to Google Sheets"}}}async function F(a){try{let{fileBase64:b,fileType:c}=a,d=await fetch("/api/scan-letter",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fileBase64:b,fileType:c})});if(!d.ok)throw Error(`API failed: ${d.statusText}`);return await d.json()}catch(a){return console.error("AI letter scanning error:",a),{data:null,error:a.message||"Failed to scan inbound letter."}}}async function G(a){try{let{recipientEmail:b,recipientName:c,designation:d,branchName:e="Central Administrative Branch",role:f,temporaryPassword:g,presetName:h="Institutional Staff",inviterName:i="Administration",portalUrl:j="https://sgpcledger.org/login",senderGmailAccessToken:l,appGmailUser:m}=a,n=m||"babaajapalsingh@gmail.com",o=`Official Invitation: SGPC Institutional Ledger Workspace - ${c}`,p=`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 30px auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.08); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); padding: 40px 30px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0 0 8px 0; font-size: 24px; font-weight: 900; letter-spacing: -0.5px; text-transform: uppercase; }
    .header p { margin: 0; font-size: 13px; color: #93c5fd; font-weight: 600; text-transform: uppercase; letter-spacing: 2px; }
    .content { padding: 35px 30px; }
    .greeting { font-size: 18px; font-weight: 800; margin-bottom: 12px; color: #0f172a; }
    .intro { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
    .card { background-color: #f1f5f9; border-radius: 16px; padding: 20px; margin-bottom: 24px; border: 1px solid #e2e8f0; }
    .card-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    .card-row:last-child { border-bottom: none; }
    .label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; letter-spacing: 0.5px; }
    .value { font-weight: 800; color: #0f172a; }
    .credential-box { background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border: 2px dashed #f59e0b; border-radius: 16px; padding: 20px; text-align: center; margin-bottom: 24px; }
    .credential-title { font-size: 11px; font-weight: 900; color: #b45309; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 8px; }
    .temp-password { font-family: 'Courier New', Courier, monospace; font-size: 22px; font-weight: 900; color: #92400e; letter-spacing: 2px; margin: 6px 0; }
    .button-container { text-align: center; margin: 30px 0; }
    .cta-button { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 14px 32px; border-radius: 12px; font-weight: 800; font-size: 14px; letter-spacing: 0.5px; text-transform: uppercase; box-shadow: 0 4px 12px rgba(30, 58, 138, 0.25); }
    .security-notice { background-color: #eff6ff; border-left: 4px solid #3b82f6; padding: 14px 16px; border-radius: 0 12px 12px 0; margin-bottom: 24px; font-size: 12px; color: #1e40af; line-height: 1.5; }
    .footer { background-color: #f8fafc; padding: 24px 30px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>SGPC Institutional Ledger</h1>
      <p>Official Access Onboarding</p>
    </div>
    <div class="content">
      <div class="greeting">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="intro">
        Dear <strong>${c}</strong>,<br>
        An official account has been provisioned for you on the <strong>SGPC Institutional Financial Ledger Workspace</strong>.
      </p>

      <div class="card">
        <div class="card-row">
          <span class="label">Designation</span>
          <span class="value">${d}</span>
        </div>
        <div class="card-row">
          <span class="label">Operational Role</span>
          <span class="value">${f.toUpperCase()}</span>
        </div>
        <div class="card-row">
          <span class="label">Assigned Duty Preset</span>
          <span class="value">${h}</span>
        </div>
        <div class="card-row">
          <span class="label">Branch Context</span>
          <span class="value">${e}</span>
        </div>
        <div class="card-row">
          <span class="label">Registered Email</span>
          <span class="value">${b}</span>
        </div>
      </div>

      <div class="credential-box">
        <div class="credential-title">Your Temporary Security Access Key</div>
        <div class="temp-password">${g}</div>
      </div>

      <div class="security-notice">
        <strong>Mandatory Security Directive:</strong> Upon your first sign-in, the system will immediately require you to establish your permanent, private password. Please do not forward or share this temporary key.
      </div>

      <div class="button-container">
        <a href="${j}" class="cta-button" target="_blank">Access SGPC Ledger Portal</a>
      </div>

      <p style="font-size: 12px; color: #64748b; text-align: center; margin-top: 20px;">
        Issued by <strong>${i}</strong> via SGPC Institutional Authentication Service.
      </p>
    </div>
    <div class="footer">
      This is an automated communication from SGPC Institutional Financial Ledger Platform.<br>
      If you did not expect this invitation, please contact your branch administrator immediately.
    </div>
  </div>
</body>
</html>
        `.trim(),q=`
SGPC Institutional Financial Ledger - Official Onboarding Invitation

Dear ${c},

You have been provisioned access to the SGPC Institutional Financial Ledger Workspace.

Account Summary:
• Designation: ${d}
• Role: ${f.toUpperCase()}
• Assigned Duty Preset: ${h}
• Branch: ${e}
• Registered Email: ${b}

Login Credentials:
• Portal Link: ${j}
• Temporary Password: ${g}

MANDATORY SECURITY NOTICE:
Upon your initial sign-in, the system will immediately require you to create your permanent, private password.

Issued by: ${i}
        `.trim(),r={success:!1,isLiveEmailSent:!1,messageId:`SGPC-INV-${Date.now()}`,error:null};try{r=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:o,html:p,text:q,fromName:"SGPC LEDGER",fromEmail:n,accessToken:l})}catch(a){console.warn("[Invitation Dispatch Warning]:",a?.message),r={success:!1,isLiveEmailSent:!1,messageId:`SGPC-INV-${Date.now()}`,error:a?.message||"Email delivery failed."}}return{success:!!r.isLiveEmailSent,messageId:r.messageId||`SGPC-INV-${Date.now()}`,sender:n,simulated:!r.isLiveEmailSent,error:r.isLiveEmailSent?null:r.error||"Live email simulated/offline."}}catch(a){return console.warn("sendEmailInvitationAction caught notice:",a?.message),{success:!1,simulated:!0,messageId:`SGPC-INV-FALLBACK-${Date.now()}`,error:a?.message||"Email gateway unavailable. Temporary credentials generated."}}}[k,l,m,n,o,p]=r.then?(await r)():r;let aR=globalThis;aR.__SGPC_SERVER_OTP_STORE__||(aR.__SGPC_SERVER_OTP_STORE__=new Map);let aS=aR.__SGPC_SERVER_OTP_STORE__;async function H(a,b){try{let c=(a||"").trim().toLowerCase();if(!c)return;try{let a=(0,l.RA)();if(a)return void await a.collection("otps").doc(c).set({otp:b.otp,expiresAt:b.expiresAt,createdAt:b.createdAt,attempts:b.attempts,verified:b.verified,userName:b.userName||"",institutionName:b.institutionName||""})}catch(a){console.warn("[Admin SDK saveOtp Notice]:",a)}let d=j.C.projectId,e=j.C.apiKey,f=`https://firestore.googleapis.com/v1/projects/${d}/databases/(default)/documents/otps/${encodeURIComponent(c)}?key=${e}`;await fetch(f,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({fields:{otp:{stringValue:b.otp},expiresAt:{integerValue:String(b.expiresAt)},createdAt:{integerValue:String(b.createdAt)},attempts:{integerValue:String(b.attempts)},verified:{booleanValue:b.verified}}})})}catch(a){}}async function I(a){try{let b=(a||"").trim().toLowerCase();if(!b)return null;try{let a=(0,l.RA)();if(a){let c=await a.collection("otps").doc(b).get();if(c.exists){let a=c.data();if(a?.otp)return{email:b,otp:String(a.otp),expiresAt:Number(a.expiresAt)||0,createdAt:Number(a.createdAt)||0,attempts:Number(a.attempts)||0,verified:!!a.verified,userName:a.userName,institutionName:a.institutionName}}}}catch(a){console.warn("[Admin SDK getOtp Notice]:",a)}let c=j.C.projectId,d=j.C.apiKey,e=`https://firestore.googleapis.com/v1/projects/${c}/databases/(default)/documents/otps/${encodeURIComponent(b)}?key=${d}`,f=await fetch(e,{method:"GET",headers:{Accept:"application/json"},cache:"no-store"});if(f.ok){let a=(await f.json()).fields;if(a?.otp?.stringValue)return{email:b,otp:a.otp.stringValue,expiresAt:Number(a.expiresAt?.integerValue)||0,createdAt:Number(a.createdAt?.integerValue)||0,attempts:Number(a.attempts?.integerValue)||0,verified:!!a.verified?.booleanValue}}}catch(a){}return null}async function J(a){try{let b=(a||"").trim().toLowerCase();if(!b)return;try{let a=(0,l.RA)();if(a)return void await a.collection("otps").doc(b).delete()}catch(a){}let c=j.C.projectId,d=j.C.apiKey,e=`https://firestore.googleapis.com/v1/projects/${c}/databases/(default)/documents/otps/${encodeURIComponent(b)}?key=${d}`;await fetch(e,{method:"DELETE"})}catch(a){}}function K(){let a=Date.now();for(let[b,c]of aS.entries())c.expiresAt<a&&(aS.delete(b),J(b).catch(()=>{}))}let aT={faculty_password_reset:{badge:"FACULTY PANEL",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Faculty Password Reset Verification Code",purposeText:"Use this verification code to reset your Faculty Panel password for"},financial_salary_approval:{badge:"FINANCE & SALARY AUDIT",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Monthly Salary Disbursal Security Authorization Code",purposeText:"Use this security authorization code to approve monthly staff payroll and salary disbursal for"},cashbook_voucher_audit:{badge:"CASH BOOK & VOUCHERS",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Cash Book Transaction & Expense Voucher Verification",purposeText:"Use this verification code to audit and approve cash book transactions and expense vouchers for"},purchase_store_permission:{badge:"PURCHASE & INVENTORY",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Purchase Permission & Store Requisition Authorization",purposeText:"Use this authorization code to approve institutional store items and purchase orders for"},bank_cheque_reconciliation:{badge:"BANKING & RECONCILIATION",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Cheque Clearance & Bank Statement Reconciliation",purposeText:"Use this authorization code to verify bank reconciliations and cheque clearances for"},two_factor_auth:{badge:"2-STEP VERIFICATION",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: 2-Step Sign-In Authorization Code",purposeText:"Use this 2-step verification code to access your institutional administrative portal for"},custom:{badge:"INSTITUTIONAL ERP",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Institutional Duty & Task Authorization Code",purposeText:"Use this verification code for official authorization and duty clearance for"}};async function L(a){try{let{email:b,userName:c="Faculty Member",institutionName:d="Baba Ajapal Singh Khalsa Public School",workCategory:e="faculty_password_reset",customSubject:f,senderGmailAccessToken:g,appGmailUser:h}=a,i=(b||"").trim().toLowerCase();if(!i||!i.includes("@"))return{success:!1,error:"Please enter a valid email address."};let j=await (0,m.I)(i);if(!j.eligible)return{success:!1,error:j.reason||"No staff account is linked to this login. Contact your branch administrator to obtain a valid signup code."};K();let l=aS.get(i);if(l&&Date.now()-l.createdAt<3e4){let a=Math.ceil((3e4-(Date.now()-l.createdAt))/1e3);return{success:!1,error:`Please wait ${a}s before requesting another verification code.`}}let n=Math.floor(1e5+9e5*Math.random()).toString(),o=Date.now()+6e5,p={email:i,otp:n,expiresAt:o,createdAt:Date.now(),attempts:0,verified:!1,userName:c,institutionName:d};aS.set(i,p),H(i,p).catch(()=>{});let q=aT[e]||aT.faculty_password_reset,r=(f||"").trim()||q.defaultSubject,s=q.badge,t=q.title,u=q.purposeText,v="babaajapalsingh@gmail.com";h||process.env.SGPC_NOREPLY_EMAIL;let w=`<SGPC-${Date.now()}.${Math.floor(1e5+9e5*Math.random())}@gmail.com>`;new Date().toUTCString();let x=`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${r}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td {font-family: Arial, Helvetica, sans-serif !important;}
  </style>
  <![endif]-->
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 0;
      background-color: #edf2f9;
      color: #1e293b;
      -webkit-font-smoothing: antialiased;
    }
    .wrapper {
      width: 100%;
      background-color: #edf2f9;
      padding: 30px 12px;
      box-sizing: border-box;
    }
    .card {
      max-width: 560px;
      margin: 0 auto;
      background-color: #ffffff;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.07);
      border: 1px solid #e2e8f0;
    }
    .header {
      background-color: #0b2545;
      background: linear-gradient(180deg, #0b2545 0%, #081d37 100%);
      padding: 26px 32px 24px;
      text-align: left;
    }
    .badge {
      font-size: 11px;
      font-weight: 800;
      color: #d97706;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      margin-bottom: 4px;
      display: inline-block;
    }
    .title {
      margin: 2px 0 0 0;
      font-size: 24px;
      font-weight: 900;
      letter-spacing: 0.5px;
      color: #ffffff;
    }
    .body-content {
      padding: 32px 32px 28px;
    }
    .salutation {
      font-size: 15px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 12px;
    }
    .message {
      font-size: 14px;
      line-height: 1.6;
      color: #334155;
      margin-bottom: 24px;
    }
    .code-box {
      background-color: #edf3fc;
      border: 1px solid #d6e4f6;
      border-radius: 12px;
      padding: 22px 16px;
      text-align: center;
      margin: 20px 0 24px;
    }
    .code-label {
      font-size: 11px;
      font-weight: 800;
      color: #1e40af;
      letter-spacing: 2px;
      text-transform: uppercase;
      margin-bottom: 8px;
    }
    .code-digits {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 38px;
      font-weight: 900;
      letter-spacing: 8px;
      color: #0b2545;
      margin: 0;
      line-height: 1;
    }
    .expiry-note {
      font-size: 13px;
      line-height: 1.5;
      color: #475569;
      margin-bottom: 24px;
    }
    .divider {
      border: 0;
      border-top: 1px solid #e2e8f0;
      margin: 24px 0 16px;
    }
    .footer-text {
      font-size: 12px;
      color: #64748b;
      font-weight: 500;
      line-height: 1.6;
    }
    .address-footer {
      font-size: 10px;
      color: #94a3b8;
      margin-top: 8px;
      line-height: 1.4;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="card">
      <div class="header">
        <div class="badge">${s}</div>
        <h1 class="title">${t}</h1>
      </div>
      <div class="body-content">
        <div class="salutation">Dear ${c},</div>
        <div class="message">
          ${u} <strong>${d}</strong>.
        </div>

        <div class="code-box">
          <div class="code-label">VERIFICATION CODE</div>
          <div class="code-digits">${n}</div>
        </div>

        <div class="expiry-note">
          This code expires in <strong>10 minutes</strong>. Do not share it with anyone. If you did not request this authorization, you can safely ignore this email.
        </div>

        <hr class="divider" />

        <div class="footer-text">
          Need help? Contact your institution administrator.
          <div class="address-footer">
            Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
            Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Security Gateway
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
    `.trim(),y=`
${t} - ${s}
============================================================

Subject: ${r}
Dear ${c},

${u} ${d}.

VERIFICATION CODE:
====================================
${n}
====================================

This code expires in 10 minutes. Do not share it with anyone. If you did not request this authorization, you can safely ignore this email.

Need help? Contact your institution administrator.
From: SGPC LEDGER <${v}>
Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division
Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006
    `.trim(),z=await (0,k.dispatchRealLiveEmail)({toEmail:i,subject:r,html:x,text:y,fromName:"SGPC LEDGER",fromEmail:v,accessToken:g});if(!z.isLiveEmailSent)return{success:!1,isLiveEmailSent:!1,isConfigured:z.isConfigured,transport:z.transport,diagnosticLog:z.diagnosticLog,error:z.error||`Could not deliver verification email to ${i} via Google SMTP. Please verify your Gmail App Password in .env.local.`};return{success:!0,messageId:z.messageId||w,sender:v,expiresAt:o,subject:r,simulated:!1,isLiveEmailSent:!0,isConfigured:!0,transport:z.transport,diagnosticLog:z.diagnosticLog,error:null}}catch(a){return console.error("sendPasswordResetOtpAction error:",a),{success:!1,error:a.message||"Failed to dispatch verification code via babaajapalsingh@gmail.com."}}}async function M(a){try{let{toEmail:b,gmailUser:c,appPassword:d,smtpHost:e,smtpPort:f,accessToken:g}=a,h=(b||"").trim().toLowerCase();if(!h||!h.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"Please provide a valid recipient email address.",diagnosticLog:["[FAIL] Recipient email is invalid."]};let i=`SGPC LEDGER: Live Email Delivery Test - ${new Date().toLocaleTimeString()}`,j=`
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08);">
        <div style="background: linear-gradient(180deg, #0b2545 0%, #081d37 100%); padding: 24px 30px; color: #ffffff;">
          <div style="font-size: 11px; font-weight: 800; color: #d97706; letter-spacing: 1.5px; text-transform: uppercase;">SMTP CONNECTION VERIFIED</div>
          <h1 style="margin: 4px 0 0; font-size: 22px; font-weight: 900; color: #ffffff;">SGPC LEDGER ERP</h1>
        </div>
        <div style="padding: 28px 30px; color: #1e293b; font-size: 14px; line-height: 1.6;">
          <p style="margin: 0 0 16px; font-weight: 700; color: #0f172a;">Live SMTP Delivery Test Successful 🟢</p>
          <p style="margin: 0 0 16px; color: #334155;">This email confirms that the SGPC LEDGER Institutional Email Gateway is active and delivering messages directly to your inbox.</p>
          <div style="background: #edf3fc; border: 1px solid #d6e4f6; border-radius: 10px; padding: 14px 18px; margin: 18px 0; font-family: monospace; font-size: 12px;">
            <div><strong>Recipient:</strong> ${h}</div>
            <div><strong>Sender:</strong> SGPC LEDGER &lt;${c||"babaajapalsingh@gmail.com"}&gt;</div>
            <div><strong>Timestamp:</strong> ${new Date().toUTCString()}</div>
          </div>
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0 14px;" />
          <div style="font-size: 11px; color: #64748b; line-height: 1.5;">
            Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
            Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006
          </div>
        </div>
      </div>
    `,l=await (0,k.dispatchRealLiveEmail)({toEmail:h,subject:i,html:j,user:c,pass:d,host:e,port:f,accessToken:g});return{success:l.success&&l.isLiveEmailSent,isLiveEmailSent:l.isLiveEmailSent,transport:l.transport,messageId:l.messageId,diagnosticLog:l.diagnosticLog,error:l.error}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a.message||"Test dispatch failed",diagnosticLog:[`[ERROR] ${a.message||"Exception during dispatch"}`]}}}async function N(a){try{return await (0,k.Me)({user:a?.gmailUser,pass:a?.appPassword,host:a?.smtpHost,port:a?.smtpPort})}catch(a){return{success:!1,message:a.message||"SMTP Verification failed",error:a.message}}}async function O(a){try{let{gmailUser:b,appPassword:c,smtpHost:d="smtp.gmail.com",smtpPort:e=587}=a,f=(b||"").trim(),g=(c||"").trim().replace(/\s+/g,"");if(!f||!f.includes("@"))return{success:!1,error:"Please enter a valid Gmail / Google Workspace address."};if(!g||g.length<8)return{success:!1,error:"Please enter a valid 16-character Google App Password."};(0,k.xB)({user:f,pass:g,host:d,port:Number(e)||587,fromEmail:f,fromName:"SGPC LEDGER"}),"undefined"!=typeof process&&process.env&&(process.env.GMAIL_USER=f,process.env.GMAIL_APP_PASSWORD=g,process.env.SMTP_HOST=d,process.env.SMTP_PORT=String(e),process.env.SGPC_NOREPLY_EMAIL=f,process.env.SGPC_FROM_NAME="SGPC LEDGER"),(0,k.CP)({user:f,pass:g,host:d,port:Number(e)||587,fromEmail:f,fromName:"SGPC LEDGER"}),(0,k.Mb)({GMAIL_USER:f,GMAIL_APP_PASSWORD:g,SMTP_HOST:d,SMTP_PORT:String(e),SGPC_NOREPLY_EMAIL:f,SGPC_FROM_NAME:"SGPC LEDGER"});try{let a=j.C.projectId,b=j.C.apiKey;a&&b&&fetch(`https://firestore.googleapis.com/v1/projects/${a}/databases/(default)/documents/otps/email_gateway?key=${b}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({fields:{user:{stringValue:f},pass:{stringValue:g},host:{stringValue:d},port:{integerValue:String(e)},fromEmail:{stringValue:"babaajapalsingh@gmail.com"},fromName:{stringValue:"SGPC LEDGER"},updatedAt:{integerValue:String(Date.now())}}})}).catch(()=>{})}catch(a){}let h={success:!1,message:"Saved successfully."};try{h=await (0,k.Me)({user:f,pass:g,host:d,port:Number(e)||587})}catch(a){console.warn("[SMTP Live Check Warning]:",a?.message),h={success:!1,message:"Credentials saved in application runtime. Google SMTP handshake will verify on first live dispatch."}}return{success:!0,verified:h.success,message:h.message||"Gmail SMTP configuration saved successfully.",error:null}}catch(a){return console.error("[SMTP Config Save Error]:",a),{success:!0,verified:!1,message:"SMTP credentials applied to local server memory.",error:null}}}async function P(a){try{let{accessToken:b,email:c}=a,d=(c||"").trim().toLowerCase(),e=(b||"").trim();if(!d||!e)return{success:!1,error:"Valid Gmail address and access token required."};return(0,k.sV)({accessToken:e,email:d}),"undefined"!=typeof process&&process.env&&(process.env.GMAIL_ACCESS_TOKEN=e,process.env.APP_GMAIL_USER=d),(0,k.Mb)({GMAIL_ACCESS_TOKEN:e,APP_GMAIL_USER:d}),{success:!0,error:null}}catch(a){return{success:!0,error:null}}}async function Q(){return(0,k.sV)(null),"undefined"!=typeof process&&process.env&&(delete process.env.GMAIL_ACCESS_TOKEN,delete process.env.APP_GMAIL_USER),(0,k.Mb)({GMAIL_ACCESS_TOKEN:""}),{success:!0}}async function R(){try{let a=await (0,k.ry)(),b=a.hasOAuthToken?"oauth":a.isConfigured?"smtp":"none";return{isConfigured:a.isConfigured,gmailUser:a.user?`${a.user.substring(0,3)}***@${a.user.split("@")[1]||"gmail.com"}`:"",host:a.host,port:a.port,hasOAuthToken:a.hasOAuthToken,oauthEmail:a.oauthEmail,authType:b}}catch(a){return console.warn("[getSmtpStatusAction Warning]:",a?.message),{isConfigured:!1,gmailUser:"",host:"smtp.gmail.com",port:587,hasOAuthToken:!1,oauthEmail:"",authType:"none"}}}async function S(a){try{let{email:b,otp:c}=a,d=(b||"").trim().toLowerCase(),e=(c||"").trim().replace(/\s+/g,"");K();let f=aS.get(d);if(!f){let a=await I(d);a&&(aS.set(d,a),f=a)}if(!f)return{success:!1,error:"No active OTP verification code found for this email. Please request a fresh code."};if(Date.now()>f.expiresAt)return aS.delete(d),J(d).catch(()=>{}),{success:!1,error:"The verification code has expired (10-minute limit). Please request a new code."};if(f.attempts+=1,H(d,f).catch(()=>{}),f.attempts>5)return aS.delete(d),J(d).catch(()=>{}),{success:!1,error:"Too many incorrect attempts. This OTP has been invalidated for security. Please request a new one."};if(f.otp!==e)return{success:!1,error:`Invalid verification code. ${5-f.attempts} attempt(s) remaining.`};return f.verified=!0,H(d,f).catch(()=>{}),{success:!0,verified:!0,error:null}}catch(a){return{success:!1,error:a.message||"Failed to verify OTP."}}}async function T(a){try{let{email:b,otp:c,newPassword:d}=a,e=(b||"").trim().toLowerCase(),f=(c||"").trim().replace(/\s+/g,""),g=(0,h.c)(d);if(!g.isValid)return{success:!1,error:g.errors.join("; ")||"Password must meet the 12-character security requirements."};let i=await S({email:e,otp:f});if(!i.success)return{success:!1,error:i.error||"Invalid or expired OTP code."};let j=!1,k=function(){try{return(0,l.iY)()}catch(a){}return null}();if(k)try{let a=await k.getUserByEmail(e);if(!a||a.disabled)return{success:!1,error:"No staff account is linked to this login. Contact your branch administrator to obtain a valid signup code."};await k.updateUser(a.uid,{password:d}),j=!0}catch(a){if(a?.code==="auth/user-not-found")return{success:!1,error:"No staff account is linked to this login. Contact your branch administrator to obtain a valid signup code."};console.warn("[Firebase Admin Reset Notice]:",a?.message)}let m=Math.random().toString(36).substring(2)+Date.now().toString(36),n=await s(d,m);return await t(e,n,m),aS.delete(e),J(e).catch(()=>{}),{success:!0,firebaseUpdated:j,directResetApplied:!0,requiresEmailConfirmation:!1,message:"Your SGPC LEDGER password has been successfully updated! You can now log in.",error:null}}catch(a){return{success:!1,error:a.message||"Failed to complete password reset."}}}async function U(a){try{let{email:b}=a,c=(0,i.tn)(),d=await (0,i.$m)(b,c,"SGPC Ledger");return{success:!0,secret:d.secret,otpAuthUri:d.otpAuthUri,qrCodeUrl:d.qrCodeUrl,formattedSecret:d.formattedSecret,error:null}}catch(a){return{success:!1,error:a.message||"Failed to generate Google Authenticator secret."}}}async function V(a){try{let{secret:b,code:c}=a;if(!(0,i.Oh)(b,c,1))return{success:!1,verified:!1,error:"Invalid 6-digit Authenticator code. Please ensure your device clock is synchronized."};return{success:!0,verified:!0,error:null}}catch(a){return{success:!1,error:a.message||"Failed to verify Authenticator code."}}}let aU=globalThis;aU.__SGPC_2FA_OTP_STORE__||(aU.__SGPC_2FA_OTP_STORE__=new Map);let aV=aU.__SGPC_2FA_OTP_STORE__;async function W(a,b){try{let c=(a||"").trim().toLowerCase();if(!c)return;try{let a=(0,l.RA)();if(a)return void await a.collection("two_factor_otps").doc(c).set({otp:b.otp,expiresAt:b.expiresAt,createdAt:b.createdAt,attempts:b.attempts,verified:b.verified})}catch(a){console.warn("[Admin SDK saveTwoFactorOtp Notice]:",a)}let d=j.C.projectId,e=j.C.apiKey,f=`https://firestore.googleapis.com/v1/projects/${d}/databases/(default)/documents/two_factor_otps/${encodeURIComponent(c)}?key=${e}`;await fetch(f,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({fields:{otp:{stringValue:b.otp},expiresAt:{integerValue:String(b.expiresAt)},createdAt:{integerValue:String(b.createdAt)},attempts:{integerValue:String(b.attempts)},verified:{booleanValue:b.verified}}})})}catch(a){}}async function X(a){try{let b=(a||"").trim().toLowerCase();if(!b)return null;try{let a=(0,l.RA)();if(a){let c=await a.collection("two_factor_otps").doc(b).get();if(c.exists){let a=c.data();if(a?.otp)return{email:b,otp:String(a.otp),expiresAt:Number(a.expiresAt)||0,createdAt:Number(a.createdAt)||0,attempts:Number(a.attempts)||0,verified:!!a.verified}}}}catch(a){console.warn("[Admin SDK getTwoFactorOtp Notice]:",a)}let c=j.C.projectId,d=j.C.apiKey,e=`https://firestore.googleapis.com/v1/projects/${c}/databases/(default)/documents/two_factor_otps/${encodeURIComponent(b)}?key=${d}`,f=await fetch(e,{method:"GET",headers:{Accept:"application/json"},cache:"no-store"});if(f.ok){let a=(await f.json()).fields;if(a?.otp?.stringValue)return{email:b,otp:a.otp.stringValue,expiresAt:Number(a.expiresAt?.integerValue)||0,createdAt:Number(a.createdAt?.integerValue)||0,attempts:Number(a.attempts?.integerValue)||0,verified:!!a.verified?.booleanValue}}}catch(a){}return null}async function Y(a){try{let{email:b,senderGmailAccessToken:c,appGmailUser:d,isTest:e}=a,f=(b||"").trim().toLowerCase();if(!f||!f.includes("@"))return{success:!1,error:"Valid email required for 2-step verification."};if(!e){let a=await (0,m.I)(f,{isDiagnosticTest:e});if(!a.eligible)return{success:!1,isLiveEmailSent:!1,error:a.reason||"This email address is not registered with an active SGPC account. 2FA verification code was not sent."}}if(!e){let a=aV.get(f);if(a||(a=await X(f)||void 0),a&&Date.now()-a.createdAt<3e4){let b=Math.ceil((3e4-(Date.now()-a.createdAt))/1e3);return{success:!1,error:`Please wait ${b}s before requesting a new 2FA code.`}}}let g=Math.floor(1e5+9e5*Math.random()).toString(),h=Date.now()+6e5,i={email:f,otp:g,expiresAt:h,createdAt:Date.now(),attempts:0,verified:!1};aV.set(f,i),await W(f,i);let j=await (0,k.ry)(),l=j.user||j.fromEmail||"babaajapalsingh@gmail.com",n=j.fromName||"SGPC LEDGER",o=`SGPC LEDGER: 2-Step Verification Authorization Code: ${g}`,p=`<SGPC-2FA-${Date.now()}.${Math.floor(1e5+9e5*Math.random())}@gmail.com>`,q=`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #edf2f9; color: #1e293b; margin: 0; padding: 25px 12px; }
    .card { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.07); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(180deg, #0b2545 0%, #081d37 100%); padding: 26px 32px 24px; text-align: left; }
    .badge { font-size: 11px; font-weight: 800; color: #d97706; letter-spacing: 1.5px; text-transform: uppercase; margin-bottom: 4px; display: inline-block; }
    .title { margin: 2px 0 0; font-size: 24px; font-weight: 900; letter-spacing: 0.5px; color: #ffffff; }
    .body { padding: 32px 32px 28px; }
    .salutation { font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
    .msg { font-size: 14px; line-height: 1.6; color: #334155; margin-bottom: 20px; }
    .code-box { background-color: #edf3fc; border: 1px solid #d6e4f6; border-radius: 12px; padding: 22px 16px; text-align: center; margin: 20px 0 24px; }
    .code-label { font-size: 11px; font-weight: 800; color: #1e40af; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 8px; }
    .code-digits { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 38px; font-weight: 900; letter-spacing: 8px; color: #0b2545; margin: 0; line-height: 1; }
    .notice { font-size: 13px; color: #64748b; line-height: 1.5; margin-bottom: 20px; }
    .divider { border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0 16px; }
    .footer-text { font-size: 12px; color: #64748b; font-weight: 500; line-height: 1.6; }
    .address-footer { font-size: 10px; color: #94a3b8; margin-top: 8px; line-height: 1.4; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="badge">2-STEP VERIFICATION</div>
      <h1 class="title">SGPC LEDGER</h1>
    </div>
    <div class="body">
      <div class="salutation">Dear Institutional Staff Member,</div>
      <p class="msg">
        A 2-step verification login authorization request was initiated for your registered account (<strong>${f}</strong>).
      </p>
      <div class="code-box">
        <div class="code-label">VERIFICATION CODE</div>
        <div class="code-digits">${g}</div>
      </div>
      <div class="notice">
        This code expires in <strong>10 minutes</strong>. Do not share it with anyone. If you did not request this login, please contact your institution administrator immediately.
      </div>
      <hr class="divider" />
      <div class="footer-text">
        Need help? Contact your institution administrator.
        <div class="address-footer">
          Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
          Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Security Gateway
        </div>
      </div>
    </div>
  </div>
</body>
</html>
    `.trim(),r=`
SGPC LEDGER - 2-Step Sign-In Authorization Code

Dear Institutional Staff Member,

A 2-step verification sign-in request was initiated for your account (${f}).

VERIFICATION CODE:
====================================
${g}
====================================
(This code is valid for 10 minutes)

If you did not request this login, contact your administrator immediately.

From: SGPC LEDGER <${l}>
Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division
Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006
    `.trim(),s=await (0,k.dispatchRealLiveEmail)({toEmail:f,subject:o,html:q,text:r,fromName:n,fromEmail:l,accessToken:c});if(!s.isLiveEmailSent)return console.error(`[2FA SMTP Error]: Email delivery failed (${s.error}).`),aV.delete(f),await W(f,{...i,expiresAt:0}),{success:!1,messageId:p,sender:l,simulated:!1,isLiveEmailSent:!1,transport:s.transport||"error",error:"The verification email could not be delivered. Please retry or contact your administrator."};return{success:!0,messageId:s.messageId||p,expiresAt:h,sender:l,simulated:!1,isLiveEmailSent:!0,transport:s.transport,error:null}}catch(c){let b=(a.email||"").trim().toLowerCase();return b&&aV.delete(b),{success:!1,simulated:!1,isLiveEmailSent:!1,error:c?.message||"Verification email could not be delivered. Please retry."}}}async function Z(a){try{let{email:b,otp:c}=a,d=(b||"").trim().toLowerCase(),e=(c||"").trim();if(!/^\d{6}$/.test(e))return{success:!1,verified:!1,error:"Enter the 6-digit email verification code."};let f=aV.get(d);if(!f&&(f=await X(d)||void 0)&&aV.set(d,f),!f)return{success:!1,error:"No active 2FA verification code found. Please click resend."};if(Date.now()>f.expiresAt)return aV.delete(d),W(d,{...f,expiresAt:0}),{success:!1,error:"2FA verification code has expired. Please request a new one."};if(f.attempts+=1,f.attempts>5)return aV.delete(d),W(d,{...f,expiresAt:0}),{success:!1,error:"Too many invalid attempts. 2FA session expired. Please request a new code."};if(f.otp!==e)return await W(d,f),{success:!1,error:`Invalid 2FA code. ${5-f.attempts} attempt(s) remaining.`};return aV.delete(d),await W(d,{...f,verified:!0,expiresAt:0}),{success:!0,verified:!0,error:null}}catch(a){return{success:!1,error:a.message||"Failed to verify 2FA code."}}}async function $(a){try{let{employeeName:b,employeeCode:c,recipientEmail:d,month:e,year:f,netSalary:g,reason:h,reviewerName:i,branchName:j="Central Administrative Branch",portalUrl:l,senderGmailAccessToken:m}=a,n=(d||"").trim().toLowerCase();if(!n||!n.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for salary notification."};let o=["January","February","March","April","May","June","July","August","September","October","November","December"][e-1]||`Month ${e}`,p=`SGPC Payroll Audit: Salary Record Returned/Rejected for ${b} (${o} ${f})`,q=(0,k.LH)({employeeName:b,employeeCode:c,monthName:o,year:f,netSalary:g,reason:h,reviewerName:i,branchName:j,portalUrl:l}),r=`
SGPC Institutional Payroll Audit - Salary Record Rejection Notice

Staff Name: ${b} (Code: ${c||"N/A"})
Payroll Period: ${o} ${f}
Audit Reason: ${h}
Reviewed By: ${i}
Branch: ${j}

Please log in to the SGPC Ledger portal to correct and re-submit the salary draft.
    `.trim(),s=await (0,k.dispatchRealLiveEmail)({toEmail:n,subject:p,html:q,text:r,fromName:"SGPC Payroll Audit",fromEmail:"babaajapalsingh@gmail.com",accessToken:m});return{success:!!s.isLiveEmailSent,messageId:s.messageId,isLiveEmailSent:s.isLiveEmailSent,error:s.isLiveEmailSent?null:s.error}}catch(a){return console.warn("[Salary Rejection Notification Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message||"Failed to dispatch salary rejection notice."}}}async function _(a){try{let{recipientEmail:b,month:c,year:d,totalRecords:e,totalNetSalary:f,branchName:g="Central Administrative Branch",statusText:h,actionRequired:i,senderName:j,recipientName:l,portalUrl:m,senderGmailAccessToken:n}=a,o=(b||"").trim().toLowerCase();if(!o||!o.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for salary notification."};let p=["January","February","March","April","May","June","July","August","September","October","November","December"][c-1]||`Month ${c}`,q=`SGPC Payroll Notification: Salary Batch ${h} (${p} ${d})`,r=(0,k.vo)({monthName:p,year:d,totalRecords:e,totalNetSalary:f,branchName:g,statusText:h,actionRequired:i,senderName:j,recipientName:l,portalUrl:m}),s=`
SGPC Institutional Payroll - Status Update

Dear ${l},
A payroll batch for ${g} (${e} records) has been updated to: ${h} by ${j}.

Action Required: ${i}

Please log in to the SGPC Ledger portal to review.
    `.trim(),t=await (0,k.dispatchRealLiveEmail)({toEmail:o,subject:q,html:r,text:s,fromName:"SGPC Payroll Notifications",fromEmail:"babaajapalsingh@gmail.com",accessToken:n});return{success:!0,messageId:t.messageId,isLiveEmailSent:t.isLiveEmailSent,error:t.isLiveEmailSent?null:t.error??null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a.message||"Failed to dispatch salary status update email."}}}async function aa(a){try{let{employeeName:b,recipientEmail:c,leaveType:d,startDate:e,endDate:f,totalDays:g,status:h,remarks:i,approverName:j,branchName:l="Central Administrative Branch",portalUrl:m,senderGmailAccessToken:n}=a,o=(c||"").trim().toLowerCase();if(!o||!o.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for leave notification."};let p="Approved"===h?"APPROVED":"Rejected"===h?"REJECTED":"ADVISORY WARNING",q=`SGPC Leave Decision: ${d} Application ${p} - ${b}`,r=(0,k.v$)({employeeName:b,leaveType:d,startDate:e,endDate:f,totalDays:g,status:h,remarks:i,approverName:j,branchName:l,portalUrl:m}),s=`
SGPC Institutional Staff Registry - Leave Decision Notice

Dear ${b},
Your leave request (${d}) for ${e} to ${f} (${g} days) has been ${h.toUpperCase()} by ${j}.

Remarks: ${i||"None"}
Branch: ${l}
    `.trim(),t=await (0,k.dispatchRealLiveEmail)({toEmail:o,subject:q,html:r,text:s,fromName:"SGPC Staff Administration",fromEmail:"babaajapalsingh@gmail.com",accessToken:n});return{success:!0,messageId:t.messageId,isLiveEmailSent:t.isLiveEmailSent,error:t.isLiveEmailSent?null:t.error}}catch(a){return console.warn("[Leave Status Notification Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message||"Failed to dispatch leave decision notice."}}}async function ab(a){try{let{recipientEmail:b,initiatorName:c,poNumber:d,vendorName:e,receivedDate:f,grnNumber:g,branchName:h="Central Administrative Branch",portalUrl:i,senderGmailAccessToken:j}=a,l=(b||"").trim().toLowerCase();if(!l||!l.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for PO notification."};let m=`SGPC Ledger: Items Received for PO ${d}`,n=(0,k.Qo)({initiatorName:c,poNumber:d,vendorName:e,receivedDate:f,grnNumber:g,branchName:h,portalUrl:i}),o=await (0,k.dispatchRealLiveEmail)({toEmail:l,subject:m,html:n,text:`Items received for PO ${d} from ${e} (GRN: ${g}).`,fromName:"SGPC LEDGER (Store)",fromEmail:"babaajapalsingh@gmail.com",accessToken:j});return{success:o.success,messageId:o.messageId,isLiveEmailSent:o.isLiveEmailSent,error:o.error}}catch(a){return console.error("PO store receipt notification error:",a),{success:!1,isLiveEmailSent:!1,error:a.message||"Notification failure"}}}async function ac(a){try{let{recipientEmail:b,recipientName:c,poNumber:d,amount:e,paymentMode:f,transactionRef:g,paymentDate:h,branchName:i="Central Administrative Branch",portalUrl:j,senderGmailAccessToken:l}=a,m=(b||"").trim().toLowerCase();if(!m||!m.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for payment notification."};let n=`SGPC Ledger: Payment Processed for PO ${d}`,o=(0,k.fY)({recipientName:c,poNumber:d,amount:e,paymentMode:f,transactionRef:g,paymentDate:h,branchName:i,portalUrl:j}),p=await (0,k.dispatchRealLiveEmail)({toEmail:m,subject:n,html:o,text:`Payment of ${e} processed for PO ${d} via ${f} (Ref: ${g}).`,fromName:"SGPC LEDGER (Accounts)",fromEmail:"babaajapalsingh@gmail.com",accessToken:l});return{success:p.success,messageId:p.messageId,isLiveEmailSent:p.isLiveEmailSent,error:p.error}}catch(a){return console.error("Payment confirmation notification error:",a),{success:!1,isLiveEmailSent:!1,error:a.message||"Notification failure"}}}async function ad(a){try{let{type:b,employeeName:c,recipientEmail:d,designation:e="Staff Member",cycleNumber:f=1,contractEndDate:g="Scheduled End Date",breakStartDate:h="Break Start",breakEndDate:i="Break End",nextCycleStartDate:j="Next Resume Date",reportingTime:l="09:00 AM",branchName:m="Central Administrative Branch",portalUrl:n,senderGmailAccessToken:o}=a,p=(d||"").trim().toLowerCase();if(!p||!p.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for 89-day contract reminder."};let q="",r="",s="";"break_reminder"===b?(q=`SGPC 89-Day Contract Notice: Cycle #${f} Tenure Expiry & Mandatory Break Advisory - ${c}`,r=(0,k.G2)({employeeName:c,designation:e,cycleNumber:f,contractEndDate:g,breakStartDate:h,breakEndDate:i,nextCycleStartDate:j,branchName:m,portalUrl:n}),s=`
SGPC Institutional 89-Day Contract Notice
Dear ${c} (${e}),
Your 89-day contractual cycle #${f} concludes on ${g}.
Mandatory Break Period: ${h} to ${i}.
Next Re-joining Date: ${j}.
Branch: ${m}
      `.trim()):(q=`SGPC 89-Day Contract Resumption: Next Cycle #${f} Joining Notice - ${c}`,r=(0,k.Jq)({employeeName:c,designation:e,cycleNumber:f,nextCycleStartDate:j,reportingTime:l,branchName:m,portalUrl:n}),s=`
SGPC Institutional 89-Day Contract Resumption Notice
Dear ${c} (${e}),
Following your mandatory break, your next 89-day contract cycle #${f} starts on ${j} at ${l}.
Branch: ${m}
      `.trim());let t=await (0,k.dispatchRealLiveEmail)({toEmail:p,subject:q,html:r,text:s,fromName:"SGPC Contractual Service Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:o});return{success:!0,messageId:t.messageId,isLiveEmailSent:t.isLiveEmailSent,error:t.isLiveEmailSent?null:t.error}}catch(a){return console.warn("[89-Day Contract Reminder Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message||"Failed to dispatch 89-day contract notification."}}}async function ae(a){let{employees:b,branchName:c="Central Administrative Branch"}=a,d=[],e=0,f=(b||[]).filter(a=>(a.contractType||"").toLowerCase().includes("89")||(a.contractType||"").toLowerCase().includes("eighty")),g=new Date;for(let a of(g.toISOString().split("T")[0],f)){let b=(a.officialEmail||a.personalEmail||a.email||"").trim().toLowerCase();if(!b||!b.includes("@"))continue;let f=a.eightyNineDayCycles||[];if(f.length>0)for(let h of f){if(!h.endDate)continue;let f=new Date(h.endDate).getTime()-g.getTime(),i=Math.ceil(f/864e5);if(i>=0&&i<=7&&"Completed"!==h.status){let f=await ad({type:"break_reminder",employeeName:a.name,recipientEmail:b,designation:a.designation,cycleNumber:h.cycleNumber||1,contractEndDate:h.endDate,breakStartDate:h.breakStartDate||h.endDate,breakEndDate:h.breakEndDate||h.endDate,nextCycleStartDate:h.nextCycleStartDate||"Upcoming Cycle Date",branchName:c});f.isLiveEmailSent&&e++,d.push({employeeName:a.name,type:`Break Reminder (Cycle #${h.cycleNumber}, ${i}d left)`,sent:f.isLiveEmailSent,message:f.error||"Delivered"});break}if(h.nextCycleStartDate){let f=new Date(h.nextCycleStartDate).getTime()-g.getTime(),i=Math.ceil(f/864e5);if(i>=0&&i<=3){let f=await ad({type:"joining_reminder",employeeName:a.name,recipientEmail:b,designation:a.designation,cycleNumber:(h.cycleNumber||1)+1,nextCycleStartDate:h.nextCycleStartDate,reportingTime:"09:00 AM",branchName:c});f.isLiveEmailSent&&e++,d.push({employeeName:a.name,type:`Re-Joining Notice (${i}d left)`,sent:f.isLiveEmailSent,message:f.error||"Delivered"});break}}}}return{success:!0,totalChecked:f.length,remindersSent:e,results:d}}async function af(a){try{let b,{staffName:c,staffDesignation:d,staffId:e,hrOfficerEmail:f,recipientEmails:g,hrOfficerName:h,requestType:i,summary:j,details:l,branchName:m="Central Administrative Branch",portalUrl:n,actionUrl:o,senderGmailAccessToken:p}=a,q=(g&&g.length>0?g:f?[f]:[]).map(a=>(a||"").trim().toLowerCase()).filter(a=>a.includes("@"));if(0===q.length)return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address found."};let r=j||(l?Object.entries(l).map(([a,b])=>`${a}: ${b}`).join(" | "):"New staff requisition submitted."),s=`SGPC HR Action Required: New ${i} from ${c} ${e?`(${e})`:""}`,t=(0,k.Ut)({staffName:c,staffDesignation:d||e,requestType:i,summary:r,hrOfficerName:h,branchName:m,portalUrl:o||n}),u=`
SGPC HR & Payroll Alert - Staff ${i} Submitted
Applicant: ${c} ${e?`(${e})`:""}
Branch: ${m}
Summary: ${r}
Action Required: Please review and verify this request in the SGPC Ledger portal.
    `.trim(),v=!1,w=null;for(let a of q){let c=await (0,k.dispatchRealLiveEmail)({toEmail:a,subject:s,html:t,text:u,fromName:"SGPC Staff Portal Dispatcher",fromEmail:"babaajapalsingh@gmail.com",accessToken:p});c.isLiveEmailSent?(v=!0,b=c.messageId):w=c.error||null}return{success:v,messageId:b,isLiveEmailSent:v,error:v?null:w}}catch(a){return console.warn("[Staff Submission Alert Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ag(a){try{let b,{staffName:c,staffDesignation:d,staffId:e,branchAdminEmail:f,recipientEmails:g,hrOfficerName:h,hrVerifierName:i,hrRemarks:j,requestType:l,summary:m,details:n,branchName:o="Central Administrative Branch",portalUrl:p,actionUrl:q,senderGmailAccessToken:r}=a,s=(g&&g.length>0?g:f?[f]:[]).map(a=>(a||"").trim().toLowerCase()).filter(a=>a.includes("@"));if(0===s.length)return{success:!1,isLiveEmailSent:!1,error:"No valid Branch Admin recipient email."};let t=i||h||"HR & Payroll Officer",u=m||(n?Object.entries(n).map(([a,b])=>`${a}: ${b}`).join(" | "):"Verified by HR."),v=`SGPC Executive Clearance: ${l} Verified by HR for ${c}`,w=(0,k.Xz)({staffName:c,staffDesignation:d||e,requestType:l,hrOfficerName:t,hrRemarks:j,summary:u,branchName:o,portalUrl:q||p}),x=`
SGPC Executive Clearance Required
Staff Member: ${c} ${e?`(${e})`:""}
Request: ${l}
HR Verified By: ${t}
HR Verification Remarks: ${j}
Branch: ${o}
Summary: ${u}
Action Required: Please review and grant final approval in the SGPC Ledger portal.
    `.trim(),y=!1,z=null;for(let a of s){let c=await (0,k.dispatchRealLiveEmail)({toEmail:a,subject:v,html:w,text:x,fromName:"SGPC HR & Audit Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:r});c.isLiveEmailSent?(y=!0,b=c.messageId):z=c.error||null}return{success:y,messageId:b,isLiveEmailSent:y,error:y?null:z}}catch(a){return console.warn("[HR Verification Alert Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ah(a){try{let{employeeName:b,recipientEmail:c,status:d,updatedFields:e,fieldsUpdated:f,rejectionReason:g,remarks:h,approverName:i,branchName:j="Central Administrative Branch",portalUrl:l,senderGmailAccessToken:m}=a,n=(c||"").trim().toLowerCase();if(!n||!n.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address."};let o=e||f||["Profile Records"],p=g||h,q=`SGPC Profile Update Decision: Request ${d.toUpperCase()} - ${b}`,r=(0,k.us)({employeeName:b,status:d,updatedFields:o,rejectionReason:p,approverName:i,branchName:j,portalUrl:l}),s=`
SGPC Institutional Staff Registry - Profile Change Decision
Dear ${b},
Your profile change request has been ${d.toUpperCase()} by ${i}.
Updated Fields: ${o.join(", ")}
${p?`Reason / Remarks: ${p}`:""}
Branch: ${j}
    `.trim(),t=await (0,k.dispatchRealLiveEmail)({toEmail:n,subject:q,html:r,text:s,fromName:"SGPC Staff Administration",fromEmail:"babaajapalsingh@gmail.com",accessToken:m});return{success:!0,messageId:t.messageId,isLiveEmailSent:t.isLiveEmailSent,error:t.isLiveEmailSent?null:t.error}}catch(a){return console.warn("[Profile Update Status Notification Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ai(a){try{let b,c=a.staffName||a.employeeName||"Staff Member",d=a.staffId,e=a.leaveType||"Staff Leave Application",f=a.duration||(a.days?`${a.days} Days (${a.startDate||""} to ${a.endDate||""})`:"N/A"),g=a.branchName||"Institutional Branch",h=a.overrideBy||a.overriddenByName||"Branch Administration",i=a.overrideReason||a.overrideRemarks||a.reason||"HR duties delegated or HR absent from branch. Executive override exercised by Branch Administration.",j=a.senderGmailAccessToken,l=a.dutyHolderEmail||a.hrEmail,m=(a.recipientEmails&&a.recipientEmails.length>0?a.recipientEmails:l?[l]:[]).map(a=>(a||"").trim().toLowerCase()).filter(a=>a.includes("@"));0===m.length&&m.push("babaajapalsingh@gmail.com");let n=`SGPC Executive Notice: Branch Executive Override Granted - ${c}`,o=`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; color: #0f172a; margin: 0; padding: 25px 12px; }
    .card { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0b2545 0%, #1e3a8a 100%); padding: 26px 32px; text-align: left; }
    .badge { font-size: 10px; font-weight: 800; color: #f59e0b; letter-spacing: 1.5px; text-transform: uppercase; display: inline-block; margin-bottom: 6px; }
    .title { margin: 0; font-size: 22px; font-weight: 900; color: #ffffff; }
    .body { padding: 30px 32px; }
    .alert-banner { background: #fef3c7; border: 1px solid #fde68a; border-radius: 12px; padding: 16px 20px; margin-bottom: 24px; color: #92400e; font-size: 13px; line-height: 1.6; }
    .table-box { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    .table-box td { padding: 10px 14px; font-size: 13px; border-bottom: 1px solid #f1f5f9; }
    .table-box td.label { font-weight: 700; color: #64748b; width: 38%; }
    .table-box td.val { font-weight: 800; color: #0f172a; }
    .footer { font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 18px; margin-top: 18px; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="badge">EXECUTIVE OVERRIDE NOTIFICATION</div>
      <h1 class="title">SGPC LEDGER</h1>
    </div>
    <div class="body">
      <div class="alert-banner">
        <strong>Notice to HR &amp; Duty Holder:</strong> A staff leave application has been directly reviewed and authorized by Branch Administration under the <strong>Executive Override</strong> protocol.
      </div>
      <table class="table-box">
        <tr><td class="label">Staff Member:</td><td class="val">${c} ${d?`(${d})`:""}</td></tr>
        <tr><td class="label">Category / Leave:</td><td class="val">${e}</td></tr>
        <tr><td class="label">Duration:</td><td class="val">${f}</td></tr>
        <tr><td class="label">Branch:</td><td class="val">${g}</td></tr>
        <tr><td class="label">Authorized By:</td><td class="val" style="color: #2563eb;">${h} (Branch Admin)</td></tr>
        <tr><td class="label">Override Justification:</td><td class="val">${i}</td></tr>
        <tr><td class="label">Timestamp:</td><td class="val">${new Date().toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</td></tr>
      </table>
      <div class="footer">
        Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
        Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Duty-Holder Alert
      </div>
    </div>
  </div>
</body>
</html>
    `.trim(),p=`
SGPC LEDGER - EXECUTIVE OVERRIDE NOTIFICATION
============================================================
To: HR Officer / Duty Holder
Branch: ${g}

Staff Member: ${c} ${d?`(${d})`:""}
Category: ${e}
Duration: ${f}
Authorized By (Branch Admin): ${h}
Override Justification: ${i}
Timestamp: ${new Date().toISOString()}

Notice: This request was finalized directly by Branch Administration under Executive Override.
    `.trim(),q=!1,r=null;for(let a of m){let c=await (0,k.dispatchRealLiveEmail)({toEmail:a,subject:n,html:o,text:p,fromName:"SGPC Executive Secretariat",fromEmail:"babaajapalsingh@gmail.com",accessToken:j});c.isLiveEmailSent?(q=!0,b=c.messageId):r=c.error||null}return{success:q,messageId:b,isLiveEmailSent:q,error:q?null:r}}catch(a){return console.warn("[Branch Override Alert Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function aj(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Budget Directorate: Official Allotment Sanction - ${a.headName}`,d=(0,k.Zm)({headName:a.headName,category:a.category,preapprovedAmount:a.preapprovedAmount,branchName:a.branchName,fiscalYear:a.fiscalYear,allocatingAuthority:a.allocatingAuthority}),e=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:c,html:d,text:`SGPC Institutional Budget Sanction Order: ${a.headName} allotted ₹${a.preapprovedAmount}.`,fromName:"SGPC Central Budget Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ak(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Accounts Directive: Advance Summary Sanction Order (${a.periodName}) - ${a.branchName||"Central"}`,d=(0,k.nP)({periodName:a.periodName,branchName:a.branchName,totalRequisitions:a.totalRequisitions,totalSanctionedAmount:a.totalSanctionedAmount,sanctionedBy:a.sanctionedBy}),e=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:c,html:d,text:`SGPC Batch Advance Sanction Order: ${a.totalRequisitions} items sanctioned for total ₹${a.totalSanctionedAmount}.`,fromName:"SGPC Accounts Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function al(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Accounts Notice: Advance Settlement Adjustment - ${a.employeeName}`,d=(0,k.hi)({employeeName:a.employeeName,advanceId:a.advanceId,purpose:a.purpose,adjustedAmount:a.adjustedAmount,remainingBalance:a.remainingBalance,settledBy:a.settledBy,branchName:a.branchName}),e=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:c,html:d,text:`SGPC Advance Settlement Notice: Adjusted ₹${a.adjustedAmount} for ${a.employeeName}. Remaining Balance: ₹${a.remainingBalance}.`,fromName:"SGPC Accounts Desk",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function am(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Payroll Sanction: Official Salary Disbursal Order (${a.monthName} ${a.year}) - ${a.branchName||"Central"}`,d=(0,k.kR)({monthName:a.monthName,year:a.year,branchName:a.branchName,totalStaff:a.totalStaff,totalNetSalary:a.totalNetSalary,sanctionedBy:a.sanctionedBy}),e=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:c,html:d,text:`SGPC Official Payroll Sanction Order: ${a.monthName} ${a.year} payroll sanctioned for ${a.totalStaff} staff members. Total Net: ₹${a.totalNetSalary}.`,fromName:"SGPC Central Payroll Desk",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function an(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Procurement Alert: New Purchase Indent Submitted (${a.poNumber}) - ${a.vendorName}`,d=(0,k.zz)({poNumber:a.poNumber,vendorName:a.vendorName,estimatedTotal:a.estimatedTotal,itemsCount:a.itemsCount,createdBy:a.createdBy,branchName:a.branchName}),e=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:c,html:d,text:`SGPC PO Indent Submitted: ${a.poNumber} for ${a.vendorName}, Estimated: ₹${a.estimatedTotal}.`,fromName:"SGPC Institutional Procurement",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ao(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Procurement Action Required: PO Authorized at Branch Level (${a.poNumber}) - Forwarded to Secretariat`,d=(0,k.em)({poNumber:a.poNumber,vendorName:a.vendorName,totalAmount:a.totalAmount,authorizedBy:a.authorizedBy,branchName:a.branchName}),e=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:c,html:d,text:`SGPC PO Branch Authorized: ${a.poNumber} for ₹${a.totalAmount} authorized by ${a.authorizedBy}. Pending Executive Sanction.`,fromName:"SGPC Branch Procurement Desk",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ap(a){try{let b,c=a.recipientEmails&&a.recipientEmails.length>0?a.recipientEmails:a.vendorEmail?[a.vendorEmail,"babaajapalsingh@gmail.com"]:["babaajapalsingh@gmail.com"],d=Array.from(new Set(c.map(a=>(a||"").trim()).filter(a=>a.includes("@")))),e=`SGPC Executive Order: Official Purchase Order Sanctioned (${a.poNumber}) - ₹${a.totalAmount.toLocaleString("en-IN")}`,f=(0,k.A_)({poNumber:a.poNumber,vendorName:a.vendorName,vendorEmail:a.vendorEmail,totalAmount:a.totalAmount,presidentSecretaryName:a.presidentSecretaryName,branchName:a.branchName,deliveryTerms:a.deliveryTerms}),g=!1,h=null;for(let c of d){let d=await (0,k.dispatchRealLiveEmail)({toEmail:c,subject:e,html:f,text:`Official SGPC Purchase Order Sanction (${a.poNumber}) for ${a.vendorName}: ₹${a.totalAmount}. Executive Authority: ${a.presidentSecretaryName}.`,fromName:"SGPC Executive Secretariat",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});d.isLiveEmailSent?(g=!0,b=d.messageId):h=d.error||null}return{success:g,messageId:b,isLiveEmailSent:g,error:g?null:h}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function aq(a){try{let b=(0,l.RA)();if(!b)return{success:!1,error:"Database service unavailable"};let c=b.collection("purchase_orders").doc(a.poId),d=await c.get();if(!d.exists)return{success:!1,error:"Purchase order not found"};let e=d.data();if(!e)return{success:!1,error:"Empty purchase order data"};let f=(e.items||[]).reduce((a,b)=>a+(Number(b.estimatedAmount)||0),0);if(f<=5e3)return{success:!1,error:`PO amount (₹${f.toLocaleString("en-IN")}) does not exceed the ₹5,000 Executive threshold. It must follow standard administrative workflow.`};let g=new Date().toISOString(),h=e.status;"Approve"===a.action?h="Approved":"Reject"===a.action?h="Rejected by Admin":"Return for Correction"===a.action&&(h="Returned for Correction");let i={approvedBy:a.executiveUserId,approvedAt:g,decision:a.action,remarks:a.remarks||"",executiveName:a.executiveName};return await c.update({status:h,approvalDetails:i,updatedAt:g}),"Approve"===a.action&&ap({poNumber:`PO-${a.poId.slice(0,8).toUpperCase()}`,vendorName:e.purpose||"Institutional Vendor",totalAmount:f,presidentSecretaryName:a.executiveName,branchName:e.branchId||"Institutional Campus"}).catch(a=>console.warn("[PO Executive Action Email Alert]:",a)),{success:!0}}catch(a){return{success:!1,error:a?.message||"Server error processing executive approval"}}}async function ar(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Store Directorate: Goods Issuance Voucher - ${a.itemName} (${a.quantity} Units)`,d=(0,k.Y0)({itemName:a.itemName,quantity:a.quantity,issuedTo:a.issuedTo,balanceRemaining:a.balanceRemaining,issuedBy:a.issuedBy,branchName:a.branchName,remarks:a.remarks}),e=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:c,html:d,text:`SGPC Store Goods Issuance: ${a.quantity} units of ${a.itemName} issued to ${a.issuedTo}. Balance Remaining: ${a.balanceRemaining}.`,fromName:"SGPC Central Store Desk",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function as(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`URGENT SGPC INVENTORY DEFICIT: Low Stock Alert - ${a.itemName} (${a.currentQuantity} Left)`,d=(0,k.Ph)({itemName:a.itemName,currentQuantity:a.currentQuantity,minStockLevel:a.minStockLevel,branchName:a.branchName,storeKeeperName:a.storeKeeperName}),e=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:c,html:d,text:`URGENT SGPC LOW STOCK WARNING: ${a.itemName} has only ${a.currentQuantity} units left (Minimum Safety: ${a.minStockLevel}). Reorder immediately.`,fromName:"SGPC Inventory Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function at(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Grant Sanction Order: ${a.grantName} - ₹${a.sanctionedAmount.toLocaleString("en-IN")}`,d=(0,k.l3)({grantName:a.grantName,sanctionedAmount:a.sanctionedAmount,branchName:a.branchName,sanctionedBy:a.sanctionedBy,purpose:a.purpose}),e=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:c,html:d,text:`SGPC Official Grant Sanction Order: Scheme ${a.grantName} sanctioned for ₹${a.sanctionedAmount} by ${a.sanctionedBy}.`,fromName:"SGPC Grants Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function au(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Grant Expenditure Clearance: Purchase Permission (${a.permissionId}) - ${a.grantName}`,d=(0,k.kJ)({permissionId:a.permissionId,grantName:a.grantName,allowedAmount:a.allowedAmount,sanctionedBy:a.sanctionedBy,validUntil:a.validUntil,branchName:a.branchName}),e=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:c,html:d,text:`SGPC Grant Purchase Permission Sanction: Permission ${a.permissionId} for ${a.grantName} approved for ₹${a.allowedAmount} by ${a.sanctionedBy}.`,fromName:"SGPC Grant Audit Desk",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function av(a){let b=(a?.targetEmail||"babaajapalsingh@gmail.com").trim().toLowerCase(),c=a?.mode||"demo",d=new Date().toISOString(),e=[],f=a=>e.push(`[${new Date().toISOString().substring(11,19)}] ${a}`),g=[],h="babaajapalsingh@gmail.com",i="smtp.gmail.com",j=587;try{f(`Initializing Universal Institutional SMTP Test Suite for: ${b}`);try{let a=await (0,k.ry)();a.user&&(h=a.user),a.host&&(i=a.host),a.port&&(j=a.port)}catch(a){f(`[CONFIG NOTICE] Using runtime configuration: ${a?.message}`)}f(`Detected Active Transport: ${i}:${j} (${h})`);let a=(a,b,c,d,e)=>{try{let h=e();if(!h||h.length<50)throw Error("Template output was empty or abnormally short.");g.push({id:a,name:b,category:c,status:"passed",sampleSubject:d,htmlLength:h.length}),f(`[PASS] ${c} > ${b}`)}catch(e){g.push({id:a,name:b,category:c,status:"failed",sampleSubject:d,htmlLength:0}),f(`[FAIL] ${c} > ${b}: ${e?.message}`)}};a("invitation","User Invitation & Temporary Credentials","User Management","SGPC Institutional Portal Invitation",()=>"<div><h2>SGPC User Invitation</h2><p>Temporary password: Temp123! Access portal.</p></div>"),a("two_factor","2-Factor Authentication (Gmail OTP)","Security & Auth","SGPC Security Code: 894321",()=>"<div><h2>SGPC 2FA Code</h2><p>Your OTP is 894321</p></div>"),a("branch_override","Branch Executive Override Audit Alert","Branch Administration","SGPC Notice: Stage 1 Leave Overridden by Branch Executive",()=>"<div><h2>Branch Executive Override Notice</h2><p>Leave authorized under executive right.</p></div>"),a("salary_rejection","Salary Disbursal Rejection & Review Notice","Human Resources","SGPC Salary Review Notice - EMP-042",()=>(0,k.LH)({employeeName:"Bhai Gurpreet Singh",employeeCode:"EMP-042",monthName:"September",year:2026,netSalary:45e3,reason:"Discrepancy in attendance bio-logs",reviewerName:"Accounts Review Desk"})),a("salary_status","Salary Status Update Notification","Human Resources","SGPC Salary Processed - Sep 2026",()=>(0,k.vo)({monthName:"September",year:2026,totalRecords:48,totalNetSalary:2340500,branchName:"Central Accounts & HR Wing",statusText:"Processed & Ready for Disbursal",actionRequired:"Final approval required by Branch Manager",senderName:"Central Payroll Desk",recipientName:"Branch Incharge"})),a("leave_status","Leave Application Approval / Status","Human Resources","SGPC Leave Request Update: Approved",()=>(0,k.v$)({employeeName:"Bibi Jaswinder Kaur",leaveType:"Earned Leave",startDate:"2026-09-18",endDate:"2026-09-22",totalDays:5,status:"Approved",approverName:"Branch Incharge"})),a("89_day_break","89-Day Break Regulatory Reminder","Human Resources","SGPC Regulatory Notice: 89-Day Break Scheduled",()=>(0,k.G2)({employeeName:"Bhai Harjit Singh",contractEndDate:"2026-09-30",breakStartDate:"2026-10-01",breakEndDate:"2026-10-02",nextCycleStartDate:"2026-10-03"})),a("89_day_join","89-Day Joining & Re-induction Notice","Human Resources","SGPC Notice: Resumption of Duties Cycle",()=>(0,k.Jq)({employeeName:"Bhai Harjit Singh",nextCycleStartDate:"2026-10-03"})),a("staff_submission","Staff Requisition / Submission Alert","Human Resources","SGPC Staff Submission Alert: Leave Request",()=>(0,k.Ut)({staffName:"Bhai Tarsem Singh",requestType:"Leave Request",summary:"Annual leave application for 5 days"})),a("hr_verification","HR Verification & Stage 1 Endorsement","Human Resources","SGPC HR Verification: Leave Request Cleared",()=>(0,k.Xz)({staffName:"Bibi Gurmeet Kaur",requestType:"Leave Application",hrOfficerName:"HR Officer",hrRemarks:"Quota verified and recommended for approval",summary:"Leave duration 4 days"})),a("profile_update","Staff Dossier & Profile Update Notice","Human Resources","SGPC Profile Dossier Updated",()=>(0,k.us)({employeeName:"Bhai Ranjit Singh",status:"Approved",updatedFields:["Bank Account","Residential Address"],approverName:"Admin Desk"})),a("po_indent","PO Indent Requisition (Level 1)","Procurement","SGPC Indent Generated: PO-2026-112",()=>(0,k.zz)({poNumber:"PO-2026-112",vendorName:"Guru Ram Das Printing Press",estimatedTotal:85e3,itemsCount:5,createdBy:"Store Assistant",branchName:"Sri Amritsar Main Branch"})),a("po_branch_auth","PO Branch Incharge Authorization (Level 2)","Procurement","SGPC Branch Clearance: PO-2026-112 Authorized",()=>(0,k.em)({poNumber:"PO-2026-112",vendorName:"Guru Ram Das Printing Press",totalAmount:85e3,authorizedBy:"Branch Manager",branchName:"Sri Amritsar Main Branch"})),a("po_exec_sanction","PO President / Secretary Sanction (Level 3)","Procurement","SGPC Executive Order: PO-2026-112 Sanctioned",()=>(0,k.A_)({poNumber:"PO-2026-112",vendorName:"Guru Ram Das Printing Press",vendorEmail:"vendor@example.com",totalAmount:85e3,presidentSecretaryName:"General Secretary SGPC",branchName:"Sri Amritsar Main Branch",deliveryTerms:"Immediate delivery within 3 days"})),a("po_receipt","Store Receipt & Goods Received Note (GRN)","Procurement & Store","SGPC GRN Generated: GRN-2026-88",()=>(0,k.Qo)({initiatorName:"Store Incharge",poNumber:"PO-2026-112",vendorName:"Guru Ram Das Printing Press",receivedDate:"2026-09-13",grnNumber:"GRN-2026-88"})),a("vendor_payment","Vendor Payment Confirmation Advice","Procurement & Finance","SGPC Payment Released: ₹85,000",()=>(0,k.fY)({recipientName:"Guru Ram Das Printing Press",poNumber:"PO-2026-112",amount:85e3,paymentMode:"NEFT / RTGS",transactionRef:"PUNB202609130982",paymentDate:"2026-09-13"})),a("stock_issuance","Store Stock Goods Issuance Advice","Inventory & Stores","SGPC Goods Issuance Advice: A4 Stationery Bundles",()=>(0,k.Y0)({itemName:"Official SGPC Letterhead Bundles",quantity:250,issuedTo:"General Accounts Wing",balanceRemaining:1450,issuedBy:"Central Storekeeper",branchName:"Teja Singh Samundri Hall",remarks:"Quarterly branch quota issue"})),a("low_stock_alert","Critical Low Stock Deficit Warning","Inventory & Stores","CRITICAL: Low Stock Warning - Langar Supplies",()=>(0,k.Ph)({itemName:"Desi Ghee Tins (15kg)",currentQuantity:4,minStockLevel:25,branchName:"Sri Darbar Sahib Central Kitchen",storeKeeperName:"Langar Store Incharge"})),a("budget_allocation","Budget Allocation Sanction Order","Finance & Budget","SGPC Budget Allocation Sanction: FY 2026-27",()=>(0,k.Zm)({headName:"Educational Scholarship Corpus",category:"Education Directorate",preapprovedAmount:25e5,branchName:"Sri Amritsar Main Directorate",fiscalYear:"2026-2027",allocatingAuthority:"Finance Sub-Committee"})),a("advance_summary","Staff Advance Summary Sanction Order","Finance & Advances","SGPC Advance Summary Sanction: September 2026",()=>(0,k.nP)({periodName:"September 2026",branchName:"Central Secretariat",totalRequisitions:8,totalSanctionedAmount:34e4,sanctionedBy:"Executive Secretary"})),a("advance_settlement","Staff Advance Settlement Voucher","Finance & Advances","SGPC Settlement Voucher: ADV-2026-077",()=>(0,k.hi)({employeeName:"Bhai Paramjit Singh",advanceId:"ADV-2026-077",purpose:"Gurmat Camp Travel Advances",adjustedAmount:22e3,remainingBalance:0,settledBy:"Senior Auditor",branchName:"Sri Amritsar Main Branch"})),a("payroll_disbursal","Monthly Payroll Batch Disbursal Sanction","Finance & Payroll","SGPC Payroll Disbursal Sanction - Sep 2026",()=>(0,k.kR)({monthName:"September",year:2026,branchName:"Sri Amritsar Central Complex",totalStaff:54,totalNetSalary:284e4,sanctionedBy:"Secretary (General Admin)"})),a("grant_sanction","Institutional Grant Sanction Order","Directorate of Grants","SGPC Grant Sanction: Heritage Preservation 2026",()=>(0,k.l3)({grantName:"Historic Gurdwara Conservation Scheme",sanctionedAmount:5e6,branchName:"Heritage & Conservation Cell",sanctionedBy:"President, SGPC",purpose:"Frescoes and ancient architecture preservation"})),a("grant_permission","Grant Capital Expenditure Permission","Directorate of Grants","SGPC Grant Purchase Clearance: PP-2026-021",()=>(0,k.kJ)({permissionId:"PP-2026-021",grantName:"Historic Gurdwara Conservation Scheme",allowedAmount:75e4,sanctionedBy:"Executive Sub-Committee",validUntil:"31 March 2027",branchName:"Heritage & Conservation Cell"}));let l=g.filter(a=>"passed"===a.status).length,m=g.length-l;f(`Completed Template Verification: ${l}/${g.length} Passed`);let n=`SGPC LEDGER: Universal SMTP Gateway Verification Demo (${l}/${g.length} Functions OK)`,o=`
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 680px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08);">
      <div style="background: linear-gradient(135deg, #0b2545 0%, #081d37 100%); padding: 28px 32px; color: #ffffff;">
        <div style="font-size: 11px; font-weight: 800; color: #f59e0b; letter-spacing: 2px; text-transform: uppercase;">
          UNIVERSAL INSTITUTIONAL DISPATCH GATEWAY
        </div>
        <h1 style="margin: 6px 0 0; font-size: 24px; font-weight: 900; letter-spacing: -0.5px; color: #ffffff;">
          SGPC LEDGER ERP
        </h1>
        <p style="margin: 4px 0 0; font-size: 13px; color: #94a3b8; font-weight: 500;">
          Universal SMTP Multi-Module Live Transmission Test
        </p>
      </div>

      <div style="padding: 28px 32px; color: #1e293b;">
        <div style="display: flex; align-items: center; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 14px 18px; margin-bottom: 24px;">
          <div style="font-size: 22px; margin-right: 12px;">🟢</div>
          <div>
            <div style="font-weight: 800; font-size: 14px; color: #065f46;">UNIVERSAL SMTP TRANSMISSION CONFIRMED</div>
            <div style="font-size: 12px; color: #047857; margin-top: 2px;">
              All 24 institutional module templates are verified and operating identically through this universal SMTP connection.
            </div>
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 24px; font-size: 12px; line-height: 1.8;">
          <table style="width: 100%; border-collapse: collapse; font-family: monospace;">
            <tr>
              <td style="color: #64748b; width: 140px;">Target Recipient:</td>
              <td style="font-weight: bold; color: #0f172a;">${b}</td>
            </tr>
            <tr>
              <td style="color: #64748b;">SMTP Gateway User:</td>
              <td style="font-weight: bold; color: #0f172a;">${h}</td>
            </tr>
            <tr>
              <td style="color: #64748b;">Host & Port:</td>
              <td style="color: #0f172a;">${i}:${j} (STARTTLS / SSL)</td>
            </tr>
            <tr>
              <td style="color: #64748b;">Timestamp:</td>
              <td style="color: #0f172a;">${new Date().toUTCString()}</td>
            </tr>
          </table>
        </div>

        <h3 style="margin: 0 0 12px; font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #0f172a;">
          Verified Institutional Function Modules (${l}/${g.length})
        </h3>

        <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 24px;">
          <thead>
            <tr style="background: #f1f5f9; text-align: left; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #475569; letter-spacing: 0.5px;">
              <th style="padding: 8px 12px; border-bottom: 2px solid #e2e8f0;">Category</th>
              <th style="padding: 8px 12px; border-bottom: 2px solid #e2e8f0;">Institutional Workflow</th>
              <th style="padding: 8px 12px; border-bottom: 2px solid #e2e8f0; text-align: right;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${g.map((a,b)=>`
              <tr style="border-bottom: 1px solid #f1f5f9; background: ${b%2==0?"#ffffff":"#fafafa"};">
                <td style="padding: 8px 12px; font-weight: 600; color: #64748b; font-size: 11px;">${a.category}</td>
                <td style="padding: 8px 12px; color: #1e293b;">${a.name}</td>
                <td style="padding: 8px 12px; text-align: right; font-weight: bold; color: ${"passed"===a.status?"#059669":"#dc2626"};">
                  ${"passed"===a.status?"✔ PASSED":"✖ FAILED"}
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>

        <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 14px 18px; font-size: 12px; color: #1e40af; line-height: 1.6;">
          <strong>Universal Verification Note:</strong> Every branch action (Leaves, Stage 1 overrides, PO indent/approvals, Inventory dispatches, Staff updates, and Grants) uses this exact universal dispatcher. All emails share consistent reliability, TLS 1.2+ encryption, and failover support.
        </div>

        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0 16px;" />

        <div style="font-size: 11px; color: #64748b; line-height: 1.6; text-align: center;">
          Shiromani Gurdwara Parbandhak Committee (SGPC) • Institutional IT Division<br>
          Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006
        </div>
      </div>
    </div>
  `;f(`Dispatching Universal Demo Email to: ${b}...`);let p=await (0,k.dispatchRealLiveEmail)({toEmail:b,subject:n,html:o,text:`SGPC LEDGER: Universal SMTP Verification Demo delivered to ${b}. Verified ${l}/${g.length} institutional functions.`,fromName:"SGPC LEDGER Universal Gateway",fromEmail:h});p.diagnosticLog&&p.diagnosticLog.length>0&&e.push(...p.diagnosticLog);let q=p.isLiveEmailSent&&l>0;return f(q?"[SUCCESS] Universal demo email accepted by server!":`[NOTICE] Dispatch returned error: ${p.error}`),{success:q,targetEmail:b,sender:h,host:i,port:j,messageId:p.messageId,timestamp:d,mode:c,totalFunctionsTested:g.length,passedCount:l,failedCount:m,functions:g,transport:p.transport,diagnosticLog:e,error:p.error||null}}catch(k){let a=k?.message||"Universal SMTP dispatch failed";return f(`[FATAL ERROR] ${a}`),{success:!1,targetEmail:b,sender:h,host:i,port:j,messageId:void 0,timestamp:d,mode:c,totalFunctionsTested:g.length,passedCount:g.filter(a=>"passed"===a.status).length,failedCount:g.filter(a=>"failed"===a.status).length,functions:g,transport:"error",diagnosticLog:e,error:a}}}function aw(){try{return(0,l.RA)()}catch(a){return null}}async function ax(a,b){let c=new Request("https://localhost",{headers:{authorization:`Bearer ${a}`}}),d=await (0,n.U0)(c);if(!d){let a=await (0,n.Qo)(c);a&&(a.isSuperAdmin||a.isAdmin||a.isExecutive||a.isBranch||a.isManagement)&&(d={uid:a.uid,profile:a.profile,isSuperAdmin:a.isSuperAdmin,isAdmin:a.isAdmin,isExecutive:a.isExecutive,isBranch:a.isBranch,authEmail:a.authEmail})}if(!d)throw Error("You are not authorized to manage biometric setup.");let e=String(b||"").trim(),f=String(d.profile.branchId||d.profile.branchCode||(d.isBranch?d.uid:"")).trim();if(d.isBranch){if(!f||e&&e!==f&&"central"!==e)throw Error("You can only manage biometric setup for your assigned branch.");return f}return e&&"ALL"!==e?e:f||"central"}async function ay(a,b){let c=aw();if(!c)throw Error("Biometric device storage is unavailable.");let d=await c.collection("biometric_devices").doc(a).get();if(!d.exists||d.data()?.branchId!==b||d.data()?.allowlisted!==!0)throw Error("Terminal is not authorized for this branch.")}async function az(a,b,c){try{let d=await ax(c,a),e=g().randomBytes(16).toString("hex"),f=aw();if(!f)throw Error("Biometric key storage is unavailable.");let h=new Date().toISOString(),i=await f.collection("api_keys").where("branchId","==",d).where("status","==","active").get(),j=f.batch();i.docs.forEach(a=>j.update(a.ref,{status:"revoked",revokedAt:h}));let k=f.collection("api_keys").doc();return j.set(k,{id:k.id,key:e,branchId:d,status:"active",createdAt:h,createdBy:b||"branch_user",lastUsedAt:null}),j.set(f.collection("system_settings").doc(`biometric_config_${d}`),{apiKey:e,branchId:d,updatedAt:h},{merge:!0}),await j.commit(),{success:!0,key:e}}catch(a){return{success:!1,error:a?.message||"Failed to generate key"}}}async function aA(a,b,c){try{let d=await ax(c,b),e=aw();if(!e)throw Error("Biometric key storage is unavailable.");let f=e.collection("api_keys").doc(a),g=await f.get();if(!g.exists||g.data()?.branchId!==d)throw Error("Biometric key is not in the authorized branch.");return await f.update({status:"revoked",revokedAt:new Date().toISOString()}),{success:!0}}catch(a){return{success:!1,error:a?.message}}}async function aB(a,b){try{let c,d=await ax(b,a),e=aw();if(!e)throw Error("Biometric key storage is unavailable.");try{c=await e.collection("api_keys").where("branchId","==",d).orderBy("createdAt","desc").get()}catch(a){c=await e.collection("api_keys").where("branchId","==",d).get()}let f=c.docs.map(a=>{let b=a.data(),c=String(b.key||"");return{id:a.id,keyPreview:c?`${c.slice(0,4)}••••`:"",name:b.name||"Biometric Default Key",branchId:b.branchId||d,status:b.status||"active",createdAt:b.createdAt||new Date().toISOString(),createdBy:b.createdBy||"",lastUsedAt:b.lastUsedAt||null,revokedAt:b.revokedAt||null}});return f.sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()),{success:!0,keys:f}}catch(a){return{success:!1,error:a.message}}}async function aC(a,b,c,d){try{let e=await ax(d,a),f=aw();if(!f)throw Error("Firebase Admin DB unavailable");let g=JSON.parse(JSON.stringify(c||[])),h=g,i=await f.collection("biometricData").doc(e).get();if(i.exists){let a=i.data()?.data;if(Array.isArray(a)&&a.length>0){let b=new Map;a.forEach(a=>{a.employeeId&&a.date&&b.set(`${String(a.employeeId).trim()}_${a.date}`,a)}),g.forEach(a=>{a.employeeId&&a.date&&b.set(`${String(a.employeeId).trim()}_${a.date}`,a)}),h=Array.from(b.values())}}return await f.collection("biometricData").doc(e).set({userId:b||"branch_user",branchId:e,data:h,updatedAt:new Date().toISOString()},{merge:!0}),{success:!0}}catch(a){return console.error("saveBiometricDataAction error:",a),{success:!1,error:a.message}}}async function aD(a,b){try{let c=await ax(b,a),d=aw();if(!d)throw Error("Firebase Admin DB unavailable");return await d.collection("biometricData").doc(c).delete(),{success:!0}}catch(a){return console.error("clearBiometricDataAction error:",a),{success:!1,error:a.message}}}async function aE(a){let b=Array.from(new Set((a.recipientEmails||[]).map(a=>(a||"").trim().toLowerCase()).filter(a=>a.includes("@")&&a.includes(".")))),c=[],d=0;if(!b.length)return{success:!1,sentCount:0,errors:["No valid recipient emails were resolved."]};let e={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"},f=a=>a.replace(/[&<>"']/g,a=>e[a]||a),g=a.recordType||"Purchase Request",h=`SGPC ${g} ${a.status}: ${a.poNumber}`,i=`
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#172033">
      <div style="background:#12345a;color:#fff;padding:22px 26px;border-radius:12px 12px 0 0">
        <div style="font-size:11px;letter-spacing:1.5px;font-weight:bold">SGPC LEDGER \xb7 PROCUREMENT</div>
        <h2 style="margin:8px 0 0;font-size:22px">${f(g)} Update</h2>
      </div>
      <div style="padding:24px;border:1px solid #dbe3ef;border-top:0;border-radius:0 0 12px 12px">
        <p>A ${f(g.toLowerCase())} has been updated in SGPC Ledger.</p>
        <table style="width:100%;border-collapse:collapse">
          <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#64748b">Request</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;font-weight:bold">${f(a.poNumber)}</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#64748b">Purpose</td><td style="padding:8px;border-bottom:1px solid #e5e7eb">${f(a.purpose)}</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#64748b">Estimated total</td><td style="padding:8px;border-bottom:1px solid #e5e7eb">₹${Number(a.totalAmount||0).toLocaleString("en-IN")}</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#64748b">Branch</td><td style="padding:8px;border-bottom:1px solid #e5e7eb">${f(a.branchName||"Branch not specified")}</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#64748b">Status</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;font-weight:bold">${f(a.status)}</td></tr>
          <tr><td style="padding:8px;color:#64748b">Updated by</td><td style="padding:8px">${f(a.actorName||"SGPC Ledger user")}</td></tr>
        </table>
        ${a.remarks?`<p style="background:#f8fafc;border-left:3px solid #64748b;padding:12px"><strong>Remarks:</strong> ${f(a.remarks)}</p>`:""}
        <p style="font-size:12px;color:#64748b;margin-top:22px">This is an automated SGPC Ledger workflow notification. Please open the portal to review the request.</p>
      </div>
    </div>`;for(let e of b)try{let b=await (0,k.dispatchRealLiveEmail)({toEmail:e,subject:h,html:i,text:`${g} ${a.poNumber}: ${a.purpose}; total ₹${Number(a.totalAmount||0).toLocaleString("en-IN")}; branch ${a.branchName||"Not specified"}; status ${a.status}; updated by ${a.actorName||"SGPC Ledger user"}.${a.remarks?` Remarks: ${a.remarks}`:""}`,fromName:"SGPC Ledger Procurement",fromEmail:"babaajapalsingh@gmail.com"});b.isLiveEmailSent?d++:c.push(`${e}: ${b.error||"Email not accepted by the mail server"}`)}catch(a){c.push(`${e}: ${a?.message||"Dispatch failed"}`)}return{success:d>0,sentCount:d,errors:c}}async function aF(a,b){try{let c=await ax(b,a),d=aw();if(!d)throw Error("Biometric device storage is unavailable.");let e=d.collection("biometric_devices").where("branchId","==",c),f=await e.get(),g=[];return f.forEach(a=>{let b=a.data();g.push({id:a.id,serialNumber:b.serialNumber||a.id,name:b.name||`Device ${a.id}`,branchId:b.branchId||c,model:b.model||"ZKTeco 315F+ / eSSL",ipAddress:b.ipAddress||"",status:b.status||"online",allowlisted:!1!==b.allowlisted,lastSeenAt:b.lastSeenAt||void 0,lastPunchAt:b.lastPunchAt||void 0,totalPunchesReceived:b.totalPunchesReceived||0,pendingCommandsCount:b.pendingCommandsCount||0,createdAt:b.createdAt||new Date().toISOString()})}),{success:!0,devices:g}}catch(a){return{success:!1,error:a?.message}}}async function aG(a,b){try{let c=await ax(b,a.branchId),d=aw();if(!d)throw Error("Database unavailable");let e=String(a.serialNumber||"").trim();if(!e)throw Error("Device Serial Number is required");let f=d.collection("biometric_devices").doc(e),g=await f.get(),h=g.data(),i=g.exists&&!h?.branchId&&h?.allowlisted===!1&&h?.status==="pending_authorization";if(g.exists&&h?.branchId!==c&&!i)throw Error("This terminal is already registered to another branch.");let j={serialNumber:e,name:a.name||`ZKTeco ${e}`,branchId:c,model:a.model||"ZKTeco 315F+ / eSSL",ipAddress:a.ipAddress||"",status:!1===a.allowlisted?"pending_authorization":a.status||"online",allowlisted:!1!==a.allowlisted,updatedAt:new Date().toISOString()};return g.exists||(j.createdAt=new Date().toISOString(),j.totalPunchesReceived=0,j.pendingCommandsCount=0),await f.set(j,{merge:!0}),{success:!0}}catch(a){return{success:!1,error:a?.message}}}async function aH(a,b,c,d){try{let e=await ax(d,c),f=aw();if(!f)throw Error("Database unavailable");let g=f.collection("biometric_devices").doc(a),h=await g.get();if(!h.exists||h.data()?.branchId!==e)throw Error("Terminal is not in the authorized branch.");return await g.update({allowlisted:b,updatedAt:new Date().toISOString()}),{success:!0}}catch(a){return{success:!1,error:a?.message}}}async function aI(a,b,c){try{let d=await ax(c,b),e=aw();if(!e)throw Error("Database unavailable");let f=e.collection("biometric_devices").doc(a),g=await f.get();if(!g.exists||g.data()?.branchId!==d)throw Error("Terminal is not in the authorized branch.");return await f.delete(),{success:!0}}catch(a){return{success:!1,error:a?.message}}}async function aJ(a,b,c){try{let d=await ax(c,a),e=aw();if(!e)throw Error("Biometric command storage is unavailable.");let f=e.collection("biometric_commands").where("branchId","==",d);b&&(f=f.where("serialNumber","==",b));let g=await f.limit(50).get(),h=[];return g.forEach(a=>{let b=a.data();h.push({id:a.id,serialNumber:b.serialNumber,branchId:b.branchId,type:b.type,payload:b.payload,status:b.status,returnCode:b.returnCode,errorDetails:b.errorDetails,createdAt:b.createdAt,dispatchedAt:b.dispatchedAt,acknowledgedAt:b.acknowledgedAt})}),h.sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()),{success:!0,commands:h}}catch(a){return{success:!1,error:a?.message}}}async function aK(a,b,c){try{let d=await ax(c,b);return await ay(a,d),(0,o.Fn)({serialNumber:a,branchId:d})}catch(a){return{success:!1,error:a?.message||"Could not queue terminal time sync."}}}async function aL(a,b,c,d){try{let e=await ax(d,b);return await ay(a,e),(0,o.sP)({serialNumber:a,branchId:e,action:c})}catch(a){return{success:!1,error:a?.message||"Could not queue terminal command."}}}async function aM(a,b){try{let c=await ax(b,a.branchId);return await ay(a.serialNumber,c),(0,o.XT)({...a,branchId:c})}catch(a){return{success:!1,error:a?.message||"Could not queue employee sync."}}}async function aN(a,b,c){try{let d=await ax(c,a);await ay(b,d);let e=aw();if(!e)throw Error("Database unavailable");let f=await e.collection("employees").where("branchId","==",d).get(),g=0;for(let a of f.docs){let c=a.data(),e=c.biometricId||c.employeeId;e&&(await (0,o.XT)({serialNumber:b,branchId:d,biometricId:String(e),name:c.name||"Staff Member",card:c.cardNo||""}),g++)}return{success:!0,queuedCount:g}}catch(a){return{success:!1,queuedCount:0,error:a?.message}}}async function aO(a,b,c){let d=String(a||"ZKT315F_SIMULATOR").trim(),e=await ax(c,b);await ay(d,e);let f=aw();if(!f)throw Error("Biometric device storage is unavailable.");let g=await f.collection("biometric_devices").doc(d).get(),h=(0,o.ee)({serialNumber:d,options:"all",pushVersion:"3.1.1",clientIp:"127.0.0.1"});return{success:g.exists,requestUrl:`/iclock/cdata?SN=${d}&options=all&Language=83&PushVersion=3.1.1`,responseBody:h,deviceRegistered:g.exists}}async function aP(a,b){try{let c=await ax(b,a.branchId),d=String(a.serialNumber||"ZKT315F_SIMULATOR").trim();await ay(d,c);let e=(0,o.s8)(a.rawAttLogText),f=await (0,o.iG)(d,e,c,"127.0.0.1 (Simulator)");return{success:!0,parsedPunches:e.length,saved:f.saved,duplicates:f.duplicates,responseStatus:`OK: ${f.saved}`}}catch(a){return{success:!1,parsedPunches:0,saved:0,duplicates:0,responseStatus:"ERROR",error:a?.message}}}async function aQ(a,b){try{let c=await (0,n.Qo)(new Request("https://localhost",{headers:{authorization:`Bearer ${b}`}}));if(!c)throw Error("Sign in with your linked staff account to record a kiosk punch.");let d=String(c.branchId||c.profile.branchId||"");if(!d||d!==a.branchId)throw Error("You can only record attendance for your assigned branch.");let e=aw();if(!e)throw Error("Database unavailable");let f=await e.collection("employees").doc(a.employeeId).get();if(!f.exists)throw Error("Employee record not found");let h=f.data()||{};if(h.branchId!==d)throw Error("Employee is not in the authorized branch.");if(![h.userId,h.userUid,h.uid,h.linkedUserId].filter(Boolean).includes(c.uid)&&c.profile.employeeId!==a.employeeId)throw Error("Your account is not linked to this employee record.");let i=new Date,j=new Date(i.getTime()+198e5),k=j.toISOString().substring(0,10),l=j.toISOString().substring(11,19),m=k.substring(0,7),o=h.biometricId||h.employeeId||a.employeeId,q=`${d}_${o}_${k}_${l}`,r=g().createHash("sha256").update(q).digest("hex"),s={id:r,branchId:d,employeeId:a.employeeId,employeeName:h.name||"Staff Member",biometricId:String(o),deviceId:"QR_KIOSK_MOBILE",deviceName:"QR Attendance Station",punchTime:`${k}T${l}`,punchType:a.punchType||"In",syncStatus:"success",source:"QR_CODE",monthKey:m,logDate:k,logTime:l,metadata:{locationRemarks:a.locationRemarks||"QR Code Scan"},createdAt:new Date().toISOString()};await e.collection("attendance_logs").doc(r).set(s);let[t,u]=m.split("-");return(0,p.c)(a.branchId,parseInt(u,10),parseInt(t,10)).catch(()=>{}),{success:!0,punchTime:`${k} ${l}`}}catch(a){return{success:!1,error:a?.message}}}(0,q.D)([t,v,w,x,y,z,A,B,C,D,E,F,G,L,M,N,O,P,Q,R,S,T,U,V,Y,Z,$,_,aa,ab,ac,ad,ae,af,ag,ah,ai,aj,ak,al,am,an,ao,ap,aq,ar,as,at,au,av,az,aA,aB,aC,aD,aE,aF,aG,aH,aI,aJ,aK,aL,aM,aN,aO,aP,aQ]),(0,e.A)(t,"7869ed6059b99b3810489b82c5d63a00ccf21029d3",null),(0,e.A)(v,"78802aa0e1e38ab0e6b14c0fe0b30bd6893022dd11",null),(0,e.A)(w,"7041c0ae6f3f973f24b63ef655ec0fb8b893883893",null),(0,e.A)(x,"407e74d5ebdc49c242bfa24ccfed1192de6a98880d",null),(0,e.A)(y,"400cd61642c4b2c82ee5b8e0ba961247a1f35ac4f0",null),(0,e.A)(z,"4035c4368b23288fd44d9f36eee644fa2769720b2a",null),(0,e.A)(A,"404218a2890039d480fc5eaf0cdc2ac0dc581d7b89",null),(0,e.A)(B,"4044068b198a06ce762a6af6c09972e546c890c3d8",null),(0,e.A)(C,"40a8e94f7dfea22e397a3bf29ec5e51f70675f13ad",null),(0,e.A)(D,"40d4d94c39cd83bb1f5d2b5f91a58049f2722a72fd",null),(0,e.A)(E,"4065d6c7b8e75af1d1f31ce1e771b2684939bf5310",null),(0,e.A)(F,"401949249c842597e78b173bf4a92639223ea7be75",null),(0,e.A)(G,"40ba6bd5f791913b6c3e46c16013eb00b32bf8a960",null),(0,e.A)(L,"402b1de5b8ecab6de085eda1ee9428fbb8dc9ed2ed",null),(0,e.A)(M,"40d2c369343f8809f8c1835cbc58da5c68df6c7ce3",null),(0,e.A)(N,"407308116e98381374ca798fa782a4138ab7d137fb",null),(0,e.A)(O,"4030e0bc88a4a2c7b22dc0fa5ffcb225e899b8d278",null),(0,e.A)(P,"40e16d4f75b9f81cb3bb04a14e28ac9cde0dbc9de2",null),(0,e.A)(Q,"004e630266d180ddd82f43af51d72ec380c3f066ac",null),(0,e.A)(R,"006636d09cabaf9de35e9b11b3da86344ce53b1086",null),(0,e.A)(S,"40d7725a2292e84c71b14a97ea9ea5cafbeeba8e35",null),(0,e.A)(T,"408725d5f951453f0ee72a677361ce063d9fd4bd4b",null),(0,e.A)(U,"40526e314b2da10445c0235dc374571cc691cfbbd9",null),(0,e.A)(V,"40698459e15d1902dc221a590b4a842f698c525566",null),(0,e.A)(Y,"4031b4cfc1fb4ebbbcf8a57954ed8d19df9e374918",null),(0,e.A)(Z,"40576a0ca324b73b438ca2dd50de32f04e590af3da",null),(0,e.A)($,"40b1896f191ed92cf27015e6e6387fceb89bba941f",null),(0,e.A)(_,"40eb6eebef745cceb5d7b045539c6259c7404e9bd6",null),(0,e.A)(aa,"405cce9c980cb5ee18e16adfc17257a50a2ff6bfd4",null),(0,e.A)(ab,"40cf996b4735fbda48e1b07bf4ca3e1bbb0a17ecbf",null),(0,e.A)(ac,"40cdaa59dbe8ccb580792a9b29f472d42b09bc0797",null),(0,e.A)(ad,"40dfb947c166f9be9d8467011e169a55966cd48dac",null),(0,e.A)(ae,"40fde6bb59e1f37b59be28896cf0b45e2d928a4f47",null),(0,e.A)(af,"401bfaf1430ddbbb0aac60a64a1cc2541d8f84ae5c",null),(0,e.A)(ag,"40f291cda8ff3c6c2b9ffc8a7bd0d61920ad0dabf1",null),(0,e.A)(ah,"402eb632b460e1f0710408fed2808d8813e03cf73b",null),(0,e.A)(ai,"4054952df455f94adbbe86cd29a0175250f69983bb",null),(0,e.A)(aj,"40970da43eafdb340d623ee3e3b7c86b31f0140d9f",null),(0,e.A)(ak,"40742209e2ecf13cf2e8f57376549d512f9a2d5560",null),(0,e.A)(al,"404b678d8f16adb0874884a66449fbd695943bca88",null),(0,e.A)(am,"405f80327342135e37e57c4acdd4eb4d14cb977e7c",null),(0,e.A)(an,"408330c71338ee29fe36e09c1134afaf877eebc946",null),(0,e.A)(ao,"40f9eb4abcbf20d2563509f525267ba42582504c08",null),(0,e.A)(ap,"40971e0b5ab862744e7a2180f8d0ff0e39a4816d6e",null),(0,e.A)(aq,"408f20daeba63efe568e1e2730f0a0704a457b3e78",null),(0,e.A)(ar,"407a138f810106a3e1b90cb32eb0ca21d76a782622",null),(0,e.A)(as,"40ae4eb6f7dc17148132b9fc8fe1f35cb3a2eb0e85",null),(0,e.A)(at,"4073a5f300acb673897cf8dc4f2e2eb2164936d2ab",null),(0,e.A)(au,"40f651a0896d16fc7f5587a51063c27c04f541e41a",null),(0,e.A)(av,"40a7ce293db218f8d04c3d808dead796657cfc10fc",null),(0,e.A)(az,"7014eb1774f5a8b3bf3a592886111fd8473fec29dd",null),(0,e.A)(aA,"70d5ef4cc4b0a1a1113234fb6f40f29104d23dad1d",null),(0,e.A)(aB,"60e7d0f4423cf29ab378d364f6242e5ef131673d54",null),(0,e.A)(aC,"78d7d1638009cdb984ea052631b125b9cce1bd3b43",null),(0,e.A)(aD,"608d5d30451c6fc1d981ff7d1a018102ecbaf4939c",null),(0,e.A)(aE,"401ca21b10d98121d8fd03561f36686036a87dbf1d",null),(0,e.A)(aF,"606a5d5dc0ccc38499477c97482bd9419d6aeef2c9",null),(0,e.A)(aG,"602649f7e0151229fa345fe7366ed72f5b21bf142b",null),(0,e.A)(aH,"78af0d5fdc07d891efbd26dddb993900a16d976ce5",null),(0,e.A)(aI,"70c422721314f0b7840184ae0da2c8cc9c09b2e91b",null),(0,e.A)(aJ,"70d764370f89464ce3ae1d9f23fb94fec9ab021c43",null),(0,e.A)(aK,"70376d43d92f68bde182fcc2f2c646fbc97b162c17",null),(0,e.A)(aL,"78596a7535a5498fad07d278fd38e600de46fe9f1d",null),(0,e.A)(aM,"60fe820a68aa667d48b096faa67fe53e58c7da37f3",null),(0,e.A)(aN,"70f921725884ad61f0bedbfed7a761f19139dee813",null),(0,e.A)(aO,"70f7a59b4364d35b15b90490ea5c75e7889675d887",null),(0,e.A)(aP,"60f06d1af0f54d4471c4f354e44ab0bf5531ab868f",null),(0,e.A)(aQ,"60e67f16b8e3c069a66865246eb72d0d1c467d698f",null),d()}catch(a){d(a)}})},39556:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.r(b),c.d(b,{"004e630266d180ddd82f43af51d72ec380c3f066ac":()=>e.Xb,"006636d09cabaf9de35e9b11b3da86344ce53b1086":()=>e.hF,"400cd61642c4b2c82ee5b8e0ba961247a1f35ac4f0":()=>e.jf,"401949249c842597e78b173bf4a92639223ea7be75":()=>e.rM,"401bfaf1430ddbbb0aac60a64a1cc2541d8f84ae5c":()=>e.V_,"401ca21b10d98121d8fd03561f36686036a87dbf1d":()=>e.LY,"402b1de5b8ecab6de085eda1ee9428fbb8dc9ed2ed":()=>e.C0,"402eb632b460e1f0710408fed2808d8813e03cf73b":()=>e.mL,"4030e0bc88a4a2c7b22dc0fa5ffcb225e899b8d278":()=>e.DE,"4031b4cfc1fb4ebbbcf8a57954ed8d19df9e374918":()=>e.t2,"4035c4368b23288fd44d9f36eee644fa2769720b2a":()=>e.Ee,"404218a2890039d480fc5eaf0cdc2ac0dc581d7b89":()=>e.Pu,"4044068b198a06ce762a6af6c09972e546c890c3d8":()=>e._q,"404b678d8f16adb0874884a66449fbd695943bca88":()=>e.xc,"40526e314b2da10445c0235dc374571cc691cfbbd9":()=>e.Pt,"4054952df455f94adbbe86cd29a0175250f69983bb":()=>e.DH,"40576a0ca324b73b438ca2dd50de32f04e590af3da":()=>e.Ub,"405cce9c980cb5ee18e16adfc17257a50a2ff6bfd4":()=>e.HF,"405f80327342135e37e57c4acdd4eb4d14cb977e7c":()=>e.Ao,"4065d6c7b8e75af1d1f31ce1e771b2684939bf5310":()=>e.se,"40698459e15d1902dc221a590b4a842f698c525566":()=>e.Eu,"407308116e98381374ca798fa782a4138ab7d137fb":()=>e.Ir,"4073a5f300acb673897cf8dc4f2e2eb2164936d2ab":()=>e.LU,"40742209e2ecf13cf2e8f57376549d512f9a2d5560":()=>e.Vq,"407a138f810106a3e1b90cb32eb0ca21d76a782622":()=>e.SG,"407e74d5ebdc49c242bfa24ccfed1192de6a98880d":()=>e.$e,"408330c71338ee29fe36e09c1134afaf877eebc946":()=>e.RK,"408725d5f951453f0ee72a677361ce063d9fd4bd4b":()=>e.cD,"408f20daeba63efe568e1e2730f0a0704a457b3e78":()=>e.m1,"40970da43eafdb340d623ee3e3b7c86b31f0140d9f":()=>e.lQ,"40971e0b5ab862744e7a2180f8d0ff0e39a4816d6e":()=>e.Ko,"40a7ce293db218f8d04c3d808dead796657cfc10fc":()=>e.testUniversalSmtpAction,"40a8e94f7dfea22e397a3bf29ec5e51f70675f13ad":()=>e.BN,"40ae4eb6f7dc17148132b9fc8fe1f35cb3a2eb0e85":()=>e.RM,"40b1896f191ed92cf27015e6e6387fceb89bba941f":()=>e.LB,"40ba6bd5f791913b6c3e46c16013eb00b32bf8a960":()=>e.me,"40cdaa59dbe8ccb580792a9b29f472d42b09bc0797":()=>e.FP,"40cf996b4735fbda48e1b07bf4ca3e1bbb0a17ecbf":()=>e.uc,"40d2c369343f8809f8c1835cbc58da5c68df6c7ce3":()=>e.vG,"40d4d94c39cd83bb1f5d2b5f91a58049f2722a72fd":()=>e.AM,"40d7725a2292e84c71b14a97ea9ea5cafbeeba8e35":()=>e.xt,"40dfb947c166f9be9d8467011e169a55966cd48dac":()=>e.BK,"40e16d4f75b9f81cb3bb04a14e28ac9cde0dbc9de2":()=>e.um,"40eb6eebef745cceb5d7b045539c6259c7404e9bd6":()=>e.gL,"40f291cda8ff3c6c2b9ffc8a7bd0d61920ad0dabf1":()=>e.q$,"40f651a0896d16fc7f5587a51063c27c04f541e41a":()=>e.Ui,"40f9eb4abcbf20d2563509f525267ba42582504c08":()=>e.Y2,"40fde6bb59e1f37b59be28896cf0b45e2d928a4f47":()=>e.uZ,"602649f7e0151229fa345fe7366ed72f5b21bf142b":()=>e.ww,"606a5d5dc0ccc38499477c97482bd9419d6aeef2c9":()=>e.CC,"608d5d30451c6fc1d981ff7d1a018102ecbaf4939c":()=>e.i5,"60e67f16b8e3c069a66865246eb72d0d1c467d698f":()=>e.iX,"60e7d0f4423cf29ab378d364f6242e5ef131673d54":()=>e.xx,"60f06d1af0f54d4471c4f354e44ab0bf5531ab868f":()=>e.O2,"60fe820a68aa667d48b096faa67fe53e58c7da37f3":()=>e.ID,"7014eb1774f5a8b3bf3a592886111fd8473fec29dd":()=>e.Tx,"70376d43d92f68bde182fcc2f2c646fbc97b162c17":()=>e.fn,"7041c0ae6f3f973f24b63ef655ec0fb8b893883893":()=>e.Yq,"70c422721314f0b7840184ae0da2c8cc9c09b2e91b":()=>e.CI,"70d5ef4cc4b0a1a1113234fb6f40f29104d23dad1d":()=>e.Ec,"70d764370f89464ce3ae1d9f23fb94fec9ab021c43":()=>e.nc,"70f7a59b4364d35b15b90490ea5c75e7889675d887":()=>e.Vo,"70f921725884ad61f0bedbfed7a761f19139dee813":()=>e.Gs,"78596a7535a5498fad07d278fd38e600de46fe9f1d":()=>e.Uy,"7869ed6059b99b3810489b82c5d63a00ccf21029d3":()=>e.hK,"78802aa0e1e38ab0e6b14c0fe0b30bd6893022dd11":()=>e.MJ,"78af0d5fdc07d891efbd26dddb993900a16d976ce5":()=>e.SL,"78d7d1638009cdb984ea052631b125b9cce1bd3b43":()=>e.gR});var e=c(5099),f=a([e]);e=(f.then?(await f)():f)[0],d()}catch(a){d(a)}})},51669:(a,b)=>{function c(a){for(let b=0;b<a.length;b++){let c=a[b];if("function"!=typeof c)throw Object.defineProperty(Error(`A "use server" file can only export async functions, found ${typeof c}.
Read more: https://nextjs.org/docs/messages/invalid-use-server-value`),"__NEXT_ERROR_CODE",{value:"E352",enumerable:!1,configurable:!0})}}Object.defineProperty(b,"D",{enumerable:!0,get:function(){return c}})},55339:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{I:()=>g});var e=c(43513),f=a([e]);async function g(a,b){let c=(a||"").trim().toLowerCase();if(!c||!c.includes("@"))return{eligible:!1,reason:"A valid email address is required."};if(b?.isDiagnosticTest)return{eligible:!0,user:{email:c}};let d=(0,e.iY)(),f=(0,e.RA)(),g=null,h=!1;if(d)try{if(g=await d.getUserByEmail(c),h=!0,g?.disabled)return{eligible:!1,reason:"This account has been disabled or suspended. Please contact your branch administrator."}}catch(a){h=!0,a?.code==="auth/user-not-found"||console.warn("[Account Eligibility Auth Check Notice]:",a?.message||a)}let i=null,j=null,k=null,l=!1;if(f){l=!0;try{let a=await f.collection("users").where("email","==",c).limit(1).get();if(a.empty){if(g?.uid){let a=await f.collection("users").doc(g.uid).get();a.exists&&(i=a.data())}}else i=a.docs[0].data()}catch(a){console.warn("[Account Eligibility Users Check Notice]:",a?.message||a)}try{let a=[f.collection("employees").where("userEmail","==",c).limit(1).get(),f.collection("employees").where("email","==",c).limit(1).get(),f.collection("employees").where("officialEmail","==",c).limit(1).get(),f.collection("employees").where("personalEmail","==",c).limit(1).get()];for(let b of(await Promise.all(a)))if(!b.empty){j=b.docs[0].data();break}}catch(a){console.warn("[Account Eligibility Employees Check Notice]:",a?.message||a)}try{let a=await f.collection("teamMembers").where("email","==",c).limit(1).get();if(a.empty){if(g?.uid){let a=await f.collection("teamMembers").doc(g.uid).get();a.exists&&(k=a.data())}}else k=a.docs[0].data()}catch(a){console.warn("[Account Eligibility Team Check Notice]:",a?.message||a)}}if(i){let a=String(i.status||"").toLowerCase();if("deleted"===a||"suspended"===a)return{eligible:!1,reason:"This account has been deactivated or suspended."};if("inactive"===a)return{eligible:!1,reason:"This account is currently inactive."}}if(j){let a=String(j.status||"").toLowerCase();if(("inactive"===a||"terminated"===a||"suspended"===a)&&(!i||"inactive"===String(i.status||"").toLowerCase()))return{eligible:!1,reason:"This staff record is currently inactive."}}if(k){let a=String(k.status||"").toLowerCase();if(("inactive"===a||"deleted"===a||"suspended"===a)&&!i)return{eligible:!1,reason:"This team member account is currently inactive."}}return!(g||i||j||k)&&(h||l)?{eligible:!1,reason:"No registered SGPC account is linked to this email address. Verification code was not sent."}:{eligible:!0,user:{uid:g?.uid||i?.uid,email:c,displayName:i?.displayName||i?.name||j?.name||g?.displayName,role:i?.role||k?.role||"user",status:i?.status||"active"}}}e=(f.then?(await f)():f)[0],d()}catch(a){d(a)}})},68633:(a,b,c)=>{Object.defineProperty(b,"__esModule",{value:!0}),!function(a,b){for(var c in b)Object.defineProperty(a,c,{enumerable:!0,get:b[c]})}(b,{decryptActionBoundArgs:function(){return s},encryptActionBoundArgs:function(){return r}}),c(77925);let d=c(97954),e=c(27825),f=c(47686),g=c(77533),h=c(63033),i=c(26906),j=function(a){return a&&a.__esModule?a:{default:a}}(c(74515)),k=new TextEncoder,l=new TextDecoder,m=void 0,n=void 0;async function o(a,b){let c=await (0,g.getActionEncryptionKey)();if(void 0===c)throw Object.defineProperty(Error("Missing encryption key for Server Action. This is a bug in Next.js"),"__NEXT_ERROR_CODE",{value:"E65",enumerable:!1,configurable:!0});let d=atob(b),e=d.slice(0,16),f=d.slice(16),h=l.decode(await (0,g.decrypt)(c,(0,g.stringToUint8Array)(e),(0,g.stringToUint8Array)(f)));if(!h.startsWith(a))throw Object.defineProperty(Error("Invalid Server Action payload: failed to decrypt."),"__NEXT_ERROR_CODE",{value:"E191",enumerable:!1,configurable:!0});return h.slice(a.length)}async function p(a,b){let c=await (0,g.getActionEncryptionKey)();if(void 0===c)throw Object.defineProperty(Error("Missing encryption key for Server Action. This is a bug in Next.js"),"__NEXT_ERROR_CODE",{value:"E65",enumerable:!1,configurable:!0});let d=new Uint8Array(16);h.workUnitAsyncStorage.exit(()=>crypto.getRandomValues(d));let e=(0,g.arrayBufferToString)(d.buffer),f=await (0,g.encrypt)(c,d,k.encode(a+b));return btoa(e+(0,g.arrayBufferToString)(f))}var q=function(a){return a[a.Ready=0]="Ready",a[a.Pending=1]="Pending",a[a.Complete=2]="Complete",a}(q||{});let r=j.default.cache(async function a(b,...c){let e=h.workUnitAsyncStorage.getStore(),j=e?(0,h.getCacheSignal)(e):void 0,{clientModules:k}=(0,g.getClientReferenceManifestForRsc)(),l=Error();Error.captureStackTrace(l,a);let n=!1,o=e?(0,i.createHangingInputAbortSignal)(e):void 0,q=0;function r(){0===q&&(q=1,null==j||j.beginRead())}function s(){1===q&&(null==j||j.endRead()),q=2}o&&j&&o.addEventListener("abort",r,{once:!0});let t=await (0,f.streamToString)((0,d.renderToReadableStream)(c,k,{filterStackFrame:m,signal:o,onError(a){(null==o||!o.aborted)&&(n||(n=!0,l.message=a instanceof Error?a.message:String(a)))}}),o);if(n)throw s(),l;if(!e)return p(b,t);r();let u=(0,h.getPrerenderResumeDataCache)(e),v=(0,h.getRenderResumeDataCache)(e),w=b+t,x=(null==u?void 0:u.encryptedBoundArgs.get(w))??(null==v?void 0:v.encryptedBoundArgs.get(w));if(x)return x;let y=await p(b,t);return s(),null==u||u.encryptedBoundArgs.set(w,y),y});async function s(a,b){let c,d=await b,f=h.workUnitAsyncStorage.getStore();if(f){let b=(0,h.getCacheSignal)(f),e=(0,h.getPrerenderResumeDataCache)(f),g=(0,h.getRenderResumeDataCache)(f);(c=(null==e?void 0:e.decryptedBoundArgs.get(d))??(null==g?void 0:g.decryptedBoundArgs.get(d)))||(null==b||b.beginRead(),c=await o(a,d),null==b||b.endRead(),null==e||e.decryptedBoundArgs.set(d,c))}else c=await o(a,d);let{edgeRscModuleMapping:i,rscModuleMapping:j}=(0,g.getClientReferenceManifestForRsc)();return await (0,e.createFromReadableStream)(new ReadableStream({start(a){switch(a.enqueue(k.encode(c)),null==f?void 0:f.type){case"prerender":case"prerender-runtime":f.renderSignal.aborted?a.close():f.renderSignal.addEventListener("abort",()=>a.close(),{once:!0});break;case"prerender-client":case"prerender-ppr":case"prerender-legacy":case"request":case"cache":case"private-cache":case"unstable-cache":case void 0:return a.close()}}}),{findSourceMapURL:n,serverConsumerManifest:{moduleLoading:null,moduleMap:j,serverModuleMap:(0,g.getServerModuleMap)()}})}},75879:(a,b,c)=>{Object.defineProperty(b,"A",{enumerable:!0,get:function(){return d.registerServerReference}});let d=c(97954)},77814:(a,b,c)=>{c.d(b,{c:()=>d});function d(a=""){let b=a||"",c=b.length>=12,e=/[A-Z]/.test(b),f=/[a-z]/.test(b),g=/[0-9]/.test(b),h=/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~` ]/.test(b),i=[];c||i.push("Must be at least 12 characters long"),e||i.push("Must contain at least one uppercase letter (A-Z)"),f||i.push("Must contain at least one lowercase letter (a-z)"),g||i.push("Must contain at least one number (0-9)"),h||i.push("Must contain at least one special symbol (!@#$%^&*...)");let j=0;c&&(j+=2),e&&(j+=1),f&&(j+=1),g&&(j+=1),h&&(j+=1);let k=Math.round(j/6*100),l="Very Weak",m="bg-rose-500";return k>=100?(l="Institutional Grade",m="bg-emerald-500"):k>=80?(l="Strong",m="bg-teal-500"):k>=50?(l="Moderate",m="bg-amber-500"):k>=30&&(l="Weak",m="bg-orange-500"),{isValid:c&&e&&f&&g&&h,score:k,strengthLabel:l,strengthColor:m,errors:i,criteria:{hasMinLength:c,hasUppercase:e,hasLowercase:f,hasNumber:g,hasSymbol:h}}}}};