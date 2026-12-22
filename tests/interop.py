"""Optional integration test using the official MCP Python SDK and a running app."""
import asyncio
import json
import sys
from pathlib import Path
import uuid
import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

async def main():
    if '--offline' in sys.argv:
        proc=await asyncio.create_subprocess_exec('node',str(Path(__file__).with_name('bridge.js')),
            stdin=asyncio.subprocess.PIPE,stdout=asyncio.subprocess.PIPE)
        lock=asyncio.Lock()
        async def bridge(req):
            async with lock:
                data=dict(url=str(req.url),method=req.method,headers=dict(req.headers),body=(await req.aread()).decode())
                proc.stdin.write((json.dumps(data)+'\n').encode())
                await proc.stdin.drain()
                result=json.loads(await proc.stdout.readline())
                return httpx.Response(result['status'],headers=result['headers'],content=result['body'])
        try:
            async with httpx.AsyncClient(transport=httpx.MockTransport(bridge),base_url='https://invoiceflow.test') as http:
                await exercise('https://invoiceflow.test',http)
        finally:
            proc.stdin.close()
            await proc.wait()
        return
    base = (sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3000').rstrip('/')
    async with httpx.AsyncClient(base_url=base) as http:
        await exercise(base,http)

async def exercise(base,http):
    workspace = str(uuid.uuid4())
    headers = {'X-Workspace':workspace}
    args = dict(client='ABC Technologies',description='Website development',amount=15000,due='2027-01-07')
    async with streamable_http_client(base+'/claude/'+workspace,http_client=http) as (read,write,_):
        async with ClientSession(read,write) as session:
            init = await session.initialize()
            print(init.serverInfo.name,init.protocolVersion)
            tools = await session.list_tools()
            assert {t.name for t in tools.tools} == {'create_invoice','list_invoices'}
            created = await session.call_tool('create_invoice',args)
            assert not created.isError, created
            row = json.loads(created.content[0].text)
            print('Created',row['id'],row['amount'])
            assert (await http.get('/api/invoices',headers=headers)).json()[0]['id']==row['id']
            args.update(amount=16000,status='Paid',revision=row['revision'])
            response = await http.put('/api/invoices/'+row['id'],headers=headers,json=args)
            response.raise_for_status()
            client = (await http.get('/api/public/'+row['id'])).json()
            assert client['amount']==16000 and client['status']=='Paid'
            listed = await session.call_tool('list_invoices',{})
            assert json.loads(listed.content[0].text)[0]['amount']==16000
            print('Edited invoice verified through client view and MCP')
if __name__=='__main__':
    asyncio.run(main())
