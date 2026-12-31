// Public DOM only. No session cookies, internal endpoints or workbook writes.
export function isCrmOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname)
      && ['8000','5173'].includes(url.port);
  } catch { return false; }
}

export function normalizeProfile(value) {
  const url = new URL(value);
  const parts = url.pathname.split('/').filter(Boolean);
  const username = parts[0]?.toLowerCase() || '';
  if(parts.length > 2 || (parts.length === 2 && !['reels','tagged'].includes(parts[1].toLowerCase()))) {
    throw new Error('Instagram 主页链接无效，请核对达人资料中的频道链接。');
  }
  if (url.protocol !== 'https:' || !['instagram.com','www.instagram.com'].includes(url.hostname)
    || !/^[a-z0-9_.]{1,30}$/.test(username)
    || ['accounts','p','reel','reels','stories','explore','direct'].includes(username)) {
    throw new Error('Instagram 主页链接无效，请核对达人资料中的频道链接。');
  }
  return {username, url:`https://www.instagram.com/${username}/`};
}

// Self-contained because Chrome serializes this function into the page's isolated world.
export function readInstagramPage(mode, expected, doc = document, loc = location) {
  const text = (doc.body?.innerText || '').slice(0,60000);
  const fail = (code,error)=>({ok:false,code,error});
  if (/\/accounts\/(login|signup|challenge)/.test(loc.pathname)
    || /log in to (?:continue|see more|instagram)|登录以继续|登入以繼續/i.test(text)) {
    return fail('LOGIN_REQUIRED','Instagram 要求登录，请在打开的标签页登录后回到 CRM 重试。');
  }
  if (/this account is private|此帐户为私密|此账户是私密|这是私密帐户|此帐号不公开|此帳號不公開/i.test(text)) {
    return fail('PRIVATE_ACCOUNT','该 Instagram 账号为私密账号，无法巡检公开内容。');
  }
  if (/sorry, this page isn't available|页面无法访问|页面不可用|此页面无法显示/i.test(text)) {
    return fail('PAGE_UNAVAILABLE','Instagram 页面不可用，请核对主页或内容链接。');
  }
  if (mode === 'profile') {
    const username = loc.pathname.split('/').filter(Boolean)[0]?.toLowerCase();
    if (username !== expected) return fail('OWNER_MISMATCH','打开的 Instagram 主页与 CRM 达人不一致。');
    const main = doc.querySelector('main');
    const urls = [];
    // Instagram can render the profile grid outside <main> during navigation.
    // Every candidate is still checked against the creator on its own page.
    const links = main?.querySelectorAll('a[href]') || [];
    const candidates = links.length ? links : doc.querySelectorAll('a[href]');
    for (const link of candidates || []) {
      try {
        const url = new URL(link.href, 'https://www.instagram.com');
        const match = url.pathname.match(/^\/(reel|p)\/([A-Za-z0-9_-]+)\/?$/);
        if (['www.instagram.com','instagram.com'].includes(url.hostname) && match) {
          urls.push(`https://www.instagram.com/${match[1]}/${match[2]}/`);
        }
      } catch { /* Ignore unrelated links. */ }
    }
    const unique = [...new Set(urls)].slice(0,30);
    if (unique.length) return {ok:true,urls:unique};
    if (main && /no posts yet|尚无帖子|还没有帖子|尚無貼文|暂无帖子/i.test(main.innerText || '')) return {ok:true,urls:[]};
    return fail('DOM_UNREADABLE',`尚未读取到公开帖子链接（主页区域：${main?'已加载':'未加载'}；链接：${candidates?.length||0}）。请确认扩展打开的标签页已显示帖子缩略图后重试。`);
  }
  const article = doc.querySelector('article');
  const main = article || doc.querySelector('main');
  if (!main) return fail('DOM_UNREADABLE','公开内容尚未加载，或 Instagram 页面结构已变化。');
  const authorLinks = [...main.querySelectorAll('header a[href], h2 a[href]')];
  const authors = authorLinks.map(a=>{
    const path = a.getAttribute('href') || '';
    const match = path.match(/^\/(?:@)?([a-zA-Z0-9_.]{1,30})\/?$/);
    return match?.[1]?.toLowerCase();
  }).filter(Boolean);
  const meta = name=>doc.querySelector(`meta[property="${name}"]`)?.content || '';
  const description = meta('og:description');
  const metaOwner = description.match(/(?:likes?,\s*\d+\s+comments?\s*-\s*|^)([a-zA-Z0-9_.]+)\s+on\s/i)?.[1]?.toLowerCase();
  const owner = authors[0] || metaOwner;
  if (!owner) return fail('DOM_UNREADABLE','无法核实内容作者，已停止导入以避免关联错误。');
  if (owner !== expected) return fail('OWNER_MISMATCH','内容作者与 CRM 达人不一致，已停止导入。');
  // Comments and recommended posts are not the creator's caption.
  const caption = (main.querySelector('h1')?.innerText || description).slice(0,10000);
  if (!caption) return fail('DOM_UNREADABLE','没有读取到公开正文，请等待内容加载后重试。');
  const published = main.querySelector('time[datetime]')?.getAttribute('datetime')
    || doc.querySelector('meta[property="article:published_time"]')?.content || null;
  return {ok:true,item:{caption,title:meta('og:title').slice(0,1000),
    owner_username:owner,published_at:published}};
}

