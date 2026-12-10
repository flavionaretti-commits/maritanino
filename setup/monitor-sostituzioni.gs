// Copiare in un progetto Apps Script PRIVATO, non in una web app pubblica.
// Proprietà script: SUB_FILE_ID, ONESIGNAL_APP_ID, ONESIGNAL_API_KEY.
// Destinatario iniziale: ONESIGNAL_TEST_USER_ID (OneSignal ID dell’utente di prova).
// Per il rilascio, rimuovere ONESIGNAL_TEST_USER_ID e impostare esplicitamente ONESIGNAL_SEGMENT.
// Eseguire installaMonitorSostituzioni una sola volta dopo il test.
function configurazioneSostituzioni_() {
  const p = PropertiesService.getScriptProperties();
  const fileId = p.getProperty("SUB_FILE_ID");
  const appId = p.getProperty("ONESIGNAL_APP_ID");
  const apiKey = p.getProperty("ONESIGNAL_API_KEY");
  if (!fileId || !appId || !apiKey) throw new Error("Configurare le tre proprietà dello script.");
  const testUserId=p.getProperty("ONESIGNAL_TEST_USER_ID");
  const segment=p.getProperty("ONESIGNAL_SEGMENT");
  if(!testUserId && !segment)throw new Error("Configurare esplicitamente il destinatario di prova o il segmento.");
  return {p, fileId, appId, apiKey, testUserId, segment};
}

function inviaNotificaSostituzioni_(c, uuid, test) {
  const testo = test ? "Prova delle notifiche MARITANINO." : "Il PDF delle sostituzioni è stato aggiornato. Apri MARITANINO per consultarlo.";
  const payload = {
    app_id:c.appId,
    target_channel:"push",
    headings:{en:"MARITANINO — Sostituzioni",it:"MARITANINO — Sostituzioni"},
    contents:{en:testo,it:testo},
    web_url:"https://flavionaretti-commits.github.io/maritanino/?notifica=sostituzioni",
    web_push_topic:"sostituzioni",
    isAnyWeb:true,
    ttl:86400,
    idempotency_key:uuid
  };
  if(c.testUserId){
    payload.include_aliases={onesignal_id:[c.testUserId]};
  }else if(test){
    throw new Error("Per la prova impostare ONESIGNAL_TEST_USER_ID.");
  }else{
    payload.included_segments=[c.segment];
  }
  const response = UrlFetchApp.fetch("https://api.onesignal.com/notifications?c=push", {
    method:"post", contentType:"application/json",
    headers:{Authorization:"Key "+c.apiKey},
    payload:JSON.stringify(payload), muteHttpExceptions:true
  });
  const status=response.getResponseCode();
  let body={};
  try {body=JSON.parse(response.getContentText());}catch(e){}
  if(status<200 || status>=300)throw new Error("Invio non riuscito: HTTP "+status);
  if(!body.id){
    // Nessun destinatario: non ripetere una notifica ormai vecchia.
    const errors=Array.isArray(body.errors)?body.errors.join(" "):"";
    if(/not subscribed|no recipients|no subscribed|not reachable/i.test(errors)){console.log("Nessun destinatario iscritto.");return;}
    throw new Error("OneSignal non ha creato la notifica; controllare il pannello.");
  }
  console.log("Notifica accettata dal servizio.");
}

function controllaSostituzioni() {
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1000))return;
  try{
    const c=configurazioneSostituzioni_();
    const version=String(DriveApp.getFileById(c.fileId).getLastUpdated().getTime());
    const last=c.p.getProperty("SUB_LAST_VERSION");
    if(!last){c.p.setProperty("SUB_LAST_VERSION",version);return;}
    if(last===version)return;
    let pending;
    try{pending=JSON.parse(c.p.getProperty("SUB_PENDING") || "null");}catch(e){}
    if(!pending || pending.version!==version){
      pending={version:version,uuid:Utilities.getUuid()};
      c.p.setProperty("SUB_PENDING",JSON.stringify(pending));
    }
    inviaNotificaSostituzioni_(c,pending.uuid,false);
    c.p.setProperty("SUB_LAST_VERSION",version);
    c.p.deleteProperty("SUB_PENDING");
  }finally{lock.releaseLock();}
}

function installaMonitorSostituzioni(){
  const c=configurazioneSostituzioni_();
  if(!c.p.getProperty("SUB_LAST_VERSION")){
    c.p.setProperty("SUB_LAST_VERSION",String(DriveApp.getFileById(c.fileId).getLastUpdated().getTime()));
  }
  ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==="controllaSostituzioni").forEach(t=>ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("controllaSostituzioni").timeBased().everyMinutes(5).create();
}

function provaNotificaSostituzioni(){
  // Invia esclusivamente all’utente di prova configurato.
  inviaNotificaSostituzioni_(configurazioneSostituzioni_(),Utilities.getUuid(),true);
}

function disattivaMonitorSostituzioni(){
  ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==="controllaSostituzioni").forEach(t=>ScriptApp.deleteTrigger(t));
}
