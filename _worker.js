const API='https://discord.com/api/v10';
const SESSION='__Host-se_session', FLOW='__Host-se_oauth';
const GIVEAWAY='500-subs-2026';
const END=Date.parse('2026-12-14T23:59:59+01:00');
const bytes=()=>crypto.getRandomValues(new Uint8Array(32));
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random=()=>b64(bytes());
const digest=async s=>b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const cookie=(name,value,age)=>`${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
function cookies(req){return Object.fromEntries((req.headers.get('Cookie')||'').split(';').map(x=>x.trim().split('=')));}
function reply(body,status=200,extra={}){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});}
function redirect(path,values=[]){const h=new Headers({'Location':path,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});for(const v of values)h.append('Set-Cookie',v);return new Response(null,{status:303,headers:h});}
function configured(env){return !!(env.DB&&env.DISCORD_CLIENT_ID&&env.DISCORD_CLIENT_SECRET&&env.DISCORD_GUILD_ID&&env.PUBLIC_ORIGIN);}
function origin(env){const u=new URL(env.PUBLIC_ORIGIN);if(u.protocol!=='https:'||u.pathname!=='/'||u.search||u.hash)throw Error('configuration');return u.origin;}
async function discord(path,token){const r=await fetch(API+path,{headers:{Authorization:`Bearer ${token}`}});if(r.status===404)return null;if(!r.ok)throw Error('discord');return r.json();}
async function session(req,env){const token=cookies(req)[SESSION];if(!token)return null;return env.DB.prepare('SELECT * FROM sessions WHERE token_hash=? AND expires_at>?').bind(await digest(token),Date.now()).first();}
async function body(req){if(!req.headers.get('Content-Type')?.startsWith('application/json'))throw Error('body');const text=await req.text();if(text.length>2048)throw Error('body');return JSON.parse(text);}
export async function onRequest({request:req,env}){
 const url=new URL(req.url),path=url.pathname,now=Date.now();
 if(path==='/api/session'&&req.method==='GET'&&!configured(env))return reply({configured:false,open:false});
 if(!configured(env))return reply({error:'not_configured'},503);
 try{
 const base=origin(env);
 if(url.origin!==base)return reply({error:'wrong_origin'},400);
 if(req.method==='POST'&&req.headers.get('Origin')!==base)return reply({error:'origin'},403);
 if(path==='/api/auth/discord'&&req.method==='GET'){
  const state=random(),browser=random(),verifier=random();
  await env.DB.batch([
   env.DB.prepare('DELETE FROM oauth_states WHERE expires_at<?').bind(now),
   env.DB.prepare('DELETE FROM sessions WHERE expires_at<?').bind(now)
  ]);
  await env.DB.prepare('INSERT INTO oauth_states VALUES (?,?,?,?)').bind(await digest(state),await digest(browser),verifier,now+600000).run();
  const auth=new URL('https://discord.com/oauth2/authorize');
  auth.search=new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,response_type:'code',redirect_uri:base+'/api/auth/callback',scope:'identify guilds.members.read',state,code_challenge:await digest(verifier),code_challenge_method:'S256'}).toString();
  return redirect(auth.toString(),[cookie(FLOW,browser,600)]);
 }
 if(path==='/api/auth/callback'&&req.method==='GET'){
  const state=url.searchParams.get('state'),browser=cookies(req)[FLOW];
  if(!state||!browser)return redirect('/#gewinnspiel',[cookie(FLOW,'',0)]);
  const flow=await env.DB.prepare('DELETE FROM oauth_states WHERE state_hash=? AND browser_hash=? AND expires_at>? RETURNING verifier').bind(await digest(state),await digest(browser),now).first();
  if(!flow||url.searchParams.get('error')||!url.searchParams.get('code'))return redirect('/?discord=cancelled#gewinnspiel',[cookie(FLOW,'',0)]);
  if(url.searchParams.has('iss')&&url.searchParams.get('iss')!=='https://discord.com')return reply({error:'issuer'},400);
  const r=await fetch('https://discord.com/api/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,client_secret:env.DISCORD_CLIENT_SECRET,grant_type:'authorization_code',code:url.searchParams.get('code'),redirect_uri:base+'/api/auth/callback',code_verifier:flow.verifier})});
  if(!r.ok)throw Error('exchange');
  const tokens=await r.json();let user,member;
  try{user=await discord('/users/@me',tokens.access_token);member=await discord(`/users/@me/guilds/${env.DISCORD_GUILD_ID}/member`,tokens.access_token);}
  finally{await fetch('https://discord.com/api/oauth2/token/revoke',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,client_secret:env.DISCORD_CLIENT_SECRET,token:tokens.access_token,token_type_hint:'access_token'})}).catch(()=>{});}
  if(!user?.id)throw Error('identity');
  const token=random(),csrf=random();
  const old=cookies(req)[SESSION];
  if(old)await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(old)).run();
  await env.DB.prepare('INSERT INTO sessions VALUES (?,?,?,?,?,?)').bind(await digest(token),user.id,member&&!member.pending?1:0,now,now+1800000,csrf).run();
  return redirect('/#gewinnspiel',[cookie(SESSION,token,1800),cookie(FLOW,'',0)]);
 }
 if(path==='/api/session'&&req.method==='GET'){
  const s=await session(req,env);let entered=false;
  if(s)entered=!!await env.DB.prepare('SELECT 1 FROM giveaway_entries WHERE giveaway_id=? AND discord_id=?').bind(GIVEAWAY,s.discord_id).first();
  return reply({configured:true,open:env.GIVEAWAY_OPEN==='true'&&!!env.TERMS_VERSION&&env.TERMS_VERSION!=='draft'&&now<=END,authenticated:!!s,member:!!s?.member,fresh:!!s&&now-s.checked_at<=300000,entered,csrf:s?.csrf||null});
 }
 if(path==='/api/giveaway/enter'&&req.method==='POST'){
  const s=await session(req,env);if(!s)return reply({error:'login_required'},401);
  if(req.headers.get('X-CSRF-Token')!==s.csrf)return reply({error:'csrf'},403);
  if(env.GIVEAWAY_OPEN!=='true'||!env.TERMS_VERSION||env.TERMS_VERSION==='draft'||now>END)return reply({error:'closed'},403);
  if(!s.member||now-s.checked_at>300000)return reply({error:'membership_required'},403);
  const data=await body(req);
  if(data.adult!==true||data.terms!==true||!['DE','AT','CH'].includes(data.country))return reply({error:'eligibility'},400);
  await env.DB.prepare('INSERT INTO giveaway_entries VALUES (?,?,?,?,?,1) ON CONFLICT(giveaway_id,discord_id) DO NOTHING').bind(GIVEAWAY,s.discord_id,data.country,now,env.TERMS_VERSION||'draft').run();
  return reply({entered:true});
 }
 if(path==='/api/logout'&&req.method==='POST'){
  const s=await session(req,env);if(s&&req.headers.get('X-CSRF-Token')!==s.csrf)return reply({error:'csrf'},403);
  if(s)await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(s.token_hash).run();
  return reply({ok:true},200,{'Set-Cookie':cookie(SESSION,'',0)});
 }
 return reply({error:'not_found'},404);
 }catch{return reply({error:'service_unavailable'},503);}
}

export default { async fetch(request,env) { if(new URL(request.url).pathname.startsWith('/api/')) return onRequest({request,env}); return env.ASSETS.fetch(request); } };
