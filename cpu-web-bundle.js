'use strict';

// The hosted game and the local CPU worker use the same tested battle engine.
// Only the transport changes. The worker bundle needs no Node modules, no
// sockets, and no private/server configuration.
function buildCpuBundle({server, bots, squads}) {
  const endImports = '/* END PORTABLE IMPORTS */';
  const startEngine = '/* BEGIN PORTABLE BATTLE */';
  const endEngine = '/* END PORTABLE BATTLE */';
  const i = server.indexOf(endImports), j = server.indexOf(startEngine), k = server.indexOf(endEngine);
  if (!(i > 0 && j > i && k > j)) throw new Error('CPU battle source markers are missing or out of order');
  const wrap = source => `(function(){const module={exports:{}};\n${source}\nreturn module.exports;})()`;
  const adapters = `
const require = (name) => {
  if (name === './bot-ai') return ${wrap(bots)};
  if (name === './squad-ai') return ${wrap(squads)};
  throw new Error('Unexpected local simulation dependency');
};
const randomUUID = () => Array.from(crypto.getRandomValues(new Uint32Array(4)),
  n => n.toString(16).padStart(8,'0')).join('');
let connectToBattle, localSocket;
const wss = {
  on(type, handler) {
    if (type === 'connection') connectToBattle = handler;
  }
};
class CpuSocket {
  constructor() { this.readyState=1; this.bufferedAmount=0; this.events=new Map(); }
  on(name, handler) { this.events.set(name, handler); }
  send(data) { if (this.readyState===1) self.postMessage(data); }
  close() {
    if (this.readyState===3) return;
    this.readyState=3;
    this.events.get('close')?.();
    self.postMessage({cpuTransport:'closed'});
  }
}
self.onmessage=({data})=>{
  if(typeof data!=='string'||data.length>2048)return;
  if(!localSocket){
    try{if(!['conquest-cpu','arena-practice'].includes(JSON.parse(data)?.mode))return}catch{return}
    localSocket=new CpuSocket();
    connectToBattle(localSocket);
  }
  if(localSocket.readyState===1)localSocket.events.get('message')?.(data);
};
`;
  return '"use strict";\n' + adapters + server.slice(0, i) + '\n' +
    server.slice(j + startEngine.length, k) +
    '\nself.postMessage({cpuTransport:"ready"});\n';
}

module.exports={buildCpuBundle};
