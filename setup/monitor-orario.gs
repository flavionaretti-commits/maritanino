// Aggiungere come NUOVO file .gs nello stesso progetto privato che monitora le sostituzioni.
// Non sostituire Codice.gs, non creare una nuova chiave, non eseguire un deployment.
// Proprietà già esistenti: ONESIGNAL_APP_ID, ONESIGNAL_API_KEY.
// Nuove proprietà: ORARIO_FILE_ID, ORARIO_TEST_USER_ID (solo durante il collaudo).
// Dopo il collaudo rimuovere ORARIO_TEST_USER_ID: verrà usato lo stesso pubblico
// configurato per le sostituzioni (ONESIGNAL_TEST_USER_ID oppure ONESIGNAL_SEGMENT).

function configurazioneOrario_(){
  const p=PropertiesService.getScriptProperties();
  const fileId=p.getProperty("ORARIO_FILE_ID");
  const appId=p.getProperty("ONESIGNAL_APP_ID");
  const apiKey=p.getProperty("ONESIGNAL_API_KEY");
  const testUserId=p.getProperty("ORARIO_TEST_USER_ID");
  const existingTest=p.getProperty("ONESIGNAL_TEST_USER_ID");
  const segment=p.getProperty("ONESIGNAL_SEGMENT");
  if(!fileId || !appId || !apiKey)throw new Error("Configurare ORARIO_FILE_ID e le proprietà OneSignal.");
  if(!testUserId && !existingTest && !segment)throw new Error("Nessun destinatario configurato: invio bloccato.");
  return {p,fileId,appId,apiKey,testUserId,existingTest,segment};
}

function inviaNotificaOrario_(c,uuid,test){
  const payload={
    app_id:c.appId,
    target_channel:"push",
    headings:{en:"MARITANINO — Orario aggiornato",it:"MARITANINO — Orario aggiornato"},
    contents:{en:test?"Notifica di prova dell’orario generale.":"Il PDF dell’orario generale è stato aggiornato. Apri MARITANINO per consultarlo.",it:test?"Notifica di prova dell’orario generale.":"Il PDF dell’orario generale è stato aggiornato. Apri MARITANINO per consultarlo."},
    web_url:"https://flavionaretti-commits.github.io/maritanino/?notifica=orario",
    web_push_topic:"orario-generale",
    isAnyWeb:true,
    ttl:86400,
    idempotency_key:uuid
  };
  if(test && !c.testUserId)throw new Error("Per la prova impostare ORARIO_TEST_USER_ID: nessun invio generale.");
  const target=c.testUserId || c.existingTest;
  if(target)payload.include_aliases={onesignal_id:[target]};
  else payload.included_segments=[c.segment];

  const r=UrlFetchApp.fetch("https://api.onesignal.com/notifications?c=push",{
    method:"post",contentType:"application/json",
    headers:{Authorization:"Key "+c.apiKey},
    payload:JSON.stringify(payload),muteHttpExceptions:true
  });
  const status=r.getResponseCode();
  let body={};
  try{body=JSON.parse(r.getContentText());}catch(e){}
  if(status<200 || status>=300)throw new Error("Invio orario non riuscito: HTTP "+status);
  if(!body.id){
    const errors=Array.isArray(body.errors)?body.errors.join(" "):"";
    if(!target && /not subscribed|no recipients|no subscribed|not reachable/i.test(errors)){
      console.log("Nessun destinatario iscritto.");return;
    }
    throw new Error("OneSignal non ha creato la notifica orario: verificare destinatari e pannello.");
  }
  console.log("Notifica orario accettata da OneSignal.");
}

function versioneOrario_(c){
  const file=DriveApp.getFileById(c.fileId);
  if(file.isTrashed() || file.getMimeType()!=="application/pdf")throw new Error("Il file orario non è un PDF disponibile.");
  return c.fileId+":"+file.getLastUpdated().getTime();
}

function controllaOrario(){
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1000))return;
  try{
    const c=configurazioneOrario_();
    const version=versioneOrario_(c);
    const last=c.p.getProperty("ORARIO_LAST_VERSION");
    if(!last || !last.startsWith(c.fileId+":")){
      c.p.setProperty("ORARIO_LAST_VERSION",version);
      c.p.deleteProperty("ORARIO_PENDING");
      return;
    }
    if(last===version)return;
    let pending;
    try{pending=JSON.parse(c.p.getProperty("ORARIO_PENDING") || "null");}catch(e){}
    if(!pending || pending.version!==version){
      pending={version,uuid:Utilities.getUuid()};
      c.p.setProperty("ORARIO_PENDING",JSON.stringify(pending));
    }
    inviaNotificaOrario_(c,pending.uuid,false);
    c.p.setProperty("ORARIO_LAST_VERSION",version);
    c.p.deleteProperty("ORARIO_PENDING");
  }finally{lock.releaseLock();}
}

function installaMonitorOrario(){
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try{
    const c=configurazioneOrario_();
    const version=versioneOrario_(c);
    if(!c.p.getProperty("ORARIO_LAST_VERSION")){
      c.p.setProperty("ORARIO_LAST_VERSION",version);
    }
    const old=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==="controllaOrario");
    if(!old.length)ScriptApp.newTrigger("controllaOrario").timeBased().everyMinutes(5).create();
    else old.slice(1).forEach(t=>ScriptApp.deleteTrigger(t));
    console.log("Monitor orario attivo. Attivatori sostituzioni invariati.");
  }finally{lock.releaseLock();}
}

function provaNotificaOrario(){
  inviaNotificaOrario_(configurazioneOrario_(),Utilities.getUuid(),true);
}

function disattivaMonitorOrario(){
  ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==="controllaOrario").forEach(t=>ScriptApp.deleteTrigger(t));
}
