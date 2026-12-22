// Pass real Fetch requests to the local Worker without opening a network port.
import {createInterface} from 'node:readline';
import {database} from '../database.js';
import '../build.js';
const {default:worker}=await import('../dist/server/index.js');
const DB=database(':memory:');
for await (const line of createInterface({input:process.stdin})) {
  const {url,method,headers,body}=JSON.parse(line);
  const response=await worker.fetch(new Request(url,{method,headers,body:body||undefined}),{DB});
  console.log(JSON.stringify({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()}));
}
DB.close();