export function createCrmDiscovery(api, {timeoutMs=30000}={}) {
  let busy = false, tabId = null;
  const delay = ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function navigate(url,onProgress=()=>{}) {
    if (tabId !== null) {
      try { await api.tabs.get(tabId); }
      catch { tabId = null; }
    }
    if (tabId === null) tabId = (await api.tabs.create({url,active:true})).id;
    else await api.tabs.update(tabId,{url,active:true});
    const deadline=Date.now()+timeoutMs;
    let nextPulse=Date.now()+5000;
    while (Date.now()<deadline) {
      const tab = await api.tabs.get(tabId);
      if (tab.status === 'complete') return;
      if(Date.now()>=nextPulse){onProgress('正在等待 Instagram 页面加载…');nextPulse=Date.now()+5000;}
      await delay(350);
    }
    throw new Error('Instagram 页面加载超时，请检查网络或在打开的标签页登录后重试。');
  }
  async function read(mode,username,onProgress=()=>{}) {
    const deadline=Date.now()+timeoutMs;
    let result,nextPulse=Date.now()+5000;
    do {
      const response=await api.scripting.executeScript({target:{tabId},func:readInstagramPage,args:[mode,username]});
      result=response[0]?.result;
      if (result?.ok || result?.code && result.code !== 'DOM_UNREADABLE') return result;
      if(Date.now()>=nextPulse){onProgress('正在等待公开帖子显示…');nextPulse=Date.now()+5000;}
      await delay(500);
    } while(Date.now()<deadline);
    return result || {ok:false,error:'Instagram 页面没有返回可读的公开内容。'};
  }
  return {
    async analyze(job,onProgress=()=>{}) {
      if (busy) throw new Error('正在巡检，请稍后重试。');
      const profile = normalizeProfile(job.profile_url);
      const url = new URL(job.url);
      if(url.protocol!=='https:' || !['www.instagram.com','instagram.com'].includes(url.hostname)
        || !/^\/(reel|reels|p)\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) throw new Error('请输入有效的 Instagram Reel/Post 链接。');
      busy=true;
      try {
        onProgress('正在读取指定公开内容…');
        await navigate(url.href,onProgress);
        const page=await read('post',profile.username,onProgress);
        if(!page.ok) throw new Error(page.error);
        return {profile_url:profile.url,items:[{...page.item,url:url.href,content_type:url.pathname.startsWith('/p/')?'instagram_post':'instagram_reel'}]};
      } finally {busy=false;}
    },
    async scan(job,onProgress=()=>{}) {
      if (busy) throw new Error('正在巡检另一位 Instagram 达人，请等待当前任务完成。');
      const profile = normalizeProfile(job.profile_url);
      busy = true;
      try {
        onProgress('正在打开 Instagram 主页…');
        await navigate(profile.url,onProgress);
        const first=await read('profile',profile.username,onProgress);
        if (!first.ok) throw new Error(first.error);
        const urls=new Set(first.urls);
        // Bound the browsing workload. Only recent public posts are inspected.
        for(let n=0;n<3 && urls.size>0 && urls.size<30;n++) {
          await api.scripting.executeScript({target:{tabId},func:()=>window.scrollBy(0,window.innerHeight)});
          await delay(800);
          const page=await read('profile',profile.username,onProgress);
          if(!page.ok) throw new Error(page.error);
          const before=urls.size;
          for(const url of page.urls) urls.add(url);
          if(urls.size===before) break;
        }
        const links=[...urls].slice(0,30), items=[];
        for(let n=0;n<links.length;n++) {
          onProgress(`正在核对公开内容 ${n+1}/${links.length}…`);
          await navigate(links[n],onProgress);
          const page=await read('post',profile.username,onProgress);
          if(!page.ok) throw new Error(page.error);
          items.push({...page.item,url:links[n],content_type:links[n].includes('/reel/')?'instagram_reel':'instagram_post'});
        }
        return {profile_url:profile.url,items};
      } finally { busy=false; }
    },
  };
}
