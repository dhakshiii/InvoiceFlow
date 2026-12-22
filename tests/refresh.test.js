import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const script=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
function browser(fetch) {
  const elements=new Map(),events={},intervals=[];
  const element=()=>({dataset:{},append(){},setAttribute(){},replaceChildren(){},value:'',hidden:true});
  function get(id) {
    if (!elements.has(id)) elements.set(id,element());
    return elements.get(id);
  }
  const context={
    fetch, AbortController, URLSearchParams, crypto,
    location:{origin:'https://demo.test',hash:'',search:''},
    document:{getElementById:get,createElement:element,createElementNS:element,
      querySelectorAll:()=>[],addEventListener(){}},
    window:{addEventListener:(k,f)=>{events[k]=f;}},
    history:{replaceState(){}},setInterval:f=>intervals.push(f),
    setTimeout:(f,ms)=>{if (ms<3000) queueMicrotask(f);},clearTimeout(){}
  };
  vm.runInNewContext(script,context);
  return {get,events,poll:intervals[0],api:context.api};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const example={client:'Test',amount:25000,description:'Mobile app',id:'1',status:'Unpaid',due:'2027-01-20'};
test('network drop then 503 recovers without a warning or duplicate background calls',async()=>{
  let calls=0;
  const app=browser(async()=>{
    calls++;
    if (calls===1) throw new TypeError('Failed to fetch');
    if (calls===2) return new Response('Unavailable',{status:503});
    return Response.json([example]);
  });
  app.poll();
  app.events.focus();
  await settle();
  assert.equal(calls,3);
  assert.equal(app.get('error').hidden,true);
  assert.equal(app.get('count').textContent,'1 invoice');
});
test('a longer outage keeps existing rows and refreshes on reconnect',async()=>{
  let down=false;
  const app=browser(async()=>{
    if (down) throw new TypeError('Failed to fetch');
    return Response.json([example]);
  });
  await settle();
  down=true;
  app.poll();
  await settle();
  assert.equal(app.get('count').textContent,'1 invoice');
  assert.match(app.get('error').textContent,/last saved list/);
  down=false;
  await app.events.online();
  assert.equal(app.get('error').hidden,true);
});
test('failed saves and rejected requests are never automatically replayed',async()=>{
  let calls=0;
  const app=browser(async(path,{method})=>{
    calls++;
    if (method!=='GET') throw new TypeError('Failed to fetch');
    return Response.json({error:'Access denied'},{status:401});
  });
  await settle();
  assert.equal(calls,1);
  assert.equal(app.get('error').textContent,'Access denied');
  await assert.rejects(app.api('/api/invoices','POST',example),/confirm the save/);
  assert.equal(calls,2);
});
