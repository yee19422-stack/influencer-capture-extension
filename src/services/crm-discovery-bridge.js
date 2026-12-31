// Only injected on the explicitly allowed local CRM hosts/ports.
(() => {
  if (location.protocol !== 'http:' || !['127.0.0.1','localhost'].includes(location.hostname)
    || !['8000','5173'].includes(location.port)) return;
  const reply = value=>window.postMessage({channel:'alan-crm-discovery',direction:'response',...value},location.origin);
  window.addEventListener('message',event=>{
    const msg=event.data;
    if(event.source!==window || event.origin!==location.origin || msg?.channel!=='alan-crm-discovery'
      || msg.direction!=='request' || typeof msg.id!=='string' || !['hello','scan','analyze'].includes(msg.action)) return;
    chrome.runtime.sendMessage({type:'crmDiscovery',id:msg.id,action:msg.action,job:msg.job},value=>{
      if(chrome.runtime.lastError) reply({id:msg.id,ok:false,error:'采集扩展已更新，请刷新 CRM 页面后重试。'});
      else reply({id:msg.id,...value});
    });
  });
  chrome.runtime.onMessage.addListener(msg=>{
    if(msg?.type==='crmDiscoveryProgress') reply({id:msg.id,progress:msg.progress});
  });
})();
