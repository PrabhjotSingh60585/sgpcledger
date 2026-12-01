'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
const SHEET = 'application/vnd.google-apps.spreadsheet';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const LIMIT = 20 * 1024 * 1024;
const connections = new Map();

async function responseJson(response) {
  if (!response.ok) throw new Error('Google could not complete the request (' + response.status + '). Check account access and reconnect if the session expired.');
  return response.json();
}
function requireBytes(bytes, limit = LIMIT) {
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > limit) throw new Error('Workbook exceeds the supported size or contains no data.');
  return Buffer.from(bytes);
}
function googleCellValue(cell) {
  if (!cell) return {};
  if (cell.f) return { userEnteredValue: { formulaValue: '=' + String(cell.f).replace(/^=/, '') } };
  if (cell.v instanceof Date) {
    const excelSerial = (cell.v.getTime() - Date.UTC(1899, 11, 30)) / 86400000;
    return { userEnteredValue: { numberValue: excelSerial } };
  }
  if (cell.t === 'b') return { userEnteredValue: { boolValue: Boolean(cell.v) } };
  if (typeof cell.v === 'number' && Number.isFinite(cell.v)) return { userEnteredValue: { numberValue: cell.v } };
  if (cell.v === undefined || cell.v === null) return {};
  return { userEnteredValue: { stringValue: String(cell.v) } };
}
function loadXlsx() {
  try { return require('xlsx'); }
  catch (_) { return require(path.join(__dirname,'.next','standalone','node_modules','xlsx')); }
}
async function connect(win, dialog, shell) {
  let configPath = process.env.SGPC_GOOGLE_DESKTOP_CLIENT_FILE;
  if (!configPath) {
    const result = await dialog.showOpenDialog(win, {title:'Select Google OAuth Desktop client JSON',filters:[{name:'Desktop client configuration',extensions:['json']}],properties:['openFile']});
    if (result.canceled) throw new Error('Connection cancelled.');
    configPath = result.filePaths[0];
  }
  const config = JSON.parse(await fs.readFile(configPath,'utf8')).installed;
  if (!config?.client_id?.endsWith('.apps.googleusercontent.com')) throw new Error('Select a Google Desktop app client configuration.');
  const verifier = crypto.randomBytes(48).toString('base64url');
  const state = crypto.randomBytes(32).toString('hex');
  const server = http.createServer();
  await new Promise((resolve,reject) => { server.once('error',reject); server.listen(0,'127.0.0.1',resolve); });
  const redirect = 'http://127.0.0.1:' + server.address().port;
  try {
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search = new URLSearchParams({client_id:config.client_id,redirect_uri:redirect,response_type:'code',scope:'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/spreadsheets',state,prompt:'select_account',code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}).toString();
    const code = await new Promise((resolve,reject) => {
      const timeout = setTimeout(() => reject(new Error('Google sign-in timed out.')),120000);
      server.once('close',() => clearTimeout(timeout));
      server.on('request',(req,res) => {
        const callback = new URL(req.url,redirect);
        if (req.method !== 'GET' || callback.pathname !== '/' || callback.searchParams.get('state') !== state) { res.writeHead(404); res.end(); return; }
        res.setHeader('Cache-Control','no-store'); res.end('Return to SGPC Ledger to continue.');
        const value = callback.searchParams.get('code');
        if (value) resolve(value); else reject(new Error('Google sign-in was declined.'));
      });
      shell.openExternal(url.href).catch(reject);
    });
    const token = await responseJson(await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:config.client_id,...(config.client_secret ? {client_secret:config.client_secret}:{}), code, code_verifier:verifier,redirect_uri:redirect,grant_type:'authorization_code'})}));
    if (!token.access_token) throw new Error('Google returned no access token.');
    return {token:token.access_token, files:new Map(), owner:win.webContents.id};
  } finally { server.close(); server.closeAllConnections(); }
}
async function listSheets(connection) {
  let pageToken='';
  const files = new Map();
  do {
    const query = new URLSearchParams({q:"trashed=false and mimeType='"+SHEET+"'",fields:'nextPageToken,files(id,name)',pageSize:'100'});
    if (pageToken) query.set('pageToken',pageToken);
    const page = await responseJson(await fetch(DRIVE+'?'+query,{headers:{Authorization:'Bearer '+connection.token}}));
    for(const item of page.files || []) files.set(item.id,item.name);
    pageToken=page.nextPageToken;
  } while(pageToken);
  connection.files=files;
  return Array.from(files,([id,name])=>({id,name}));
}
async function openExcel(win, dialog, options) {
  const ext = path.extname(String(options.name)).toLowerCase();
  if (!['.xlsx','.csv','.tsv','.xls','.xlsb','.xlsm','.ods'].includes(ext)) throw new Error('Unsupported spreadsheet format.');
  const bytes = requireBytes(options.bytes);
  let excel;
  for (const root of [process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean)) {
    for (const folder of ['Microsoft Office/root/Office16','Microsoft Office/Office16']) {
      const candidate = path.join(root,folder,'EXCEL.EXE');
      if (await fs.stat(candidate).then(s=>s.isFile()).catch(()=>false)) excel=candidate;
    }
  }
  if (!excel) throw new Error('Microsoft Excel was not found. Save a copy and use Windows Open with.');
  const target = await dialog.showSaveDialog(win,{title:'Save a separate copy for Excel',defaultPath:path.basename(options.name,ext)+'-working'+ext,filters:[{name:'Spreadsheet',extensions:[ext.slice(1)]}]});
  if (target.canceled) throw new Error('Save cancelled.');
  if (path.extname(target.filePath).toLowerCase() !== ext) throw new Error('Keep the original workbook extension.');
  // Create the user-selected working copy atomically and preserve any existing file.
  // A Zone.Identifier stream is unnecessary for a locally generated copy and can
  // fail on Windows when written before the workbook itself exists.
  const file = await fs.open(target.filePath,'wx');
  try { await file.writeFile(bytes); }
  catch (error) {
    await file.close().catch(() => {});
    await fs.rm(target.filePath,{force:true}).catch(() => {});
    throw error;
  }
  await file.close();
  await new Promise((resolve,reject) => {
    const child = spawn(excel,[target.filePath],{shell:false,stdio:'ignore',detached:true});
    child.once('error',reject); child.once('spawn',()=>{child.unref(); resolve();});
  });
}
function register({ipcMain,dialog,shell,getDesktopIpcWindow}) {
  ipcMain.handle('spreadsheet:action',async (event,action,options = {}) => {
    try {
      const win=getDesktopIpcWindow(event);
      if (!win || !new URL(event.senderFrame.url).pathname.startsWith('/dashboard')) throw new Error('Open an authenticated desktop workspace first.');
      if (action === 'excel') { await openExcel(win,dialog,options); return {ok:true}; }
      if (action === 'connect') {
        const connection = await connect(win,dialog,shell);
        const sheets = await listSheets(connection);
        if (win.isDestroyed() || !getDesktopIpcWindow(event)) throw new Error('Workspace closed.');
        const handle=crypto.randomUUID();
        connections.set(handle,connection);
        win.webContents.once('destroyed',()=>connections.delete(handle));
        return {ok:true,handle,sheets};
      }
      const conn=connections.get(options.handle);
      if (!conn || conn.owner !== event.sender.id) throw new Error('Reconnect Google Sheets.');
      const headers = {Authorization:'Bearer '+conn.token};
      if (action==='disconnect' || action==='close') {
        connections.delete(options.handle);
        if (action==='disconnect') {
          const response=await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',body:new URLSearchParams({token:conn.token})});
          if (!response.ok) throw new Error('Disconnected locally. Google could not confirm revocation.');
        }
      } else if (action==='upload') {
        const bytes=requireBytes(options.bytes,5*1024*1024);
        const confirmation=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Upload copy'],defaultId:0,cancelId:0,message:'Upload '+String(options.name).slice(0,160)+' to your connected Google Drive?'});
        if (confirmation.response!==1) throw new Error('Upload cancelled.');
        const boundary=crypto.randomBytes(16).toString('hex');
        const mime=options.mime===XLSX || /\.xlsx$/i.test(options.filename) ? XLSX : /\.csv$/i.test(options.filename) ? 'text/csv' : null;
        if (!mime) throw new Error('Save an XLSX or CSV copy before uploading.');
        const meta=JSON.stringify({name:String(options.name).slice(0,160),mimeType:SHEET});
        const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+meta+'\r\n--'+boundary+'\r\nContent-Type: '+mime+'\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
        const file=await responseJson(await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',{method:'POST',headers:{...headers,'Content-Type':'multipart/related; boundary='+boundary},body}));
        conn.files.set(file.id,file.name);
        return {ok:true,sheets:[file,...Array.from(conn.files,([id,name])=>({id,name})).filter(item=>item.id!==file.id)]};
      } else if (action==='save-google-sheet') {
        if (!conn.files.has(options.id)) throw new Error('Select an authorised spreadsheet.');
        const bytes=requireBytes(options.bytes,5*1024*1024);
        const confirmation=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Update Google Sheet'],defaultId:0,cancelId:0,message:'Replace cell values in "'+String(conn.files.get(options.id)).slice(0,160)+'" with the in-app workbook edits?',detail:'The update keeps existing Google Sheet formatting. Cell values and formulas in matching tabs are replaced; the change cannot be undone here.'});
        if (confirmation.response!==1) throw new Error('Google Sheet update cancelled.');
        const XLSX=loadXlsx();
        const workbook=XLSX.read(bytes,{type:'buffer',cellDates:true});
        const spreadsheetId=encodeURIComponent(options.id);
        const headers={Authorization:'Bearer '+conn.token,'Content-Type':'application/json'};
        const meta=await responseJson(await fetch(SHEETS_API+'/'+spreadsheetId+'?fields=sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))',{headers}));
        const remoteSheets=new Map((meta.sheets||[]).map(item=>[item.properties.title,item.properties]));
        if (!workbook.SheetNames.length || workbook.SheetNames.some(name=>!remoteSheets.has(name))) throw new Error('The workbook tabs no longer match the selected Google Sheet. Reload it before saving.');
        const requests=[];
        let totalCells=0;
        for (const name of workbook.SheetNames) {
          const properties=remoteSheets.get(name);
          const sheet=workbook.Sheets[name];
          const ref=sheet['!ref'];
          const range=ref ? XLSX.utils.decode_range(ref) : null;
          const rowCount=range ? range.e.r-range.s.r+1 : 0;
          const columnCount=range ? range.e.c-range.s.c+1 : 0;
          const requiredRows=range ? range.e.r+1 : 0;
          const requiredColumns=range ? range.e.c+1 : 0;
          totalCells+=rowCount*columnCount;
          if (totalCells>200000) throw new Error('This workbook has more than 200,000 cells. Split it into smaller workbooks before syncing.');
          const grid=properties.gridProperties||{};
          if (requiredRows>Number(grid.rowCount||1000) || requiredColumns>Number(grid.columnCount||26)) {
            requests.push({updateSheetProperties:{properties:{sheetId:properties.sheetId,gridProperties:{rowCount:Math.max(requiredRows,Number(grid.rowCount||1000)),columnCount:Math.max(requiredColumns,Number(grid.columnCount||26))}},fields:'gridProperties.rowCount,gridProperties.columnCount'}});
          }
          requests.push({updateCells:{range:{sheetId:properties.sheetId,startRowIndex:0,endRowIndex:properties.gridProperties?.rowCount||1000,startColumnIndex:0,endColumnIndex:properties.gridProperties?.columnCount||26},fields:'userEnteredValue'}});
          if (range) {
            const rows=[];
            for (let row=range.s.r;row<=range.e.r;row++) {
              const values=[];
              for (let column=range.s.c;column<=range.e.c;column++) values.push(googleCellValue(sheet[XLSX.utils.encode_cell({r:row,c:column})]));
              rows.push({values});
            }
            requests.push({updateCells:{start:{sheetId:properties.sheetId,rowIndex:range.s.r,columnIndex:range.s.c},rows,fields:'userEnteredValue'}});
          }
        }
        await responseJson(await fetch(SHEETS_API+'/'+spreadsheetId+':batchUpdate',{method:'POST',headers,body:JSON.stringify({requests})}));
        return {ok:true};
      } else {
        if (!conn.files.has(options.id)) throw new Error('Select an authorised spreadsheet.');
        const id=encodeURIComponent(options.id);
        if(action==='open') await shell.openExternal('https://docs.google.com/spreadsheets/d/'+id+'/edit');
        else if(action==='export') {
          const response=await fetch(DRIVE+'/'+id+'/export?mimeType='+encodeURIComponent(XLSX),{headers});
          if (!response.ok) throw new Error('Google could not export this spreadsheet.');
          return {ok:true,bytes:new Uint8Array(await response.arrayBuffer())};
        } else throw new Error('Unknown spreadsheet operation.');
      }
      return {ok:true};
    } catch(error) { return {ok:false,error:error.code==='EEXIST' ? 'Choose a new file name to preserve the existing workbook.' : error.code ? 'Could not complete the desktop file operation.' : error.message}; }
  });
}
module.exports={register};
