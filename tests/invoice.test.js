import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {database} from '../database.js';
import '../build.js';
const {default:worker}=await import('../dist/server/index.js');
const base='https://invoiceflow.test';
const key=crypto.randomUUID(),other=crypto.randomUUID();
const DB=database(':memory:');
const data={client:'ABC Technologies',description:'Website development',amount:15000,due:'2027-01-07'};
const api='/api/invoices';
function send(path,method='GET',body,workspace=key,headers={},db=DB) {
  return worker.fetch(new Request(base+path,{method,
    headers:{'content-type':'application/json','X-Workspace':workspace,...headers},
    body:typeof body==='string'?body:JSON.stringify(body)}),{DB:db});
}
async function rpc(method,params,id=1) {
  const response=await send('/claude/'+key,'POST',{jsonrpc:'2.0',method,params,id});
  assert.equal(response.status,200);
  const reply=await response.json();
  assert.equal(reply.id,id);
  return reply;
}
test('serves the dashboard, JavaScript and CSS',async()=>{
  for(const path of ['/','/app.js','/style.css']) {
    const r=await send(path);
    assert.equal(r.status,200);
    assert.ok((await r.text()).length>1000);
  }
});
test('MCP negotiates protocol and accepts initialized notification',async()=>{
  for(const protocolVersion of ['2025-03-26','2025-06-18','2025-11-25'])
    assert.equal((await rpc('initialize',{protocolVersion})).result.protocolVersion,protocolVersion);
  assert.equal((await send('/claude/'+key,'POST',{jsonrpc:'2.0',method:'notifications/initialized'})).status,202);
  assert.equal((await send('/claude/'+key)).status,405);
  assert.ok((await rpc('server/discover')).result.supportedVersions.includes('2026-07-28'));
});
test('MCP advertises exactly the two invoice tools and required fields',async()=>{
  const {tools}=(await rpc('tools/list')).result;
  assert.deepEqual(tools.map(t=>t.name),['create_invoice','list_invoices']);
  assert.deepEqual(tools[0].inputSchema.required,Object.keys(data));
});
test('MCP create → dashboard → edit → client link → MCP read',async()=>{
  const call=await rpc('tools/call',{name:'create_invoice',arguments:data});
  const saved=JSON.parse(call.result.content[0].text);
  const [first]=await (await send(api)).json();
  assert.equal(first.id,saved.id);
  assert.equal(first.status,'Unpaid');
  assert.equal(first.source,'MCP');
  assert.equal(saved.clientLink,base+'/?invoice='+first.id);
  const edit={...data,amount:16000.25,status:'Paid',revision:first.revision};
  const response=await send(api+'/'+first.id,'PUT',edit);
  assert.equal(response.status,200);
  const view=await (await send('/api/public/'+first.id,'GET',undefined,'')).json();
  assert.equal(view.amount,16000.25);
  assert.equal(view.status,'Paid');
  assert.ok(!('workspace' in view || 'revision' in view));
  const list=await rpc('tools/call',{name:'list_invoices',arguments:{}});
  assert.equal(JSON.parse(list.result.content[0].text)[0].amount,view.amount);
});
test('MCP refuses malformed invoices and unknown tools without saving',async()=>{
  const count=(await (await send(api)).json()).length;
  const invalid=await rpc('tools/call',{name:'create_invoice',arguments:{...data,due:'2027-02-29'}});
  assert.equal(invalid.result.isError,true);
  assert.equal((await rpc('tools/call',{name:'delete_invoice'})).error.code,-32602);
  assert.equal((await (await send(api)).json()).length,count);
});
test('workspace links isolate records and reject cross-workspace updates',async()=>{
  const [row]=await (await send(api)).json();
  assert.deepEqual(await (await send(api,'GET',undefined,other)).json(),[]);
  assert.equal((await send(api+'/'+row.id,'PUT',{...data,revision:1},other)).status,404);
  assert.equal((await send(api,'GET',undefined,'')).status,401);
  assert.equal((await send('/claude/bad','POST',{})).status,404);
});
test('optimistic revisions prevent overwriting a newer edit',async()=>{
  const row=await (await send(api,'POST',data)).json();
  const input={...data,revision:1};
  assert.equal((await send(api+'/'+row.id,'PUT',input)).status,200);
  assert.equal((await send(api+'/'+row.id,'PUT',input)).status,409);
});
test('invalid fields, unsafe amounts and impossible dates return 400',async()=>{
  for(const invalid of [{amount:0},{amount:1.005},{amount:1e9},{amount:'1'},{client:' '},
    {description:'x'.repeat(1001)},{status:'Pending'},{due:'2027-04-31'},{due:'2027-13-01'},{workspace:other}])
    assert.equal((await send(api,'POST',{...data,...invalid})).status,400);
});
test('integer paise, whitespace trimming and leap years',async()=>{
  const row=await (await send(api,'POST',{...data,client:'  Z  ',amount:0.29,due:'2028-02-29'})).json();
  assert.equal(row.client,'Z');
  assert.equal(row.amount,0.29);
});
test('request size, JSON errors and untrusted browser origins',async()=>{
  assert.equal((await send(api,'POST','{')).status,400);
  assert.equal((await send(api,'POST',' '.repeat(65537))).status,400);
  assert.equal((await send('/claude/'+key,'POST',{},key,{Origin:'https://untrusted.test'})).status,403);
  assert.equal((await send('/api/public/'+crypto.randomUUID())).status,404);
});
test('saved rows survive database close and reopen',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'invoiceflow-'));
  const file=join(dir,'demo.db');
  let db=database(file);
  try {
    const row=await (await send(api,'POST',data,key,{},db)).json();
    db.close();
    db=database(file);
    assert.equal((await (await send(api,'GET',undefined,key,{},db)).json())[0].id,row.id);
  } finally { db.close(); rmSync(dir,{recursive:true}); }
});
