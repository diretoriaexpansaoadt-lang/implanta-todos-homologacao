const testPassword = require('node:crypto').randomBytes(24).toString('hex');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'implanta-roadmaps-'));
  const port = 18769;
  const base = `http://127.0.0.1:${port}`;
  let server;
  const start = async () => {
    server = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
      env: { ...process.env, NODE_ENV:'development', BOOTSTRAP_ADMIN_PASSWORD:testPassword, DEV_FRANCHISEE_PASSWORD:testPassword, DEV_ACCOUNTING_PASSWORD:testPassword, DATA_DIR:dir, UPLOAD_DIR:path.join(dir,'uploads'), PORT:String(port), DATABASE_URL:'', STORAGE_DRIVER:'local', SESSION_SECRET:require('node:crypto').randomBytes(32).toString('hex') }, stdio:'ignore',
    });
    for (let i=0;i<100;i++) {
      try { if ((await fetch(base+'/health')).ok) return; } catch {}
      await new Promise(resolve => setTimeout(resolve,100));
    }
    throw new Error('Servidor não iniciou');
  };
  const stop = async () => {
    if (!server || server.exitCode !== null) return;
    const done = new Promise(resolve => server.once('exit', resolve));
    server.kill();
    await done;
  };
  const login = async (email, password) => {
    const res = await fetch(base+'/api/auth/login', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({email,password}) });
    assert.equal(res.status,200);
    const body = await res.json();
    return { 'content-type':'application/json', cookie:res.headers.getSetCookie().map(v=>v.split(';')[0]).join('; '), 'x-csrf-token':body.csrfToken };
  };
  const getState = async headers => (await fetch(base+'/api/state',{headers})).json();
  const getRoadmap = (headers, unitId) => fetch(`${base}/api/implementation-roadmaps?unitId=${encodeURIComponent(unitId)}`,{headers});
  const putRoadmap = (headers, unitId, body) => fetch(`${base}/api/implementation-roadmaps?unitId=${encodeURIComponent(unitId)}`,{method:'PUT',headers,body:JSON.stringify(body)});
  try {
    await start();
    const admin = await login('admin@local',testPassword);
    const owner = await login('franqueado@local',testPassword);
    const accounting = await login('contabilidade@local',testPassword);
    let state = await getState(admin);
    const unitId = state.units[0].id;
    const otherId = 'test-unit-2';
    const setup = await fetch(base+'/api/state',{method:'POST',headers:admin,body:JSON.stringify({...state,units:[...state.units,{id:otherId,name:'Outra unidade',active:true}],expectedExportedAt:state.exportedAt})});
    assert.equal(setup.status,200);
    assert.equal((await getRoadmap({},unitId)).status,401);
    assert.equal((await getRoadmap(owner,otherId)).status,403);
    assert.equal((await getRoadmap(accounting,unitId)).status,403);
    const initial = await (await getRoadmap(owner,unitId)).json();
    assert.deepEqual(initial,{unitId,version:0,steps:null,archived:false});
    const steps = [
      {id:'etapa-1',title:'Solicitar quadro societário',category:'Documentos',phase:'Inicial',status:'A fazer',essential:true,order:0,dependencies:[],notes:''},
      {id:'etapa-2',title:'Solicitar e-mails',category:'Documentos',phase:'Inicial',status:'Em andamento',essential:false,order:1,dependencies:['etapa-1'],notes:'Verificar'}
    ];
    const payload = {expectedVersion:0,steps};
    const noCsrf = {...owner}; delete noCsrf['x-csrf-token'];
    assert.equal((await putRoadmap(noCsrf,unitId,payload)).status,403);
    assert.equal((await putRoadmap(owner,otherId,payload)).status,403);
    assert.equal((await putRoadmap(owner,unitId,{expectedVersion:0,steps:[{...steps[0],dependencies:['inexistente']}]})).status,400);
    assert.equal((await putRoadmap(owner,unitId,{expectedVersion:0,steps:[steps[0],steps[0]]})).status,400);
    const savedResponse = await putRoadmap(owner,unitId,payload);
    assert.equal(savedResponse.status,200);
    const saved = await savedResponse.json();
    assert.equal(saved.version,1);
    assert.deepEqual(saved.steps,steps);
    assert.ok(saved.previousExportedAt && saved.exportedAt && saved.previousExportedAt !== saved.exportedAt);
    assert.equal((await putRoadmap(admin,unitId,payload)).status,409);
    assert.equal((await putRoadmap(admin,otherId,payload)).status,200);
    state = await getState(admin);
    assert.equal(Object.hasOwn(state,'implementationRoadmaps'),false);
    const spoof = await fetch(base+'/api/state',{method:'POST',headers:admin,body:JSON.stringify({...state,implementationRoadmaps:{},expectedExportedAt:state.exportedAt})});
    assert.equal(spoof.status,200);
    assert.deepEqual((await (await getRoadmap(admin,unitId)).json()).steps,steps);
    await stop();
    await start();
    const reauthenticated = await login('admin@local',testPassword);
    assert.deepEqual((await (await getRoadmap(reauthenticated,unitId)).json()).steps,steps);
    assert.deepEqual((await (await getRoadmap(reauthenticated,otherId)).json()).steps,steps);
    state = await getState(reauthenticated);
    const checklist = {...state.checklist};
    for (const item of state.items) checklist[`${unitId}::${item.id || item.linha || item.item}`] = {done:true};
    const units = state.units.map(unit => unit.id === unitId ? {...unit,implementationArchivedAt:new Date().toISOString()} : unit);
    const archive = await fetch(base+'/api/state',{method:'POST',headers:reauthenticated,body:JSON.stringify({...state,checklist,units,expectedExportedAt:state.exportedAt})});
    assert.equal(archive.status,200);
    assert.equal((await (await getRoadmap(reauthenticated,unitId)).json()).archived,true);
    assert.equal((await putRoadmap(reauthenticated,unitId,{expectedVersion:1,steps})).status,403);
    console.log('PASS: roteiro isolado, acesso por unidade, CSRF, versões, validação, persistência e arquivamento');
  } finally {
    await stop();
    rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
