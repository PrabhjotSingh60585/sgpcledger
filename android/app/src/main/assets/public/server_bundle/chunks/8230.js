"use strict";exports.id=8230,exports.ids=[8230],exports.modules={2964:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{I:()=>g});var e=c(80446),f=a([e]);async function g(a,b){let c=(a||"").trim().toLowerCase();if(!c||!c.includes("@"))return{eligible:!1,reason:"A valid email address is required."};if(b?.isDiagnosticTest)return{eligible:!0,user:{email:c}};let d=(0,e.iY)(),f=(0,e.RA)(),g=null,h=!1;if(d)try{if(g=await d.getUserByEmail(c),h=!0,g?.disabled)return{eligible:!1,reason:"This account has been disabled or suspended. Please contact your branch administrator."}}catch(a){h=!0,a?.code==="auth/user-not-found"||console.warn("[Account Eligibility Auth Check Notice]:",a?.message||a)}let i=null,j=null,k=null,l=!1;if(f){l=!0;try{let a=await f.collection("users").where("email","==",c).limit(1).get();if(a.empty){if(g?.uid){let a=await f.collection("users").doc(g.uid).get();a.exists&&(i=a.data())}}else i=a.docs[0].data()}catch(a){console.warn("[Account Eligibility Users Check Notice]:",a?.message||a)}try{let a=[f.collection("employees").where("userEmail","==",c).limit(1).get(),f.collection("employees").where("email","==",c).limit(1).get(),f.collection("employees").where("officialEmail","==",c).limit(1).get(),f.collection("employees").where("personalEmail","==",c).limit(1).get()];for(let b of(await Promise.all(a)))if(!b.empty){j=b.docs[0].data();break}}catch(a){console.warn("[Account Eligibility Employees Check Notice]:",a?.message||a)}try{let a=await f.collection("teamMembers").where("email","==",c).limit(1).get();if(a.empty){if(g?.uid){let a=await f.collection("teamMembers").doc(g.uid).get();a.exists&&(k=a.data())}}else k=a.docs[0].data()}catch(a){console.warn("[Account Eligibility Team Check Notice]:",a?.message||a)}}if(i){let a=String(i.status||"").toLowerCase();if("deleted"===a||"suspended"===a)return{eligible:!1,reason:"This account has been deactivated or suspended."};if("inactive"===a)return{eligible:!1,reason:"This account is currently inactive."}}if(j){let a=String(j.status||"").toLowerCase();if(("inactive"===a||"terminated"===a||"suspended"===a)&&(!i||"inactive"===String(i.status||"").toLowerCase()))return{eligible:!1,reason:"This staff record is currently inactive."}}if(k){let a=String(k.status||"").toLowerCase();if(("inactive"===a||"deleted"===a||"suspended"===a)&&!i)return{eligible:!1,reason:"This team member account is currently inactive."}}return!(g||i||j||k)&&(h||l)?{eligible:!1,reason:"No registered SGPC account is linked to this email address. Verification code was not sent."}:{eligible:!0,user:{uid:g?.uid||i?.uid,email:c,displayName:i?.displayName||i?.name||j?.name||g?.displayName,role:i?.role||k?.role||"user",status:i?.status||"active"}}}e=(f.then?(await f)():f)[0],d()}catch(a){d(a)}})},3382:(a,b,c)=>{c.d(b,{g:()=>e});let d=new Set(["iipllkgaqdvflnwu","yourapppassword","your-app-password","changeme","password","testpassword"]);function e(a,b){let c=(a||"").trim(),e=(b||"").replace(/[\s"'-]+/g,"");return!(!c.includes("@")||c.length<6||e.length<8||/^[*x\u2022]+$/i.test(e))&&!d.has(e.toLowerCase())}},3425:(a,b,c)=>{c.d(b,{$m:()=>k,tn:()=>i,Oh:()=>j});var d=c(55511),e=c.n(d),f=c(11194);async function g(a,b=260){try{return await f.toDataURL(a,{errorCorrectionLevel:"M",margin:2,width:b,color:{dark:"#000000",light:"#FFFFFF"}})}catch(c){return console.error("[QRCode Error]:",c),`https://api.qrserver.com/v1/create-qr-code/?size=${b}x${b}&data=${encodeURIComponent(a)}`}}let h="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";function i(){var a=e().randomBytes(20);let b=0,c=0,d="";for(let e=0;e<a.length;e++)for(c=c<<8|a[e],b+=8;b>=5;)d+=h[c>>>b-5&31],b-=5;return b>0&&(d+=h[c<<5-b&31]),d}function j(a,b,c=2){if(!a||!b)return!1;let d=a.trim().replace(/[\s-]/g,"").toUpperCase(),f=b.trim().replace(/[\s-]/g,"");if(6!==f.length||!/^\d{6}$/.test(f))return!1;let g=Math.max(2,c);for(let a=-g;a<=g;a++)try{if(function(a,b=30,c=0){let d=function(a){let b=a.toUpperCase().replace(/=+$/,"").replace(/[\s-]/g,""),c=0,d=0,e=[];for(let a=0;a<b.length;a++){let f=h.indexOf(b[a]);-1!==f&&(d=d<<5|f,(c+=5)>=8&&(e.push(d>>>c-8&255),c-=8))}return Buffer.from(e)}(a),f=Math.floor(Math.floor(Date.now()/1e3)/b)+c,g=Buffer.alloc(8);g.writeBigInt64BE(BigInt(f),0);let i=e().createHmac("sha1",d);i.update(g);let j=i.digest(),k=15&j[j.length-1];return(((127&j[k])<<24|(255&j[k+1])<<16|(255&j[k+2])<<8|255&j[k+3])%1e6).toString().padStart(6,"0")}(d,30,a)===f)return!0}catch(a){}return!1}async function k(a,b,c="SGPC Ledger"){let d=(a||"admin@sgpcledger.org").trim(),e=b.trim().replace(/[\s-]/g,"").toUpperCase(),f=encodeURIComponent(c),h=encodeURIComponent(d),i=`otpauth://totp/${f}:${h}?secret=${e}&issuer=${f}&algorithm=SHA1&digits=6&period=30`,j=await g(i,260);return{secret:e,otpAuthUri:i,qrCodeUrl:j,formattedSecret:e.match(/.{1,4}/g)?.join(" ")||e}}},8798:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{c:()=>h});var e=c(80446),f=c(79414),g=a([e]);async function h(a,b,c){let d=(0,e.RA)();if(!d)return void console.warn("[Attendance Auto Process] Firebase Admin DB is unavailable.");let g=await d.collection("employees").where("branchId","==",a).get(),h=[];g.forEach(a=>{h.push({id:a.id,...a.data()})});let i=await d.collection("holidays").doc(a).get(),j=[];i.exists&&(j=i.data()?.holidays||[]);let k=b.toString().padStart(2,"0"),l=`${c}-${k}-01`,m=`${c}-${k}-32`,n=await d.collection("attendance_logs").where("branchId","==",a).where("punchTime",">=",l).where("punchTime","<",m).get(),o=[];n.forEach(a=>{let b=a.data(),c=b.punchTime.replace("T"," "),d=c.substring(0,10),e=c.substring(11,16);o.push({employeeId:b.employeeId||b.biometricId||"",date:d,time:e})});let p={month:b,year:c,holidays:j,employees:h,halfDayThresholdHours:4,singlePunchPolicy:"half_day",considerSundaysAsOff:!0,includeHolidays:!0},q=(0,f.SE)(o,h,p),{summaries:r}=(0,f.CG)(q,p),s=d.collection("biometricData").doc(a),t=await s.get(),u=t.exists?t.data():void 0,v=Array.isArray(u?.data)?u.data:[],w=new Map;v.forEach(a=>{a?.employeeId&&a?.date&&w.set(`${String(a.employeeId).trim()}_${a.date}`,a)}),q.forEach(a=>{a.employeeId&&a.date&&w.set(`${String(a.employeeId).trim()}_${a.date}`,{...a,source:"biometric_auto_sync"})}),await s.set({branchId:a,data:Array.from(w.values()),updatedAt:new Date().toISOString(),lastAutoProcessedAt:new Date().toISOString(),lastAutoProcessedPeriod:`${c}-${k}`},{merge:!0})}e=(g.then?(await g)():g)[0],d()}catch(a){d(a)}})},10655:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{Fn:()=>q,XT:()=>p,ee:()=>k,iG:()=>n,s8:()=>l,sP:()=>r});var e=c(55511),f=c.n(e),g=c(80446),h=c(16569),i=c(8798),j=a([g,i]);function k(a){let b=a.serialNumber||"UNKNOWN";return`GET OPTION FROM: ${b}
Stamp=9999
OpStamp=9999
PhotoStamp=0
ErrorDelay=60
Delay=30
TransTimes=00:00;14:05
TransInterval=1
TransFlag=TransData AttLog	OpLog	EnrollUser	ChgUser	EnrollFP	ChgFP
TimeZone=330
Realtime=1
Encrypt=0
`}function l(a){if(!a||"string"!=typeof a)return[];let b=a.split(/\r?\n/).map(a=>a.trim()).filter(a=>a.length>0&&!a.startsWith("#")),c=[];for(let a of b){let b=a.split("	").map(a=>a.trim());if(b.length<2&&(b=a.split(/\s+/).filter(Boolean)).length>=3){let d=b[0],e=b[1],f=b[2],g=b[3]||"0",i=b[4]?parseInt(b[4],10):1,j=(0,h.OW)(e),k=(0,h.tU)(f);d&&j&&k&&c.push({pin:d,dateTime:`${j} ${k}`,logDate:j,logTime:k,status:m(g),verifyType:i,rawLine:a});continue}if(b.length>=2){let d=b[0],e=b[1],f=b[2]||"0",g=b[3]?parseInt(b[3],10):1,i=b[4]||"",j="",k="";if(e.includes("T")){let a=e.split("T");j=a[0]||"",k=a[1]||""}else if(e.includes(" ")){let a=e.split(" ");j=a[0]||"",k=a[1]||""}let l=(0,h.OW)(j),n=(0,h.tU)(k);d&&l&&n&&c.push({pin:d,dateTime:`${l} ${n}`,logDate:l,logTime:n,status:m(f),verifyType:g,workCode:i,rawLine:a})}}return c}function m(a){let b=String(a).trim();switch(b){case"0":return"In";case"1":return"Out";case"2":return"Break-Out";case"3":return"Break-In";case"4":return"Overtime-In";case"5":return"Overtime-Out";default:return(0,h.eu)(b)}}async function n(a,b,d,e){let j=String(a||"").trim();if(0===b.length)return{success:!0,count:0,saved:0,duplicates:0,invalid:0,branchId:d,deviceSerialNumber:j};let k=(0,g.RA)();if(!k)throw Error("Attendance storage is unavailable; the terminal should retry this punch.");let l=0,m=0,n=new Set,o=new Map,p=new Map;if(k)try{(await k.collection("employees").where("branchId","==",d).get()).forEach(a=>{let b=a.data(),c=a.id,d=b.name||"";if(b.biometricId){let a=String(b.biometricId).trim();o.set(a,c),o.set(a.replace(/^0+/,""),c),p.set(a,d)}if(b.employeeId){let a=String(b.employeeId).trim();o.set(a,c),p.set(a,d)}})}catch(a){console.warn("[ADMS Punch Ingest] Employee mapping lookup notice:",a?.message)}for(let a=0;a<b.length;a+=400){let c=b.slice(a,a+400).map(a=>{let b=`${d}_${a.pin}_${a.logDate}_${a.logTime}`,c=f().createHash("sha256").update(b).digest("hex"),e=k?k.collection("attendance_logs").doc(c):null;return{r:a,hashId:c,docRef:e}}),g=[];if(k&&c.length>0)try{let a=c.map(a=>a.docRef).filter(Boolean);a.length>0&&(g=await k.getAll(...a))}catch(a){console.warn("[ADMS Ingest] Existing check notice:",a?.message)}if(k){let a=k.batch();for(let b=0;b<c.length;b++){let{r:f,hashId:i,docRef:k}=c[b];g[b]?.exists?m++:l++;let q=o.get(f.pin)||o.get(f.pin.replace(/^0+/,"")),r=p.get(f.pin),s=(0,h.o7)(f.logDate),t={id:i,branchId:d,employeeId:q,employeeName:r,biometricId:f.pin,deviceId:j||"ZKTeco_ADMS",punchTime:`${f.logDate}T${f.logTime}`,punchType:f.status,syncStatus:"success",source:"ADMS_PUSH",monthKey:s,logDate:f.logDate,logTime:f.logTime,metadata:{verifyType:f.verifyType,workCode:f.workCode,clientIp:e,rawLine:f.rawLine},createdAt:new Date().toISOString()};k&&a.set(k,t),/^\d{4}-\d{2}$/.test(s)&&n.add(s)}await a.commit()}}try{let{saveLocalPunches:a}=c(65420);a(b.map(a=>({biometricId:a.pin,logDate:a.logDate,logTime:a.logTime,direction:a.status,deviceNo:j,source:"API_PUSH"})))}catch(a){}if(k&&j)try{let a=k.collection("biometric_devices").doc(j),b=await a.get();if(b.exists){let c=b.data()?.totalPunchesReceived||0;await a.update({totalPunchesReceived:c+l,lastPunchAt:new Date().toISOString(),lastSeenAt:new Date().toISOString()})}}catch(a){}if(l>0&&n.size>0)for(let a of Array.from(n)){let[b,c]=a.split("-");await (0,i.c)(d,parseInt(c,10),parseInt(b,10)).catch(a=>{throw console.error("[ADMS Auto Process Error]:",a?.message),a})}return{success:!0,count:b.length,saved:l,duplicates:m,invalid:0,branchId:d,deviceSerialNumber:j}}async function o(a){let b=(0,g.RA)();if(!b)return{success:!1,error:"Database unavailable"};try{let c=`cmd_${Date.now()}_${Math.random().toString(36).substring(2,6)}`,d={id:c,serialNumber:a.serialNumber,branchId:a.branchId,type:a.type,payload:a.payload,status:"pending",createdAt:new Date().toISOString()};await b.collection("biometric_commands").doc(c).set(d);try{let c=b.collection("biometric_devices").doc(a.serialNumber),d=await c.get();if(d.exists){let a=d.data()?.pendingCommandsCount||0;await c.update({pendingCommandsCount:a+1})}}catch(a){}return{success:!0,commandId:c}}catch(a){return{success:!1,error:a?.message}}}async function p(a){let b=String(a.biometricId).trim(),c=a.name.replace(/[\t\r\n]/g," ").trim(),d=`DATA USER PIN=${b}	Name=${c}	Pri=${a.privilege||0}	Card=${a.card||""}	Grp=1`;return o({serialNumber:a.serialNumber,branchId:a.branchId,type:"DATA_USER",payload:d})}async function q(a){let b=a.customTime;if(!b){let a=new Date;b=new Date(a.getTime()+198e5).toISOString().replace("T"," ").substring(0,19)}let c=`SET TIME ${b}`;return o({serialNumber:a.serialNumber,branchId:a.branchId,type:"SET_TIME",payload:c})}async function r(a){let b="CLEAR_LOG"===a.action?"CLEAR LOG":a.action;return o({serialNumber:a.serialNumber,branchId:a.branchId,type:a.action,payload:b})}[g,i]=j.then?(await j)():j,d()}catch(a){d(a)}})},14519:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{A_:()=>S,BZ:()=>B,CP:()=>s,G2:()=>F,Jq:()=>G,LH:()=>C,Mb:()=>t,Me:()=>y,Ph:()=>U,Qo:()=>K,Ut:()=>H,Xz:()=>I,Y0:()=>T,Zm:()=>M,em:()=>R,fY:()=>L,hi:()=>O,kJ:()=>W,kR:()=>P,l3:()=>V,nP:()=>N,ry:()=>w,sV:()=>p,us:()=>J,v$:()=>E,vo:()=>D,xB:()=>o,zz:()=>Q});var e=c(53982),f=c(29021),g=c.n(f),h=c(33873),i=c.n(h),j=c(79285),k=c(80446),l=c(41391),m=c(3382),n=a([e,k]);[e,k]=n.then?(await n)():n;let X=null,Y=null;function o(a){X={...X||{},...a}}function p(a){Y=a}function q(){try{if("undefined"!=typeof process&&"function"==typeof process.cwd){let a=i().resolve(process.cwd(),".env.local");if(g().existsSync(a)){let b=g().readFileSync(a,"utf8"),c={};return b.split(/\r?\n/).forEach(a=>{let b=a.trim();if(!b||b.startsWith("#"))return;let d=b.indexOf("=");if(d>0){let a=b.substring(0,d).trim(),e=b.substring(d+1).trim();(e.startsWith('"')&&e.endsWith('"')||e.startsWith("'")&&e.endsWith("'"))&&(e=e.slice(1,-1)),c[a]=e}}),c}}}catch(a){}return{}}function r(){let a={user:(process.env.GMAIL_USER||process.env.SMTP_USER||l?.user||"").trim(),pass:(process.env.GMAIL_APP_PASSWORD||process.env.SMTP_PASS||l?.pass||"").replace(/[\s"'-]+/g,""),host:(process.env.SMTP_HOST||l?.host||"smtp.gmail.com").trim(),port:Number(process.env.SMTP_PORT||l?.port)||587,fromEmail:(process.env.SGPC_NOREPLY_EMAIL||l?.fromEmail||"").trim(),fromName:(process.env.SGPC_FROM_NAME||l?.fromName||"SGPC LEDGER").trim()};try{if("undefined"!=typeof process&&"function"==typeof process.cwd){let b=i().resolve(process.cwd(),"src","lib","smtp-config.json");if(g().existsSync(b)){let c=g().readFileSync(b,"utf8"),d=JSON.parse(c);return{...a,...d.user?{user:d.user.trim()}:{},...d.pass?{pass:d.pass.replace(/[\s"'-]+/g,"")}:{},...d.host?{host:d.host.trim()}:{},...d.port?{port:Number(d.port)}:{},...d.fromEmail?{fromEmail:d.fromEmail.trim()}:{},...d.fromName?{fromName:d.fromName.trim()}:{}}}}}catch(a){}return a}function s(a){try{if("undefined"==typeof process||"function"!=typeof process.cwd)return;let b=i().resolve(process.cwd(),"src","lib","smtp-config.json"),c={...r(),...a};g().writeFileSync(b,JSON.stringify(c,null,2),"utf8")}catch(a){}}function t(a){try{if("undefined"==typeof process||"function"!=typeof process.cwd)return;let b=i().resolve(process.cwd(),".env.local"),c="";try{g().existsSync(b)&&(c=g().readFileSync(b,"utf8"))}catch(a){}let d=c.split(/\r?\n/),e=new Set,f=d.map(b=>{let c=b.trim();if(!c||c.startsWith("#"))return b;let d=c.indexOf("=");if(d>0){let b=c.substring(0,d).trim();if(b in a)return e.add(b),`${b}=${a[b]}`}return b});Object.entries(a).forEach(([a,b])=>{e.has(a)||f.push(`${a}=${b}`)});try{g().writeFileSync(b,f.join("\n"),"utf8")}catch(a){console.warn("[Env Local Safe Notice]: Container filesystem is read-only. In-memory runtime applied.")}}catch(a){console.warn("[Env Local Update Warning]:",a)}}function u(){let a=Y,b=q(),c=r(),d=X?.user||"",e=X?.pass||"",f=X?.host||"",g=X?.port||0,h=X?.fromEmail||"",i=X?.fromName||"";"undefined"!=typeof process&&process.env&&(d||(d=process.env.GMAIL_USER||process.env.SMTP_USER||process.env.SMTP_USERNAME||process.env.APP_GMAIL_USER||process.env.EMAIL_USER||process.env.MAIL_USER||process.env.NEXT_PUBLIC_GMAIL_USER||process.env.NEXT_PUBLIC_SMTP_USER||""),e||(e=process.env.GMAIL_APP_PASSWORD||process.env.SMTP_PASS||process.env.SMTP_PASSWORD||process.env.GMAIL_PASS||process.env.EMAIL_PASS||process.env.EMAIL_PASSWORD||process.env.MAIL_PASS||process.env.MAIL_PASSWORD||process.env.NEXT_PUBLIC_GMAIL_APP_PASSWORD||process.env.NEXT_PUBLIC_SMTP_PASS||""),f||(f=process.env.SMTP_HOST||process.env.GMAIL_HOST||""),g||(g=Number(process.env.SMTP_PORT||process.env.GMAIL_PORT)||0),h||(h=process.env.SGPC_NOREPLY_EMAIL||process.env.GMAIL_USER||process.env.SMTP_USER||""),i||(i=process.env.SGPC_FROM_NAME||"SGPC LEDGER")),d||(d=b.GMAIL_USER||b.SMTP_USER||b.SMTP_USERNAME||b.APP_GMAIL_USER||b.EMAIL_USER||b.MAIL_USER||""),e||(e=b.GMAIL_APP_PASSWORD||b.SMTP_PASS||b.SMTP_PASSWORD||b.GMAIL_PASS||b.EMAIL_PASS||b.EMAIL_PASSWORD||b.MAIL_PASS||b.MAIL_PASSWORD||""),f||(f=b.SMTP_HOST||""),g||(g=Number(b.SMTP_PORT)||0),h||(h=b.SGPC_NOREPLY_EMAIL||b.GMAIL_USER||b.SMTP_USER||""),i||(i=b.SGPC_FROM_NAME||"SGPC LEDGER"),!d&&c?.user&&(d=c.user),!e&&c?.pass&&(e=c.pass),(!f||"smtp.gmail.com"===f)&&c?.host&&(f=c.host),!g&&c?.port&&(g=Number(c.port)),!h&&c?.fromEmail&&(h=c.fromEmail),(!i||"SGPC LEDGER"===i)&&c?.fromName&&(i=c.fromName),f||(f="smtp.gmail.com"),g||(g=587);let j=d.trim(),k=e.replace(/[\s"'-]+/g,""),l=!!(a?.accessToken||"undefined"!=typeof process&&(process.env?.GMAIL_ACCESS_TOKEN||process.env?.GOOGLE_ACCESS_TOKEN)||b.GMAIL_ACCESS_TOKEN||b.GOOGLE_ACCESS_TOKEN),n=j||"",o=k||"",p=g||587;return{user:n,pass:o,host:f||"smtp.gmail.com",port:p,fromEmail:h||n,fromName:i||"SGPC LEDGER",isConfigured:(0,m.g)(n,o),hasOAuthToken:l,oauthEmail:a?.email||"undefined"!=typeof process&&process.env?.APP_GMAIL_USER||b.APP_GMAIL_USER||""}}let Z=null,$=Number(process.env.SMTP_CLOUD_SYNC_TTL_MS)||6e4;async function v(a=!1){let b=Date.now();if(!a&&Z&&b-Z.fetchedAt<$)return Z.config;try{let a=(0,k.RA)(),c=null;if(a){let b=await a.collection("otps").doc("email_gateway").get();b.exists||(b=await a.collection("system_settings").doc("email_gateway").get()),b.exists||(b=await a.collection("system_settings").doc("smtp_config").get()),b.exists||(b=await a.collection("system_settings").doc("smtp_settings").get()),b.exists&&(c=b.data())}else{let a=j.C?.projectId||process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,b=j.C?.apiKey||process.env.NEXT_PUBLIC_FIREBASE_API_KEY;if(a&&b)try{for(let d of[`https://firestore.googleapis.com/v1/projects/${a}/databases/(default)/documents/otps/email_gateway?key=${b}`,`https://firestore.googleapis.com/v1/projects/${a}/databases/(default)/documents/system_settings/smtp_config?key=${b}`]){let a=await fetch(d,{headers:{"Content-Type":"application/json"},cache:"no-store"});if(a.ok){let b=await a.json();if(b?.fields){c={user:b.fields.user?.stringValue||"",pass:b.fields.pass?.stringValue||"",host:b.fields.host?.stringValue||"smtp.gmail.com",port:Number(b.fields.port?.integerValue||b.fields.port?.stringValue||587),fromEmail:b.fields.fromEmail?.stringValue||"",fromName:b.fields.fromName?.stringValue||"SGPC LEDGER"};break}}}}catch(a){console.warn("[SMTP REST Sync Warning]:",a?.message||a)}}if(!c)return Z={fetchedAt:b,config:null},null;let d=String(c.user||"").trim(),e=String(c.pass||"").replace(/[\s"'-]+/g,""),f=String(c.host||"smtp.gmail.com").trim(),g=Number(c.port)||587,h=String(c.fromEmail||d).trim(),i=String(c.fromName||"SGPC LEDGER").trim();if(!(0,m.g)(d,e)||!f||g<1||g>65535)return console.warn(`[SMTP Cloud Sync]: Ignored invalid Firestore email_gateway record for "${d||"(no user)"}". Keeping locally resolved credentials.`),Z={fetchedAt:b,config:null},null;let l={user:d,pass:e,host:f,port:g,fromEmail:h,fromName:i};o(l);let n=r();return((n?.user||"").trim()!==d||(n?.pass||"").replace(/[\s"'-]+/g,"")!==e||(n?.host||"").trim()!==f||Number(n?.port)!==g||(n?.fromEmail||"").trim()!==h)&&(s(l),t({GMAIL_USER:d,GMAIL_APP_PASSWORD:e,SMTP_HOST:f,SMTP_PORT:String(g),SGPC_NOREPLY_EMAIL:h,SGPC_FROM_NAME:i})),"undefined"!=typeof process&&process.env&&(process.env.GMAIL_USER=d,process.env.GMAIL_APP_PASSWORD=e,process.env.SMTP_HOST=f,process.env.SMTP_PORT=String(g),process.env.SGPC_NOREPLY_EMAIL=h,process.env.SGPC_FROM_NAME=i),Z={fetchedAt:b,config:l},l}catch(a){return console.warn("[SMTP Cloud Sync Notice]:",a?.message),Z={fetchedAt:b,config:null},null}}async function w(){return await v(),u()}function x(a){let b=(a.host||"smtp.gmail.com").trim(),c=Number(a.port)||587,d=465===c||void 0!==a.secure&&!!a.secure,f=Number(process.env.SMTP_CONNECTION_TIMEOUT_MS)||9e3,g=Number(process.env.SMTP_GREETING_TIMEOUT_MS)||9e3,h=Number(process.env.SMTP_SOCKET_TIMEOUT_MS)||12e3,i=(a.user||"").trim(),j=(a.pass||"").replace(/[\s"'-]+/g,"");return d||465===c?e.default.createTransport({host:b,port:465,secure:!0,auth:{user:i,pass:j},tls:{rejectUnauthorized:!1,minVersion:"TLSv1.2"},connectionTimeout:f,greetingTimeout:g,socketTimeout:h}):e.default.createTransport({host:b,port:c,secure:!1,requireTLS:587===c,auth:{user:i,pass:j},tls:{rejectUnauthorized:!1,minVersion:"TLSv1.2"},connectionTimeout:f,greetingTimeout:g,socketTimeout:h})}async function y(a){try{let b=u(),c=(a?.user||b.user||"").trim(),d=(a?.pass||b.pass||"").replace(/[\s"'-]+/g,""),e=(a?.host||b.host||"smtp.gmail.com").trim(),f=Number(a?.port)||b.port||587,g=Number(process.env.SMTP_CONNECTION_TIMEOUT_MS)||9e3;if(!(0,m.g)(c,d))return{success:!1,message:'Gmail address and 16-character Google App Password are required. Open Settings and click "Save & Connect SMTP" first.',error:"Incomplete or placeholder credentials"};try{let h={host:e,port:f,secure:465===f,user:c,pass:d,fromName:a?.fromName||b.fromName,fromEmail:a?.fromEmail||b.fromEmail},i=x(h);return await Promise.race([i.verify(),new Promise((a,b)=>setTimeout(()=>b(Error(`SMTP verify timed out after ${g}ms (${e}:${f}). The network may be blocking outbound SMTP — check firewall/Vercel egress or switch to port 465.`)),g))]),{success:!0,message:`Successfully connected to Gmail SMTP (${e}:${f}) as ${c}!`,error:null}}catch(j){let g=j?.message||"";if(g.includes("535")||g.includes("534")||g.toLowerCase().includes("bad credentials")||g.toLowerCase().includes("username and password not accepted")||g.toLowerCase().includes("please log in via your web browser"))return{success:!1,message:"Gmail Authentication Rejected (Error 534/535): Google strictly requires a 16-character Google App Password (e.g. abcd efgh ijkl mnop) generated from myaccount.google.com/apppasswords. Normal Gmail passwords are not accepted.",error:"Invalid Google App Password (534/535)"};let h=465===f?587:465;try{let f={host:e,port:h,secure:465===h,user:c,pass:d,fromName:a?.fromName||b.fromName,fromEmail:a?.fromEmail||b.fromEmail},g=x(f);return await g.verify(),{success:!0,message:`Successfully connected to Gmail SMTP via alternate port ${h} as ${c}!`,error:null}}catch(a){console.warn(`[SMTP Port ${h} Fallback Warning]:`,a?.message)}let i=g||"SMTP Connection failed";return(i.includes("ETIMEDOUT")||i.includes("ECONNREFUSED")||i.includes("ENOTFOUND"))&&(i="Network connection to Google SMTP servers (smtp.gmail.com) timed out. Settings saved in local profile and will be used when live network connection is available."),{success:!1,message:i,error:i}}}catch(a){return{success:!1,message:a?.message||"SMTP verification encountered an error.",error:a?.message||"SMTP Error"}}}async function z(a,b){let c=[],d=a=>{c.push(`[${new Date().toISOString().substring(11,19)}] ${a}`)};try{let e=(a.user||"").trim(),f=(a.pass||"").replace(/[\s"'-]+/g,""),g=b.to.trim().toLowerCase();if(!e||!f)return d("ERROR: Missing SMTP credentials."),{success:!1,diagnosticLog:c,error:"SMTP credentials missing: GMAIL_USER and GMAIL_APP_PASSWORD are required."};let h=b.fromName||a.fromName||"SGPC LEDGER",i=b.fromEmail||a.fromEmail||e,j=b.replyTo||`"${h} Support" <${i}>`,k=e.toLowerCase().endsWith("@gmail.com")||e.toLowerCase().endsWith("@googlemail.com")?`"${h} (No-Reply)" <${e}>`:`"${h}" <${i}>`,l=b.text||b.html.replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim(),m={from:k,to:g,replyTo:j,subject:b.subject,html:b.html,text:l,attachments:b.attachments,headers:{"X-Mailer":"SGPC Institutional LedgerLink Dispatcher v4.2","X-Priority":"3 (Normal)","Auto-Submitted":"auto-generated","X-Auto-Response-Suppress":"All","Feedback-ID":"SGPC-SECURITY:AUTH:SGPCLEDGER","List-Unsubscribe":`<mailto:${i}?subject=unsubscribe>`,...b.headers||{}}},n=a=>{let b=String(a?.code||"").toUpperCase(),c=String(a?.message||"").toUpperCase();return["ETIMEDOUT","ESOCKETTIMEDOUT","ECONNREFUSED","ECONNRESET","EAI_AGAIN","ENETUNREACH","EHOSTUNREACH"].some(a=>b===a||c.includes(a))},o=async a=>{let b;for(let c=1;c<=2;c+=1)try{return await a.sendMail(m)}catch(e){if(b=e,!n(e)||2===c)throw e;let a=500*c;d(`Transient SMTP failure on attempt ${c}; retrying in ${a}ms...`),await new Promise(b=>setTimeout(b,a))}throw b},p=Number(a.port)||587;d(`Initializing Nodemailer transport (${a.host||"smtp.gmail.com"}:${p})...`);let q={...a,port:p,secure:465===p},r=x(q);d(`Dispatching email to recipient: ${g}...`);try{let a=await o(r);return d(`SUCCESS: Accepted by Gmail SMTP server: ${a.response||a.messageId}`),{success:!0,messageId:a.messageId,response:a.response,diagnosticLog:c,error:null}}catch(f){let b=f?.message||"";d(`Primary Port ${p} error: ${b}`);let e=465===p?587:465;if(n(f)){d(`Attempting automatic fallback to Port ${e}...`);try{let b=x({...a,port:e,secure:465===e}),f=await o(b);return d(`SUCCESS: Accepted via Port ${e}: ${f.response||f.messageId}`),{success:!0,messageId:f.messageId,response:f.response,diagnosticLog:c,error:null}}catch(a){d(`Port ${e} fallback also failed: ${a.message}`)}}throw f}}catch(b){d(`ERROR: ${b.message||"SMTP delivery failed"}`);let a=b.message||"SMTP delivery failed";return(a.includes("535")||a.includes("534")||a.toLowerCase().includes("bad credentials")||a.toLowerCase().includes("username and password not accepted")||a.toLowerCase().includes("please log in via your web browser"))&&(a="Google SMTP Authentication Failed (Error 534/535): Invalid Gmail App Password. Make sure you generate a 16-character Google App Password (not your regular Gmail password) from myaccount.google.com/apppasswords."),{success:!1,diagnosticLog:c,error:a}}}async function A(){try{let a=(0,k.RA)();if(a){let b=await a.collection("system_settings").doc("super_admin_config").get();if(b.exists){let a=b.data();if(a?.globalSmtpEnabled!==void 0)return{globalSmtpEnabled:!!a.globalSmtpEnabled}}}}catch(a){}return{globalSmtpEnabled:!0}}async function B(a){let{toEmail:b,subject:c,html:d,text:e,fromName:f="SGPC LEDGER",fromEmail:g,replyTo:h,accessToken:i,user:j,pass:k,host:l,port:m,attachments:n}=a;if(!b||"string"!=typeof b||!b.trim()||!b.includes("@"))return console.warn(`[SMTP Live Dispatch]: Skipped dispatch because recipient email is missing or invalid: "${b}"`),{success:!1,isLiveEmailSent:!1,isConfigured:!0,transport:"none",diagnosticLog:[`Invalid recipient email provided: "${b}"`],error:"Valid recipient email address is required."};let p=b.trim().toLowerCase(),r=(j||"").trim(),s=(k||"").replace(/[\s"'-]+/g,""),t=(g||r||"").trim(),u=h||(t?`"SGPC LEDGER Support" <${t}>`:void 0),v=await A();if(!1===v.globalSmtpEnabled)return{success:!0,isLiveEmailSent:!0,isConfigured:!0,transport:"simulated_by_admin_toggle",diagnosticLog:["Simulated dispatch. Global SMTP is disabled in Super Admin settings."],error:null};if(r&&s&&s.length>=8&&!r.includes("***")){let a={host:l||"smtp.gmail.com",port:Number(m)||587,user:r,pass:s,fromName:f,fromEmail:r},b=await z(a,{to:p,subject:c,html:d,text:e,fromName:f,fromEmail:r,replyTo:u,attachments:n});return b.success?(o(a),{success:!0,isLiveEmailSent:!0,isConfigured:!0,messageId:b.messageId,transport:`gmail_smtp (${r})`,diagnosticLog:b.diagnosticLog,error:null}):(console.warn("[SMTP Live Dispatch Failed]:",b.error),{success:!1,isLiveEmailSent:!1,isConfigured:!0,transport:"gmail_smtp_error",diagnosticLog:b.diagnosticLog,error:b.error||"SMTP delivery failed."})}let x=await w();if(x.isConfigured||console.warn("[SMTP Live Dispatch]: No usable Gmail SMTP credentials resolved (checked runtime, env, .env.local, smtp-config.json and Firestore). Falling through to Resend / Gmail OAuth transports."),x.isConfigured&&x.pass&&x.pass.length>=8)try{let a=await z({host:x.host,port:x.port,user:x.user,pass:x.pass,fromName:f||x.fromName,fromEmail:x.fromEmail||t},{to:p,subject:c,html:d,text:e,fromName:f||x.fromName,fromEmail:x.fromEmail||t,replyTo:u||`"SGPC LEDGER Support" <${x.fromEmail||t}>`,attachments:n});if(a.success)return{success:!0,isLiveEmailSent:!0,isConfigured:!0,messageId:a.messageId,transport:`gmail_smtp (${x.user})`,diagnosticLog:a.diagnosticLog,error:null};{console.warn("[SMTP Live Dispatch Failed]:",a.error);let b=!!process.env.RESEND_API_KEY,c=!!(i||Y?.accessToken||process.env.GMAIL_ACCESS_TOKEN||process.env.GOOGLE_ACCESS_TOKEN||q().GMAIL_ACCESS_TOKEN);if(!b&&!c)return{success:!1,isLiveEmailSent:!1,isConfigured:!0,transport:"gmail_smtp_error",diagnosticLog:a.diagnosticLog,error:a.error||"SMTP delivery failed."}}}catch(a){console.warn("[SMTP Transport Exception]:",a.message)}let y=process.env.RESEND_API_KEY;if(y)try{let a=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${y}`,"Content-Type":"application/json"},body:JSON.stringify({from:`${f} <${t}>`,to:[p],subject:c,html:d,text:e})});if(a.ok){let b=await a.json();return{success:!0,isLiveEmailSent:!0,isConfigured:!0,messageId:b.id,transport:"resend_api",error:null}}}catch(a){console.warn("[Resend Transport Warning]:",a.message)}let B=q(),C=i||Y?.accessToken||process.env.GMAIL_ACCESS_TOKEN||process.env.GOOGLE_ACCESS_TOKEN||B.GMAIL_ACCESS_TOKEN;if(C)try{let a=`====_SGPC_LIVE_${Date.now()}_====`,b=Y?.email||t||B.APP_GMAIL_USER||"babaajapalsingh@gmail.com",g=[`From: "${f}" <${b}>`,`To: <${p}>`,`Subject: =?UTF-8?B?${Buffer.from(c).toString("base64")}?=`,`Date: ${new Date().toUTCString()}`,"MIME-Version: 1.0",`Content-Type: multipart/alternative; boundary="${a}"`,"",`--${a}`,'Content-Type: text/plain; charset="UTF-8"',"Content-Transfer-Encoding: base64","",Buffer.from(e||d.replace(/<[^>]+>/g," ")).toString("base64"),"",`--${a}`,'Content-Type: text/html; charset="UTF-8"',"Content-Transfer-Encoding: base64","",Buffer.from(d).toString("base64"),"",`--${a}--`].join("\r\n"),h=Buffer.from(g).toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""),i=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",{method:"POST",headers:{Authorization:`Bearer ${C}`,"Content-Type":"application/json"},body:JSON.stringify({raw:h})});if(i.ok){let a=await i.json();return{success:!0,isLiveEmailSent:!0,isConfigured:!0,messageId:a.id,transport:"gmail_api",error:null}}{let a=await i.json().catch(()=>({})),b=a?.error?.message||`Google API returned status ${i.status}`;return console.warn("[Gmail REST API Error]:",b),{success:!1,isLiveEmailSent:!1,isConfigured:!0,transport:"gmail_api_error",error:`Google Gmail API Authorization Error: ${b}. Please click "Re-Authorize Gmail" in Settings.`}}}catch(a){console.warn("[Gmail REST API Transport Warning]:",a.message)}let D=[`[${new Date().toISOString().substring(11,19)}] Recipient: ${p}`,`[${new Date().toISOString().substring(11,19)}] Status: No active Gmail App Password or Google OAuth token configured on server.`,`[${new Date().toISOString().substring(11,19)}] Action Required: Enter your 16-character Google App Password in Settings and click "Save & Connect SMTP".`];return{success:!1,isLiveEmailSent:!1,isConfigured:!1,messageId:`SGPC-MSG-${Date.now()}`,transport:"unconfigured",error:'No active Gmail SMTP credentials found. Please configure your 16-character Google App Password in Settings and click "Save & Connect SMTP".',diagnosticLog:D}}function C(a){let{employeeName:b,employeeCode:c="N/A",monthName:d,year:e,netSalary:f=0,reason:g,reviewerName:h,branchName:i="Central Administrative Branch",portalUrl:j="https://sgpcledger.org/dashboard/salary"}=a;return`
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
  `.trim()}function D(a){let{monthName:b,year:c,totalRecords:d,totalNetSalary:e,branchName:f="Central Administrative Branch",statusText:g,actionRequired:h,senderName:i,recipientName:j,portalUrl:k="https://sgpcledger.org/dashboard/salary"}=a;return`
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
  `.trim()}function E(a){let{employeeName:b,leaveType:c,startDate:d,endDate:e,totalDays:f,status:g,remarks:h,approverName:i,branchName:j="Central Administrative Branch",portalUrl:k="https://sgpcledger.org/dashboard/leaves"}=a,l="Approved"===g,m="Rejected"===g,n=l?"#047857":m?"#b91c1c":"#b45309";return`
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
  `.trim()}function F(a){let{employeeName:b,designation:c="Staff Member",cycleNumber:d=1,contractEndDate:e,breakStartDate:f,breakEndDate:g,nextCycleStartDate:h,branchName:i="Central Administrative Branch",portalUrl:j="https://sgpcledger.org/dashboard/salary"}=a;return`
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
  `.trim()}function G(a){let{employeeName:b,designation:c="Staff Member",cycleNumber:d=2,nextCycleStartDate:e,reportingTime:f="09:00 AM",branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard/salary"}=a;return`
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
  `.trim()}function H(a){let{staffName:b,staffDesignation:c="Staff Member",requestType:d,summary:e,hrOfficerName:f="HR & Payroll Officer",branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard/leaves"}=a;return`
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
  `.trim()}function I(a){let{staffName:b,staffDesignation:c="Staff Member",requestType:d,hrOfficerName:e,hrRemarks:f,summary:g,branchName:h="Central Administrative Branch",portalUrl:i="https://sgpcledger.org/dashboard/leaves"}=a;return`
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
  `.trim()}function J(a){let{employeeName:b,status:c,updatedFields:d,rejectionReason:e,approverName:f,branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard"}=a,i="Approved"===c,j=i?"#047857":"#b91c1c";return`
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
  `.trim()}function K(a){let{initiatorName:b,poNumber:c,vendorName:d,receivedDate:e,grnNumber:f,branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard/bill-management"}=a;return`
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
  `.trim()}function L(a){let{recipientName:b,poNumber:c,amount:d,paymentMode:e,transactionRef:f,paymentDate:g,branchName:h="Central Administrative Branch",portalUrl:i="https://sgpcledger.org/dashboard/bill-management"}=a;return`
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
  `.trim()}function M(a){let{headName:b,category:c="General Fund",preapprovedAmount:d,branchName:e="Central Administrative Branch",fiscalYear:f="2026-2027",allocatingAuthority:g="Central Finance Directorate",portalUrl:h="https://sgpcledger.org/dashboard/budgets"}=a;return`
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
  `.trim()}function N(a){let{periodName:b,branchName:c="Central Administrative Branch",totalRequisitions:d,totalSanctionedAmount:e,sanctionedBy:f,portalUrl:g="https://sgpcledger.org/dashboard/advances"}=a;return`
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
  `.trim()}function O(a){let{employeeName:b,advanceId:c,purpose:d,adjustedAmount:e,remainingBalance:f,settledBy:g,branchName:h="Central Administrative Branch",portalUrl:i="https://sgpcledger.org/dashboard/advances"}=a;return`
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
  `.trim()}function P(a){let{monthName:b,year:c,branchName:d="Central Administrative Branch",totalStaff:e,totalNetSalary:f,sanctionedBy:g,portalUrl:h="https://sgpcledger.org/dashboard/salary"}=a;return`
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
  `.trim()}function Q(a){let{poNumber:b,vendorName:c,estimatedTotal:d,itemsCount:e,createdBy:f,branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard/bill-management"}=a;return`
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
  `.trim()}function R(a){let{poNumber:b,vendorName:c,totalAmount:d,authorizedBy:e,branchName:f="Central Administrative Branch",portalUrl:g="https://sgpcledger.org/dashboard/bill-management"}=a;return`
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
  `.trim()}function S(a){let{poNumber:b,vendorName:c,vendorEmail:d,totalAmount:e,presidentSecretaryName:f,branchName:g="Central Administrative Branch",deliveryTerms:h="Prompt supply in accordance with institutional specifications.",portalUrl:i="https://sgpcledger.org/dashboard/bill-management"}=a;return`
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
  `.trim()}function T(a){let{itemName:b,quantity:c,issuedTo:d,balanceRemaining:e,issuedBy:f,branchName:g="Central Store Directorate",remarks:h,portalUrl:i="https://sgpcledger.org/dashboard/store"}=a;return`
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
  `.trim()}function U(a){let{itemName:b,currentQuantity:c,minStockLevel:d,branchName:e="Central Store Directorate",storeKeeperName:f="Store Incharge",portalUrl:g="https://sgpcledger.org/dashboard/store"}=a;return`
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
  `.trim()}function V(a){let{grantName:b,sanctionedAmount:c,branchName:d="Central Administrative Branch",sanctionedBy:e,purpose:f="Institutional Scheme & Relief Corpus",portalUrl:g="https://sgpcledger.org/dashboard/admin-grant-management"}=a;return`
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
  `.trim()}function W(a){let{permissionId:b,grantName:c,allowedAmount:d,sanctionedBy:e,validUntil:f="End of Current Financial Year",branchName:g="Central Administrative Branch",portalUrl:h="https://sgpcledger.org/dashboard/grant"}=a;return`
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
  `.trim()}d()}catch(a){d(a)}})},16569:(a,b,c)=>{c.d(b,{OW:()=>j,eu:()=>m,o7:()=>l,tU:()=>k});let d=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/,e=/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i,f=/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}[T\s]/;function g(a){return String(a).padStart(2,"0")}function h(a,b,c){if(!a||!b||!c||b<1||b>12||c<1||c>31)return"";let d=new Date(Date.UTC(a,b-1,c));return d.getUTCFullYear()!==a||d.getUTCMonth()!==b-1||d.getUTCDate()!==c?"":`${a}-${g(b)}-${g(c)}`}function i(a,b,c){return a<0||a>23||b<0||b>59||c<0||c>59?"":`${g(a)}:${g(b)}:${g(c)}`}function j(a){if(a instanceof Date)return isNaN(a.getTime())?"":h(a.getFullYear(),a.getMonth()+1,a.getDate());let b=String(a??"").trim();if(!b)return"";let c=b.replace("T"," ").split(" ")[0].match(d);return c?h(Number(c[1]),Number(c[2]),Number(c[3])):""}function k(a){if(a instanceof Date)return isNaN(a.getTime())?"":i(a.getHours(),a.getMinutes(),a.getSeconds());let b=String(a??"").trim();if(!b)return"";let c=(f.test(b)?b.replace("T"," ").split(" ")[1]||"":b).match(e);if(!c)return"";let d=Number(c[1]),g=Number(c[2]),h=Number(c[3]||0),j=(c[4]||"").toLowerCase();return"pm"===j&&d<12&&(d+=12),"am"===j&&12===d&&(d=0),i(d,g,h)}function l(a){let b=j(a);return b?b.substring(0,7):""}function m(a){let b=String(a??"").trim().toUpperCase();return b?"OFF"===b||"WO"===b||"H"===b||b.includes("WEEK")||b.includes("HOLIDAY")?"OFF":"1"===b||b.includes("OUT")||"O"===b?"OUT":"IN":"IN"}},34211:(a,b,c)=>{c.d(b,{c:()=>d});function d(a=""){let b=a||"",c=b.length>=12,e=/[A-Z]/.test(b),f=/[a-z]/.test(b),g=/[0-9]/.test(b),h=/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~` ]/.test(b),i=[];c||i.push("Must be at least 12 characters long"),e||i.push("Must contain at least one uppercase letter (A-Z)"),f||i.push("Must contain at least one lowercase letter (a-z)"),g||i.push("Must contain at least one number (0-9)"),h||i.push("Must contain at least one special symbol (!@#$%^&*...)");let j=0;c&&(j+=2),e&&(j+=1),f&&(j+=1),g&&(j+=1),h&&(j+=1);let k=Math.round(j/6*100),l="Very Weak",m="bg-rose-500";return k>=100?(l="Institutional Grade",m="bg-emerald-500"):k>=80?(l="Strong",m="bg-teal-500"):k>=50?(l="Moderate",m="bg-amber-500"):k>=30&&(l="Weak",m="bg-orange-500"),{isValid:c&&e&&f&&g&&h,score:k,strengthLabel:l,strengthColor:m,errors:i,criteria:{hasMinLength:c,hasUppercase:e,hasLowercase:f,hasNumber:g,hasSymbol:h}}}},36229:(a,b,c)=>{c.d(b,{g:()=>g});var d=c(21124);c(38301);var e=c(24515),f=c(44943);function g({className:a,size:b="md",subtitleText:c="SINCE 2025",showSubtitle:g=!0,layout:h="horizontal",variant:i="pill",theme:j="auto",...k}){let l="sm"===b?36:"lg"===b?62:48,m="vertical"===h,n="dark"===j,o="light"===j;return(0,d.jsxs)("div",{...k,className:(0,f.cn)("group transition-all duration-500 select-none shrink-0 relative overflow-hidden",m?"inline-flex flex-col items-center text-center gap-2.5 p-3.5 rounded-3xl":"inline-flex items-center gap-3 px-3.5 py-2.5 rounded-2xl","pill"===i&&[n?"bg-slate-900/85 hover:bg-slate-900 border border-amber-400/50 shadow-[0_0_25px_rgba(245,158,11,0.3),inset_0_1px_1px_rgba(255,255,255,0.15)] backdrop-blur-xl":o?"bg-white/90 hover:bg-white border border-amber-400/60 shadow-[0_4px_22px_rgba(245,158,11,0.2),inset_0_1px_2px_rgba(255,255,255,0.8)] backdrop-blur-xl":["bg-white/80 dark:bg-slate-900/80 hover:bg-white/95 dark:hover:bg-slate-900","border border-amber-400/50 dark:border-amber-400/40","shadow-[0_4px_22px_rgba(245,158,11,0.16),inset_0_1px_1px_rgba(255,255,255,0.6)] dark:shadow-[0_0_25px_rgba(245,158,11,0.25)]","[[data-sidebar]_&]:bg-slate-900/85 [[data-sidebar]_&]:hover:bg-slate-900 [[data-sidebar]_&]:border-amber-400/40 [[data-sidebar]_&]:shadow-[0_0_25px_rgba(245,158,11,0.3)]","backdrop-blur-xl"]],"badge"===i&&["bg-white/85 dark:bg-slate-900/85 border border-amber-400/40 shadow-md backdrop-blur-xl"],"clean"===i&&"bg-transparent border-none shadow-none",a),children:[(0,d.jsx)("div",{className:"absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-amber-300/30 to-transparent pointer-events-none"}),(0,d.jsx)("div",{className:"absolute -inset-1 rounded-2xl bg-gradient-to-r from-amber-400/20 via-yellow-400/25 to-amber-500/20 opacity-80 blur-sm pointer-events-none animate-pulse"}),(0,d.jsx)("div",{className:"relative shrink-0 flex items-center justify-center z-10",children:(0,d.jsx)("div",{className:(0,f.cn)("relative p-1 rounded-xl shadow-md transition-all duration-300 group-hover:scale-105 group-hover:rotate-1 ring-1 ring-amber-400/70",n||"auto"===j?"bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 [[data-sidebar]_&]:bg-slate-900 shadow-[0_0_12px_rgba(245,158,11,0.3)]":"bg-gradient-to-br from-white via-amber-50 to-amber-100/50"),children:(0,d.jsx)(e.default,{src:"/sgpc-3d-logo.png",alt:"SGPC Ledger Emblem",width:l,height:l,className:"object-contain rounded-lg [image-rendering:crisp-edges] drop-shadow-[0_2px_8px_rgba(245,158,11,0.3)]",priority:!0,unoptimized:!0})})}),(0,d.jsxs)("div",{className:(0,f.cn)("flex flex-col leading-tight z-10 antialiased",m?"items-center text-center":"items-start text-left"),style:{textRendering:"optimizeLegibility",WebkitFontSmoothing:"antialiased"},children:[(0,d.jsx)("span",{className:(0,f.cn)("font-black uppercase whitespace-nowrap tracking-wider transition-colors duration-300",n?"bg-gradient-to-r from-yellow-300 via-amber-300 to-yellow-400 bg-clip-text text-transparent drop-shadow-[0_0_14px_rgba(251,191,36,0.7)]":o?"bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 bg-clip-text text-transparent drop-shadow-[0_1px_3px_rgba(180,83,9,0.3)]":["bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 dark:from-yellow-300 dark:via-amber-300 dark:to-yellow-400 bg-clip-text text-transparent","drop-shadow-[0_1px_3px_rgba(180,83,9,0.3)] dark:drop-shadow-[0_0_14px_rgba(251,191,36,0.7)]","[[data-sidebar]_&]:from-yellow-300 [[data-sidebar]_&]:via-amber-300 [[data-sidebar]_&]:to-yellow-400 [[data-sidebar]_&]:drop-shadow-[0_0_14px_rgba(251,191,36,0.7)]"],"sm"===b?"text-xs tracking-[0.14em]":"lg"===b?"text-base sm:text-lg tracking-[0.18em]":"text-sm tracking-[0.16em]"),style:{fontFamily:'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'},children:"SGPC LEDGER"}),g&&(0,d.jsxs)("div",{className:"flex items-center gap-1.5 mt-0.5",children:[(0,d.jsx)("span",{className:(0,f.cn)("font-extrabold uppercase tracking-[0.25em] font-mono whitespace-nowrap",n?"text-yellow-300 drop-shadow-[0_0_8px_rgba(253,224,71,0.6)]":o?"text-amber-700 drop-shadow-2xs":"text-amber-700 dark:text-yellow-300 [[data-sidebar]_&]:text-yellow-300 [[data-sidebar]_&]:drop-shadow-[0_0_8px_rgba(253,224,71,0.6)]","sm"===b?"text-[8px]":"lg"===b?"text-[10px]":"text-[9px]"),children:c}),(0,d.jsx)("span",{className:"h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse shrink-0"})]})]})]})}},40068:(a,b,c)=>{c.d(b,{Cf:()=>m,Es:()=>o,L3:()=>p,c7:()=>n,lG:()=>i,rr:()=>q,zM:()=>j});var d=c(21124),e=c(38301),f=c(39641),g=c(90447),h=c(44943);let i=f.bL,j=f.l9,k=f.ZL;f.bm;let l=e.forwardRef(({className:a,...b},c)=>(0,d.jsx)(f.hJ,{ref:c,className:(0,h.cn)("fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",a),...b}));l.displayName=f.hJ.displayName;let m=e.forwardRef(({className:a,children:b,...c},e)=>(0,d.jsxs)(k,{children:[(0,d.jsx)(l,{}),(0,d.jsxs)(f.UC,{ref:e,className:(0,h.cn)("fixed left-[50%] top-[50%] z-50 grid w-full w-[calc(100%-2rem)] max-w-lg max-h-[90dvh] overflow-y-auto translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-4 sm:p-6 shadow-2xl duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] rounded-2xl sm:rounded-3xl",a),...c,children:[b,(0,d.jsxs)(f.bm,{className:"absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground",children:[(0,d.jsx)(g.A,{className:"h-4 w-4"}),(0,d.jsx)("span",{className:"sr-only",children:"Close"})]})]})]}));m.displayName=f.UC.displayName;let n=({className:a,...b})=>(0,d.jsx)("div",{className:(0,h.cn)("flex flex-col space-y-1.5 text-center sm:text-left",a),...b});n.displayName="DialogHeader";let o=({className:a,...b})=>(0,d.jsx)("div",{className:(0,h.cn)("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2",a),...b});o.displayName="DialogFooter";let p=e.forwardRef(({className:a,...b},c)=>(0,d.jsx)(f.hE,{ref:c,className:(0,h.cn)("text-lg font-semibold leading-none tracking-tight",a),...b}));p.displayName=f.hE.displayName;let q=e.forwardRef(({className:a,...b},c)=>(0,d.jsx)(f.VY,{ref:c,className:(0,h.cn)("text-sm text-muted-foreground",a),...b}));q.displayName=f.VY.displayName},41391:a=>{a.exports=JSON.parse('{"user":"","pass":"","host":"smtp.gmail.com","port":587,"fromEmail":"","fromName":"SGPC LEDGER"}')},42685:(a,b,c)=>{c.d(b,{LI:()=>g,Uv:()=>e,f5:()=>f,ie:()=>h});var d=c(67402);function e(a){if(!a||"string"!=typeof a)return!1;let b=a.trim();return!(b.length<5||b.includes("@")||b.includes(" ")||b.startsWith("offline-")||b.startsWith("anon-"))}async function f(a,b){if(!b)return null;let c=b.trim().toLowerCase();if(a)try{let b=await (0,d.getDoc)((0,d.doc)(a,"otps",`reg_${c}`));if(b.exists()){let a=b.data();if(e(a?.uid))return{uid:a.uid,email:c,displayName:a.displayName||c.split("@")[0],role:a.role||"user",branchId:e(a.branchId)?a.branchId:"branch"===a.role?a.uid:void 0,adminId:a.adminId||void 0,governedBranchIds:a.governedBranchIds||void 0,branchName:a.branchName||void 0,twoFactorEnabled:!!a.twoFactorEnabled,twoFactorSecret:a.twoFactorSecret||"",designation:a.designation}}}catch(a){}if(a)try{let b=(0,d.query)((0,d.collection)(a,"users"),(0,d.where)("email","==",c));for(let a of(await (0,d.getDocs)(b)).docs)if(e(a.id)){let b=a.data();return{uid:a.id,email:c,displayName:b.displayName||b.name||c.split("@")[0],role:b.role||"user",branchId:e(b.branchId)?b.branchId:"branch"===b.role?a.id:void 0,adminId:b.adminId||void 0,governedBranchIds:b.governedBranchIds||void 0,branchName:b.branchName||void 0,twoFactorEnabled:!!b.twoFactorEnabled,twoFactorSecret:b.twoFactorSecret||"",designation:b.designation}}}catch(a){console.warn("[Identity Resolver] users collection query notice:",a)}if(a)try{let b=await (0,d.getDoc)((0,d.doc)(a,"otps",`pwd_${c}`));if(b.exists()){let a=b.data();if(e(a?.profile?.uid))return{...a.profile,email:c,branchId:e(a.profile.branchId)?a.profile.branchId:a.profile.uid}}}catch(a){}if(a)try{let b=(0,d.query)((0,d.collection)(a,"employees"),(0,d.where)("email","==",c)),f=await (0,d.getDocs)(b);if(!f.empty){let a=f.docs[0].data(),b=e(a?.branchId)?a.branchId:void 0;return{uid:f.docs[0].id,email:c,displayName:a.name||c.split("@")[0],role:a.role||"user",branchId:b,adminId:a.adminId||void 0,twoFactorEnabled:!1,designation:a.designation||"Staff Member"}}}catch(a){}return null}async function g(a,b){if(a&&b?.email&&e(b.uid))try{let c=b.email.trim().toLowerCase(),f=e(b.branchId)?b.branchId:b.uid;await (0,d.BN)((0,d.doc)(a,"otps",`reg_${c}`),{uid:b.uid,email:c,displayName:b.displayName||b.name||c.split("@")[0],role:b.role||"branch",branchId:f,designation:b.designation||"",updatedAt:new Date().toISOString()},{merge:!0})}catch(a){console.warn("[Identity Resolver] Cloud sync warning:",a)}}async function h(a,b,c){if(a&&b&&e(c))try{let e=b.trim().toLowerCase();e!==c&&await (0,d.kd)((0,d.doc)(a,"users",e))}catch(a){}}},45973:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.r(b),c.d(b,{"004e630266d180ddd82f43af51d72ec380c3f066ac":()=>e.Xb,"006636d09cabaf9de35e9b11b3da86344ce53b1086":()=>e.hF,"400cd61642c4b2c82ee5b8e0ba961247a1f35ac4f0":()=>e.jf,"401949249c842597e78b173bf4a92639223ea7be75":()=>e.rM,"401bfaf1430ddbbb0aac60a64a1cc2541d8f84ae5c":()=>e.V_,"401ca21b10d98121d8fd03561f36686036a87dbf1d":()=>e.LY,"402b1de5b8ecab6de085eda1ee9428fbb8dc9ed2ed":()=>e.C0,"402eb632b460e1f0710408fed2808d8813e03cf73b":()=>e.mL,"4030e0bc88a4a2c7b22dc0fa5ffcb225e899b8d278":()=>e.DE,"4031b4cfc1fb4ebbbcf8a57954ed8d19df9e374918":()=>e.t2,"4035c4368b23288fd44d9f36eee644fa2769720b2a":()=>e.Ee,"404218a2890039d480fc5eaf0cdc2ac0dc581d7b89":()=>e.Pu,"4044068b198a06ce762a6af6c09972e546c890c3d8":()=>e._q,"404b678d8f16adb0874884a66449fbd695943bca88":()=>e.xc,"40526e314b2da10445c0235dc374571cc691cfbbd9":()=>e.Pt,"4054952df455f94adbbe86cd29a0175250f69983bb":()=>e.DH,"40576a0ca324b73b438ca2dd50de32f04e590af3da":()=>e.Ub,"405cce9c980cb5ee18e16adfc17257a50a2ff6bfd4":()=>e.HF,"405f80327342135e37e57c4acdd4eb4d14cb977e7c":()=>e.Ao,"4065d6c7b8e75af1d1f31ce1e771b2684939bf5310":()=>e.se,"40698459e15d1902dc221a590b4a842f698c525566":()=>e.Eu,"407308116e98381374ca798fa782a4138ab7d137fb":()=>e.Ir,"4073a5f300acb673897cf8dc4f2e2eb2164936d2ab":()=>e.LU,"40742209e2ecf13cf2e8f57376549d512f9a2d5560":()=>e.Vq,"407a138f810106a3e1b90cb32eb0ca21d76a782622":()=>e.SG,"407e74d5ebdc49c242bfa24ccfed1192de6a98880d":()=>e.$e,"408330c71338ee29fe36e09c1134afaf877eebc946":()=>e.RK,"408725d5f951453f0ee72a677361ce063d9fd4bd4b":()=>e.cD,"408f20daeba63efe568e1e2730f0a0704a457b3e78":()=>e.m1,"40970da43eafdb340d623ee3e3b7c86b31f0140d9f":()=>e.lQ,"40971e0b5ab862744e7a2180f8d0ff0e39a4816d6e":()=>e.Ko,"40a7ce293db218f8d04c3d808dead796657cfc10fc":()=>e.Id,"40a8e94f7dfea22e397a3bf29ec5e51f70675f13ad":()=>e.BN,"40ae4eb6f7dc17148132b9fc8fe1f35cb3a2eb0e85":()=>e.RM,"40b1896f191ed92cf27015e6e6387fceb89bba941f":()=>e.LB,"40ba6bd5f791913b6c3e46c16013eb00b32bf8a960":()=>e.me,"40cdaa59dbe8ccb580792a9b29f472d42b09bc0797":()=>e.FP,"40cf996b4735fbda48e1b07bf4ca3e1bbb0a17ecbf":()=>e.uc,"40d2c369343f8809f8c1835cbc58da5c68df6c7ce3":()=>e.vG,"40d4d94c39cd83bb1f5d2b5f91a58049f2722a72fd":()=>e.AM,"40d7725a2292e84c71b14a97ea9ea5cafbeeba8e35":()=>e.xt,"40dfb947c166f9be9d8467011e169a55966cd48dac":()=>e.BK,"40e16d4f75b9f81cb3bb04a14e28ac9cde0dbc9de2":()=>e.um,"40eb6eebef745cceb5d7b045539c6259c7404e9bd6":()=>e.gL,"40f291cda8ff3c6c2b9ffc8a7bd0d61920ad0dabf1":()=>e.q$,"40f651a0896d16fc7f5587a51063c27c04f541e41a":()=>e.Ui,"40f9eb4abcbf20d2563509f525267ba42582504c08":()=>e.Y2,"40fde6bb59e1f37b59be28896cf0b45e2d928a4f47":()=>e.uZ,"602649f7e0151229fa345fe7366ed72f5b21bf142b":()=>e.ww,"606a5d5dc0ccc38499477c97482bd9419d6aeef2c9":()=>e.CC,"608d5d30451c6fc1d981ff7d1a018102ecbaf4939c":()=>e.i5,"60e67f16b8e3c069a66865246eb72d0d1c467d698f":()=>e.iX,"60e7d0f4423cf29ab378d364f6242e5ef131673d54":()=>e.xx,"60f06d1af0f54d4471c4f354e44ab0bf5531ab868f":()=>e.O2,"60fe820a68aa667d48b096faa67fe53e58c7da37f3":()=>e.ID,"7014eb1774f5a8b3bf3a592886111fd8473fec29dd":()=>e.Tx,"70376d43d92f68bde182fcc2f2c646fbc97b162c17":()=>e.fn,"7041c0ae6f3f973f24b63ef655ec0fb8b893883893":()=>e.Yq,"70c422721314f0b7840184ae0da2c8cc9c09b2e91b":()=>e.CI,"70d5ef4cc4b0a1a1113234fb6f40f29104d23dad1d":()=>e.Ec,"70d764370f89464ce3ae1d9f23fb94fec9ab021c43":()=>e.nc,"70f7a59b4364d35b15b90490ea5c75e7889675d887":()=>e.Vo,"70f921725884ad61f0bedbfed7a761f19139dee813":()=>e.Gs,"78596a7535a5498fad07d278fd38e600de46fe9f1d":()=>e.Uy,"7869ed6059b99b3810489b82c5d63a00ccf21029d3":()=>e.hK,"78802aa0e1e38ab0e6b14c0fe0b30bd6893022dd11":()=>e.MJ,"78af0d5fdc07d891efbd26dddb993900a16d976ce5":()=>e.SL,"78d7d1638009cdb984ea052631b125b9cce1bd3b43":()=>e.gR});var e=c(58311),f=a([e]);e=(f.then?(await f)():f)[0],d()}catch(a){d(a)}})},55692:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{OX:()=>g,Qo:()=>i,U0:()=>h});var e=c(80446),f=a([e]);e=(f.then?(await f)():f)[0];let j=["8zH7VYp5CzOTFTowKJiwcPf9f023","qfNmMOdLBFcvGv5whZusePkRSpF2","prabhjotsinghmusic-superadmin"],k=["prabhjotsinghmsuic@gmail.com","prabhjotsinghmusic@gmail.com","prabhjotsinghmusis@gmail.com","prabhjotsinghmusic2@gmail.com"],l=a=>(a||"").trim().toLowerCase();function g(a,b){if(a.isSuperAdmin)return!0;if(a.isAdmin){let c=String(b.role||"").toLowerCase();if(["superadmin","super-admin"].includes(c))return!1;if(b.adminId===a.uid||b.createdBy===a.uid||["branch","branch_manager","principal","head_office","user","staff","teacher","accountant","clerk"].includes(c))return!0;let d=l(a.profile.branchId||a.profile.branchCode),e=l(b.branchId||b.branchCode);if(d&&e&&d===e||l(b.adminId)===l(a.uid)||l(b.adminId)===l(a.authEmail))return!0}if(!a.isBranch)return!1;let c=String(b.role||b.systemRole||"").trim().toLowerCase().replace(/[\s-]+/g,"_");if(new Set(["superadmin","super_admin","admin","executive","secretary_education","assistant_director","head_office","principal","branch","branch_manager"]).has(c))return!1;let d=new Set([a.uid,a.profile.uid,a.profile.branchId,a.profile.branchCode,a.profile.email,a.authEmail].map(l).filter(Boolean));return[b.branchId,b.branchCode,b.branchUid,b.createdBy,b.adminId,b.branch].some(a=>{let b=l(a);return""!==b&&d.has(b)})}async function h(a){let b=a.headers.get("authorization"),c=b?.startsWith("Bearer ")?b.slice(7).trim():"";if(!c)return null;try{let a=(0,e.iY)(),b=(0,e.RA)();if(!a||!b)return null;let d=await a.verifyIdToken(c),f=(await b.collection("users").doc(d.uid).get()).data(),g=(d.email||f?.email||"").toLowerCase().trim(),h="babaajapalsingh@gmail.com"===g,i=!h&&(j.includes(d.uid)||k.includes(d.email?.toLowerCase()||"")||k.includes(f?.email?.toLowerCase()||"")||f?.role==="superadmin"||f?.role==="super-admin");if(!f&&i){f={uid:d.uid,email:g||"prabhjotsinghmusic@gmail.com",displayName:d.name||"Root Administrator",role:"superadmin",status:"active",createdAt:new Date().toISOString()};try{await b.collection("users").doc(d.uid).set(f,{merge:!0})}catch(a){}}let l=!h&&(f?.role==="executive"||f?.role==="secretary_education"||f?.role==="assistant_director"),m=!h&&(f?.role==="admin"||d.email?.toLowerCase()==="iadesgpc@gmail.com"||f?.email?.toLowerCase()==="iadesgpc@gmail.com"),n=h||!m&&!l&&!i&&["branch","branch_manager","branch_head","branch_admin"].includes(String(f?.role||"").toLowerCase().replace(/[\s-]+/g,"_"));if(!f||!i&&!m&&!l&&!n||"suspended"===f.status||"deleted"===f.status)return null;if(f.twoFactorEnabled){let a=Number(d.twoFactorVerifiedAt||0),b=Number(d.auth_time||0);if(!a||!b||a<b-5)return null}return{uid:d.uid,profile:f,isSuperAdmin:i,isAdmin:m,isExecutive:l,isBranch:n,authEmail:d.email?.toLowerCase()||null}}catch{return null}}async function i(a){let b=a.headers.get("authorization"),c=b?.startsWith("Bearer ")?b.slice(7).trim():"";if(!c)return null;try{let a=(0,e.iY)(),b=(0,e.RA)();if(!a||!b)return null;let d=await a.verifyIdToken(c),f=await b.collection("users").doc(d.uid).get(),g=d.email?.toLowerCase()||null,h=f.exists?f.data():void 0,i=h||{uid:d.uid,email:g||void 0};if(h&&("suspended"===h.status||"deleted"===h.status))return null;let l=String(i.role||"").toLowerCase(),m=j.includes(d.uid)||k.includes(g||"")||k.includes(i.email?.toLowerCase()||"")||"superadmin"===l||"super-admin"===l,n="executive"===l,o="admin"===l,p="branch"===l||"branch_manager"===l,q=m||o||n||p,r=!q&&("user"===l||"staff"===l||"hr"===l||"payroll_officer"===l||"teacher"===l);return{uid:d.uid,authEmail:g,profile:i,role:l,isSuperAdmin:m,isAdmin:o,isExecutive:n,isBranch:p,isManagement:q,isStaff:r,isSelfService:!q&&!r,branchId:i.branchId||i.branchCode||void 0}}catch{return null}}d()}catch(a){d(a)}})},58311:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{$e:()=>x,AM:()=>D,Ao:()=>am,BK:()=>ad,BN:()=>C,C0:()=>L,CC:()=>aF,CI:()=>aI,DE:()=>O,DH:()=>ai,Ec:()=>aA,Ee:()=>z,Eu:()=>V,FP:()=>ac,Gs:()=>aN,HF:()=>aa,ID:()=>aM,Id:()=>av,Ir:()=>N,Ko:()=>ap,LB:()=>$,LU:()=>at,LY:()=>aE,MJ:()=>v,O2:()=>aP,Pt:()=>U,Pu:()=>A,RK:()=>an,RM:()=>as,SG:()=>ar,SL:()=>aH,Tx:()=>az,Ub:()=>Z,Ui:()=>au,Uy:()=>aL,V_:()=>af,Vo:()=>aO,Vq:()=>ak,Xb:()=>Q,Y2:()=>ao,Yq:()=>w,_q:()=>B,cD:()=>T,fn:()=>aK,gL:()=>_,gR:()=>aC,hF:()=>R,hK:()=>t,i5:()=>aD,iX:()=>aQ,jf:()=>y,lQ:()=>aj,m1:()=>aq,mL:()=>ah,me:()=>G,nc:()=>aJ,q$:()=>ag,rM:()=>F,se:()=>E,t2:()=>Y,uZ:()=>ae,uc:()=>ab,um:()=>P,vG:()=>M,ww:()=>aG,xc:()=>al,xt:()=>S,xx:()=>aB});var e=c(91488);c(27806);var f=c(55511),g=c.n(f),h=c(34211),i=c(3425),j=c(79285),k=c(14519),l=c(80446),m=c(2964),n=c(55692),o=c(10655),p=c(8798),q=c(40410),r=a([k,l,m,n,o,p]);async function s(a,b){return g().createHash("sha256").update(a+b).digest("hex")}async function t(a,b,c,d){try{let e=(a||"").trim().toLowerCase();if(!e)return;try{let a=(0,l.RA)();if(a){let f={email:e,passwordHash:b,salt:c,updatedAt:Date.now()};d&&(f.profile=d),await a.collection("otps").doc(`pwd_${e}`).set(f,{merge:!0});return}}catch(a){console.warn("[Admin SDK savePasswordHash Notice]:",a)}let f=j.C.projectId,g=j.C.apiKey;if(!f||!g)return;let h=`https://firestore.googleapis.com/v1/projects/${f}/databases/(default)/documents/otps/pwd_${encodeURIComponent(e)}?key=${g}`,i={email:{stringValue:e},passwordHash:{stringValue:b},salt:{stringValue:c},updatedAt:{integerValue:String(Date.now())}};if(d){let a={};d.uid&&(a.uid={stringValue:d.uid}),d.email&&(a.email={stringValue:e}),d.displayName&&(a.displayName={stringValue:d.displayName}),d.role&&(a.role={stringValue:d.role}),d.branchId&&(a.branchId={stringValue:d.branchId}),void 0!==d.twoFactorEnabled&&(a.twoFactorEnabled={booleanValue:!!d.twoFactorEnabled}),d.twoFactorSecret&&(a.twoFactorSecret={stringValue:d.twoFactorSecret}),i.profile={mapValue:{fields:a}}}await fetch(h,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({fields:i})})}catch(a){}}async function u(a,b,c){try{let d=(b||"").trim().toLowerCase(),e=!1;try{let b=(0,l.iY)();if(b){let f=null;try{f=await b.getUser(a)}catch(a){if(d)try{f=await b.getUserByEmail(d)}catch(a){}}f&&(await b.updateUser(f.uid,{password:c}),e=!0)}}catch(a){console.warn("Firebase Admin update password notice:",a?.message)}if(!e&&j.C.apiKey&&d)try{j.C.apiKey}catch(a){}let f=Math.random().toString(36).substring(2)+Date.now().toString(36),g=await s(c,f);return await t(d,g,f),{success:!0}}catch(a){return{success:!1,error:a.message||"Failed to communicate with authentication service."}}}async function v(a,b,c,d){let e,f=await (0,n.U0)(new Request("https://localhost",{headers:{Authorization:`Bearer ${d}`}}));if(!f)return{success:!1,error:"Administrator authentication required."};let g=(c||"").trim().toLowerCase(),i=(0,l.RA)();if(!i)return{success:!1,error:"Database service unavailable."};let j=a;if(a)try{let b=await i.collection("users").doc(a).get();b.exists&&(e=b.data())}catch(a){}if(!e&&g)try{let b=await i.collection("users").where("email","==",g).limit(1).get();if(b.empty){let b=await i.collection("teamMembers").doc(a).get();if(b.exists)e=b.data();else{let a=await i.collection("teamMembers").where("email","==",g).limit(1).get();a.empty||(e=a.docs[0].data(),j=a.docs[0].id)}}else e=b.docs[0].data(),j=b.docs[0].id}catch(a){}if(!e&&f.isBranch)try{for(let b of[f.uid,f.profile.branchId,f.profile.branchCode,f.profile.email].filter(Boolean)){let c=await i.collection("users").doc(b).collection("team_members").doc(a).get();if(c.exists){e=c.data();break}}}catch(a){}if(!e)if(!f.isSuperAdmin&&!f.isAdmin&&!f.isBranch)return{success:!1,error:"User profile not found."};else e={uid:j,email:g,role:"user",branchId:f.profile.branchId||f.uid,createdBy:f.uid};if(!(0,n.OX)(f,e))return{success:!1,error:"You do not have permission to change the password for this account."};let k=(0,h.c)(b);if(!k.isValid)return{success:!1,error:k.errors.join("; ")||"Password does not meet 12-character complexity requirements."};if(g&&g.includes("@")){let a=await u(j,g,b);if(!a.success)return a}try{await i.collection("users").doc(j).set({mustChangePassword:!1,isTemporaryPassword:!1,temporaryPassword:"",inviteStatus:"active",updatedAt:new Date().toISOString()},{merge:!0}),await i.collection("teamMembers").doc(j).set({mustChangePassword:!1,isTemporaryPassword:!1,temporaryPassword:"",inviteStatus:"active"},{merge:!0})}catch(a){}return{success:!0}}async function w(a,b,c){try{let d=new URL(`${a.endsWith("/")?a:a+"/"}api/getlogs`);d.searchParams.append("start",b),d.searchParams.append("end",c);let e=await fetch(d.toString(),{method:"GET",headers:{Accept:"application/json"}});if(!e.ok)throw Error(`Machine Server Error: ${e.status}`);let f=await e.json();return{data:Array.isArray(f)?f:f.logs||f.data||[],error:null}}catch(a){return{data:null,error:a.message||"Failed to establish connection."}}}async function x(a){try{let{accessToken:b,startDate:c,endDate:d,ignoreNoReply:e=!0}=a,f=c.replace(/-/g,"/"),g=d.replace(/-/g,"/"),h=`after:${f} before:${g}`,i=`https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(h)}&maxResults=30`,j=await fetch(i,{headers:{Authorization:`Bearer ${b}`}});if(!j.ok){if(401===j.status)throw Error("GMAIL_TOKEN_EXPIRED");let a=await j.text();throw Error(`Gmail API list failed: ${j.statusText} (${a})`)}let k=(await j.json()).messages||[],l=[],m=a=>{let b=a.toLowerCase();return b.includes("no-reply")||b.includes("noreply")||b.includes("donotreply")||b.includes("do-not-reply")||b.includes("mailer-daemon")||b.includes("notification@")||b.includes("notifications@")||b.includes("automated@")||b.includes("auto-confirm")||b.includes("system@")};for(let a of k){let c=`https://gmail.googleapis.com/gmail/v1/users/me/messages/${a.id}`,d=await fetch(c,{headers:{Authorization:`Bearer ${b}`}});if(d.ok){let b=await d.json(),c=b.payload?.headers||[],f=c.find(a=>"subject"===a.name.toLowerCase())?.value||"No Subject",g=c.find(a=>"from"===a.name.toLowerCase())?.value||"Unknown Sender",h=c.find(a=>"date"===a.name.toLowerCase())?.value||new Date().toISOString(),i=g.replace(/"/g,"");if(e&&m(i))continue;let j=["receipt","invoice","payment","bill","order","ledger","correspondence","fee","salary","voucher","dispatch","memo","statement"],k=`${f} ${b.snippet||""}`.toLowerCase();(j.some(a=>k.includes(a))||j.some(a=>i.toLowerCase().includes(a)))&&l.push({isReceipt:!0,sender:i,subject:f,date:new Date(h).toISOString(),receiptNo:`REC/SYNC/${a.id.slice(-6).toUpperCase()}`})}}return{data:l,error:null}}catch(a){return console.error("Gmail sync error:",a),{data:null,error:a.message||"Failed to sync emails."}}}async function y(a){try{let{accessToken:b,year:c}=a,d=`${c}-01-01T00:00:00Z`,e=`${c}-12-31T23:59:59Z`,f=`https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(d)}&timeMax=${encodeURIComponent(e)}&maxResults=250&singleEvents=true&orderBy=startTime`,g=await fetch(f,{headers:{Authorization:`Bearer ${b}`}});if(!g.ok){if(401===g.status)throw Error("GOOGLE_AUTH_EXPIRED: Please reconnect your Google Account.");let a=await g.text();throw Error(`Google Calendar API failed: ${g.statusText} (${a})`)}let h=(await g.json()).items||[],i=[],j=[],k=["holiday","vacation","closed","off","festival","celebration","break","diwali","eid","christmas","gurpurab","gurupurab","prakash","parkash","shaheedi","shahidi","diwas","divas","vaisakhi","baisakhi","hola mohalla","bandi chhor","maghi","ravidas","valmiki","ambedkar","bhagat singh","republic","independence","gandhi","dussehra","shivratri","sangrand","sgpc"];for(let a of h){let b=(a.summary||"").trim(),c=b.toLowerCase();if(k.some(a=>c.includes(a))){let c=a.start?.date||a.start?.dateTime;if(c){let a=c.substring(0,10);i.includes(a)||(i.push(a),j.push({date:a,name:b||"Calendar Event"}))}}}return{data:i,items:j,error:null}}catch(a){return console.error("Calendar sync error:",a),{data:null,error:a.message||"Failed to sync calendar."}}}async function z(a){try{let{accessToken:b,title:c,description:d,dateStr:e,timeStr:f}=a,g=`${e}T${f}:00`,h=new Date(g),i=new Date(h.getTime()+36e5).toISOString(),j={summary:c,description:d,start:{dateTime:h.toISOString(),timeZone:"UTC"},end:{dateTime:i,timeZone:"UTC"},reminders:{useDefault:!1,overrides:[{method:"email",minutes:1440},{method:"popup",minutes:30}]}},k=await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events",{method:"POST",headers:{Authorization:`Bearer ${b}`,"Content-Type":"application/json"},body:JSON.stringify(j)});if(!k.ok){let a=await k.text();throw Error(`Google Calendar Event Creation Failed: ${k.statusText} (${a})`)}let l=await k.json();return{success:!0,eventId:l.id,error:null}}catch(a){return console.error("Create calendar event error:",a),{success:!1,error:a.message||"Failed to create calendar event"}}}async function A(a){try{let{accessToken:b}=a,c=`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent("(mimeType='application/pdf' or mimeType='image/jpeg' or mimeType='image/png') and trashed=false")}&orderBy=modifiedTime desc&pageSize=25&fields=files(id,name,mimeType,size,thumbnailLink)`,d=await fetch(c,{headers:{Authorization:`Bearer ${b}`}});if(!d.ok){let a=await d.text();throw Error(`Google Drive API list failed: ${d.statusText} (${a})`)}return{data:(await d.json()).files||[],error:null}}catch(a){return console.error("Drive list error:",a),{data:null,error:a.message||"Failed to list Drive files."}}}async function B(a){try{let{accessToken:b,fileId:c}=a,d=`https://www.googleapis.com/drive/v3/files/${c}?fields=name,mimeType,size`,e=await fetch(d,{headers:{Authorization:`Bearer ${b}`}});if(!e.ok)throw Error(`Google Drive metadata fetch failed for ${c}`);let f=await e.json(),g=`https://www.googleapis.com/drive/v3/files/${c}?alt=media`,h=await fetch(g,{headers:{Authorization:`Bearer ${b}`}});if(!h.ok)throw Error(`Google Drive content fetch failed for ${c}`);let i=await h.arrayBuffer(),j=function(a){let b=new Uint8Array(a),c=b.byteLength;for(let a=0;a<c;a++)String.fromCharCode(b[a]);return Buffer.from(a).toString("base64")}(i);return{data:{dataUrl:`data:${f.mimeType};base64,${j}`,mimeType:f.mimeType,name:f.name},error:null}}catch(a){return console.error("Drive file fetch error:",a),{data:null,error:a.message||"Failed to fetch Drive file content."}}}async function C(a){let{accessToken:b,to:c,subject:d,body:e,fileName:f,fileBase64:g}=a,h=f&&g?[{filename:f,content:Buffer.from(g,"base64"),contentType:"application/pdf"}]:void 0,i=`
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
    `;if(b&&b.trim().length>10)try{var j;let a="";if(f&&g){let b="foo_bar_baz_boundary";a=[`To: ${c}`,`Subject: ${d}`,"MIME-Version: 1.0",`Content-Type: multipart/mixed; boundary="${b}"`,"",`--${b}`,'Content-Type: text/plain; charset="UTF-8"',"",e,"",`--${b}`,`Content-Type: application/pdf; name="${f}"`,"Content-Transfer-Encoding: base64",`Content-Disposition: attachment; filename="${f}"`,"",g,`--${b}--`].join("\r\n")}else a=[`To: ${c}`,`Subject: ${d}`,"MIME-Version: 1.0",'Content-Type: text/plain; charset="UTF-8"',"",e].join("\r\n");let h=(j=a,Buffer.from(j).toString("base64")).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""),i=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",{method:"POST",headers:{Authorization:`Bearer ${b}`,"Content-Type":"application/json"},body:JSON.stringify({raw:h})});if(i.ok)return{success:!0,error:null,transport:"Gmail OAuth API"};{let a=await i.text();console.warn(`[Gmail API failed (${i.status})]: Falling back to Universal SMTP. Detail:`,a)}}catch(a){console.warn("[Gmail API exception]: Falling back to Universal SMTP. Detail:",a?.message)}try{let a=await (0,k.BZ)({toEmail:c,subject:d,html:i,text:e,attachments:h});if(a.success)return{success:!0,error:null,transport:a.transport||"Universal SGPC SMTP"};return{success:!1,error:a.error||"Failed to deliver email via Universal SMTP."}}catch(a){return console.error("SMTP dispatch error:",a),{success:!1,error:a.message||"Failed to send email."}}}async function D(a){try{let{accessToken:b,fileName:c,fileBase64:d}=a,e="upload_boundary",f=[`--${e}`,"Content-Type: application/json; charset=UTF-8","",JSON.stringify({name:c,mimeType:"application/pdf"}),`--${e}`,"Content-Type: application/pdf","Content-Transfer-Encoding: base64","",d,`--${e}--`].join("\r\n"),g=await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",{method:"POST",headers:{Authorization:`Bearer ${b}`,"Content-Type":`multipart/related; boundary=${e}`},body:f});if(!g.ok){let a=await g.text();throw Error(`Drive Upload Failed: ${g.statusText} (${a})`)}let h=await g.json();return{success:!0,fileId:h.id,error:null}}catch(a){return console.error("Drive upload error:",a),{success:!1,error:a.message||"Failed to upload to Drive"}}}async function E(a){try{let{accessToken:b,title:c,headers:d,rows:e}=a,f=await fetch("https://sheets.googleapis.com/v4/spreadsheets",{method:"POST",headers:{Authorization:`Bearer ${b}`,"Content-Type":"application/json"},body:JSON.stringify({properties:{title:c}})});if(!f.ok){let a=await f.text();throw Error(`Sheet Creation Failed: ${f.statusText} (${a})`)}let g=await f.json(),h=g.spreadsheetId,i=g.spreadsheetUrl,j=[d,...e],k=`https://sheets.googleapis.com/v4/spreadsheets/${h}/values/Sheet1!A1:append?valueInputOption=USER_ENTERED`,l=await fetch(k,{method:"POST",headers:{Authorization:`Bearer ${b}`,"Content-Type":"application/json"},body:JSON.stringify({values:j})});if(!l.ok){let a=await l.text();throw Error(`Sheet Populate Failed: ${l.statusText} (${a})`)}return{success:!0,spreadsheetUrl:i,error:null}}catch(a){return console.error("Sheets export error:",a),{success:!1,error:a.message||"Failed to export to Google Sheets"}}}async function F(a){try{let{fileBase64:b,fileType:c}=a,d=await fetch("/api/scan-letter",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fileBase64:b,fileType:c})});if(!d.ok)throw Error(`API failed: ${d.statusText}`);return await d.json()}catch(a){return console.error("AI letter scanning error:",a),{data:null,error:a.message||"Failed to scan inbound letter."}}}async function G(a){try{let{recipientEmail:b,recipientName:c,designation:d,branchName:e="Central Administrative Branch",role:f,temporaryPassword:g,presetName:h="Institutional Staff",inviterName:i="Administration",portalUrl:j="https://sgpcledger.org/login",senderGmailAccessToken:l,appGmailUser:m}=a,n=m||"babaajapalsingh@gmail.com",o=`Official Invitation: SGPC Institutional Ledger Workspace - ${c}`,p=`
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
        `.trim(),r={success:!1,isLiveEmailSent:!1,messageId:`SGPC-INV-${Date.now()}`,error:null};try{r=await (0,k.BZ)({toEmail:b,subject:o,html:p,text:q,fromName:"SGPC LEDGER",fromEmail:n,accessToken:l})}catch(a){console.warn("[Invitation Dispatch Warning]:",a?.message),r={success:!1,isLiveEmailSent:!1,messageId:`SGPC-INV-${Date.now()}`,error:a?.message||"Email delivery failed."}}return{success:!!r.isLiveEmailSent,messageId:r.messageId||`SGPC-INV-${Date.now()}`,sender:n,simulated:!r.isLiveEmailSent,error:r.isLiveEmailSent?null:r.error||"Live email simulated/offline."}}catch(a){return console.warn("sendEmailInvitationAction caught notice:",a?.message),{success:!1,simulated:!0,messageId:`SGPC-INV-FALLBACK-${Date.now()}`,error:a?.message||"Email gateway unavailable. Temporary credentials generated."}}}[k,l,m,n,o,p]=r.then?(await r)():r;let aR=globalThis;aR.__SGPC_SERVER_OTP_STORE__||(aR.__SGPC_SERVER_OTP_STORE__=new Map);let aS=aR.__SGPC_SERVER_OTP_STORE__;async function H(a,b){try{let c=(a||"").trim().toLowerCase();if(!c)return;try{let a=(0,l.RA)();if(a)return void await a.collection("otps").doc(c).set({otp:b.otp,expiresAt:b.expiresAt,createdAt:b.createdAt,attempts:b.attempts,verified:b.verified,userName:b.userName||"",institutionName:b.institutionName||""})}catch(a){console.warn("[Admin SDK saveOtp Notice]:",a)}let d=j.C.projectId,e=j.C.apiKey,f=`https://firestore.googleapis.com/v1/projects/${d}/databases/(default)/documents/otps/${encodeURIComponent(c)}?key=${e}`;await fetch(f,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({fields:{otp:{stringValue:b.otp},expiresAt:{integerValue:String(b.expiresAt)},createdAt:{integerValue:String(b.createdAt)},attempts:{integerValue:String(b.attempts)},verified:{booleanValue:b.verified}}})})}catch(a){}}async function I(a){try{let b=(a||"").trim().toLowerCase();if(!b)return null;try{let a=(0,l.RA)();if(a){let c=await a.collection("otps").doc(b).get();if(c.exists){let a=c.data();if(a?.otp)return{email:b,otp:String(a.otp),expiresAt:Number(a.expiresAt)||0,createdAt:Number(a.createdAt)||0,attempts:Number(a.attempts)||0,verified:!!a.verified,userName:a.userName,institutionName:a.institutionName}}}}catch(a){console.warn("[Admin SDK getOtp Notice]:",a)}let c=j.C.projectId,d=j.C.apiKey,e=`https://firestore.googleapis.com/v1/projects/${c}/databases/(default)/documents/otps/${encodeURIComponent(b)}?key=${d}`,f=await fetch(e,{method:"GET",headers:{Accept:"application/json"},cache:"no-store"});if(f.ok){let a=(await f.json()).fields;if(a?.otp?.stringValue)return{email:b,otp:a.otp.stringValue,expiresAt:Number(a.expiresAt?.integerValue)||0,createdAt:Number(a.createdAt?.integerValue)||0,attempts:Number(a.attempts?.integerValue)||0,verified:!!a.verified?.booleanValue}}}catch(a){}return null}async function J(a){try{let b=(a||"").trim().toLowerCase();if(!b)return;try{let a=(0,l.RA)();if(a)return void await a.collection("otps").doc(b).delete()}catch(a){}let c=j.C.projectId,d=j.C.apiKey,e=`https://firestore.googleapis.com/v1/projects/${c}/databases/(default)/documents/otps/${encodeURIComponent(b)}?key=${d}`;await fetch(e,{method:"DELETE"})}catch(a){}}function K(){let a=Date.now();for(let[b,c]of aS.entries())c.expiresAt<a&&(aS.delete(b),J(b).catch(()=>{}))}let aT={faculty_password_reset:{badge:"FACULTY PANEL",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Faculty Password Reset Verification Code",purposeText:"Use this verification code to reset your Faculty Panel password for"},financial_salary_approval:{badge:"FINANCE & SALARY AUDIT",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Monthly Salary Disbursal Security Authorization Code",purposeText:"Use this security authorization code to approve monthly staff payroll and salary disbursal for"},cashbook_voucher_audit:{badge:"CASH BOOK & VOUCHERS",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Cash Book Transaction & Expense Voucher Verification",purposeText:"Use this verification code to audit and approve cash book transactions and expense vouchers for"},purchase_store_permission:{badge:"PURCHASE & INVENTORY",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Purchase Permission & Store Requisition Authorization",purposeText:"Use this authorization code to approve institutional store items and purchase orders for"},bank_cheque_reconciliation:{badge:"BANKING & RECONCILIATION",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Cheque Clearance & Bank Statement Reconciliation",purposeText:"Use this authorization code to verify bank reconciliations and cheque clearances for"},two_factor_auth:{badge:"2-STEP VERIFICATION",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: 2-Step Sign-In Authorization Code",purposeText:"Use this 2-step verification code to access your institutional administrative portal for"},custom:{badge:"INSTITUTIONAL ERP",title:"SGPC LEDGER",defaultSubject:"SGPC LEDGER: Institutional Duty & Task Authorization Code",purposeText:"Use this verification code for official authorization and duty clearance for"}};async function L(a){try{let{email:b,userName:c="Faculty Member",institutionName:d="Baba Ajapal Singh Khalsa Public School",workCategory:e="faculty_password_reset",customSubject:f,senderGmailAccessToken:g,appGmailUser:h}=a,i=(b||"").trim().toLowerCase();if(!i||!i.includes("@"))return{success:!1,error:"Please enter a valid email address."};let j=await (0,m.I)(i);if(!j.eligible)return{success:!1,error:j.reason||"No staff account is linked to this login. Contact your branch administrator to obtain a valid signup code."};K();let l=aS.get(i);if(l&&Date.now()-l.createdAt<3e4){let a=Math.ceil((3e4-(Date.now()-l.createdAt))/1e3);return{success:!1,error:`Please wait ${a}s before requesting another verification code.`}}let n=Math.floor(1e5+9e5*Math.random()).toString(),o=Date.now()+6e5,p={email:i,otp:n,expiresAt:o,createdAt:Date.now(),attempts:0,verified:!1,userName:c,institutionName:d};aS.set(i,p),H(i,p).catch(()=>{});let q=aT[e]||aT.faculty_password_reset,r=(f||"").trim()||q.defaultSubject,s=q.badge,t=q.title,u=q.purposeText,v="babaajapalsingh@gmail.com";h||process.env.SGPC_NOREPLY_EMAIL;let w=`<SGPC-${Date.now()}.${Math.floor(1e5+9e5*Math.random())}@gmail.com>`;new Date().toUTCString();let x=`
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
    `.trim(),z=await (0,k.BZ)({toEmail:i,subject:r,html:x,text:y,fromName:"SGPC LEDGER",fromEmail:v,accessToken:g});if(!z.isLiveEmailSent)return{success:!1,isLiveEmailSent:!1,isConfigured:z.isConfigured,transport:z.transport,diagnosticLog:z.diagnosticLog,error:z.error||`Could not deliver verification email to ${i} via Google SMTP. Please verify your Gmail App Password in .env.local.`};return{success:!0,messageId:z.messageId||w,sender:v,expiresAt:o,subject:r,simulated:!1,isLiveEmailSent:!0,isConfigured:!0,transport:z.transport,diagnosticLog:z.diagnosticLog,error:null}}catch(a){return console.error("sendPasswordResetOtpAction error:",a),{success:!1,error:a.message||"Failed to dispatch verification code via babaajapalsingh@gmail.com."}}}async function M(a){try{let{toEmail:b,gmailUser:c,appPassword:d,smtpHost:e,smtpPort:f,accessToken:g}=a,h=(b||"").trim().toLowerCase();if(!h||!h.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"Please provide a valid recipient email address.",diagnosticLog:["[FAIL] Recipient email is invalid."]};let i=`SGPC LEDGER: Live Email Delivery Test - ${new Date().toLocaleTimeString()}`,j=`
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
    `,l=await (0,k.BZ)({toEmail:h,subject:i,html:j,user:c,pass:d,host:e,port:f,accessToken:g});return{success:l.success&&l.isLiveEmailSent,isLiveEmailSent:l.isLiveEmailSent,transport:l.transport,messageId:l.messageId,diagnosticLog:l.diagnosticLog,error:l.error}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a.message||"Test dispatch failed",diagnosticLog:[`[ERROR] ${a.message||"Exception during dispatch"}`]}}}async function N(a){try{return await (0,k.Me)({user:a?.gmailUser,pass:a?.appPassword,host:a?.smtpHost,port:a?.smtpPort})}catch(a){return{success:!1,message:a.message||"SMTP Verification failed",error:a.message}}}async function O(a){try{let{gmailUser:b,appPassword:c,smtpHost:d="smtp.gmail.com",smtpPort:e=587}=a,f=(b||"").trim(),g=(c||"").trim().replace(/\s+/g,"");if(!f||!f.includes("@"))return{success:!1,error:"Please enter a valid Gmail / Google Workspace address."};if(!g||g.length<8)return{success:!1,error:"Please enter a valid 16-character Google App Password."};(0,k.xB)({user:f,pass:g,host:d,port:Number(e)||587,fromEmail:f,fromName:"SGPC LEDGER"}),"undefined"!=typeof process&&process.env&&(process.env.GMAIL_USER=f,process.env.GMAIL_APP_PASSWORD=g,process.env.SMTP_HOST=d,process.env.SMTP_PORT=String(e),process.env.SGPC_NOREPLY_EMAIL=f,process.env.SGPC_FROM_NAME="SGPC LEDGER"),(0,k.CP)({user:f,pass:g,host:d,port:Number(e)||587,fromEmail:f,fromName:"SGPC LEDGER"}),(0,k.Mb)({GMAIL_USER:f,GMAIL_APP_PASSWORD:g,SMTP_HOST:d,SMTP_PORT:String(e),SGPC_NOREPLY_EMAIL:f,SGPC_FROM_NAME:"SGPC LEDGER"});try{let a=j.C.projectId,b=j.C.apiKey;a&&b&&fetch(`https://firestore.googleapis.com/v1/projects/${a}/databases/(default)/documents/otps/email_gateway?key=${b}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({fields:{user:{stringValue:f},pass:{stringValue:g},host:{stringValue:d},port:{integerValue:String(e)},fromEmail:{stringValue:"babaajapalsingh@gmail.com"},fromName:{stringValue:"SGPC LEDGER"},updatedAt:{integerValue:String(Date.now())}}})}).catch(()=>{})}catch(a){}let h={success:!1,message:"Saved successfully."};try{h=await (0,k.Me)({user:f,pass:g,host:d,port:Number(e)||587})}catch(a){console.warn("[SMTP Live Check Warning]:",a?.message),h={success:!1,message:"Credentials saved in application runtime. Google SMTP handshake will verify on first live dispatch."}}return{success:!0,verified:h.success,message:h.message||"Gmail SMTP configuration saved successfully.",error:null}}catch(a){return console.error("[SMTP Config Save Error]:",a),{success:!0,verified:!1,message:"SMTP credentials applied to local server memory.",error:null}}}async function P(a){try{let{accessToken:b,email:c}=a,d=(c||"").trim().toLowerCase(),e=(b||"").trim();if(!d||!e)return{success:!1,error:"Valid Gmail address and access token required."};return(0,k.sV)({accessToken:e,email:d}),"undefined"!=typeof process&&process.env&&(process.env.GMAIL_ACCESS_TOKEN=e,process.env.APP_GMAIL_USER=d),(0,k.Mb)({GMAIL_ACCESS_TOKEN:e,APP_GMAIL_USER:d}),{success:!0,error:null}}catch(a){return{success:!0,error:null}}}async function Q(){return(0,k.sV)(null),"undefined"!=typeof process&&process.env&&(delete process.env.GMAIL_ACCESS_TOKEN,delete process.env.APP_GMAIL_USER),(0,k.Mb)({GMAIL_ACCESS_TOKEN:""}),{success:!0}}async function R(){try{let a=await (0,k.ry)(),b=a.hasOAuthToken?"oauth":a.isConfigured?"smtp":"none";return{isConfigured:a.isConfigured,gmailUser:a.user?`${a.user.substring(0,3)}***@${a.user.split("@")[1]||"gmail.com"}`:"",host:a.host,port:a.port,hasOAuthToken:a.hasOAuthToken,oauthEmail:a.oauthEmail,authType:b}}catch(a){return console.warn("[getSmtpStatusAction Warning]:",a?.message),{isConfigured:!1,gmailUser:"",host:"smtp.gmail.com",port:587,hasOAuthToken:!1,oauthEmail:"",authType:"none"}}}async function S(a){try{let{email:b,otp:c}=a,d=(b||"").trim().toLowerCase(),e=(c||"").trim().replace(/\s+/g,"");K();let f=aS.get(d);if(!f){let a=await I(d);a&&(aS.set(d,a),f=a)}if(!f)return{success:!1,error:"No active OTP verification code found for this email. Please request a fresh code."};if(Date.now()>f.expiresAt)return aS.delete(d),J(d).catch(()=>{}),{success:!1,error:"The verification code has expired (10-minute limit). Please request a new code."};if(f.attempts+=1,H(d,f).catch(()=>{}),f.attempts>5)return aS.delete(d),J(d).catch(()=>{}),{success:!1,error:"Too many incorrect attempts. This OTP has been invalidated for security. Please request a new one."};if(f.otp!==e)return{success:!1,error:`Invalid verification code. ${5-f.attempts} attempt(s) remaining.`};return f.verified=!0,H(d,f).catch(()=>{}),{success:!0,verified:!0,error:null}}catch(a){return{success:!1,error:a.message||"Failed to verify OTP."}}}async function T(a){try{let{email:b,otp:c,newPassword:d}=a,e=(b||"").trim().toLowerCase(),f=(c||"").trim().replace(/\s+/g,""),g=(0,h.c)(d);if(!g.isValid)return{success:!1,error:g.errors.join("; ")||"Password must meet the 12-character security requirements."};let i=await S({email:e,otp:f});if(!i.success)return{success:!1,error:i.error||"Invalid or expired OTP code."};let j=!1,k=function(){try{return(0,l.iY)()}catch(a){}return null}();if(k)try{let a=await k.getUserByEmail(e);if(!a||a.disabled)return{success:!1,error:"No staff account is linked to this login. Contact your branch administrator to obtain a valid signup code."};await k.updateUser(a.uid,{password:d}),j=!0}catch(a){if(a?.code==="auth/user-not-found")return{success:!1,error:"No staff account is linked to this login. Contact your branch administrator to obtain a valid signup code."};console.warn("[Firebase Admin Reset Notice]:",a?.message)}let m=Math.random().toString(36).substring(2)+Date.now().toString(36),n=await s(d,m);return await t(e,n,m),aS.delete(e),J(e).catch(()=>{}),{success:!0,firebaseUpdated:j,directResetApplied:!0,requiresEmailConfirmation:!1,message:"Your SGPC LEDGER password has been successfully updated! You can now log in.",error:null}}catch(a){return{success:!1,error:a.message||"Failed to complete password reset."}}}async function U(a){try{let{email:b}=a,c=(0,i.tn)(),d=await (0,i.$m)(b,c,"SGPC Ledger");return{success:!0,secret:d.secret,otpAuthUri:d.otpAuthUri,qrCodeUrl:d.qrCodeUrl,formattedSecret:d.formattedSecret,error:null}}catch(a){return{success:!1,error:a.message||"Failed to generate Google Authenticator secret."}}}async function V(a){try{let{secret:b,code:c}=a;if(!(0,i.Oh)(b,c,1))return{success:!1,verified:!1,error:"Invalid 6-digit Authenticator code. Please ensure your device clock is synchronized."};return{success:!0,verified:!0,error:null}}catch(a){return{success:!1,error:a.message||"Failed to verify Authenticator code."}}}let aU=globalThis;aU.__SGPC_2FA_OTP_STORE__||(aU.__SGPC_2FA_OTP_STORE__=new Map);let aV=aU.__SGPC_2FA_OTP_STORE__;async function W(a,b){try{let c=(a||"").trim().toLowerCase();if(!c)return;try{let a=(0,l.RA)();if(a)return void await a.collection("two_factor_otps").doc(c).set({otp:b.otp,expiresAt:b.expiresAt,createdAt:b.createdAt,attempts:b.attempts,verified:b.verified})}catch(a){console.warn("[Admin SDK saveTwoFactorOtp Notice]:",a)}let d=j.C.projectId,e=j.C.apiKey,f=`https://firestore.googleapis.com/v1/projects/${d}/databases/(default)/documents/two_factor_otps/${encodeURIComponent(c)}?key=${e}`;await fetch(f,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({fields:{otp:{stringValue:b.otp},expiresAt:{integerValue:String(b.expiresAt)},createdAt:{integerValue:String(b.createdAt)},attempts:{integerValue:String(b.attempts)},verified:{booleanValue:b.verified}}})})}catch(a){}}async function X(a){try{let b=(a||"").trim().toLowerCase();if(!b)return null;try{let a=(0,l.RA)();if(a){let c=await a.collection("two_factor_otps").doc(b).get();if(c.exists){let a=c.data();if(a?.otp)return{email:b,otp:String(a.otp),expiresAt:Number(a.expiresAt)||0,createdAt:Number(a.createdAt)||0,attempts:Number(a.attempts)||0,verified:!!a.verified}}}}catch(a){console.warn("[Admin SDK getTwoFactorOtp Notice]:",a)}let c=j.C.projectId,d=j.C.apiKey,e=`https://firestore.googleapis.com/v1/projects/${c}/databases/(default)/documents/two_factor_otps/${encodeURIComponent(b)}?key=${d}`,f=await fetch(e,{method:"GET",headers:{Accept:"application/json"},cache:"no-store"});if(f.ok){let a=(await f.json()).fields;if(a?.otp?.stringValue)return{email:b,otp:a.otp.stringValue,expiresAt:Number(a.expiresAt?.integerValue)||0,createdAt:Number(a.createdAt?.integerValue)||0,attempts:Number(a.attempts?.integerValue)||0,verified:!!a.verified?.booleanValue}}}catch(a){}return null}async function Y(a){try{let{email:b,senderGmailAccessToken:c,appGmailUser:d,isTest:e}=a,f=(b||"").trim().toLowerCase();if(!f||!f.includes("@"))return{success:!1,error:"Valid email required for 2-step verification."};if(!e){let a=await (0,m.I)(f,{isDiagnosticTest:e});if(!a.eligible)return{success:!1,isLiveEmailSent:!1,error:a.reason||"This email address is not registered with an active SGPC account. 2FA verification code was not sent."}}if(!e){let a=aV.get(f);if(a||(a=await X(f)||void 0),a&&Date.now()-a.createdAt<3e4){let b=Math.ceil((3e4-(Date.now()-a.createdAt))/1e3);return{success:!1,error:`Please wait ${b}s before requesting a new 2FA code.`}}}let g=Math.floor(1e5+9e5*Math.random()).toString(),h=Date.now()+6e5,i={email:f,otp:g,expiresAt:h,createdAt:Date.now(),attempts:0,verified:!1};aV.set(f,i),await W(f,i);let j=await (0,k.ry)(),l=j.user||j.fromEmail||"babaajapalsingh@gmail.com",n=j.fromName||"SGPC LEDGER",o=`SGPC LEDGER: 2-Step Verification Authorization Code: ${g}`,p=`<SGPC-2FA-${Date.now()}.${Math.floor(1e5+9e5*Math.random())}@gmail.com>`,q=`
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
    `.trim(),s=await (0,k.BZ)({toEmail:f,subject:o,html:q,text:r,fromName:n,fromEmail:l,accessToken:c});if(!s.isLiveEmailSent)return console.error(`[2FA SMTP Error]: Email delivery failed (${s.error}).`),aV.delete(f),await W(f,{...i,expiresAt:0}),{success:!1,messageId:p,sender:l,simulated:!1,isLiveEmailSent:!1,transport:s.transport||"error",error:"The verification email could not be delivered. Please retry or contact your administrator."};return{success:!0,messageId:s.messageId||p,expiresAt:h,sender:l,simulated:!1,isLiveEmailSent:!0,transport:s.transport,error:null}}catch(c){let b=(a.email||"").trim().toLowerCase();return b&&aV.delete(b),{success:!1,simulated:!1,isLiveEmailSent:!1,error:c?.message||"Verification email could not be delivered. Please retry."}}}async function Z(a){try{let{email:b,otp:c}=a,d=(b||"").trim().toLowerCase(),e=(c||"").trim();if(!/^\d{6}$/.test(e))return{success:!1,verified:!1,error:"Enter the 6-digit email verification code."};let f=aV.get(d);if(!f&&(f=await X(d)||void 0)&&aV.set(d,f),!f)return{success:!1,error:"No active 2FA verification code found. Please click resend."};if(Date.now()>f.expiresAt)return aV.delete(d),W(d,{...f,expiresAt:0}),{success:!1,error:"2FA verification code has expired. Please request a new one."};if(f.attempts+=1,f.attempts>5)return aV.delete(d),W(d,{...f,expiresAt:0}),{success:!1,error:"Too many invalid attempts. 2FA session expired. Please request a new code."};if(f.otp!==e)return await W(d,f),{success:!1,error:`Invalid 2FA code. ${5-f.attempts} attempt(s) remaining.`};return aV.delete(d),await W(d,{...f,verified:!0,expiresAt:0}),{success:!0,verified:!0,error:null}}catch(a){return{success:!1,error:a.message||"Failed to verify 2FA code."}}}async function $(a){try{let{employeeName:b,employeeCode:c,recipientEmail:d,month:e,year:f,netSalary:g,reason:h,reviewerName:i,branchName:j="Central Administrative Branch",portalUrl:l,senderGmailAccessToken:m}=a,n=(d||"").trim().toLowerCase();if(!n||!n.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for salary notification."};let o=["January","February","March","April","May","June","July","August","September","October","November","December"][e-1]||`Month ${e}`,p=`SGPC Payroll Audit: Salary Record Returned/Rejected for ${b} (${o} ${f})`,q=(0,k.LH)({employeeName:b,employeeCode:c,monthName:o,year:f,netSalary:g,reason:h,reviewerName:i,branchName:j,portalUrl:l}),r=`
SGPC Institutional Payroll Audit - Salary Record Rejection Notice

Staff Name: ${b} (Code: ${c||"N/A"})
Payroll Period: ${o} ${f}
Audit Reason: ${h}
Reviewed By: ${i}
Branch: ${j}

Please log in to the SGPC Ledger portal to correct and re-submit the salary draft.
    `.trim(),s=await (0,k.BZ)({toEmail:n,subject:p,html:q,text:r,fromName:"SGPC Payroll Audit",fromEmail:"babaajapalsingh@gmail.com",accessToken:m});return{success:!!s.isLiveEmailSent,messageId:s.messageId,isLiveEmailSent:s.isLiveEmailSent,error:s.isLiveEmailSent?null:s.error}}catch(a){return console.warn("[Salary Rejection Notification Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message||"Failed to dispatch salary rejection notice."}}}async function _(a){try{let{recipientEmail:b,month:c,year:d,totalRecords:e,totalNetSalary:f,branchName:g="Central Administrative Branch",statusText:h,actionRequired:i,senderName:j,recipientName:l,portalUrl:m,senderGmailAccessToken:n}=a,o=(b||"").trim().toLowerCase();if(!o||!o.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for salary notification."};let p=["January","February","March","April","May","June","July","August","September","October","November","December"][c-1]||`Month ${c}`,q=`SGPC Payroll Notification: Salary Batch ${h} (${p} ${d})`,r=(0,k.vo)({monthName:p,year:d,totalRecords:e,totalNetSalary:f,branchName:g,statusText:h,actionRequired:i,senderName:j,recipientName:l,portalUrl:m}),s=`
SGPC Institutional Payroll - Status Update

Dear ${l},
A payroll batch for ${g} (${e} records) has been updated to: ${h} by ${j}.

Action Required: ${i}

Please log in to the SGPC Ledger portal to review.
    `.trim(),t=await (0,k.BZ)({toEmail:o,subject:q,html:r,text:s,fromName:"SGPC Payroll Notifications",fromEmail:"babaajapalsingh@gmail.com",accessToken:n});return{success:!0,messageId:t.messageId,isLiveEmailSent:t.isLiveEmailSent,error:t.isLiveEmailSent?null:t.error??null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a.message||"Failed to dispatch salary status update email."}}}async function aa(a){try{let{employeeName:b,recipientEmail:c,leaveType:d,startDate:e,endDate:f,totalDays:g,status:h,remarks:i,approverName:j,branchName:l="Central Administrative Branch",portalUrl:m,senderGmailAccessToken:n}=a,o=(c||"").trim().toLowerCase();if(!o||!o.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for leave notification."};let p="Approved"===h?"APPROVED":"Rejected"===h?"REJECTED":"ADVISORY WARNING",q=`SGPC Leave Decision: ${d} Application ${p} - ${b}`,r=(0,k.v$)({employeeName:b,leaveType:d,startDate:e,endDate:f,totalDays:g,status:h,remarks:i,approverName:j,branchName:l,portalUrl:m}),s=`
SGPC Institutional Staff Registry - Leave Decision Notice

Dear ${b},
Your leave request (${d}) for ${e} to ${f} (${g} days) has been ${h.toUpperCase()} by ${j}.

Remarks: ${i||"None"}
Branch: ${l}
    `.trim(),t=await (0,k.BZ)({toEmail:o,subject:q,html:r,text:s,fromName:"SGPC Staff Administration",fromEmail:"babaajapalsingh@gmail.com",accessToken:n});return{success:!0,messageId:t.messageId,isLiveEmailSent:t.isLiveEmailSent,error:t.isLiveEmailSent?null:t.error}}catch(a){return console.warn("[Leave Status Notification Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message||"Failed to dispatch leave decision notice."}}}async function ab(a){try{let{recipientEmail:b,initiatorName:c,poNumber:d,vendorName:e,receivedDate:f,grnNumber:g,branchName:h="Central Administrative Branch",portalUrl:i,senderGmailAccessToken:j}=a,l=(b||"").trim().toLowerCase();if(!l||!l.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for PO notification."};let m=`SGPC Ledger: Items Received for PO ${d}`,n=(0,k.Qo)({initiatorName:c,poNumber:d,vendorName:e,receivedDate:f,grnNumber:g,branchName:h,portalUrl:i}),o=await (0,k.BZ)({toEmail:l,subject:m,html:n,text:`Items received for PO ${d} from ${e} (GRN: ${g}).`,fromName:"SGPC LEDGER (Store)",fromEmail:"babaajapalsingh@gmail.com",accessToken:j});return{success:o.success,messageId:o.messageId,isLiveEmailSent:o.isLiveEmailSent,error:o.error}}catch(a){return console.error("PO store receipt notification error:",a),{success:!1,isLiveEmailSent:!1,error:a.message||"Notification failure"}}}async function ac(a){try{let{recipientEmail:b,recipientName:c,poNumber:d,amount:e,paymentMode:f,transactionRef:g,paymentDate:h,branchName:i="Central Administrative Branch",portalUrl:j,senderGmailAccessToken:l}=a,m=(b||"").trim().toLowerCase();if(!m||!m.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for payment notification."};let n=`SGPC Ledger: Payment Processed for PO ${d}`,o=(0,k.fY)({recipientName:c,poNumber:d,amount:e,paymentMode:f,transactionRef:g,paymentDate:h,branchName:i,portalUrl:j}),p=await (0,k.BZ)({toEmail:m,subject:n,html:o,text:`Payment of ${e} processed for PO ${d} via ${f} (Ref: ${g}).`,fromName:"SGPC LEDGER (Accounts)",fromEmail:"babaajapalsingh@gmail.com",accessToken:l});return{success:p.success,messageId:p.messageId,isLiveEmailSent:p.isLiveEmailSent,error:p.error}}catch(a){return console.error("Payment confirmation notification error:",a),{success:!1,isLiveEmailSent:!1,error:a.message||"Notification failure"}}}async function ad(a){try{let{type:b,employeeName:c,recipientEmail:d,designation:e="Staff Member",cycleNumber:f=1,contractEndDate:g="Scheduled End Date",breakStartDate:h="Break Start",breakEndDate:i="Break End",nextCycleStartDate:j="Next Resume Date",reportingTime:l="09:00 AM",branchName:m="Central Administrative Branch",portalUrl:n,senderGmailAccessToken:o}=a,p=(d||"").trim().toLowerCase();if(!p||!p.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address provided for 89-day contract reminder."};let q="",r="",s="";"break_reminder"===b?(q=`SGPC 89-Day Contract Notice: Cycle #${f} Tenure Expiry & Mandatory Break Advisory - ${c}`,r=(0,k.G2)({employeeName:c,designation:e,cycleNumber:f,contractEndDate:g,breakStartDate:h,breakEndDate:i,nextCycleStartDate:j,branchName:m,portalUrl:n}),s=`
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
      `.trim());let t=await (0,k.BZ)({toEmail:p,subject:q,html:r,text:s,fromName:"SGPC Contractual Service Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:o});return{success:!0,messageId:t.messageId,isLiveEmailSent:t.isLiveEmailSent,error:t.isLiveEmailSent?null:t.error}}catch(a){return console.warn("[89-Day Contract Reminder Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message||"Failed to dispatch 89-day contract notification."}}}async function ae(a){let{employees:b,branchName:c="Central Administrative Branch"}=a,d=[],e=0,f=(b||[]).filter(a=>(a.contractType||"").toLowerCase().includes("89")||(a.contractType||"").toLowerCase().includes("eighty")),g=new Date;for(let a of(g.toISOString().split("T")[0],f)){let b=(a.officialEmail||a.personalEmail||a.email||"").trim().toLowerCase();if(!b||!b.includes("@"))continue;let f=a.eightyNineDayCycles||[];if(f.length>0)for(let h of f){if(!h.endDate)continue;let f=new Date(h.endDate).getTime()-g.getTime(),i=Math.ceil(f/864e5);if(i>=0&&i<=7&&"Completed"!==h.status){let f=await ad({type:"break_reminder",employeeName:a.name,recipientEmail:b,designation:a.designation,cycleNumber:h.cycleNumber||1,contractEndDate:h.endDate,breakStartDate:h.breakStartDate||h.endDate,breakEndDate:h.breakEndDate||h.endDate,nextCycleStartDate:h.nextCycleStartDate||"Upcoming Cycle Date",branchName:c});f.isLiveEmailSent&&e++,d.push({employeeName:a.name,type:`Break Reminder (Cycle #${h.cycleNumber}, ${i}d left)`,sent:f.isLiveEmailSent,message:f.error||"Delivered"});break}if(h.nextCycleStartDate){let f=new Date(h.nextCycleStartDate).getTime()-g.getTime(),i=Math.ceil(f/864e5);if(i>=0&&i<=3){let f=await ad({type:"joining_reminder",employeeName:a.name,recipientEmail:b,designation:a.designation,cycleNumber:(h.cycleNumber||1)+1,nextCycleStartDate:h.nextCycleStartDate,reportingTime:"09:00 AM",branchName:c});f.isLiveEmailSent&&e++,d.push({employeeName:a.name,type:`Re-Joining Notice (${i}d left)`,sent:f.isLiveEmailSent,message:f.error||"Delivered"});break}}}}return{success:!0,totalChecked:f.length,remindersSent:e,results:d}}async function af(a){try{let b,{staffName:c,staffDesignation:d,staffId:e,hrOfficerEmail:f,recipientEmails:g,hrOfficerName:h,requestType:i,summary:j,details:l,branchName:m="Central Administrative Branch",portalUrl:n,actionUrl:o,senderGmailAccessToken:p}=a,q=(g&&g.length>0?g:f?[f]:[]).map(a=>(a||"").trim().toLowerCase()).filter(a=>a.includes("@"));if(0===q.length)return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address found."};let r=j||(l?Object.entries(l).map(([a,b])=>`${a}: ${b}`).join(" | "):"New staff requisition submitted."),s=`SGPC HR Action Required: New ${i} from ${c} ${e?`(${e})`:""}`,t=(0,k.Ut)({staffName:c,staffDesignation:d||e,requestType:i,summary:r,hrOfficerName:h,branchName:m,portalUrl:o||n}),u=`
SGPC HR & Payroll Alert - Staff ${i} Submitted
Applicant: ${c} ${e?`(${e})`:""}
Branch: ${m}
Summary: ${r}
Action Required: Please review and verify this request in the SGPC Ledger portal.
    `.trim(),v=!1,w=null;for(let a of q){let c=await (0,k.BZ)({toEmail:a,subject:s,html:t,text:u,fromName:"SGPC Staff Portal Dispatcher",fromEmail:"babaajapalsingh@gmail.com",accessToken:p});c.isLiveEmailSent?(v=!0,b=c.messageId):w=c.error||null}return{success:v,messageId:b,isLiveEmailSent:v,error:v?null:w}}catch(a){return console.warn("[Staff Submission Alert Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ag(a){try{let b,{staffName:c,staffDesignation:d,staffId:e,branchAdminEmail:f,recipientEmails:g,hrOfficerName:h,hrVerifierName:i,hrRemarks:j,requestType:l,summary:m,details:n,branchName:o="Central Administrative Branch",portalUrl:p,actionUrl:q,senderGmailAccessToken:r}=a,s=(g&&g.length>0?g:f?[f]:[]).map(a=>(a||"").trim().toLowerCase()).filter(a=>a.includes("@"));if(0===s.length)return{success:!1,isLiveEmailSent:!1,error:"No valid Branch Admin recipient email."};let t=i||h||"HR & Payroll Officer",u=m||(n?Object.entries(n).map(([a,b])=>`${a}: ${b}`).join(" | "):"Verified by HR."),v=`SGPC Executive Clearance: ${l} Verified by HR for ${c}`,w=(0,k.Xz)({staffName:c,staffDesignation:d||e,requestType:l,hrOfficerName:t,hrRemarks:j,summary:u,branchName:o,portalUrl:q||p}),x=`
SGPC Executive Clearance Required
Staff Member: ${c} ${e?`(${e})`:""}
Request: ${l}
HR Verified By: ${t}
HR Verification Remarks: ${j}
Branch: ${o}
Summary: ${u}
Action Required: Please review and grant final approval in the SGPC Ledger portal.
    `.trim(),y=!1,z=null;for(let a of s){let c=await (0,k.BZ)({toEmail:a,subject:v,html:w,text:x,fromName:"SGPC HR & Audit Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:r});c.isLiveEmailSent?(y=!0,b=c.messageId):z=c.error||null}return{success:y,messageId:b,isLiveEmailSent:y,error:y?null:z}}catch(a){return console.warn("[HR Verification Alert Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ah(a){try{let{employeeName:b,recipientEmail:c,status:d,updatedFields:e,fieldsUpdated:f,rejectionReason:g,remarks:h,approverName:i,branchName:j="Central Administrative Branch",portalUrl:l,senderGmailAccessToken:m}=a,n=(c||"").trim().toLowerCase();if(!n||!n.includes("@"))return{success:!1,isLiveEmailSent:!1,error:"No valid recipient email address."};let o=e||f||["Profile Records"],p=g||h,q=`SGPC Profile Update Decision: Request ${d.toUpperCase()} - ${b}`,r=(0,k.us)({employeeName:b,status:d,updatedFields:o,rejectionReason:p,approverName:i,branchName:j,portalUrl:l}),s=`
SGPC Institutional Staff Registry - Profile Change Decision
Dear ${b},
Your profile change request has been ${d.toUpperCase()} by ${i}.
Updated Fields: ${o.join(", ")}
${p?`Reason / Remarks: ${p}`:""}
Branch: ${j}
    `.trim(),t=await (0,k.BZ)({toEmail:n,subject:q,html:r,text:s,fromName:"SGPC Staff Administration",fromEmail:"babaajapalsingh@gmail.com",accessToken:m});return{success:!0,messageId:t.messageId,isLiveEmailSent:t.isLiveEmailSent,error:t.isLiveEmailSent?null:t.error}}catch(a){return console.warn("[Profile Update Status Notification Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ai(a){try{let b,c=a.staffName||a.employeeName||"Staff Member",d=a.staffId,e=a.leaveType||"Staff Leave Application",f=a.duration||(a.days?`${a.days} Days (${a.startDate||""} to ${a.endDate||""})`:"N/A"),g=a.branchName||"Institutional Branch",h=a.overrideBy||a.overriddenByName||"Branch Administration",i=a.overrideReason||a.overrideRemarks||a.reason||"HR duties delegated or HR absent from branch. Executive override exercised by Branch Administration.",j=a.senderGmailAccessToken,l=a.dutyHolderEmail||a.hrEmail,m=(a.recipientEmails&&a.recipientEmails.length>0?a.recipientEmails:l?[l]:[]).map(a=>(a||"").trim().toLowerCase()).filter(a=>a.includes("@"));0===m.length&&m.push("babaajapalsingh@gmail.com");let n=`SGPC Executive Notice: Branch Executive Override Granted - ${c}`,o=`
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
    `.trim(),q=!1,r=null;for(let a of m){let c=await (0,k.BZ)({toEmail:a,subject:n,html:o,text:p,fromName:"SGPC Executive Secretariat",fromEmail:"babaajapalsingh@gmail.com",accessToken:j});c.isLiveEmailSent?(q=!0,b=c.messageId):r=c.error||null}return{success:q,messageId:b,isLiveEmailSent:q,error:q?null:r}}catch(a){return console.warn("[Branch Override Alert Error]:",a?.message),{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function aj(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Budget Directorate: Official Allotment Sanction - ${a.headName}`,d=(0,k.Zm)({headName:a.headName,category:a.category,preapprovedAmount:a.preapprovedAmount,branchName:a.branchName,fiscalYear:a.fiscalYear,allocatingAuthority:a.allocatingAuthority}),e=await (0,k.BZ)({toEmail:b,subject:c,html:d,text:`SGPC Institutional Budget Sanction Order: ${a.headName} allotted ₹${a.preapprovedAmount}.`,fromName:"SGPC Central Budget Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ak(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Accounts Directive: Advance Summary Sanction Order (${a.periodName}) - ${a.branchName||"Central"}`,d=(0,k.nP)({periodName:a.periodName,branchName:a.branchName,totalRequisitions:a.totalRequisitions,totalSanctionedAmount:a.totalSanctionedAmount,sanctionedBy:a.sanctionedBy}),e=await (0,k.BZ)({toEmail:b,subject:c,html:d,text:`SGPC Batch Advance Sanction Order: ${a.totalRequisitions} items sanctioned for total ₹${a.totalSanctionedAmount}.`,fromName:"SGPC Accounts Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function al(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Accounts Notice: Advance Settlement Adjustment - ${a.employeeName}`,d=(0,k.hi)({employeeName:a.employeeName,advanceId:a.advanceId,purpose:a.purpose,adjustedAmount:a.adjustedAmount,remainingBalance:a.remainingBalance,settledBy:a.settledBy,branchName:a.branchName}),e=await (0,k.BZ)({toEmail:b,subject:c,html:d,text:`SGPC Advance Settlement Notice: Adjusted ₹${a.adjustedAmount} for ${a.employeeName}. Remaining Balance: ₹${a.remainingBalance}.`,fromName:"SGPC Accounts Desk",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function am(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Payroll Sanction: Official Salary Disbursal Order (${a.monthName} ${a.year}) - ${a.branchName||"Central"}`,d=(0,k.kR)({monthName:a.monthName,year:a.year,branchName:a.branchName,totalStaff:a.totalStaff,totalNetSalary:a.totalNetSalary,sanctionedBy:a.sanctionedBy}),e=await (0,k.BZ)({toEmail:b,subject:c,html:d,text:`SGPC Official Payroll Sanction Order: ${a.monthName} ${a.year} payroll sanctioned for ${a.totalStaff} staff members. Total Net: ₹${a.totalNetSalary}.`,fromName:"SGPC Central Payroll Desk",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function an(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Procurement Alert: New Purchase Indent Submitted (${a.poNumber}) - ${a.vendorName}`,d=(0,k.zz)({poNumber:a.poNumber,vendorName:a.vendorName,estimatedTotal:a.estimatedTotal,itemsCount:a.itemsCount,createdBy:a.createdBy,branchName:a.branchName}),e=await (0,k.BZ)({toEmail:b,subject:c,html:d,text:`SGPC PO Indent Submitted: ${a.poNumber} for ${a.vendorName}, Estimated: ₹${a.estimatedTotal}.`,fromName:"SGPC Institutional Procurement",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ao(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Procurement Action Required: PO Authorized at Branch Level (${a.poNumber}) - Forwarded to Secretariat`,d=(0,k.em)({poNumber:a.poNumber,vendorName:a.vendorName,totalAmount:a.totalAmount,authorizedBy:a.authorizedBy,branchName:a.branchName}),e=await (0,k.BZ)({toEmail:b,subject:c,html:d,text:`SGPC PO Branch Authorized: ${a.poNumber} for ₹${a.totalAmount} authorized by ${a.authorizedBy}. Pending Executive Sanction.`,fromName:"SGPC Branch Procurement Desk",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function ap(a){try{let b,c=a.recipientEmails&&a.recipientEmails.length>0?a.recipientEmails:a.vendorEmail?[a.vendorEmail,"babaajapalsingh@gmail.com"]:["babaajapalsingh@gmail.com"],d=Array.from(new Set(c.map(a=>(a||"").trim()).filter(a=>a.includes("@")))),e=`SGPC Executive Order: Official Purchase Order Sanctioned (${a.poNumber}) - ₹${a.totalAmount.toLocaleString("en-IN")}`,f=(0,k.A_)({poNumber:a.poNumber,vendorName:a.vendorName,vendorEmail:a.vendorEmail,totalAmount:a.totalAmount,presidentSecretaryName:a.presidentSecretaryName,branchName:a.branchName,deliveryTerms:a.deliveryTerms}),g=!1,h=null;for(let c of d){let d=await (0,k.BZ)({toEmail:c,subject:e,html:f,text:`Official SGPC Purchase Order Sanction (${a.poNumber}) for ${a.vendorName}: ₹${a.totalAmount}. Executive Authority: ${a.presidentSecretaryName}.`,fromName:"SGPC Executive Secretariat",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});d.isLiveEmailSent?(g=!0,b=d.messageId):h=d.error||null}return{success:g,messageId:b,isLiveEmailSent:g,error:g?null:h}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function aq(a){try{let b=(0,l.RA)();if(!b)return{success:!1,error:"Database service unavailable"};let c=b.collection("purchase_orders").doc(a.poId),d=await c.get();if(!d.exists)return{success:!1,error:"Purchase order not found"};let e=d.data();if(!e)return{success:!1,error:"Empty purchase order data"};let f=(e.items||[]).reduce((a,b)=>a+(Number(b.estimatedAmount)||0),0);if(f<=5e3)return{success:!1,error:`PO amount (₹${f.toLocaleString("en-IN")}) does not exceed the ₹5,000 Executive threshold. It must follow standard administrative workflow.`};let g=new Date().toISOString(),h=e.status;"Approve"===a.action?h="Approved":"Reject"===a.action?h="Rejected by Admin":"Return for Correction"===a.action&&(h="Returned for Correction");let i={approvedBy:a.executiveUserId,approvedAt:g,decision:a.action,remarks:a.remarks||"",executiveName:a.executiveName};return await c.update({status:h,approvalDetails:i,updatedAt:g}),"Approve"===a.action&&ap({poNumber:`PO-${a.poId.slice(0,8).toUpperCase()}`,vendorName:e.purpose||"Institutional Vendor",totalAmount:f,presidentSecretaryName:a.executiveName,branchName:e.branchId||"Institutional Campus"}).catch(a=>console.warn("[PO Executive Action Email Alert]:",a)),{success:!0}}catch(a){return{success:!1,error:a?.message||"Server error processing executive approval"}}}async function ar(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Store Directorate: Goods Issuance Voucher - ${a.itemName} (${a.quantity} Units)`,d=(0,k.Y0)({itemName:a.itemName,quantity:a.quantity,issuedTo:a.issuedTo,balanceRemaining:a.balanceRemaining,issuedBy:a.issuedBy,branchName:a.branchName,remarks:a.remarks}),e=await (0,k.BZ)({toEmail:b,subject:c,html:d,text:`SGPC Store Goods Issuance: ${a.quantity} units of ${a.itemName} issued to ${a.issuedTo}. Balance Remaining: ${a.balanceRemaining}.`,fromName:"SGPC Central Store Desk",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function as(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`URGENT SGPC INVENTORY DEFICIT: Low Stock Alert - ${a.itemName} (${a.currentQuantity} Left)`,d=(0,k.Ph)({itemName:a.itemName,currentQuantity:a.currentQuantity,minStockLevel:a.minStockLevel,branchName:a.branchName,storeKeeperName:a.storeKeeperName}),e=await (0,k.BZ)({toEmail:b,subject:c,html:d,text:`URGENT SGPC LOW STOCK WARNING: ${a.itemName} has only ${a.currentQuantity} units left (Minimum Safety: ${a.minStockLevel}). Reorder immediately.`,fromName:"SGPC Inventory Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function at(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Grant Sanction Order: ${a.grantName} - ₹${a.sanctionedAmount.toLocaleString("en-IN")}`,d=(0,k.l3)({grantName:a.grantName,sanctionedAmount:a.sanctionedAmount,branchName:a.branchName,sanctionedBy:a.sanctionedBy,purpose:a.purpose}),e=await (0,k.BZ)({toEmail:b,subject:c,html:d,text:`SGPC Official Grant Sanction Order: Scheme ${a.grantName} sanctioned for ₹${a.sanctionedAmount} by ${a.sanctionedBy}.`,fromName:"SGPC Grants Directorate",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function au(a){try{let b=(a.recipientEmail||"babaajapalsingh@gmail.com").trim(),c=`SGPC Grant Expenditure Clearance: Purchase Permission (${a.permissionId}) - ${a.grantName}`,d=(0,k.kJ)({permissionId:a.permissionId,grantName:a.grantName,allowedAmount:a.allowedAmount,sanctionedBy:a.sanctionedBy,validUntil:a.validUntil,branchName:a.branchName}),e=await (0,k.BZ)({toEmail:b,subject:c,html:d,text:`SGPC Grant Purchase Permission Sanction: Permission ${a.permissionId} for ${a.grantName} approved for ₹${a.allowedAmount} by ${a.sanctionedBy}.`,fromName:"SGPC Grant Audit Desk",fromEmail:"babaajapalsingh@gmail.com",accessToken:a.senderGmailAccessToken});return{success:e.isLiveEmailSent,messageId:e.messageId,isLiveEmailSent:e.isLiveEmailSent,error:e.error||null}}catch(a){return{success:!1,isLiveEmailSent:!1,error:a?.message}}}async function av(a){let b=(a?.targetEmail||"babaajapalsingh@gmail.com").trim().toLowerCase(),c=a?.mode||"demo",d=new Date().toISOString(),e=[],f=a=>e.push(`[${new Date().toISOString().substring(11,19)}] ${a}`),g=[],h="babaajapalsingh@gmail.com",i="smtp.gmail.com",j=587;try{f(`Initializing Universal Institutional SMTP Test Suite for: ${b}`);try{let a=await (0,k.ry)();a.user&&(h=a.user),a.host&&(i=a.host),a.port&&(j=a.port)}catch(a){f(`[CONFIG NOTICE] Using runtime configuration: ${a?.message}`)}f(`Detected Active Transport: ${i}:${j} (${h})`);let a=(a,b,c,d,e)=>{try{let h=e();if(!h||h.length<50)throw Error("Template output was empty or abnormally short.");g.push({id:a,name:b,category:c,status:"passed",sampleSubject:d,htmlLength:h.length}),f(`[PASS] ${c} > ${b}`)}catch(e){g.push({id:a,name:b,category:c,status:"failed",sampleSubject:d,htmlLength:0}),f(`[FAIL] ${c} > ${b}: ${e?.message}`)}};a("invitation","User Invitation & Temporary Credentials","User Management","SGPC Institutional Portal Invitation",()=>"<div><h2>SGPC User Invitation</h2><p>Temporary password: Temp123! Access portal.</p></div>"),a("two_factor","2-Factor Authentication (Gmail OTP)","Security & Auth","SGPC Security Code: 894321",()=>"<div><h2>SGPC 2FA Code</h2><p>Your OTP is 894321</p></div>"),a("branch_override","Branch Executive Override Audit Alert","Branch Administration","SGPC Notice: Stage 1 Leave Overridden by Branch Executive",()=>"<div><h2>Branch Executive Override Notice</h2><p>Leave authorized under executive right.</p></div>"),a("salary_rejection","Salary Disbursal Rejection & Review Notice","Human Resources","SGPC Salary Review Notice - EMP-042",()=>(0,k.LH)({employeeName:"Bhai Gurpreet Singh",employeeCode:"EMP-042",monthName:"September",year:2026,netSalary:45e3,reason:"Discrepancy in attendance bio-logs",reviewerName:"Accounts Review Desk"})),a("salary_status","Salary Status Update Notification","Human Resources","SGPC Salary Processed - Sep 2026",()=>(0,k.vo)({monthName:"September",year:2026,totalRecords:48,totalNetSalary:2340500,branchName:"Central Accounts & HR Wing",statusText:"Processed & Ready for Disbursal",actionRequired:"Final approval required by Branch Manager",senderName:"Central Payroll Desk",recipientName:"Branch Incharge"})),a("leave_status","Leave Application Approval / Status","Human Resources","SGPC Leave Request Update: Approved",()=>(0,k.v$)({employeeName:"Bibi Jaswinder Kaur",leaveType:"Earned Leave",startDate:"2026-09-18",endDate:"2026-09-22",totalDays:5,status:"Approved",approverName:"Branch Incharge"})),a("89_day_break","89-Day Break Regulatory Reminder","Human Resources","SGPC Regulatory Notice: 89-Day Break Scheduled",()=>(0,k.G2)({employeeName:"Bhai Harjit Singh",contractEndDate:"2026-09-30",breakStartDate:"2026-10-01",breakEndDate:"2026-10-02",nextCycleStartDate:"2026-10-03"})),a("89_day_join","89-Day Joining & Re-induction Notice","Human Resources","SGPC Notice: Resumption of Duties Cycle",()=>(0,k.Jq)({employeeName:"Bhai Harjit Singh",nextCycleStartDate:"2026-10-03"})),a("staff_submission","Staff Requisition / Submission Alert","Human Resources","SGPC Staff Submission Alert: Leave Request",()=>(0,k.Ut)({staffName:"Bhai Tarsem Singh",requestType:"Leave Request",summary:"Annual leave application for 5 days"})),a("hr_verification","HR Verification & Stage 1 Endorsement","Human Resources","SGPC HR Verification: Leave Request Cleared",()=>(0,k.Xz)({staffName:"Bibi Gurmeet Kaur",requestType:"Leave Application",hrOfficerName:"HR Officer",hrRemarks:"Quota verified and recommended for approval",summary:"Leave duration 4 days"})),a("profile_update","Staff Dossier & Profile Update Notice","Human Resources","SGPC Profile Dossier Updated",()=>(0,k.us)({employeeName:"Bhai Ranjit Singh",status:"Approved",updatedFields:["Bank Account","Residential Address"],approverName:"Admin Desk"})),a("po_indent","PO Indent Requisition (Level 1)","Procurement","SGPC Indent Generated: PO-2026-112",()=>(0,k.zz)({poNumber:"PO-2026-112",vendorName:"Guru Ram Das Printing Press",estimatedTotal:85e3,itemsCount:5,createdBy:"Store Assistant",branchName:"Sri Amritsar Main Branch"})),a("po_branch_auth","PO Branch Incharge Authorization (Level 2)","Procurement","SGPC Branch Clearance: PO-2026-112 Authorized",()=>(0,k.em)({poNumber:"PO-2026-112",vendorName:"Guru Ram Das Printing Press",totalAmount:85e3,authorizedBy:"Branch Manager",branchName:"Sri Amritsar Main Branch"})),a("po_exec_sanction","PO President / Secretary Sanction (Level 3)","Procurement","SGPC Executive Order: PO-2026-112 Sanctioned",()=>(0,k.A_)({poNumber:"PO-2026-112",vendorName:"Guru Ram Das Printing Press",vendorEmail:"vendor@example.com",totalAmount:85e3,presidentSecretaryName:"General Secretary SGPC",branchName:"Sri Amritsar Main Branch",deliveryTerms:"Immediate delivery within 3 days"})),a("po_receipt","Store Receipt & Goods Received Note (GRN)","Procurement & Store","SGPC GRN Generated: GRN-2026-88",()=>(0,k.Qo)({initiatorName:"Store Incharge",poNumber:"PO-2026-112",vendorName:"Guru Ram Das Printing Press",receivedDate:"2026-09-13",grnNumber:"GRN-2026-88"})),a("vendor_payment","Vendor Payment Confirmation Advice","Procurement & Finance","SGPC Payment Released: ₹85,000",()=>(0,k.fY)({recipientName:"Guru Ram Das Printing Press",poNumber:"PO-2026-112",amount:85e3,paymentMode:"NEFT / RTGS",transactionRef:"PUNB202609130982",paymentDate:"2026-09-13"})),a("stock_issuance","Store Stock Goods Issuance Advice","Inventory & Stores","SGPC Goods Issuance Advice: A4 Stationery Bundles",()=>(0,k.Y0)({itemName:"Official SGPC Letterhead Bundles",quantity:250,issuedTo:"General Accounts Wing",balanceRemaining:1450,issuedBy:"Central Storekeeper",branchName:"Teja Singh Samundri Hall",remarks:"Quarterly branch quota issue"})),a("low_stock_alert","Critical Low Stock Deficit Warning","Inventory & Stores","CRITICAL: Low Stock Warning - Langar Supplies",()=>(0,k.Ph)({itemName:"Desi Ghee Tins (15kg)",currentQuantity:4,minStockLevel:25,branchName:"Sri Darbar Sahib Central Kitchen",storeKeeperName:"Langar Store Incharge"})),a("budget_allocation","Budget Allocation Sanction Order","Finance & Budget","SGPC Budget Allocation Sanction: FY 2026-27",()=>(0,k.Zm)({headName:"Educational Scholarship Corpus",category:"Education Directorate",preapprovedAmount:25e5,branchName:"Sri Amritsar Main Directorate",fiscalYear:"2026-2027",allocatingAuthority:"Finance Sub-Committee"})),a("advance_summary","Staff Advance Summary Sanction Order","Finance & Advances","SGPC Advance Summary Sanction: September 2026",()=>(0,k.nP)({periodName:"September 2026",branchName:"Central Secretariat",totalRequisitions:8,totalSanctionedAmount:34e4,sanctionedBy:"Executive Secretary"})),a("advance_settlement","Staff Advance Settlement Voucher","Finance & Advances","SGPC Settlement Voucher: ADV-2026-077",()=>(0,k.hi)({employeeName:"Bhai Paramjit Singh",advanceId:"ADV-2026-077",purpose:"Gurmat Camp Travel Advances",adjustedAmount:22e3,remainingBalance:0,settledBy:"Senior Auditor",branchName:"Sri Amritsar Main Branch"})),a("payroll_disbursal","Monthly Payroll Batch Disbursal Sanction","Finance & Payroll","SGPC Payroll Disbursal Sanction - Sep 2026",()=>(0,k.kR)({monthName:"September",year:2026,branchName:"Sri Amritsar Central Complex",totalStaff:54,totalNetSalary:284e4,sanctionedBy:"Secretary (General Admin)"})),a("grant_sanction","Institutional Grant Sanction Order","Directorate of Grants","SGPC Grant Sanction: Heritage Preservation 2026",()=>(0,k.l3)({grantName:"Historic Gurdwara Conservation Scheme",sanctionedAmount:5e6,branchName:"Heritage & Conservation Cell",sanctionedBy:"President, SGPC",purpose:"Frescoes and ancient architecture preservation"})),a("grant_permission","Grant Capital Expenditure Permission","Directorate of Grants","SGPC Grant Purchase Clearance: PP-2026-021",()=>(0,k.kJ)({permissionId:"PP-2026-021",grantName:"Historic Gurdwara Conservation Scheme",allowedAmount:75e4,sanctionedBy:"Executive Sub-Committee",validUntil:"31 March 2027",branchName:"Heritage & Conservation Cell"}));let l=g.filter(a=>"passed"===a.status).length,m=g.length-l;f(`Completed Template Verification: ${l}/${g.length} Passed`);let n=`SGPC LEDGER: Universal SMTP Gateway Verification Demo (${l}/${g.length} Functions OK)`,o=`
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
  `;f(`Dispatching Universal Demo Email to: ${b}...`);let p=await (0,k.BZ)({toEmail:b,subject:n,html:o,text:`SGPC LEDGER: Universal SMTP Verification Demo delivered to ${b}. Verified ${l}/${g.length} institutional functions.`,fromName:"SGPC LEDGER Universal Gateway",fromEmail:h});p.diagnosticLog&&p.diagnosticLog.length>0&&e.push(...p.diagnosticLog);let q=p.isLiveEmailSent&&l>0;return f(q?"[SUCCESS] Universal demo email accepted by server!":`[NOTICE] Dispatch returned error: ${p.error}`),{success:q,targetEmail:b,sender:h,host:i,port:j,messageId:p.messageId,timestamp:d,mode:c,totalFunctionsTested:g.length,passedCount:l,failedCount:m,functions:g,transport:p.transport,diagnosticLog:e,error:p.error||null}}catch(k){let a=k?.message||"Universal SMTP dispatch failed";return f(`[FATAL ERROR] ${a}`),{success:!1,targetEmail:b,sender:h,host:i,port:j,messageId:void 0,timestamp:d,mode:c,totalFunctionsTested:g.length,passedCount:g.filter(a=>"passed"===a.status).length,failedCount:g.filter(a=>"failed"===a.status).length,functions:g,transport:"error",diagnosticLog:e,error:a}}}function aw(){try{return(0,l.RA)()}catch(a){return null}}async function ax(a,b){let c=new Request("https://localhost",{headers:{authorization:`Bearer ${a}`}}),d=await (0,n.U0)(c);if(!d){let a=await (0,n.Qo)(c);a&&(a.isSuperAdmin||a.isAdmin||a.isExecutive||a.isBranch||a.isManagement)&&(d={uid:a.uid,profile:a.profile,isSuperAdmin:a.isSuperAdmin,isAdmin:a.isAdmin,isExecutive:a.isExecutive,isBranch:a.isBranch,authEmail:a.authEmail})}if(!d)throw Error("You are not authorized to manage biometric setup.");let e=String(b||"").trim(),f=String(d.profile.branchId||d.profile.branchCode||(d.isBranch?d.uid:"")).trim();if(d.isBranch){if(!f||e&&e!==f&&"central"!==e)throw Error("You can only manage biometric setup for your assigned branch.");return f}return e&&"ALL"!==e?e:f||"central"}async function ay(a,b){let c=aw();if(!c)throw Error("Biometric device storage is unavailable.");let d=await c.collection("biometric_devices").doc(a).get();if(!d.exists||d.data()?.branchId!==b||d.data()?.allowlisted!==!0)throw Error("Terminal is not authorized for this branch.")}async function az(a,b,c){try{let d=await ax(c,a),e=g().randomBytes(16).toString("hex"),f=aw();if(!f)throw Error("Biometric key storage is unavailable.");let h=new Date().toISOString(),i=await f.collection("api_keys").where("branchId","==",d).where("status","==","active").get(),j=f.batch();i.docs.forEach(a=>j.update(a.ref,{status:"revoked",revokedAt:h}));let k=f.collection("api_keys").doc();return j.set(k,{id:k.id,key:e,branchId:d,status:"active",createdAt:h,createdBy:b||"branch_user",lastUsedAt:null}),j.set(f.collection("system_settings").doc(`biometric_config_${d}`),{apiKey:e,branchId:d,updatedAt:h},{merge:!0}),await j.commit(),{success:!0,key:e}}catch(a){return{success:!1,error:a?.message||"Failed to generate key"}}}async function aA(a,b,c){try{let d=await ax(c,b),e=aw();if(!e)throw Error("Biometric key storage is unavailable.");let f=e.collection("api_keys").doc(a),g=await f.get();if(!g.exists||g.data()?.branchId!==d)throw Error("Biometric key is not in the authorized branch.");return await f.update({status:"revoked",revokedAt:new Date().toISOString()}),{success:!0}}catch(a){return{success:!1,error:a?.message}}}async function aB(a,b){try{let c,d=await ax(b,a),e=aw();if(!e)throw Error("Biometric key storage is unavailable.");try{c=await e.collection("api_keys").where("branchId","==",d).orderBy("createdAt","desc").get()}catch(a){c=await e.collection("api_keys").where("branchId","==",d).get()}let f=c.docs.map(a=>{let b=a.data(),c=String(b.key||"");return{id:a.id,keyPreview:c?`${c.slice(0,4)}••••`:"",name:b.name||"Biometric Default Key",branchId:b.branchId||d,status:b.status||"active",createdAt:b.createdAt||new Date().toISOString(),createdBy:b.createdBy||"",lastUsedAt:b.lastUsedAt||null,revokedAt:b.revokedAt||null}});return f.sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()),{success:!0,keys:f}}catch(a){return{success:!1,error:a.message}}}async function aC(a,b,c,d){try{let e=await ax(d,a),f=aw();if(!f)throw Error("Firebase Admin DB unavailable");let g=JSON.parse(JSON.stringify(c||[])),h=g,i=await f.collection("biometricData").doc(e).get();if(i.exists){let a=i.data()?.data;if(Array.isArray(a)&&a.length>0){let b=new Map;a.forEach(a=>{a.employeeId&&a.date&&b.set(`${String(a.employeeId).trim()}_${a.date}`,a)}),g.forEach(a=>{a.employeeId&&a.date&&b.set(`${String(a.employeeId).trim()}_${a.date}`,a)}),h=Array.from(b.values())}}return await f.collection("biometricData").doc(e).set({userId:b||"branch_user",branchId:e,data:h,updatedAt:new Date().toISOString()},{merge:!0}),{success:!0}}catch(a){return console.error("saveBiometricDataAction error:",a),{success:!1,error:a.message}}}async function aD(a,b){try{let c=await ax(b,a),d=aw();if(!d)throw Error("Firebase Admin DB unavailable");return await d.collection("biometricData").doc(c).delete(),{success:!0}}catch(a){return console.error("clearBiometricDataAction error:",a),{success:!1,error:a.message}}}async function aE(a){let b=Array.from(new Set((a.recipientEmails||[]).map(a=>(a||"").trim().toLowerCase()).filter(a=>a.includes("@")&&a.includes(".")))),c=[],d=0;if(!b.length)return{success:!1,sentCount:0,errors:["No valid recipient emails were resolved."]};let e={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"},f=a=>a.replace(/[&<>"']/g,a=>e[a]||a),g=a.recordType||"Purchase Request",h=`SGPC ${g} ${a.status}: ${a.poNumber}`,i=`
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
    </div>`;for(let e of b)try{let b=await (0,k.BZ)({toEmail:e,subject:h,html:i,text:`${g} ${a.poNumber}: ${a.purpose}; total ₹${Number(a.totalAmount||0).toLocaleString("en-IN")}; branch ${a.branchName||"Not specified"}; status ${a.status}; updated by ${a.actorName||"SGPC Ledger user"}.${a.remarks?` Remarks: ${a.remarks}`:""}`,fromName:"SGPC Ledger Procurement",fromEmail:"babaajapalsingh@gmail.com"});b.isLiveEmailSent?d++:c.push(`${e}: ${b.error||"Email not accepted by the mail server"}`)}catch(a){c.push(`${e}: ${a?.message||"Dispatch failed"}`)}return{success:d>0,sentCount:d,errors:c}}async function aF(a,b){try{let c=await ax(b,a),d=aw();if(!d)throw Error("Biometric device storage is unavailable.");let e=d.collection("biometric_devices").where("branchId","==",c),f=await e.get(),g=[];return f.forEach(a=>{let b=a.data();g.push({id:a.id,serialNumber:b.serialNumber||a.id,name:b.name||`Device ${a.id}`,branchId:b.branchId||c,model:b.model||"ZKTeco 315F+ / eSSL",ipAddress:b.ipAddress||"",status:b.status||"online",allowlisted:!1!==b.allowlisted,lastSeenAt:b.lastSeenAt||void 0,lastPunchAt:b.lastPunchAt||void 0,totalPunchesReceived:b.totalPunchesReceived||0,pendingCommandsCount:b.pendingCommandsCount||0,createdAt:b.createdAt||new Date().toISOString()})}),{success:!0,devices:g}}catch(a){return{success:!1,error:a?.message}}}async function aG(a,b){try{let c=await ax(b,a.branchId),d=aw();if(!d)throw Error("Database unavailable");let e=String(a.serialNumber||"").trim();if(!e)throw Error("Device Serial Number is required");let f=d.collection("biometric_devices").doc(e),g=await f.get(),h=g.data(),i=g.exists&&!h?.branchId&&h?.allowlisted===!1&&h?.status==="pending_authorization";if(g.exists&&h?.branchId!==c&&!i)throw Error("This terminal is already registered to another branch.");let j={serialNumber:e,name:a.name||`ZKTeco ${e}`,branchId:c,model:a.model||"ZKTeco 315F+ / eSSL",ipAddress:a.ipAddress||"",status:!1===a.allowlisted?"pending_authorization":a.status||"online",allowlisted:!1!==a.allowlisted,updatedAt:new Date().toISOString()};return g.exists||(j.createdAt=new Date().toISOString(),j.totalPunchesReceived=0,j.pendingCommandsCount=0),await f.set(j,{merge:!0}),{success:!0}}catch(a){return{success:!1,error:a?.message}}}async function aH(a,b,c,d){try{let e=await ax(d,c),f=aw();if(!f)throw Error("Database unavailable");let g=f.collection("biometric_devices").doc(a),h=await g.get();if(!h.exists||h.data()?.branchId!==e)throw Error("Terminal is not in the authorized branch.");return await g.update({allowlisted:b,updatedAt:new Date().toISOString()}),{success:!0}}catch(a){return{success:!1,error:a?.message}}}async function aI(a,b,c){try{let d=await ax(c,b),e=aw();if(!e)throw Error("Database unavailable");let f=e.collection("biometric_devices").doc(a),g=await f.get();if(!g.exists||g.data()?.branchId!==d)throw Error("Terminal is not in the authorized branch.");return await f.delete(),{success:!0}}catch(a){return{success:!1,error:a?.message}}}async function aJ(a,b,c){try{let d=await ax(c,a),e=aw();if(!e)throw Error("Biometric command storage is unavailable.");let f=e.collection("biometric_commands").where("branchId","==",d);b&&(f=f.where("serialNumber","==",b));let g=await f.limit(50).get(),h=[];return g.forEach(a=>{let b=a.data();h.push({id:a.id,serialNumber:b.serialNumber,branchId:b.branchId,type:b.type,payload:b.payload,status:b.status,returnCode:b.returnCode,errorDetails:b.errorDetails,createdAt:b.createdAt,dispatchedAt:b.dispatchedAt,acknowledgedAt:b.acknowledgedAt})}),h.sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()),{success:!0,commands:h}}catch(a){return{success:!1,error:a?.message}}}async function aK(a,b,c){try{let d=await ax(c,b);return await ay(a,d),(0,o.Fn)({serialNumber:a,branchId:d})}catch(a){return{success:!1,error:a?.message||"Could not queue terminal time sync."}}}async function aL(a,b,c,d){try{let e=await ax(d,b);return await ay(a,e),(0,o.sP)({serialNumber:a,branchId:e,action:c})}catch(a){return{success:!1,error:a?.message||"Could not queue terminal command."}}}async function aM(a,b){try{let c=await ax(b,a.branchId);return await ay(a.serialNumber,c),(0,o.XT)({...a,branchId:c})}catch(a){return{success:!1,error:a?.message||"Could not queue employee sync."}}}async function aN(a,b,c){try{let d=await ax(c,a);await ay(b,d);let e=aw();if(!e)throw Error("Database unavailable");let f=await e.collection("employees").where("branchId","==",d).get(),g=0;for(let a of f.docs){let c=a.data(),e=c.biometricId||c.employeeId;e&&(await (0,o.XT)({serialNumber:b,branchId:d,biometricId:String(e),name:c.name||"Staff Member",card:c.cardNo||""}),g++)}return{success:!0,queuedCount:g}}catch(a){return{success:!1,queuedCount:0,error:a?.message}}}async function aO(a,b,c){let d=String(a||"ZKT315F_SIMULATOR").trim(),e=await ax(c,b);await ay(d,e);let f=aw();if(!f)throw Error("Biometric device storage is unavailable.");let g=await f.collection("biometric_devices").doc(d).get(),h=(0,o.ee)({serialNumber:d,options:"all",pushVersion:"3.1.1",clientIp:"127.0.0.1"});return{success:g.exists,requestUrl:`/iclock/cdata?SN=${d}&options=all&Language=83&PushVersion=3.1.1`,responseBody:h,deviceRegistered:g.exists}}async function aP(a,b){try{let c=await ax(b,a.branchId),d=String(a.serialNumber||"ZKT315F_SIMULATOR").trim();await ay(d,c);let e=(0,o.s8)(a.rawAttLogText),f=await (0,o.iG)(d,e,c,"127.0.0.1 (Simulator)");return{success:!0,parsedPunches:e.length,saved:f.saved,duplicates:f.duplicates,responseStatus:`OK: ${f.saved}`}}catch(a){return{success:!1,parsedPunches:0,saved:0,duplicates:0,responseStatus:"ERROR",error:a?.message}}}async function aQ(a,b){try{let c=await (0,n.Qo)(new Request("https://localhost",{headers:{authorization:`Bearer ${b}`}}));if(!c)throw Error("Sign in with your linked staff account to record a kiosk punch.");let d=String(c.branchId||c.profile.branchId||"");if(!d||d!==a.branchId)throw Error("You can only record attendance for your assigned branch.");let e=aw();if(!e)throw Error("Database unavailable");let f=await e.collection("employees").doc(a.employeeId).get();if(!f.exists)throw Error("Employee record not found");let h=f.data()||{};if(h.branchId!==d)throw Error("Employee is not in the authorized branch.");if(![h.userId,h.userUid,h.uid,h.linkedUserId].filter(Boolean).includes(c.uid)&&c.profile.employeeId!==a.employeeId)throw Error("Your account is not linked to this employee record.");let i=new Date,j=new Date(i.getTime()+198e5),k=j.toISOString().substring(0,10),l=j.toISOString().substring(11,19),m=k.substring(0,7),o=h.biometricId||h.employeeId||a.employeeId,q=`${d}_${o}_${k}_${l}`,r=g().createHash("sha256").update(q).digest("hex"),s={id:r,branchId:d,employeeId:a.employeeId,employeeName:h.name||"Staff Member",biometricId:String(o),deviceId:"QR_KIOSK_MOBILE",deviceName:"QR Attendance Station",punchTime:`${k}T${l}`,punchType:a.punchType||"In",syncStatus:"success",source:"QR_CODE",monthKey:m,logDate:k,logTime:l,metadata:{locationRemarks:a.locationRemarks||"QR Code Scan"},createdAt:new Date().toISOString()};await e.collection("attendance_logs").doc(r).set(s);let[t,u]=m.split("-");return(0,p.c)(a.branchId,parseInt(u,10),parseInt(t,10)).catch(()=>{}),{success:!0,punchTime:`${k} ${l}`}}catch(a){return{success:!1,error:a?.message}}}(0,q.D)([t,v,w,x,y,z,A,B,C,D,E,F,G,L,M,N,O,P,Q,R,S,T,U,V,Y,Z,$,_,aa,ab,ac,ad,ae,af,ag,ah,ai,aj,ak,al,am,an,ao,ap,aq,ar,as,at,au,av,az,aA,aB,aC,aD,aE,aF,aG,aH,aI,aJ,aK,aL,aM,aN,aO,aP,aQ]),(0,e.A)(t,"7869ed6059b99b3810489b82c5d63a00ccf21029d3",null),(0,e.A)(v,"78802aa0e1e38ab0e6b14c0fe0b30bd6893022dd11",null),(0,e.A)(w,"7041c0ae6f3f973f24b63ef655ec0fb8b893883893",null),(0,e.A)(x,"407e74d5ebdc49c242bfa24ccfed1192de6a98880d",null),(0,e.A)(y,"400cd61642c4b2c82ee5b8e0ba961247a1f35ac4f0",null),(0,e.A)(z,"4035c4368b23288fd44d9f36eee644fa2769720b2a",null),(0,e.A)(A,"404218a2890039d480fc5eaf0cdc2ac0dc581d7b89",null),(0,e.A)(B,"4044068b198a06ce762a6af6c09972e546c890c3d8",null),(0,e.A)(C,"40a8e94f7dfea22e397a3bf29ec5e51f70675f13ad",null),(0,e.A)(D,"40d4d94c39cd83bb1f5d2b5f91a58049f2722a72fd",null),(0,e.A)(E,"4065d6c7b8e75af1d1f31ce1e771b2684939bf5310",null),(0,e.A)(F,"401949249c842597e78b173bf4a92639223ea7be75",null),(0,e.A)(G,"40ba6bd5f791913b6c3e46c16013eb00b32bf8a960",null),(0,e.A)(L,"402b1de5b8ecab6de085eda1ee9428fbb8dc9ed2ed",null),(0,e.A)(M,"40d2c369343f8809f8c1835cbc58da5c68df6c7ce3",null),(0,e.A)(N,"407308116e98381374ca798fa782a4138ab7d137fb",null),(0,e.A)(O,"4030e0bc88a4a2c7b22dc0fa5ffcb225e899b8d278",null),(0,e.A)(P,"40e16d4f75b9f81cb3bb04a14e28ac9cde0dbc9de2",null),(0,e.A)(Q,"004e630266d180ddd82f43af51d72ec380c3f066ac",null),(0,e.A)(R,"006636d09cabaf9de35e9b11b3da86344ce53b1086",null),(0,e.A)(S,"40d7725a2292e84c71b14a97ea9ea5cafbeeba8e35",null),(0,e.A)(T,"408725d5f951453f0ee72a677361ce063d9fd4bd4b",null),(0,e.A)(U,"40526e314b2da10445c0235dc374571cc691cfbbd9",null),(0,e.A)(V,"40698459e15d1902dc221a590b4a842f698c525566",null),(0,e.A)(Y,"4031b4cfc1fb4ebbbcf8a57954ed8d19df9e374918",null),(0,e.A)(Z,"40576a0ca324b73b438ca2dd50de32f04e590af3da",null),(0,e.A)($,"40b1896f191ed92cf27015e6e6387fceb89bba941f",null),(0,e.A)(_,"40eb6eebef745cceb5d7b045539c6259c7404e9bd6",null),(0,e.A)(aa,"405cce9c980cb5ee18e16adfc17257a50a2ff6bfd4",null),(0,e.A)(ab,"40cf996b4735fbda48e1b07bf4ca3e1bbb0a17ecbf",null),(0,e.A)(ac,"40cdaa59dbe8ccb580792a9b29f472d42b09bc0797",null),(0,e.A)(ad,"40dfb947c166f9be9d8467011e169a55966cd48dac",null),(0,e.A)(ae,"40fde6bb59e1f37b59be28896cf0b45e2d928a4f47",null),(0,e.A)(af,"401bfaf1430ddbbb0aac60a64a1cc2541d8f84ae5c",null),(0,e.A)(ag,"40f291cda8ff3c6c2b9ffc8a7bd0d61920ad0dabf1",null),(0,e.A)(ah,"402eb632b460e1f0710408fed2808d8813e03cf73b",null),(0,e.A)(ai,"4054952df455f94adbbe86cd29a0175250f69983bb",null),(0,e.A)(aj,"40970da43eafdb340d623ee3e3b7c86b31f0140d9f",null),(0,e.A)(ak,"40742209e2ecf13cf2e8f57376549d512f9a2d5560",null),(0,e.A)(al,"404b678d8f16adb0874884a66449fbd695943bca88",null),(0,e.A)(am,"405f80327342135e37e57c4acdd4eb4d14cb977e7c",null),(0,e.A)(an,"408330c71338ee29fe36e09c1134afaf877eebc946",null),(0,e.A)(ao,"40f9eb4abcbf20d2563509f525267ba42582504c08",null),(0,e.A)(ap,"40971e0b5ab862744e7a2180f8d0ff0e39a4816d6e",null),(0,e.A)(aq,"408f20daeba63efe568e1e2730f0a0704a457b3e78",null),(0,e.A)(ar,"407a138f810106a3e1b90cb32eb0ca21d76a782622",null),(0,e.A)(as,"40ae4eb6f7dc17148132b9fc8fe1f35cb3a2eb0e85",null),(0,e.A)(at,"4073a5f300acb673897cf8dc4f2e2eb2164936d2ab",null),(0,e.A)(au,"40f651a0896d16fc7f5587a51063c27c04f541e41a",null),(0,e.A)(av,"40a7ce293db218f8d04c3d808dead796657cfc10fc",null),(0,e.A)(az,"7014eb1774f5a8b3bf3a592886111fd8473fec29dd",null),(0,e.A)(aA,"70d5ef4cc4b0a1a1113234fb6f40f29104d23dad1d",null),(0,e.A)(aB,"60e7d0f4423cf29ab378d364f6242e5ef131673d54",null),(0,e.A)(aC,"78d7d1638009cdb984ea052631b125b9cce1bd3b43",null),(0,e.A)(aD,"608d5d30451c6fc1d981ff7d1a018102ecbaf4939c",null),(0,e.A)(aE,"401ca21b10d98121d8fd03561f36686036a87dbf1d",null),(0,e.A)(aF,"606a5d5dc0ccc38499477c97482bd9419d6aeef2c9",null),(0,e.A)(aG,"602649f7e0151229fa345fe7366ed72f5b21bf142b",null),(0,e.A)(aH,"78af0d5fdc07d891efbd26dddb993900a16d976ce5",null),(0,e.A)(aI,"70c422721314f0b7840184ae0da2c8cc9c09b2e91b",null),(0,e.A)(aJ,"70d764370f89464ce3ae1d9f23fb94fec9ab021c43",null),(0,e.A)(aK,"70376d43d92f68bde182fcc2f2c646fbc97b162c17",null),(0,e.A)(aL,"78596a7535a5498fad07d278fd38e600de46fe9f1d",null),(0,e.A)(aM,"60fe820a68aa667d48b096faa67fe53e58c7da37f3",null),(0,e.A)(aN,"70f921725884ad61f0bedbfed7a761f19139dee813",null),(0,e.A)(aO,"70f7a59b4364d35b15b90490ea5c75e7889675d887",null),(0,e.A)(aP,"60f06d1af0f54d4471c4f354e44ab0bf5531ab868f",null),(0,e.A)(aQ,"60e67f16b8e3c069a66865246eb72d0d1c467d698f",null),d()}catch(a){d(a)}})},65420:(a,b,c)=>{c.r(b),c.d(b,{fetchDirectMachinePunches:()=>y,fetchMysqlPunches:()=>z,getAllBiometricMappings:()=>w,getBiometricConfigPath:()=>o,getBiometricDbPath:()=>n,getBiometricMapping:()=>v,getLocalBiometricPunches:()=>u,getLocalJsonPunches:()=>t,getLocalPunches:()=>A,quoteMysqlIdentifier:()=>m,saveBiometricMapping:()=>x,saveLocalBiometricPunch:()=>s,saveLocalPunches:()=>r});var d=c(29021),e=c.n(d),f=c(33873),g=c.n(f),h=c(55511),i=c.n(h),j=c(16569);let k=null;try{k=c(3498)}catch(a){}let l=null;try{l=c(74247)}catch(a){}function m(a){if(!/^[A-Za-z_][A-Za-z0-9_$]*$/.test(a))throw Error(`Invalid MySQL identifier: ${a}`);return`\`${a}\``}function n(){if(process.env.SGPC_USER_DATA_DIR){let a=process.env.SGPC_USER_DATA_DIR;if(!e().existsSync(a))try{e().mkdirSync(a,{recursive:!0})}catch(a){}return g().join(a,"local_biometric_db.json")}let a=g().join(process.cwd(),"local_biometric_db.json");if(e().existsSync(a))return a;if(process.env.APPDATA){let a=g().join(process.env.APPDATA,"SGPC Ledger");if(!e().existsSync(a))try{e().mkdirSync(a,{recursive:!0})}catch(a){}return g().join(a,"local_biometric_db.json")}return a}function o(){if(process.env.SGPC_USER_DATA_DIR){let a=g().join(process.env.SGPC_USER_DATA_DIR,"biometric.config.json");if(e().existsSync(a))return a}let a=g().join(process.cwd(),"biometric.config.json");if(e().existsSync(a))return a;if(process.env.APPDATA){let a=g().join(process.env.APPDATA,"SGPC Ledger","biometric.config.json");if(e().existsSync(a))return a}return a}function p(a){if(!a)return!1;let b=a.toLowerCase();return"localhost"===b||"::1"===b||b.startsWith("192.168.")||b.startsWith("10.")||b.startsWith("127.")||/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(b)}function q(){try{let a=n();if(!e().existsSync(a)){let b=g().dirname(a);e().existsSync(b)||e().mkdirSync(b,{recursive:!0}),e().writeFileSync(a,JSON.stringify({punches:[],mappings:{}},null,2),"utf-8")}}catch(a){}}function r(a){try{q();let b=t(),c=new Set(b.map(a=>a.id)),d=0,f=0;for(let e of a){let a=`${e.biometricId}_${e.logDate}_${e.logTime}_${e.deviceNo||""}`,g=i().createHash("sha256").update(a).digest("hex");c.has(g)?f++:(b.push({...e,id:g,receivedAt:new Date().toISOString(),source:e.source||"API_PUSH"}),c.add(g),d++)}if(d>0)try{let a=n();e().writeFileSync(a,JSON.stringify({punches:b},null,2),"utf-8")}catch(a){console.warn("[Local Biometric DB Safe Notice]: Read-only filesystem. Punches kept in memory.")}return{saved:d,duplicates:f}}catch(a){return console.warn("[Local Biometric DB Warning]: Failed to write local biometric db:",a),{saved:0,duplicates:0}}}function s(a){return r([{biometricId:a.biometricId,employeeCode:a.employeeCode||a.biometricId,staffName:a.staffName,employeeId:a.employeeId,logDate:a.logDate,logTime:a.logTime,direction:a.direction||"IN",deviceNo:a.deviceNo||"1",source:a.source||"SQL_WEBHOOK"}])}function t(){try{q();let a=n();if(e().existsSync(a)){let b=e().readFileSync(a,"utf-8");return JSON.parse(b).punches||[]}return[]}catch(a){return[]}}function u(a=100,b){let c=t();return b?.startDate&&(c=c.filter(a=>a.logDate>=b.startDate)),b?.endDate&&(c=c.filter(a=>a.logDate<=b.endDate)),c.slice(0,a)}function v(a){try{q();let b=n();if(e().existsSync(b)){let c=e().readFileSync(b,"utf-8");return(JSON.parse(c).mappings||{})[a]??null}return null}catch(a){return console.warn("[Local Biometric DB] Mapping read error:",a),null}}function w(){try{q();let a=n();if(e().existsSync(a)){let b=e().readFileSync(a,"utf-8");return JSON.parse(b).mappings||{}}return{}}catch(a){return console.warn("[Local Biometric DB] Mapping read error:",a),{}}}function x(a,b){try{q();let c=n();if(e().existsSync(c)){let d=e().readFileSync(c,"utf-8"),f=JSON.parse(d),g=f.punches||[],h=f.mappings||{};return h[a]=b,g.forEach(c=>{c.biometricId===a&&(c.employeeId=b)}),e().writeFileSync(c,JSON.stringify({punches:g,mappings:h},null,2),"utf-8"),!0}return!1}catch(a){return console.warn("[Local Biometric DB] Mapping save error:",a),!1}}async function y(a){let b,c=a?.config?.host||process.env.BIOMETRIC_DEVICE_IP||process.env.BIOMETRIC_MACHINE_IP||"",d=a?.config?.port||Number(process.env.BIOMETRIC_DEVICE_PORT||process.env.BIOMETRIC_MACHINE_PORT)||4370;if(!c){let a=o();if(e().existsSync(a)){let b=JSON.parse(e().readFileSync(a,"utf-8"));b.machine?.ip&&(c=b.machine.ip),b.machine?.port&&(d=b.machine.port)}}if(!c)return[];if(!l)throw Error("ZKTeco device driver is not available in this server environment.");if((process.env.VERCEL||process.env.FIREBASE_APP_HOSTING||process.env.K_SERVICE)&&p(c))throw Error("This server cannot reach a private LAN device. Use ADMS push or run the local sync daemon.");let f=new l({ip:c,port:d,timeout:4e3,inport:5200}),g=!1;try{await f.createSocket(),g=!0,b=await f.getAttendances()}finally{if(g)try{await f.disconnect()}catch(a){console.warn("[ZKLib] Device disconnect notice:",a?.message||a)}}if(!b||!Array.isArray(b.data))return[];let h=[];return b.data.forEach(b=>{if(b.recordTime){let d=new Date(b.recordTime);if(!isNaN(d.getTime())){let e=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`,f=`${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}:${String(d.getSeconds()).padStart(2,"0")}`,g=(0,j.OW)(e),k=(0,j.tU)(f);if(!g||!k||a?.startDate&&g<a.startDate||a?.endDate&&g>a.endDate)return;let l=String(b.deviceUserId||"").trim();if(!l)return;let m=`${l}_${g}_${k}_${c}`,n=i().createHash("sha256").update(m).digest("hex");h.push({id:n,biometricId:l,employeeCode:l,direction:"In",logDate:g,logTime:k,deviceNo:c,receivedAt:new Date().toISOString(),source:"DIRECT_PULL"})}}}),h}async function z(a){try{let b=a?.config?.host||process.env.BIOMETRIC_MYSQL_HOST||process.env.MYSQL_HOST||"",c=a?.config?.user||process.env.BIOMETRIC_MYSQL_USER||process.env.MYSQL_USER||"",d=a?.config?.password!==void 0?a.config.password:process.env.BIOMETRIC_MYSQL_PASSWORD||process.env.MYSQL_PASSWORD||"",f=a?.config?.database||process.env.BIOMETRIC_MYSQL_DATABASE||process.env.MYSQL_DATABASE||"",g=a?.config?.port||Number(process.env.BIOMETRIC_MYSQL_PORT||process.env.MYSQL_PORT)||3306,h=a?.table||a?.config?.table||process.env.BIOMETRIC_MYSQL_TABLE||process.env.MYSQL_TABLE||"AttendanceLogs";if(!b){let a=o();if(e().existsSync(a)){let i=JSON.parse(e().readFileSync(a,"utf-8")).mysql;i?.host&&(b=i.host),i?.user&&(c=i.user),i?.password!==void 0&&(d=i.password),i?.database&&(f=i.database),i?.port&&(g=i.port),i?.table&&(h=i.table)}}if(!b||!f||!c)return[];if(!k)throw Error("MySQL driver is not available in this server environment.");if((process.env.VERCEL||process.env.FIREBASE_APP_HOSTING||process.env.K_SERVICE)&&p(b))throw Error("This hosted server cannot reach a private/local MySQL server. Use the local sync daemon or a reachable database host.");let l=m(h),n=await k.createConnection({host:b,user:c,password:d||"",database:f,port:g,connectTimeout:2e3}),q=Math.min(5e3,Math.max(1,Math.trunc(Number(a?.limit)||5e3))),r=`LIMIT ${q}`,s=a?.columnMapping||{},t=a?.startDate?(0,j.OW)(a.startDate):"",u=a?.endDate?(0,j.OW)(a.endDate):"";if(a?.startDate&&!t||a?.endDate&&!u)throw Error("Invalid date range. Use YYYY-MM-DD dates.");if(t&&u&&t>u)throw Error("Start date must be on or before end date.");let v=[],w=[];s.logDate&&t&&(v.push(`DATE(${m(s.logDate)}) >= ?`),w.push(t)),s.logDate&&u&&(v.push(`DATE(${m(s.logDate)}) <= ?`),w.push(u));let x=v.length?`WHERE ${v.join(" AND ")}`:"",y=[];try{try{let[a]=await n.execute(`SELECT * FROM ${l} ${x} ORDER BY id DESC ${r}`,w);y=Array.isArray(a)?a:[]}catch{let[a]=await n.execute(`SELECT * FROM ${l} ${x} ${r}`,w);y=Array.isArray(a)?a:[]}}finally{await n.end()}let z=[];return y.forEach(a=>{let b=String(s.biometricId&&a[s.biometricId]||a.EmployeeCode||a.EmpCode||a.BiometricID||a.EnrollmentId||a.UserId||a.empId||a.biometricId||a.Badgenumber||a.CardNo||a.PIN||"").trim();if(!b||"null"===b||"undefined"===b)return;let c=String(s.staffName&&a[s.staffName]||a.EmployeeName||a.Name||a.StaffName||a.EmpName||a.UserName||"").trim(),d="",e=s.logDate&&a[s.logDate]||a.LogDate||a.PunchDate||a.Date||a.AttDate,f=a.LogDateTime||a.PunchDateAndTime||a.PunchTime||a.DateTime;if(e instanceof Date?d=new Date(e.getTime()-6e4*e.getTimezoneOffset()).toISOString().split("T")[0]:"string"==typeof e&&""!==e.trim()?d=e.trim().split(" ")[0]:f&&(f instanceof Date?d=new Date(f.getTime()-6e4*f.getTimezoneOffset()).toISOString().split("T")[0]:"string"==typeof f&&(d=f.trim().split(" ")[0])),!(d=(0,j.OW)(d))||t&&d<t||u&&d>u)return;let g="",h=s.logTime&&a[s.logTime]||a.LogTime||a.PunchTime||a.Time||a.AttTime;if(h instanceof Date)g=h.toISOString().split("T")[1]?.substring(0,8)||"";else if("string"==typeof h&&""!==h.trim()){let a=h.trim().split(" ");g=a.length>1?a[a.length-1]:h.trim()}else if(f){if(f instanceof Date)g=f.toISOString().split("T")[1]?.substring(0,8)||"";else if("string"==typeof f){let a=f.trim().split(" ");a.length>1&&(g=a[a.length-1])}}if(!(g=(0,j.tU)(g)))return;let k=String(s.deviceNo&&a[s.deviceNo]||a.DeviceId||a.DeviceNo||a.MachineNo||a.TerminalId||a.DeviceSerialNumber||"MySQL").trim(),l=String(s.direction&&a[s.direction]||a.Direction||a.PunchType||a.Type||a.InOutMode||a.PunchMode||"In").trim(),m=`${b}_${d}_${g}_${k}`,n=i().createHash("sha256").update(m).digest("hex");z.push({id:n,biometricId:b,employeeCode:b,staffName:c||void 0,direction:l,logDate:d,logTime:g,deviceNo:k,receivedAt:new Date().toISOString(),source:"MYSQL_DB"})}),z}catch(a){throw console.warn("[MySQL] Notice: MySQL pull skipped:",a.message||a),a}}async function A(a){let b=t(),c=new Set(b.map(a=>a.id)),d=[],f=[];try{d=await y(a)}catch(a){console.warn("[Biometric Pull] Direct device source unavailable:",a?.message||a)}try{f=await z(a)}catch(a){console.warn("[Biometric Pull] MySQL source unavailable:",a?.message||a)}let g=0;for(let a of d)!c.has(a.id)&&(b.push(a),c.add(a.id),g++);for(let a of f)!c.has(a.id)&&(b.push(a),c.add(a.id),g++);if(g>0)try{let a=n();e().writeFileSync(a,JSON.stringify({punches:b},null,2),"utf-8")}catch(a){}let h=b.filter(a=>a.biometricId&&""!==(0,j.OW)(a.logDate)&&""!==(0,j.tU)(a.logTime));return a?.startDate&&(h=h.filter(b=>b.logDate>=a.startDate)),a?.endDate&&(h=h.filter(b=>b.logDate<=a.endDate)),h}},68120:(a,b,c)=>{c.d(b,{J:()=>j});var d=c(21124),e=c(38301),f=c(46029),g=c(26691),h=c(44943);let i=(0,g.F)("text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"),j=e.forwardRef(({className:a,...b},c)=>(0,d.jsx)(f.b,{ref:c,className:(0,h.cn)(i(),a),...b}));j.displayName=f.b.displayName},79285:(a,b,c)=>{c.d(b,{C:()=>d});let d={projectId:process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID||"studio-2642813347-1f8c4",appId:process.env.NEXT_PUBLIC_FIREBASE_APP_ID||"1:283737998394:web:155f380353b58b79c26103",apiKey:process.env.NEXT_PUBLIC_FIREBASE_API_KEY||"AIzaSyDZ1IXO6jIh0B1D2D6W1J9tdb6iohlXH9M",authDomain:process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN||"studio-2642813347-1f8c4.firebaseapp.com",measurementId:process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID||"",messagingSenderId:process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID||"283737998394",storageBucket:process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET||""};process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID,process.env.NEXT_PUBLIC_GOOGLE_OAUTH_PROJECT_ID},79414:(a,b,c)=>{function d(a){if(!a)return"";let b=a.trim().toLowerCase(),c=/^(s\b|sardar\b|sardarni\b|bhai\b|giani\b|gyani\b|g\b|bibi\b|sant\b|mr\b|mrs\b|ms\b|miss\b|master\b|prof\b|dr\b|pt\b|pandit\b)\.?\s*/i,d="";for(;b!==d&&c.test(b);)d=b,b=b.replace(c,"").trim();return b.replace(/[^a-z0-9]/g,"").trim()}function e(a,b,c){if(!c||0===c.length)return;let e=String(a||"").trim(),f=parseInt(e,10),g=!isNaN(f)&&""!==e;if(e){let a=e.toLowerCase();for(let b of c)if(b.id&&b.id.toLowerCase()===a||b.biometricId&&String(b.biometricId).trim().toLowerCase()===a||b.employeeId&&String(b.employeeId).trim().toLowerCase()===a)return b}if(g)for(let a of c){if(a.biometricId){let b=parseInt(String(a.biometricId).trim(),10);if(!isNaN(b)&&b===f)return a}if(a.employeeId){let b=parseInt(String(a.employeeId).trim(),10);if(!isNaN(b)&&b===f)return a}if(void 0!==a.srNo&&a.srNo===f)return a}if(b&&b.trim()){let a=d(b);if(a){for(let b of c)if(d(b.name)===a)return b;for(let a of c)if(function(a,b){if(!a||!b)return!1;let c=d(a),e=d(b);return!!c&&!!e&&(!!(c===e||c.length>=4&&e.includes(c)||e.length>=4&&c.includes(e)||2>=Math.abs(c.length-e.length)&&function(a,b){let c=Array(b.length+1).fill(null).map(()=>Array(a.length+1).fill(0));for(let b=0;b<=a.length;b++)c[0][b]=b;for(let a=0;a<=b.length;a++)c[a][0]=a;for(let d=1;d<=b.length;d++)for(let e=1;e<=a.length;e++){let f=+(a[e-1]!==b[d-1]);c[d][e]=Math.min(c[d][e-1]+1,c[d-1][e]+1,c[d-1][e-1]+f)}return c[b.length][a.length]}(c,e)<=(Math.min(c.length,e.length)>5?2:1))||!1)}(b,a.name))return a}}}function f(a){if(!a||"00:00"===a||""===a)return null;try{let b=a.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);if(b){let a=parseInt(b[1],10),c=parseInt(b[2],10),d=b[4]?.toUpperCase();return"PM"===d&&a<12&&(a+=12),"AM"===d&&12===a&&(a=0),60*a+c}}catch(a){}return null}function g(a){let b=Math.floor(a/60);return`${b.toString().padStart(2,"0")}:${(a%60).toString().padStart(2,"0")}`}function h(a,b,c){let d={};for(let b of a){let a=`${b.employeeId}_${b.date}`;d[a]||(d[a]={employeeId:b.employeeId,staffName:b.staffName,date:b.date,times:[]}),!d[a].staffName&&b.staffName&&(d[a].staffName=b.staffName),d[a].times.push(b.time)}let h=[],i=c.timeLimits,j=!!i?.enforceTimeLimits,k=j&&i?.minHalfDayHours!==void 0?60*Number(i.minHalfDayHours):60*(c.halfDayThresholdHours||4),l=j&&i?.minFullDayHours!==void 0?60*Number(i.minFullDayHours):c.halfDayThresholdHours?2*c.halfDayThresholdHours*60:420,m=c.singlePunchPolicy||"half_day";for(let a of Object.values(d)){let c=a.times.map(a=>({raw:a,mins:f(a)})).filter(a=>null!==a.mins).sort((a,b)=>a.mins-b.mins),d=e(a.employeeId,a.staffName,b),n=d?.name||a.staffName||`Staff ID ${a.employeeId}`;if(0===c.length)continue;let o=c[0],p=c[c.length-1],q=o.raw,r=p.raw,s=p.mins-o.mins;s<0&&(s+=1440);let t="P",u=!1,v=[];if(1===c.length||0===s)"half_day"===m?(t="HD",u=!0,v.push("Single punch (Marked Half Day)")):"absent"===m?(t="A",v.push("Single punch (Marked Absent per policy)")):(t="P",v.push("Single punch (Full Day approved)"));else if(s<k?(t=j?"A":"HD",u=!j,v.push(`Worked ${g(s)} (< min ${k/60}h for half day${j?" - Marked Absent":""})`)):s<l?(t="HD",u=!0,v.push(`Worked ${g(s)} (< min ${l/60}h for full day)`)):(t="P",v.push(`Worked ${g(s)}`)),j&&i){if(i.halfDayInTimeCutoff){let a=f(i.halfDayInTimeCutoff);null!==a&&o.mins>a&&(t="HD",u=!0,v.push(`Late arrival after ${i.halfDayInTimeCutoff} (${q})`))}if(i.maxInTime){let a=f(i.maxInTime);null!==a&&o.mins>a&&v.push(`Late In (${q} > ${i.maxInTime})`)}if(i.minOutTime){let a=f(i.minOutTime);null!==a&&p.mins<a&&v.push(`Early Departure (${r} < ${i.minOutTime})`)}}let w=v.join(" • ");h.push({employeeId:d?.id||a.employeeId,name:n,date:a.date,sourceBiometricId:a.employeeId,inTime:q,outTime:r,workHours:g(s),status:t,isHalfDay:u,isOnDuty:!1,durationMinutes:s,remarks:w})}return h}function i(a,b){let{month:c,year:d,holidays:f=[],employees:g}=b,h=new Date(d,c,0).getDate(),i=f||[],j={},k=[];for(let b of a){let a=e(String(b.employeeId).trim(),b.name,g);if(a){let c=a.id;j[c]||(j[c]={}),j[c][b.date]=b}else k.push(b)}let l=[],m=0,n=0,o=0,p=0,q=0,r=0,s=h,t=new Date;for(let a of(d===t.getFullYear()&&c===t.getMonth()+1&&(s=Math.min(h,t.getDate())),g)){let e=j[a.id]||{},f=0,g=0,k=0,t=0,u=0,v=0,w=0,x=0,y={};for(let a=1;a<=s;a++){let h=`${d}-${c.toString().padStart(2,"0")}-${a.toString().padStart(2,"0")}`,j=0===new Date(h.replace(/-/g,"/")).getDay(),l=i.includes(h),m=e[h];m?"OD"===m.status||m.isOnDuty?(k++,y[a]={date:h,day:a,status:"OD",inTime:m.inTime,outTime:m.outTime,remarks:"On Duty"}):"HD"===m.status||m.isHalfDay?(g++,y[a]={date:h,day:a,status:"HD",inTime:m.inTime,outTime:m.outTime,remarks:m.remarks||"Half Day"}):"CL"===m.status?(v++,y[a]={date:h,day:a,status:"CL",remarks:"Casual Leave"}):"ML"===m.status?(w++,y[a]={date:h,day:a,status:"ML",remarks:"Medical Leave"}):"WO"===m.status?(t++,y[a]={date:h,day:a,status:"WO",remarks:"Sunday Off"}):"H"===m.status?(u++,y[a]={date:h,day:a,status:"H",remarks:"Holiday"}):"A"===m.status?(x++,y[a]={date:h,day:a,status:"A",remarks:"Absent"}):(f++,y[a]={date:h,day:a,status:"P",inTime:m.inTime,outTime:m.outTime,remarks:"Present"}):j&&!1!==b.considerSundaysAsOff?(t++,y[a]={date:h,day:a,status:"WO",remarks:"Sunday Off (Paid)"}):l&&!1!==b.includeHolidays?(u++,y[a]={date:h,day:a,status:"H",remarks:"Institutional Holiday (Paid)"}):(x++,y[a]={date:h,day:a,status:"A",remarks:"Absent (No Punch)"})}let z=x+.5*g,A=a.allowedLeavesPerMonth||0,B=Math.max(0,z-A),C=Math.max(0,h-B-0),D=Number(a.amount)||0,E=D;"Daily Wage"===a.calculationSource?E=Math.round(D*C):C<h&&h>0&&(E=Math.round(D/h*C)),m+=f,n+=g,o+=k,p+=t+u,q+=B,r+=C,l.push({employee:a,isMatched:Object.keys(e).length>0,totalDays:h,presentDays:f,halfDays:g,onDutyDays:k,sundaysOff:t,holidaysOff:u,casualLeaves:v,medicalLeaves:w,unexcusedAbsents:x,totalAbsenceUnits:z,allowedLeaves:A,lwp:B,payableDays:C,breakDays:0,proratedBasic:E,dailyStatus:y})}let u=l.filter(a=>a.isMatched).length;return{summaries:l,unmatchedRecords:k,stats:{totalStaff:g.length,matchedStaff:u,unmatchedStaff:g.length-u,totalPresentDays:m,totalHalfDays:n,totalOnDutyDays:o,totalHolidaysAndOff:p,totalLwpDays:q,totalPayableDays:r}}}c.d(b,{CG:()=>i,SE:()=>h})},80446:(a,b,c)=>{c.a(a,async(a,d)=>{try{c.d(b,{RA:()=>n,iY:()=>m});var e=c(9801),f=c(14276),g=c(7879),h=c(85104),i=a([e,f,g]);function j(a){if(!a)return;let b=a.trim();return(b.startsWith('"')&&b.endsWith('"')||b.startsWith("'")&&b.endsWith("'"))&&(b=b.slice(1,-1)),b.replace(/\\n/g,"\n")}[e,f,g]=i.then?(await i)():i;let l=null;function k(){if(l)return l;try{let a;if((0,e.getApps)().length>0){let a=(0,e.getApp)(),b=(0,g.getFirestore)(a);try{b.settings({ignoreUndefinedProperties:!0})}catch(a){}return l={app:a,auth:(0,f.getAuth)(a),db:b}}let b=(0,h.px)("FIREBASE_PROJECT_ID")||(0,h.px)("NEXT_PUBLIC_FIREBASE_PROJECT_ID")||"studio-2642813347-1f8c4",d=(0,h.px)("FIREBASE_CLIENT_EMAIL"),i=j((0,h.px)("FIREBASE_PRIVATE_KEY"));if(!d||!i)try{let a=c(29021),b=c(33873);for(let c of[b.resolve(process.cwd(),"studio-2642813347-1f8c4-firebase-adminsdk-fbsvc-c0a3465cd5.json"),b.resolve(process.cwd(),"serviceAccountKey.json")])if(a.existsSync(c)){let b=JSON.parse(a.readFileSync(c,"utf8"));if(b.client_email&&b.private_key){d=b.client_email,i=j(b.private_key);break}}}catch(a){}a=d&&i?(0,e.initializeApp)({credential:(0,e.cert)({projectId:b,clientEmail:d,privateKey:i}),projectId:b}):(0,e.initializeApp)({projectId:b});let k=(0,g.getFirestore)(a);try{k.settings({ignoreUndefinedProperties:!0})}catch(a){}return l={app:a,auth:(0,f.getAuth)(a),db:k}}catch(a){return console.warn("[Firebase Admin Initialization Notice]:",a?.message||a),null}}let m=()=>{let a=k();return a?a.auth:null},n=()=>{let a=k();return a?a.db:null};d()}catch(a){d(a)}})},85104:(a,b,c)=>{c.d(b,{px:()=>f});var d=c(29021),e=c(33873);function f(a){let b=process.env[a];return void 0!==b&&""!==b?b:function(){let a={};for(let b of function(){let a=[],b=process.env.SGPC_USER_DATA_DIR;b&&a.push(b);let c=process.env.SGPC_APP_ROOT;c&&a.push(c);let d=process.env.INIT_CWD;d&&a.push(d);try{"function"==typeof process.cwd&&a.push(process.cwd())}catch(a){}return a.filter((b,c)=>b&&a.indexOf(b)===c)}()){let c=e.join(b,".env.local");try{if(!d.existsSync(c))continue;let b=function(a){let b={},c="";try{c=d.readFileSync(a,"utf8")}catch(a){return b}return c.split(/\r?\n/).forEach(a=>{let c=a.trim();if(!c||c.startsWith("#"))return;let d=c.indexOf("=");if(d<=0)return;let e=c.substring(0,d).trim();if(!e)return;let f=c.substring(d+1).trim();(f.startsWith('"')&&f.endsWith('"')||f.startsWith("'")&&f.endsWith("'"))&&(f=f.slice(1,-1)),f.includes("\\n")&&(f=f.replace(/\\n/g,"\n")),b[e]=f}),b}(c);for(let c of Object.keys(b))void 0===a[c]&&(a[c]=b[c])}catch(a){}}return a}()[a]}},93758:(a,b,c)=>{c.d(b,{p:()=>g});var d=c(21124),e=c(38301),f=c(44943);let g=e.forwardRef(({className:a,type:b,...c},e)=>(0,d.jsx)("input",{type:b,className:(0,f.cn)("flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",a),ref:e,...c}));g.displayName="Input"}};