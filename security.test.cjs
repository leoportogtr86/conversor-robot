const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./src/index.ts');

test('local fake converter: auth, limits, safe output and upstream error', async (t) => {
  let called=0;
  const app = createApp(async code => {
    called++;
    if (code === 'fail') throw Error('internal-fixture');
    return '<b>fixture</b>';
  }, 'fixture-token');
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve => server.once('listening',resolve));
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port+'/api';
  const post=(code,auth=true)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer fixture-token'}:{})},body:JSON.stringify({code})});
  assert.equal((await post('example',false)).status,401);
  assert.equal((await post({})).status,400);
  assert.equal((await post('x'.repeat(13000))).status,400);
  const oversize=await post('x'.repeat(40000));
  assert.equal(oversize.status,413);
  assert.deepEqual(await oversize.json(),{error:'Corpo muito grande'});
  assert.equal(called,0);
  const res=await post('example');
  assert.equal(res.status,200);
  assert.match(res.headers.get('content-type'),/^text\/plain/);
  assert.equal(await res.text(),'<b>fixture</b>');
  const err=await post('fail');
  assert.equal(err.status,502);
  assert.doesNotMatch(await err.text(),/internal-fixture/);
});
