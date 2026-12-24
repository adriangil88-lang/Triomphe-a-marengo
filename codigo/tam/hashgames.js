const fs=require('fs');const Game=require('./engine.js');globalThis.TAMGame=Game;globalThis.window=globalThis;const AIm=require('./ai.js');const D=require('./data.json');const crypto=require('crypto');
const params=JSON.parse(fs.readFileSync('shipped_params.json'));
(async()=>{const hs=[];for(let i=0;i<+process.argv[2];i++){{let a=(i*7919+13)>>>0;Math.random=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}const lv=['hard','medium','easy'][i%3];const A=new AIm.AI('A',params,{level:lv,learn:false,seed:i}),F=new AIm.AI('F',params,{level:lv,learn:false,seed:i+99});const g=Game.create(D,{seed:7000+i},{A,F});let n=0;while(!g.s.over&&n++<60){const ai=g.s.side==='A'?A:F;await ai.playTurn(g);if(g.s.over)break;await g.endTurn();}
hs.push(crypto.createHash('md5').update(JSON.stringify(g.s)).digest('hex').slice(0,8));}
console.log(crypto.createHash('md5').update(hs.join()).digest('hex'),hs.length);})();
