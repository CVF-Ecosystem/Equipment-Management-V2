const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const origin = 'http://127.0.0.1:32123';
const url = origin + '/flow/index.html';
let handle;
const self = { location:{origin}, addEventListener(name, handler){
  assert.equal(name,'fetch'); handle=handler;
}};
const failure = new Response('service unavailable',{status:503});
vm.runInNewContext(fs.readFileSync('platform/b3/web/shell/reconnect.js','utf8'),
  {URL, Response, self, fetch:async()=>failure});
const request={method:'GET',mode:'navigate',url};
for (const change of [{method:'POST'},{mode:'cors'},{url:url+'?x=1'},
  {url:origin+'/v2/session'},{url:origin+'/flow/script.js'},{url:origin+'/offline/index.html'},
  {url:url.replace('32123','32124')}]){
  handle({request:{...request,...change},respondWith(){assert.fail('Unexpected interception');}});
}
let response;
handle({request, respondWith(value){response=value;}});
assert.ok(response);
response.then(value=>{assert.equal(value,failure);console.log('D11 route exclusions and HTTP 503 preserved');});
