const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const DIR=process.env.DATA_DIR||process.env.RAILWAY_VOLUME_MOUNT_PATH||path.join(__dirname,'data'), DB=path.join(DIR,'store.json');
fs.mkdirSync(DIR,{recursive:true}); if(!fs.existsSync(DB))fs.copyFileSync(path.join(__dirname,'seed.json'),DB);
let db=JSON.parse(fs.readFileSync(DB));
function save(next){fs.writeFileSync(DB+'.tmp',JSON.stringify(next,null,2),{mode:0o600});fs.renameSync(DB+'.tmp',DB);db=next;}
const sessions=new Map(), attempts=new Map();
const adminPassword=process.env.ADMIN_PASSWORD||'';
const production=process.env.NODE_ENV==='production'||!!process.env.RAILWAY_ENVIRONMENT;
const htmlEsc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const httpsURL=s=>{if(!s)return '';try{let u=new URL(s);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;}catch{}throw Error('Links must use HTTPS');};
function out(res,status,body,type='application/json; charset=utf-8'){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY'});res.end(type.startsWith('application/json')?JSON.stringify(body):body);}
function auth(req){let token=(req.headers.cookie||'').match(/(?:^|;\s*)cas_session=([a-f0-9]+)/)?.[1];if(!token||!(sessions.get(token)>Date.now()))return null;return token;}
async function json(req){if(!(req.headers['content-type']||'').startsWith('application/json'))throw Error('JSON required');let bufs=[],size=0;for await(const b of req){size+=b.length;if(size>1024*1024)throw Error('Request too large');bufs.push(b);}return JSON.parse(Buffer.concat(bufs));}

// Direct uploads: private storage, never exposed as a static directory.
const uploadDir=path.join(DIR,'uploads');fs.mkdirSync(uploadDir,{recursive:true});
const mount=process.env.RAILWAY_VOLUME_MOUNT_PATH;
const persistent=!process.env.RAILWAY_ENVIRONMENT&&!process.env.RAILWAY_PROJECT_ID||!!mount&&(path.resolve(DIR)===path.resolve(mount)||path.resolve(DIR).startsWith(path.resolve(mount)+path.sep));
const MB=1024*1024, maxInstaller=Math.min(1024,Math.max(1,Number(process.env.MAX_UPLOAD_MB)||250))*MB;
const types={'.apk':'application/vnd.android.package-archive','.exe':'application/octet-stream','.msi':'application/octet-stream','.zip':'application/zip','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
const allowed={apk:['.apk'],pc:['.exe','.msi','.zip'],icon:['.png','.jpg','.jpeg','.webp']};
const localPattern=/^\/uploads\/([a-f0-9]{32}\.[a-z0-9]+)$/;
function localFile(v){const match=localPattern.exec(String(v||''));return match&&Object.hasOwn(types,path.extname(match[1]))?match[1]:null;}
function assetURL(v,kind){const id=localFile(v);if(!id)return httpsURL(v);if(!allowed[kind]?.includes(path.extname(id))||!fs.existsSync(path.join(uploadDir,id)))throw Error('Uploaded file unavailable or incorrect file type');return '/uploads/'+id;}
function publicIcon(v){if(!localFile(v))return v;const domain=process.env.RAILWAY_PUBLIC_DOMAIN||'laudable-love-production-35e07003.up.railway.app';return 'https://'+domain+v;}
let uploading=false;
async function receiveUpload(req,res,u){
 if(!persistent)return out(res,409,{error:'Attach a dedicated Railway volume at /data and set DATA_DIR=/data before uploading.'});
 if(uploading)return out(res,409,{error:'Another upload is in progress. Try again after it finishes.'});
 const kind=u.searchParams.get('kind'),name=u.searchParams.get('name')||'',ext=path.extname(name).toLowerCase(),limit=kind==='icon'?5*MB:maxInstaller;
 if(!allowed[kind]?.includes(ext))return out(res,400,{error:'Unsupported file type'});
 if(req.headers['content-type']!=='application/octet-stream')return out(res,415,{error:'Binary upload required'});
 const len=Number(req.headers['content-length']);if(!Number.isSafeInteger(len)||len<1||len>limit)return out(res,413,{error:'File size is missing or exceeds '+Math.floor(limit/MB)+' MB'});
 const space=fs.statfsSync(uploadDir);if(space.bavail*space.bsize<len+16*MB)return out(res,507,{error:'Not enough volume storage'});
 const id=crypto.randomBytes(16).toString('hex')+ext,tmp=path.join(uploadDir,id+'.part'),dest=path.join(uploadDir,id);
 uploading=true;let f,bytes=0,head=Buffer.alloc(0);
 try{f=await fs.promises.open(tmp,'wx',0o600);for await(const chunk of req){bytes+=chunk.length;if(bytes>len||bytes>limit)throw Error('Upload exceeds declared size');if(head.length<16)head=Buffer.concat([head,chunk.subarray(0,16-head.length)]);await f.writeFile(chunk);}if(bytes!==len)throw Error('Incomplete upload');
 const zip=head.subarray(0,4).equals(Buffer.from([80,75,3,4]))||head.subarray(0,4).equals(Buffer.from([80,75,5,6]));
 const good=ext==='.apk'||ext==='.zip'?zip:ext==='.exe'?head.subarray(0,2).toString()==='MZ':ext==='.msi'?head.subarray(0,8).equals(Buffer.from('d0cf11e0a1b11ae1','hex')):ext==='.png'?head.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):ext==='.jpg'||ext==='.jpeg'?head.subarray(0,3).equals(Buffer.from('ffd8ff','hex')):head.subarray(0,4).toString()==='RIFF'&&head.subarray(8,12).toString()==='WEBP';
 if(!good)throw Error('File signature does not match extension');await f.sync();await f.close();f=null;await fs.promises.rename(tmp,dest);return out(res,201,{url:'/uploads/'+id,size:bytes});
 }catch(e){if(f)await f.close().catch(()=>{});await fs.promises.unlink(tmp).catch(()=>{});if(!res.destroyed)return out(res,400,{error:'Upload failed: '+(e.code==='ENOSPC'?'storage full':e.message)});}finally{uploading=false;}
}
function serveFile(req,res,id,filename){const file=path.join(uploadDir,id);let st;try{st=fs.statSync(file);}catch{return out(res,404,{error:'File not found'});}const ext=path.extname(id),image=allowed.icon.includes(ext);let headers={'Content-Type':types[ext],'Content-Length':st.size,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"};if(!image)headers['Content-Disposition']='attachment; filename="'+String(filename||id).replace(/[^a-zA-Z0-9_.-]/g,'-')+'"';res.writeHead(200,headers);if(req.method==='HEAD')return res.end();const stream=fs.createReadStream(file);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);}

function publicApps(){return db.apps.map(a=>({...a,icon:publicIcon(a.icon),versions:Object.fromEntries(Object.entries(channelPlatforms).filter(([p])=>db.releases?.[channelKey(a.id,p)]).map(([p])=>[p,publicChannel(db.releases[channelKey(a.id,p)])])),apk:a.price===0&&a.status==='Available'&&a.apk?'/download/'+a.id:'',playStore:a.price===0?a.playStore:'',ios:a.price===0?a.ios:'',pc:a.price===0&&a.status==='Available'&&a.pc?'/download/'+a.id+'/pc':'',web:a.price===0?a.web:''}));}
function validApp(a){let id=String(a.id||'').trim();if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id))throw Error('Use a unique lowercase ID (letters, numbers, hyphens)');let name=String(a.name||'').trim();if(!name||name.length>100)throw Error('App name required');let price=a.price===null||a.price===undefined||a.price===''?null:Number(a.price);if(price!==null&&(!Number.isFinite(price)||price<0))throw Error('Invalid price');let platforms=(Array.isArray(a.platforms)?a.platforms:[]).filter(p=>['Android','iPhone','PC Software'].includes(p));if(!platforms.length)throw Error('Select a platform');let existing=db.apps.find(x=>x.id===id);let result={id,name,category:String(a.category||'Other').slice(0,80),description:String(a.description||'').slice(0,4000),initials:String(a.initials||name.slice(0,2)).slice(0,4),color:/^#[a-f0-9]{6}$/i.test(a.color)?a.color:'#1264d8',platforms,price,status:a.status==='Available'?'Available':'Coming soon',version:String(a.version||'').slice(0,50),downloads:existing?.downloads||0};for(let k of ['icon','apk','playStore','ios','pc','web','facebook','youtube'])result[k]=assetURL(a[k],k);return result;}
function validUpdate(a){let code=Number(a.code),minimum=Number(a.minimum),version=String(a.version||'').trim();if(!version||!Number.isInteger(code)||code<1||!Number.isInteger(minimum)||minimum<1||minimum>code)throw Error('Invalid version/code/minimum');let apkUrl=httpsURL(a.apkUrl),force=a.force===true,tested=a.tested===true;if(force&&(!tested||!apkUrl))throw Error('Upload a tested APK link and confirm installation before enabling force update');return {version,code,minimum,apkUrl,message:String(a.message||'').slice(0,1000),force,tested};}
const channelPlatforms={android:'Android',ios:'iPhone',windows:'PC Software'};
function channelKey(id,platform){return id+':'+platform;}
function publicChannel(r){const {tested,...pub}=r;return pub;}
function publishRelease(b){
 const app=db.apps.find(a=>a.id===b.id),platform=String(b.platform),key=channelKey(b.id,platform);
 if(!app||!Object.hasOwn(channelPlatforms,platform)||!app.platforms.includes(channelPlatforms[platform]))throw Error('Select an existing app and supported platform');
 const code=Number(b.code),minimum=Number(b.minimum),version=String(b.version||'').trim().slice(0,50),previous=db.releases?.[key];
 if(!version||!Number.isSafeInteger(code)||code<1||!Number.isSafeInteger(minimum)||minimum<1||minimum>code)throw Error('Invalid version, code or minimum');
 if(previous&&code<=previous.code)throw Error('Release code must increase');
 if(previous&&minimum<previous.minimum)throw Error('Minimum code cannot decrease');
 const force=b.force===true,tested=b.tested===true;
 if(!tested)throw Error('Confirm this release has been tested');
 const field=platform==='android'?(b.googlePlay===true?'playStore':'apk'):platform==='ios'?'ios':'pc',link=assetURL(b.url,field);
 if(app.price===0&&!link)throw Error('Free releases require a working HTTPS installer or store URL');
 if(platform==='ios'&&link&&!['apps.apple.com','testflight.apple.com'].includes(new URL(link).hostname))throw Error('Use an official App Store or TestFlight URL for iPhone');
 if(platform==='android'&&field==='playStore'&&link&&new URL(link).hostname!=='play.google.com')throw Error('Use a Google Play URL');
 if(force&&(app.price!==0||!link||minimum===1))throw Error('Force update requires a free tested release with a higher minimum code');
 const r={version,code,minimum,force,tested,message:String(b.message||'A new version is available.').slice(0,2000),publishedAt:new Date().toISOString()};
 const updated={...app,version,status:'Available'};if(link)updated[field]=link;
 if(platform==='android'&&link&&app.price===0){updated[field==='apk'?'playStore':'apk']='';}
 save({...db,apps:db.apps.map(a=>a.id===app.id?updated:a),releases:{...db.releases,[key]:r}});return publicChannel(r);
}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=','base64');
const template=fs.readFileSync(path.join(__dirname,'public/store.html'),'utf8');
const admin=fs.readFileSync(path.join(__dirname,'public/admin.html'),'utf8');
const server=http.createServer(async(req,res)=>{try{let u=new URL(req.url,'http://localhost'),p=u.pathname,m=req.method;
if(m==='GET'&&p==='/health')return out(res,200,{ok:true,version:'20.0.0'});
if(m==='GET'&&p==='/'){let ads=/^ca-pub-\d+$/.test(process.env.ADSENSE_CLIENT||'')?`<script async crossorigin="anonymous" src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${process.env.ADSENSE_CLIENT}"></script>`:'';return out(res,200,template.replace('__CATALOG__',()=>htmlEsc(JSON.stringify(publicApps()))).replace('__LIVE__','true').replace('__ADS__',ads),'text/html; charset=utf-8');}
if(['GET','HEAD'].includes(m)&&p==='/assets/ceylora-logo.webp'){const logo=fs.readFileSync(path.join(__dirname,'public/ceylora-logo.webp'));res.writeHead(200,{'Content-Type':'image/webp','Content-Length':logo.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});return res.end(m==='HEAD'?undefined:logo);}
if(m==='GET'&&p==='/admin')return out(res,200,admin,'text/html; charset=utf-8');
if(m==='GET'&&p.startsWith('/api/updates/')){const [, , ,id,platform,...extra]=p.split('/');const app=db.apps.find(a=>a.id===id);if(extra.length||!app||!Object.hasOwn(channelPlatforms,platform)||!app.platforms.includes(channelPlatforms[platform]))return out(res,404,{error:'Unknown app or platform'});const installed=Number(u.searchParams.get('installed')||0);if(!Number.isSafeInteger(installed)||installed<0)return out(res,400,{error:'Invalid installed code'});const r=db.releases?.[channelKey(id,platform)];if(!r||app.status!=='Available')return out(res,200,{id,platform,published:false,updateAvailable:false,required:false});let updateUrl='/?cas=download&app='+encodeURIComponent(id);if(app.price===0){if(platform==='android')updateUrl=app.apk?'/download/'+id:app.playStore||updateUrl;if(platform==='windows'&&app.pc)updateUrl='/download/'+id+'/pc';if(platform==='ios'&&app.ios)updateUrl=app.ios;}return out(res,200,{id,platform,published:true,...publicChannel(r),updateAvailable:installed<r.code,required:r.force&&app.price===0&&installed<r.minimum,updateUrl});}
if(m==='GET'&&p==='/api/apps')return out(res,200,publicApps());
if(m==='GET'&&['/api/seth-naada-update','/seth-naada-update.json'].includes(p)){let {tested,...update}=db.update;return out(res,200,update);}
if(['GET','HEAD'].includes(m)&&p==='/seth-naada-force-update-v8.png'){let a=db.update;if(!(a.force&&a.minimum>8&&a.tested&&a.apkUrl))return out(res,404,{error:'No force update'});return out(res,200,png,'image/png');}
if(['GET','HEAD'].includes(m)&&localFile(p)){const id=localFile(p);if(!auth(req)&&!db.apps.some(a=>a.icon===p&&allowed.icon.includes(path.extname(id))))return out(res,404,{error:'File unavailable'});return serveFile(req,res,id);}
if(m==='GET'&&p.startsWith('/download/')){let [rawId,kind,...extra]=p.slice(10).split('/'),id=decodeURIComponent(rawId),a=db.apps.find(a=>a.id===id),key=kind==='pc'?'pc':'apk';if(extra.length||(kind&&kind!=='pc')||!a||a.price!==0||a.status!=='Available'||!a[key])return out(res,404,{error:'Download unavailable'});let link=assetURL(a[key],key);save({...db,apps:db.apps.map(x=>x.id===id?{...x,downloads:(x.downloads||0)+1}:x)});if(localFile(link))return serveFile(req,res,localFile(link),a.id+'-'+(a.versions?.[kind]||a.version||'installer')+path.extname(localFile(link)));res.writeHead(302,{Location:link,'Cache-Control':'no-store'});return res.end();}
if(m==='POST'&&p==='/api/admin/login'){if(adminPassword.length<12)return out(res,503,{error:'Set ADMIN_PASSWORD (at least 12 characters) on server'});let ip=req.socket.remoteAddress||'unknown',r=attempts.get(ip);if(!r||r.until<Date.now())r={n:0,until:Date.now()+600000};if(r.n>=10)return out(res,429,{error:'Too many attempts; retry later'});let body=await json(req),hash=x=>crypto.createHash('sha256').update(String(x)).digest();if(!crypto.timingSafeEqual(hash(body.password),hash(adminPassword))){r.n++;attempts.set(ip,r);return out(res,401,{error:'Incorrect password'});}attempts.delete(ip);for(let [t,exp] of sessions)if(exp<Date.now())sessions.delete(t);let token=crypto.randomBytes(32).toString('hex');sessions.set(token,Date.now()+8*3600000);res.setHeader('Set-Cookie',`cas_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${production?'; Secure':''}`);return out(res,200,{ok:true});}
if(p.startsWith('/api/admin/')){let token=auth(req);if(!token)return out(res,401,{error:'Sign in first'});if(m==='POST'&&p==='/api/admin/upload')return await receiveUpload(req,res,u);if(m==='GET'&&p==='/api/admin/storage')return out(res,200,{persistent,maxInstallerMB:maxInstaller/MB,iconMB:5});if(m==='GET'&&p==='/api/admin/data')return out(res,200,db);if(m==='POST'&&p==='/api/admin/logout'){sessions.delete(token);res.setHeader('Set-Cookie','cas_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return out(res,200,{ok:true});}if(m==='POST'&&p==='/api/admin/release')return out(res,200,{ok:true,release:publishRelease(await json(req))});if(m==='POST'&&p==='/api/admin/app'){let a=validApp(await json(req));save({...db,apps:[...db.apps.filter(x=>x.id!==a.id),a]});return out(res,200,{ok:true});}if(m==='POST'&&p==='/api/admin/delete'){let {id}=await json(req);save({...db,apps:db.apps.filter(a=>a.id!==id),releases:Object.fromEntries(Object.entries(db.releases||{}).filter(([k])=>!k.startsWith(id+':')))});return out(res,200,{ok:true});}if(m==='POST'&&p==='/api/admin/update'){save({...db,update:validUpdate(await json(req))});return out(res,200,{ok:true});}}
return out(res,404,{error:'Not found'});
}catch(e){return out(res,400,{error:e.message||'Request failed'});}});
server.requestTimeout=15*60*1000;
server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Ceylora Store listening'));
