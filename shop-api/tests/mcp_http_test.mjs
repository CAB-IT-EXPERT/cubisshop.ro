// Called only by the disposable local CRM integration suite.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';

export async function connect(base,key,redirect_uri,auth='none') {
  const resource=base+'mcp.php';
  assert.match(resource,/^http:\/\/127\.0\.0\.1:\d+\/shop-api\/mcp.php$/);
  const post=async(route,body,headers={})=>fetch(resource+'?route='+route,{method:'POST',redirect:'manual',body,headers});
  const reg=await post('register',JSON.stringify({redirect_uris:[redirect_uri],token_endpoint_auth_method:auth}),{'Content-Type':'application/json'});
  assert.equal(reg.status,201);
  const {client_id,client_secret}=await reg.json();
  const code_verifier=randomBytes(32).toString('base64url');
  const code_challenge=createHash('sha256').update(code_verifier).digest('base64url');
  const qs=new URLSearchParams({resource,client_id,redirect_uri,response_type:'code',code_challenge,code_challenge_method:'S256',scope:'cubis',state:'test value'});
  const consent=await fetch(resource+'?route=authorize&'+qs);
  assert.equal(consent.status,200);
  const cookie=consent.headers.get('set-cookie').split(';')[0];
  const csrf=(await consent.text()).match(/name="csrf" value="([^"]+)"/)[1];
  const decision=await post('authorize&'+qs,new URLSearchParams({decision:'approve',key,csrf}),{Cookie:cookie,Origin:new URL(base).origin});
  assert.equal(decision.status,303);
  const url=new URL(decision.headers.get('location'));
  assert.equal(url.origin+url.pathname,redirect_uri);
  assert.equal(url.searchParams.get('iss'),new URL(base).origin);
  assert.equal(url.searchParams.get('state'),'test value');
  assert.ok(!url.href.includes(key));
  const code=url.searchParams.get('code');
  const exchange=(params,route='token')=>post(route,new URLSearchParams({client_id,...(auth==='client_secret_post'?{client_secret}:{}),...params}),
    auth==='client_secret_basic'?{Authorization:'Basic '+Buffer.from(client_id+':'+client_secret).toString('base64')}:{});
  const grant={grant_type:'authorization_code',code,code_verifier,redirect_uri,resource};
  assert.equal((await exchange({...grant,code_verifier:'a'.repeat(43)})).status,400);
  const response=await exchange(grant);
  assert.equal(response.status,200);
  assert.equal((await exchange(grant)).status,400);
  const pair=await response.json();
  assert.ok(!JSON.stringify(pair).includes(key));
  const refresh={grant_type:'refresh_token',refresh_token:pair.refresh_token,resource};
  const renewed=await exchange(refresh);
  assert.equal(renewed.status,200);
  assert.equal((await exchange(refresh)).status,400);
  const tokens=await renewed.json();
  const revoke=()=>exchange({token:tokens.refresh_token},'revoke');
  return {rpc:client(base,tokens.access_token),revoke};
}

