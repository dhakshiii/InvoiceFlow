const $=id=>document.getElementById(id);
function element(tag,text,cls) {
  const node=document.createElement(tag);
  if (text!==undefined) node.textContent=text;
  if (cls) node.className=cls;
  return node;
}
const money=n=>new Intl.NumberFormat('en-IN',{currency:'INR',style:'currency',minimumFractionDigits:n%1?2:0}).format(n);
const date=s=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const count=n=>n+(n===1?' invoice':' invoices');
const statusTag=v=>element('span',v.status,'badge '+v.status.toLowerCase());
const id=new URLSearchParams(location.search).get('invoice');
let key, endpoint, rows=[], filter='All', editing, timer, sequence=0, refreshing=false;
function notify(message) {
  clearTimeout(timer);
  $('toast').textContent=message;
  $('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,3000);
}
function error(message) {
  $('error').textContent=message;
  $('error').hidden=!message;
}
async function copy(value,btn) {
  const old=btn.textContent;
  try {
    await navigator.clipboard.writeText(value);
    btn.textContent='Copied!';
    setTimeout(()=>btn.textContent=old,1800);
  } catch { window.prompt('Copy this text',value); }
}
async function api(path,method='GET',body) {
  const headers={};
  if (key && path.startsWith('/api/invoices')) headers['X-Workspace']=key;
  if (body) headers['Content-Type']='application/json';
  // Only retry safe reads. A failed write may have reached the database.
  const read=method==='GET';
  const retries=read ? [700,1800] : [];
  for (let attempt=0; ;attempt++) {
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),read?10000:30000);
    let response, result;
    try {
      response=await fetch(path,{method,headers,cache:'no-store',signal:controller.signal,
        body:body?JSON.stringify(body):undefined});
      if (response.status===202) return;
      result=await response.json();
    } catch {
      // Connection lost, response interrupted, or proxy returned a non-JSON page.
    } finally {
      clearTimeout(timeout);
    }
    if (response?.ok && result!==undefined) return result;
    const transient=!response || response.status>=500 || response.status===408 ||
      (response.ok && result===undefined);
    if (!transient) throw Error(result?.error?.message||result?.error||'Request failed.');
    if (attempt>=retries.length) {
      throw Error(read
        ? 'Could not refresh invoices. Check your connection and try Refresh again.'
        : 'Could not confirm the save. Refresh and check your invoices before trying again.');
    }
    await new Promise(resolve=>setTimeout(resolve,retries[attempt]));
  }
}
function render() {
  const paid=rows.filter(v=>v.status==='Paid');
  const sum=list=>list.reduce((total,v)=>total+Math.round(v.amount*100),0);
  $('balance').textContent=money((sum(rows)-sum(paid))/100);
  $('unpaid').textContent=count(rows.length-paid.length)+' unpaid';
  $('paid').textContent=money(sum(paid)/100);
  $('paidCount').textContent=count(paid.length)+' paid';
  $('total').textContent=money(sum(rows)/100);
  $('count').textContent=count(rows.length);
  const q=$('search').value.toLowerCase().trim();
  const matches=rows.filter(v=>(filter==='All'||filter===v.status) &&
    [v.client,v.description,v.id].some(value=>value.toLowerCase().includes(q)));
  $('empty').hidden=!!rows.length;
  $('none').hidden=!rows.length||!!matches.length;
  $('rows').replaceChildren();
  for (const v of matches) {
    const row=element('div',undefined,'row');
    const client=element('div');
    const detail=element('small',(v.source==='MCP'?'MCP · ':'')+v.description);
    detail.title=v.description;
    client.append(element('b',v.client),detail);
    const badge=element('div');
    badge.append(statusTag(v));
    const actions=element('div',undefined,'actions');
    const editButton=element('button','Edit');
    editButton.onclick=()=>edit(v);
    const link=element('a','View','button');
    link.href='/?invoice='+v.id;
    link.target='_blank';
    link.rel='noopener';
    actions.append(editButton,link);
    row.append(client,element('span',date(v.due)),badge,element('b',money(v.amount)),actions);
    $('rows').append(row);
  }
}
function setFilter(next) {
  filter=next;
  for (const button of document.querySelectorAll('[data-filter]'))
    button.setAttribute('aria-pressed',String(filter===button.dataset.filter));
  render();
}
async function load(manual=false,background=false) {
  if (background && refreshing) return;
  refreshing=true;
  const current=++sequence;
  try {
    const data=await api('/api/invoices');
    if (current!==sequence) return;
    error('');
    if (manual || JSON.stringify(data)!==JSON.stringify(rows) || !$('balance').dataset.ready) {
      rows=data;
      render();
      $('balance').dataset.ready='true';
    }
    if (manual) notify('Invoices refreshed');
  } catch(e) {
    if (current===sequence) {
      const note=$('balance').dataset.ready?' Showing the last saved list.':'';
      error(e.message+note);
    }
  } finally {
    if (current===sequence) refreshing=false;
  }
}
function edit(invoice) {
  editing=invoice;
  $('title').textContent=invoice?'Edit invoice':'New invoice';
  $('form').reset();
  if (invoice) for (const field of ['client','description','amount','due','status'])
    $('form').elements[field].value=invoice[field];
  $('formmsg').textContent='';
  $('editor').showModal();
  $('form').elements.client.focus();
}
async function save(event) {
  event.preventDefault();
  if ($('save').disabled) return;
  const data=Object.fromEntries(new FormData(event.target));
  data.amount=Number(data.amount);
  if (editing) data.revision=editing.revision;
  $('save').disabled=true;
  try {
    await api('/api/invoices'+(editing?'/'+editing.id:''),editing?'PUT':'POST',data);
    $('editor').close();
    $('search').value='';
    setFilter('All');
    await load();
    notify('Invoice saved');
  } catch (e) { $('formmsg').textContent=e.message; }
  finally { $('save').disabled=false; }
}
async function sample() {
  $('example').disabled=true;
  const rpc=(id,method,params={})=>api(endpoint,'POST',{jsonrpc:'2.0',id,method,params});
  try {
    const init=await rpc(1,'initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'InvoiceFlow sample',version:'1'},capabilities:{}});
    if (!init.result?.capabilities?.tools) throw Error('MCP initialization failed.');
    await rpc(undefined,'notifications/initialized');
    const list=await rpc(2,'tools/list');
    if (!list.result?.tools.some(tool=>tool.name==='create_invoice')) throw Error('MCP tool unavailable.');
    const response=await rpc(3,'tools/call',{name:'create_invoice',arguments:{
      client:'Sample Studio',description:'Brand identity design',amount:12500,due:'2027-01-15'
    }});
    if (!response.result || response.result.isError) throw Error('Sample failed. Refresh before retrying.');
    $('search').value='';
    setFilter('All');
    await load();
    notify('Sample created through MCP');
  } catch (e) { error(e.message); }
  finally { $('example').disabled=false; }
}
async function showPublic() {
  try {
    const v=await api('/api/public/'+encodeURIComponent(id));
    const section=$('public');
    document.title='Invoice · '+v.client;
    const header=element('div',undefined,'bar');
    header.append(element('h1','Invoice'),statusTag(v));
    const actions=element('div',undefined,'actions');
    const share=element('button','Copy client link');
    share.onclick=()=>copy(location.origin+'/?invoice='+v.id,share);
    const printButton=element('button','Print / Save PDF','primary');
    printButton.onclick=()=>window.print();
    actions.append(share,printButton);
    section.append(header,element('small','INV-'+v.id.slice(0,8).toUpperCase()),element('hr'),
      element('small','Billed to'),element('h2',v.client),element('p',v.description),
      element('hr'),element('small','Invoice total'),element('strong',money(v.amount)),
      element('p','Due '+date(v.due)),actions);
    section.hidden=false;
  } catch(e) { error(e.message); }
}
function dashboard() {
  const supplied=new URLSearchParams(location.hash.slice(1)).get('workspace');
  const valid=value=>/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
  if (supplied && !valid(supplied)) return error('Invalid workspace link. Check the full URL.');
  let last;
  try { last=localStorage.getItem('invoiceflow'); } catch {}
  key=supplied||(valid(last)?last:crypto.randomUUID());
  try { localStorage.setItem('invoiceflow',key); } catch {}
  const workspace=location.origin+'/#workspace='+key;
  history.replaceState(null,'',workspace);
  endpoint=location.origin+'/claude/'+key;
  $('url').value=endpoint;
  $('dashboard').hidden=$('connect').hidden=false;
  for (let i=0;i<23;i++) {
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d','M '+(i*6-42)+' 175 C 135 '+(113-i*4)+' 100 '+(92+i*4)+' 210 '+(i*5-21));
    path.setAttribute('stroke','#a3edbd');
    path.setAttribute('fill','none');
    $('waves').append(path);
  }
  for (const button of document.querySelectorAll('[data-filter]')) button.onclick=()=>setFilter(button.dataset.filter);
  for (const button of document.querySelectorAll('.close,.cancel')) button.onclick=()=>button.closest('dialog').close();
  $('search').oninput=render;
  $('refresh').onclick=()=>load(true);
  $('new').onclick=()=>edit();
  $('form').onsubmit=save;
  $('connect').onclick=()=>$('setup').showModal();
  $('copy').onclick=()=>copy(endpoint,$('copy'));
  $('copyPrompt').onclick=()=>copy($('prompt').value,$('copyPrompt'));
  $('bookmark').onclick=()=>copy(workspace,$('bookmark'));
  $('example').onclick=sample;
  const refresh=()=>{if (!document.hidden && !$('editor').open) load(false,true);};
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('focus',refresh);
  window.addEventListener('online',()=>load());
  window.addEventListener('hashchange',()=>location.reload());
  setInterval(refresh,15000);
  load();
}
if (id!==null) showPublic(); else dashboard();
