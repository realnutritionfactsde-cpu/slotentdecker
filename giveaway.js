(()=>{
 const section=document.querySelector('#gewinnspiel');if(!section)return;
 const status=section.querySelector('.giveaway-status'),login=section.querySelector('#discord-login'),form=section.querySelector('#giveaway-form'),logout=section.querySelector('#discord-logout');let session;
 const account=document.querySelector('#discord-account'),accountLabel=document.querySelector('#account-label'),accountStatus=document.querySelector('#account-status'),accountMembership=document.querySelector('#account-membership'),accountGiveaway=document.querySelector('#account-giveaway'),accountLogin=document.querySelector('#account-login'),accountLogout=document.querySelector('#account-logout');
 function renderAccount(s){
  const ready=!!s?.configured,auth=ready&&!!s.authenticated;
  account.dataset.state=auth?'signed-in':ready?'signed-out':'unavailable';
  accountLabel.textContent=auth?'Discord · Angemeldet':ready?'Discord · Anmelden':'Discord · Nicht verbunden';
  accountStatus.textContent=auth?'Du bist mit Discord angemeldet.':ready?'Du bist derzeit nicht angemeldet.':'Der Anmeldestatus konnte nicht geprüft werden. Bitte versuche es erneut.';
  accountMembership.textContent=auth?(s.member?'Server-Mitgliedschaft bestätigt.':'Server-Mitgliedschaft noch nicht bestätigt.') : '';
  accountGiveaway.textContent=s?.entered?'Gewinnspiel: Deine Teilnahme ist gespeichert.':auth?'Gewinnspiel: Noch keine Teilnahme gespeichert.':'';
  accountLogin.hidden=!ready||auth;accountLogout.hidden=!auth;
 }

 const unavailable=()=>{renderAccount(null);login.disabled=true;login.textContent='Discord-Anmeldung wird eingerichtet';form.hidden=true;logout.hidden=true;status.textContent='Die Teilnahme ist noch nicht freigeschaltet. Der Serverbeitritt allein zählt nicht als Teilnahme.';};
 async function refresh(){
  if(!['https:','http:'].includes(location.protocol)){unavailable();return;}
  try{const r=await fetch('/api/session',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error();session=await r.json();renderAccount(session);if(!session.configured){unavailable();return;}
   login.disabled=false;login.hidden=false;form.hidden=true;logout.hidden=!session.authenticated;
   if(session.entered){status.textContent='Deine Teilnahme ist gespeichert. Du bist bereits dabei – pro Discord-Konto ist eine Teilnahme möglich.';login.hidden=true;return;}
   if(!session.authenticated){login.textContent='Mit Discord anmelden';status.textContent=session.open?'Melde dich mit Discord an. Danach prüfen wir deine Server-Mitgliedschaft.':'Die Discord-Anmeldung ist verfügbar. Das Gewinnspiel ist noch nicht zur Teilnahme geöffnet oder bereits beendet.';return;}
   if(!session.member){login.textContent='Mitgliedschaft erneut prüfen';status.textContent='Du bist angemeldet. Tritt bitte dem Discord-Server bei und akzeptiere dort gegebenenfalls die Serverregeln. Klicke anschließend auf „Mitgliedschaft erneut prüfen“.';return;}
   if(!session.fresh){login.textContent='Mitgliedschaft erneut prüfen';status.textContent='Bitte bestätige deine Mitgliedschaft erneut, bevor du teilnimmst.';return;}
   login.hidden=true;
   if(!session.open){status.textContent='Discord-Mitgliedschaft bestätigt. Die Gewinnspielteilnahme ist noch nicht geöffnet oder bereits beendet.';return;}
   form.hidden=false;status.textContent='Discord-Mitgliedschaft bestätigt. Vervollständige die Angaben und bestätige deine Teilnahme.';
  }catch{unavailable();}
 }
 login.addEventListener('click',()=>{if(!login.disabled)location.assign('/api/auth/discord');});
 form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true;
  try{const r=await fetch('/api/giveaway/enter',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:JSON.stringify({country:form.elements.country.value,adult:form.elements.adult.checked,terms:form.elements.terms.checked})});const data=await r.json();if(!r.ok||!data.entered){await refresh();status.textContent='Die Teilnahme konnte nicht gespeichert werden. Prüfe Anmeldung, Mitgliedschaft und Teilnahmeschluss und versuche es erneut.';return;}await refresh();}
  catch{status.textContent='Die Verbindung ist unterbrochen. Deine Teilnahme ist noch nicht bestätigt. Bitte erneut versuchen.';}
  finally{button.disabled=false;}
 });
 async function signOut(){try{const r=await fetch('/api/logout',{method:'POST',credentials:'same-origin',headers:{'X-CSRF-Token':session.csrf}});if(!r.ok)throw Error();await refresh();}catch{status.textContent='Abmelden fehlgeschlagen. Bitte erneut versuchen.';}}
 logout.addEventListener('click',signOut);accountLogout.addEventListener('click',signOut);account.addEventListener('toggle',()=>{if(account.open)refresh();});document.querySelector('.account-giveaway-link').addEventListener('click',()=>{account.open=false;});document.addEventListener('click',e=>{if(!account.contains(e.target))account.open=false;});document.addEventListener('keydown',e=>{if(e.key==='Escape')account.open=false;});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});setInterval(()=>{if(!document.hidden)refresh();},60000);refresh();
})();