function client(base,key) {
  return async(method,params={},expected=200)=>{
    const notice=method.startsWith('notifications/');
    const response=await fetch(base+'mcp.php',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',
      Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',...notice?{}:{id:5},method,params})});
    assert.equal(response.status,expected,method+' HTTP '+response.status);
    if(notice)return;
    const envelope=await response.json();
    if(expected===200) assert.equal(envelope.id,5);
    return envelope;
  };
}

export async function checkMcpGallery({base,create,product,images}) {
  const key=await create(['createProduct','getProduct','manageProductImages'],'MCP fotografii');
  const {rpc,revoke}=await connect(base,key.secret,'https://claude.ai/api/mcp/auth_callback','client_secret_basic');
  const call=async(name,args)=>{
    const response=await rpc('tools/call',{name,arguments:args});
    assert.equal(response.result.isError,false,response.result.content[0].text.slice(0,160));
    return JSON.parse(response.result.content[0].text);
  };
  const data={...product,sku:'QA-MCP-OPTIUNI',name:'Set de probă MCP',images,variants:[
    {attribute:'Tip',value:'Frânare',price:119.99,image_indices:[0,1],primary_image_index:1},
    {attribute:'Tip',value:'Electronică',price:189.99,image_indices:[2,3],primary_image_index:3}
  ]};
  const denied=await rpc('tools/call',{name:'cubis_modifica',arguments:{operation:'createProduct',data:{...data,is_active:true}}});
  assert.equal(denied.result.isError,true);
  const {id}=await call('cubis_modifica',{operation:'createProduct',data});
  const draft=await call('cubis_citeste',{operation:'getProduct',params:{id}});
  assert.equal(+draft.is_active,0);
  assert.equal(draft.images.length,4);
  assert.equal(draft.variants.length,2);
  for (const [i,v] of draft.variants.entries()) {
    const expected=data.variants[i];
    assert.equal(v.value,expected.value);
    assert.equal(v.price,expected.price);
    assert.equal(v.primary_image_id,draft.images[expected.primary_image_index].id);
    assert.deepEqual(v.image_ids,[...expected.image_indices].reverse().map(n=>draft.images[n].id));
  }
  for(const [i,image] of draft.images.entries()) {
    assert.ok(image.url.startsWith(base+'uploads/products/'));
    const response=await fetch(image.url,{redirect:'error'});
    assert.equal(response.status,200);
    assert.equal(Buffer.from(await response.arrayBuffer()).toString('base64'),images[i].base64);
  }
  assert.equal((await revoke()).status,200);
  await rpc('tools/list',{},401);
  console.log('PASS MCP draft, four original photos, two independent variant covers, prices and publication denied');
}

export async function checkMcp({base,manage,create}){
  const init=await fetch(base+'mcp.php',{method:'POST'});
  assert.equal(init.status,401);
  assert.ok(init.headers.get('www-authenticate').includes('resource_metadata'));
  const server=await (await fetch(base+'mcp.php?route=issuer')).json();
  assert.equal(server.issuer,new URL(base).origin);
  const key=await create(['packingList'],'MCP local');
  const {rpc,revoke}=await connect(base,key.secret,'https://chatgpt.com/connector_platform_oauth_redirect');
  const primary=await rpc('initialize',{protocolVersion:'2025-06-18'});
  assert.equal(primary.result.protocolVersion,'2025-06-18');
  await rpc('notifications/initialized',{},202);
  const list=await rpc('tools/list');
  assert.deepEqual(list.result.tools.map(t=>t.name),['cubis_permisii','cubis_citeste']);
  assert.deepEqual((await client(base,key.secret)('tools/list')).result,list.result);
  const result=await rpc('tools/call',{name:'cubis_citeste',arguments:{operation:'packingList'}});
  assert.equal(result.result.isError,false);
  assert.ok(result.result.content[0].text.includes('QA-CASH'));
  assert.equal((await rpc('tools/call',{name:'cubis_modifica',arguments:{operation:'createProduct'}})).result.isError,true);
  assert.equal((await rpc('tools/call',{name:'cubis_citeste',arguments:{operation:'createProduct'}})).error.code,-32602);
  for (const operation of ['listNirs','dataReceipts','exportNir','copySecret']) {
    assert.equal((await rpc('tools/call',{name:'cubis_citeste',arguments:{operation}})).error.code,-32602);
  }
  await manage('pause',{id:key.id,revision:1});
  await rpc('tools/list',{},401);
  await manage('resume',{id:key.id,revision:2});
  await rpc('ping');
  assert.equal((await revoke()).status,200);
  await rpc('ping',{},401);
  await manage('revoke',{id:key.id,revision:3});
  const denied=await fetch(server.registration_endpoint,{method:'POST',body:JSON.stringify({redirect_uris:['https://example.invalid/']})});
  assert.equal(denied.status,400);
  console.log('PASS MCP OAuth/PKCE, callbacks, key pause, token rotation, revocation, tool scope enforcement');
}
