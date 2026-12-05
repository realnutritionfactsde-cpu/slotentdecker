(()=>{
 const section=document.querySelector('#gewinnspiel');if(!section)return;
 const status=section.querySelector('.giveaway-status'),login=section.querySelector('#discord-login'),form=section.querySelector('#giveaway-form'),logout=section.querySelector('#discord-logout');let session;
 const unavailable=()=>{login.disabled=true;login.textContent='Discord-Anmeldung wird eingerichtet';form.hidden=true;logout.hidden=true;status.textContent='Die Teilnahme ist noch nicht freigeschaltet. Der Serverbeitritt allein zählt nicht als Teilnahme.';};
 async function refresh(){
  if(!['https:','http:'].includes(location.protocol)){unavailable();return;}
  try{const r=await fetch('/api/session',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error();session=await r.json();if(!session.configured){unavailable();return;}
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
 logout.addEventListener('click',async()=>{try{const r=await fetch('/api/logout',{method:'POST',credentials:'same-origin',headers:{'X-CSRF-Token':session.csrf}});if(!r.ok)throw Error();await refresh();}catch{status.textContent='Abmelden fehlgeschlagen. Bitte erneut versuchen.';}});refresh();
})();
