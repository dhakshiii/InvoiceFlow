import {createServer} from 'node:http';
import {database} from './database.js';
import './build.js';
const {default:app} = await import('./dist/server/index.js');
const DB = database(process.env.DB_PATH || 'invoiceflow-v2.db');
const port = Number(process.env.PORT || 3000);
createServer(async (req,res) => {
  try {
    const origin = 'http://'+req.headers.host;
    const request = new Request(new URL(req.url,origin), {
      method:req.method, headers:req.headers,
      ...(['GET','HEAD'].includes(req.method)?{}:{body:req,duplex:'half'})
    });
    const response = await app.fetch(request,{DB});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(400).end();
  }
}).listen(port,'0.0.0.0',()=>console.log('InvoiceFlow listening on '+port));
