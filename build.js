import {mkdir, readFile, writeFile, cp} from 'node:fs/promises';
const read = path => readFile(path, 'utf8');
await mkdir('dist/server', {recursive:true});
await mkdir('dist/.openai', {recursive:true});
const assets = {};
for (const name of ['index.html','app.js','style.css']) assets[name] = await read('public/'+name);
await writeFile('dist/server/index.js',
  'const assets = '+JSON.stringify(assets)+';\n'+await read('worker.js'));
await cp('.openai/hosting.json','dist/.openai/hosting.json');
await cp('drizzle','dist/.openai/drizzle',{recursive:true});
