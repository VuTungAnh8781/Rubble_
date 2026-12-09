(()=>{
'use strict';
const CELL=7, WALLT=2, N=7;                    // 7x7 rooms, 7-tile corridors, 2-tile walls
const T=16, W=63, H=63, VW=384, VH=240, WH=10;           // tile, map size, view size, wall height
const REACH=16, BASE_DMG=20;          // 100% weapon damage
const FLOOR=0, RUIN=1, BUILT=2, BORDER=3, HQT=4, MINE=5;
const BUSH_PAIRS=14, STEALTH_CD=1.2;             // mirrored bush clumps (2x2, 1x3, 2x3); seconds revealed after attacking or being hit
const MINE_HP=200, MINE_RESPAWN=60, MINES_N=8, MINE_LOCK=8;          // mirrored 1x1 bushes; seconds revealed after attacking or being hit
const HP_RUIN=120, HP_BUILT=30;               // natural walls are tough, placed bricks are quick cover
const ROLES=[
  {id:'red',element:'fire',name:'TANK',color:'Red',hex:'#e8584a',coat:'#a3362f',hp:225,speed:56,mult:1,pace:'Slow',dmg:'Standard'},
  {id:'yellow',element:'lightning',name:'DPS',color:'Yellow',hex:'#f2c53d',coat:'#a9851f',hp:150,speed:70,mult:1.15,pace:'Medium',dmg:'+15%'},
  {id:'green',element:'wind',name:'SCOUT',color:'Green',hex:'#35c978',coat:'#1f7a49',hp:180,speed:86,mult:1,pace:'Fastest',dmg:'Balanced'}];
// VFX palette per element: core (brightest), mid, edge
const ELEMENTS={
  fire:{core:'#ffe27a',mid:'#ff8a2a',edge:'#e23d1c'},
  lightning:{core:'#ffffff',mid:'#ffe83d',edge:'#d9a411'},
  wind:{core:'#d6ffe6',mid:'#3fe08a',edge:'#129a5c'}};
// Hook for future elemental counters. Targets carry `element` (null today);
// add entries such as COUNTERS.fire={wind:1.25} to make them matter.
const COUNTERS={};
const elementMult=(attack,target)=>(COUNTERS[attack]&&COUNTERS[attack][target])||1;
const DASH_DIST=2*T, DASH_SPEED=240, DASH_CD=3, DASH_TAKEN=0.8;
// range in pixels (16 = 1 tile), measured to the target's centre; pct is share of BASE_DMG
// style: arc (sweep), claw, punch / thrust (straight line); kb = knockback px; pull = drag toward player
const RANGED=0.9;                                   // -10% base damage for every ranged weapon
const FIST={name:'BARE HANDS',range:T,pct:.5,cd:.23,arc:110,style:'punch'};
const WEAPONS=[
  {name:'SHORT SWORD',range:1.2*T,pct:1,   cd:.17,style:'arc',arc:100},
  {name:'GAUNTLETS',  range:1.0*T,pct:1,   cd:.16,style:'punch',kb:10},
  {name:'CLAWS',      range:1.1*T,pct:.55, cd:.24,style:'claw',arc:80,hits:2},
  {name:'GREATSWORD', range:1.8*T,pct:1.8, cd:.53,style:'arc',arc:160,heavy:true},
  {name:'SCYTHE',     range:2.0*T,pct:1.2, cd:.41,style:'arc',arc:180,pull:9},
  {name:'SPEAR',      range:2.2*T,pct:1.2, cd:.32,style:'thrust',kb:14},
  {name:'STAFF',      range:2.0*T,pct:1,   cd:.25,style:'thrust',
     combo:[{style:'thrust',pct:1,cd:.23},{style:'arc',arc:160,pct:1.2,cd:.37,kb:14,radial:true}]},
  {name:'PISTOL',     range:Infinity,pct:RANGED*.5, cd:.15,shot:'bullet',speed:170,hit:4},
  {name:'CROSSBOW',   range:Infinity,pct:RANGED*2.2,cd:.90,shot:'bolt',speed:280,hit:6},
  {name:'MAGIC TOME', range:Infinity,pct:RANGED*1.2,cd:.50,shot:'orb',speed:170,hit:8}];
// gauntlets: every third punch is followed by a cone-shaped shockwave
const SHOCK={style:'arc',arc:100,range:2.7*T,pct:1.6,cd:.2,kb:20,heavy:true};
// claws: a pounce onto a target in front, once every 5 seconds
const LEAP_RANGE=4*T, POUNCE_CD=0;
let autoAim=true;
let role=ROLES[0];
const cv=document.getElementById('game'), ctx=cv.getContext('2d');
ctx.imageSmoothingEnabled=false;
const $=id=>document.getElementById(id);

/* ---------- helpers ---------- */
let seed=1;
const rnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
const ri=(a,b)=>a+Math.floor(rnd()*(b-a+1));
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const px=(g,c,x,y,w=1,h=1)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};

/* ---------- high-DPI crisp arcade font ---------- */
const SCALE=3;
function text(str,x,y,color,s=2,align='left'){
  str=String(str).toUpperCase();
  ctx.save();
  ctx.scale(1/SCALE,1/SCALE);
  const bx=Math.round(x*SCALE),by=Math.round(y*SCALE);
  const pxSize=Math.max(10,Math.round((s===1?12:s*11)*(SCALE/3)));
  ctx.font=`700 ${pxSize}px 'Silkscreen','Consolas','Courier New',monospace`;
  ctx.textBaseline='top';
  ctx.textAlign=align==='center'?'center':align==='right'?'right':'left';
  ctx.fillStyle='#000';
  for(const [ox,oy] of [[-1,0],[1,0],[0,-1],[0,1],[1,1],[2,2]])ctx.fillText(str,bx+ox,by+oy);
  ctx.fillStyle=color;
  ctx.fillText(str,bx,by);
  ctx.restore();
}

/* ---------- pixel art ---------- */
function sprite(rows,pal){
  const c=mk(rows[0].length,rows.length),g=c.getContext('2d');
  rows.forEach((r,y)=>[...r].forEach((ch,x)=>{if(pal[ch])px(g,pal[ch],x,y);}));
  return c;
}
const BODY=[
'....oooo....',
'...ohhhho...',
'..ohhhhhho..',
'..ohssssho..',
'..osesseso..',
'..ossssss o.',
'...orrrro...',
'..ojjrrjjo..',
'.ojjjjjjjjo.',
'.osojjjjoso.',
'..oobbbboo..',
'...ojjjjo...'];
const LEGS=[['...oppoppo..','...okkokko..'],['..oppo.oppo.','..okko.okko.'],['....oppppo..','....okkkko..']];
const BACK=BODY.map((r,i)=>i===3||i===4||i===5?'..ohhhhhho..':r);
function frames(pal){
  return {front:LEGS.map(l=>sprite(BODY.concat(l),pal)),back:LEGS.map(l=>sprite(BACK.concat(l),pal))};
}
const O='#17110e';
const HEROES={};
for(const r of ROLES)HEROES[r.id]=frames({o:O,h:r.hex,s:'#e8b48a',e:'#1b1b2a',r:'#eadfce',j:r.coat,b:'#2b211a',p:'#37445c',k:'#5a4332'});
const RAID=frames({o:O,h:'#5d3d70',s:'#9dbb6a',e:'#ff3b2f',r:'#4b4048',j:'#6e4a3a',b:'#c9a14a',p:'#3b3038',k:'#241c1c'});
const BRUTE=frames({o:O,h:'#6d6a72',s:'#c29a7a',e:'#ffd23b',r:'#a83c30',j:'#5b3050',b:'#1d1518',p:'#2f2a33',k:'#18131a'});

function floorTile(){
  const c=mk(T,T),g=c.getContext('2d');
  const base=['#4a4642','#47433f','#4d4843'][ri(0,2)];
  px(g,base,0,0,T,T);
  for(let i=0;i<22;i++)px(g,rnd()<.5?'#3f3b38':'#56514b',ri(0,15),ri(0,15));
  px(g,'#3a3633',0,15,16,1);px(g,'#3a3633',15,0,1,16);px(g,'#55504a',0,0,15,1);
  if(rnd()<.35){let x=ri(2,13),y=ri(1,5);for(let i=0;i<ri(5,11);i++){px(g,'#2b2826',x,y);px(g,'#5b564f',x+1,y);x=clamp(x+ri(-1,1),0,15);y=clamp(y+1,0,15);}}
  if(rnd()<.06){px(g,'#66703c',ri(2,12),ri(2,12),3,1);px(g,'#7a8446',ri(2,12),ri(2,12),1,2);}
  return c;
}
// 3/4 brick block: top face (16x16) above a front face (16xWH)
function wallTile(kind,dmg,v){
  const c=mk(T,T+WH),g=c.getContext('2d');
  const P={ruin:['#a8644a','#8c4f3b','#c07c5c','#6f3a2e','#51291f','#2e1914'],
           built:['#d59a4a','#b87c34','#f0bd66','#8f5a28','#6a3f1c','#35200e'],
           border:['#6b6670','#57525d','#807a86','#46414c','#332f39','#1d1a21']}[kind];
  const [top,top2,hi,face,face2,mortar]=P;
  px(g,top,0,0,16,16);
  for(let r=0;r<4;r++){const y=r*4,off=(r%2)*4;px(g,mortar,0,y+3,16,1);
    for(let x=off;x<16;x+=8)px(g,mortar,x,y,1,3);
    for(let x=off+1;x<16;x+=8){px(g,hi,x,y,Math.min(5,16-x),1);if(((x+r*3+v)%5)===0)px(g,top2,x,y+1,Math.min(6,16-x),2);}}
  px(g,face,0,16,16,WH);
  for(let r=0;r<2;r++){const y=16+r*5,off=r?4:0;px(g,mortar,0,y+4,16,1);
    for(let x=off;x<16;x+=8)px(g,mortar,x,y,1,4);px(g,face2,0,y+3,16,1);}
  px(g,hi,0,15,16,1);px(g,mortar,0,T+WH-1,16,1);
  if(kind==='built'){px(g,'#8f5a28',7,0,1,15);px(g,'#35200e',0,15,16,1);}   // loose, light stacking: these break easily
  if(kind==='ruin'&&v%3===0){px(g,'#7d4a2c',ri(1,10),ri(1,10),4,2);px(g,'#66703c',ri(1,12),ri(1,12),2,2);}
  const crack=(x,y,n)=>{for(let i=0;i<n;i++){px(g,'#170c09',x,y,1,2);x=clamp(x+ri(-1,1),1,14);y=clamp(y+2,0,T+WH-2);}};
  if(dmg>=1){crack(5,3,6);crack(11,14,5);}
  if(dmg>=2){crack(11,1,7);crack(3,12,6);px(g,'#170c09',7,7,3,3);px(g,'#170c09',9,19,4,3);}
  return c;
}
const PROPS=[
  g=>{px(g,O,3,4,10,11);px(g,'#8a4b2a',4,5,8,9);px(g,'#b5652f',5,5,2,9);px(g,'#4d2a1c',4,7,8,1);px(g,'#4d2a1c',4,11,8,1);px(g,'#6d3a22',4,3,8,2);},
  g=>{px(g,'#6d3a22',2,11,12,2);px(g,'#b5652f',3,10,5,1);px(g,'#8d8a86',9,6,1,7);px(g,'#8d8a86',11,8,3,1);px(g,'#7b5b48',3,12,4,3);px(g,'#9a6b52',4,12,2,1);px(g,'#5e5955',10,13,4,2);},
  g=>{px(g,O,2,8,12,6);px(g,'#7c4a2e',3,9,10,4);px(g,'#a4602f',3,9,6,1);px(g,'#2b3b44',5,6,6,3);px(g,'#4d6d7a',6,7,2,1);px(g,'#151210',3,13,3,2);px(g,'#151210',10,13,3,2);},
  g=>{px(g,'#8c4f3b',3,11,5,3);px(g,'#c07c5c',3,11,5,1);px(g,'#8c4f3b',9,9,4,3);px(g,'#6f3a2e',6,13,6,2);px(g,'#d8cfc0',12,13,2,1);},
  g=>{px(g,'#2a2522',3,7,10,7);px(g,'#161311',5,9,6,3);px(g,'#55504a',4,7,8,1);px(g,'#b5652f',12,12,2,2);}
];
const PROPIMG=PROPS.map(f=>{const c=mk(T,T);f(c.getContext('2d'));return c;});
function hqImg(flag,light,dark){
  const c=mk(32,46),g=c.getContext('2d');
  px(g,O,1,9,30,37);
  px(g,'#7d7a72',2,10,28,20);px(g,'#979389',3,11,26,3);px(g,'#625f59',2,28,28,2);
  px(g,'#55524d',2,30,28,15);px(g,'#6a665f',3,31,26,2);
  for(let x=4;x<28;x+=6){px(g,'#b9a982',x,40,5,4);px(g,'#8a7c5c',x,43,5,1);}
  px(g,O,10,33,12,12);px(g,dark,11,34,10,11);px(g,flag,12,35,8,2);px(g,'#17110e',15,37,2,8);
  px(g,O,4,34,5,3);px(g,light,5,35,3,1);px(g,O,23,34,5,3);px(g,light,24,35,3,1);
  px(g,O,9,16,14,10);px(g,dark,10,17,12,8);px(g,flag,12,19,8,4);px(g,light,14,20,4,2);
  px(g,'#c9c3b4',5,0,1,16);px(g,flag,6,0,9,6);px(g,light,6,0,9,1);
  for(const [x,y] of [[4,13],[26,13],[4,25],[26,25]])px(g,'#c9c3b4',x,y,2,2);
  return c;
}
const HQIMG={ally:hqImg('#3f8fd0','#a8e2ff','#1f4a70'),foe:hqImg('#c93d34','#ffb09a','#6a1f1c')};
const BRICKIMG=sprite(['oooooooo.','ohhhhhhoo','orrrrrrod','orrrrrrod','oooooooo.'],{o:O,h:'#f09a70',r:'#b85a3e',d:'#6f3a2e'});

const IPAL={o:O,s:'#dfe6ee',d:'#7d8794',w:'#a0673a',g:'#f0c34a',p:'#9a6bd6',c:'#7fe0ff',r:'#c8503c',k:'#e8b48a'};
const ICONS=[
 ['.........ooo','........osso','.......osso.','......osso..','.....osso...','..o.osso....','..ogosso....','...ogso.....','...oggo.....','..owoogo....','.owo..o.....','.oo.........'],
 ['............','..oooo......','.osssso.....','.osdsdsoo...','.osssssdso..','.odddddsso..','..oddddddo..','...orrrrro..','...orggrro..','...orrrrro..','....ooooo...','............'],
 ['.........oo.','........oso.','.....oooso..','....osoosoo.','..oosooso.so','.osooso.oso.','.so.oso.oso.','.o..so.oso..','...orrorro..','..orrrrro...','..orrrro....','...oooo.....'],
 ['........oooo','.......ossso','......osssdo','.....osssdo.','....osssdo..','.oogssddo...','.oggsddo....','..oggdo.....','..owggo.....','.owwoggo....','ogwo..oo....','.oo.........'],
 ['....ooooo...','..oosssssoo.','.osssddddsso','osdoo....owo','odo.....owo.','oo.....owo..','......owo...','.....owo....','....owo.....','...owo......','..ogo.......','..oo........'],
 ['.........ooo','........osso','......oosso.','......osso..','.......ogo..','......owoo..','.....owo....','....owo.....','...owo......','..owo.......','.owo........','.oo.........'],
 ['........ooo.','.......occco','.......ocsco','......ogcco.','......owgo..','.....owo....','....owo.....','...owo......','..ogo.......','.owo........','owo.........','oo..........'],
 ['............','............','.oooooooooo.','.osssssssso.','.odddddddddo','.oddddooooo.','.odddodo....','.owwoooo....','.owwo.......','owwo........','owwo........','oooo........'],
 ['....oo......','....owo.....','....sowo....','....s.owo...','....s..owo..','ooooooooodo.','ggwwwwwwwsso','ooooooooodo.','....s..owo..','....s.owo...','....sowo....','....owo.....'],
 ['..ooooooooo.','.oppppppppgo','.opppccpppgo','.oppccccppgo','.opccssccpgo','.oppccccppgo','.opppccpppgo','.oppppppppgo','.oppppppppgo','.ogggggggggo','.osssssssso.','..ooooooooo.']];
const ICONIMG=ICONS.map(r=>sprite(r,IPAL));
const FISTIMG=sprite(['............','...oooooo...','..okokokoo..','..okokokoko.','..okokokoko.','..okkkkkkko.','.okkoooookko','.okkkkkkokko','..okkkkkkko.','...okkkkko..','...ogggggo..','...ooooooo..'],IPAL);

// a glowing ore outcrop: 3/4 block, three damage stages
function mineImg(dm){
  const c=mk(T,T+WH),g=c.getContext('2d');
  px(g,O,2,9,12,17);px(g,O,3,7,10,2);px(g,O,5,6,6,1);
  px(g,'#5d6068',3,10,10,15);px(g,'#6f737c',4,8,8,3);px(g,'#7f848e',5,7,6,1);px(g,'#868b96',4,10,3,2);
  px(g,'#464850',3,19,10,6);px(g,'#3a3c43',3,24,10,1);
  px(g,O,4,2,4,8);px(g,'#7fe0ff',5,3,2,6);px(g,'#d8faff',5,3,1,3);px(g,'#4cb3d4',6,6,1,3);
  px(g,O,9,4,4,7);px(g,'#7fe0ff',10,5,2,5);px(g,'#d8faff',10,5,1,2);
  px(g,'#ffb347',4,14,3,2);px(g,'#ffd88a',4,14,1,1);px(g,'#ffb347',9,16,3,2);px(g,'#ffd88a',9,16,1,1);px(g,'#ffb347',6,21,2,2);
  if(dm>=1){px(g,O,7,12,1,3);px(g,O,8,15,1,3);px(g,O,6,18,2,1);}
  if(dm>=2){g.clearRect(9,2,4,9);px(g,'#5d6068',9,8,4,2);px(g,O,10,12,1,4);px(g,O,5,16,1,4);px(g,O,9,20,3,1);}
  return c;
}
const MINEIMG=[0,1,2].map(mineImg);
const RUBBLEIMG=(()=>{const c=mk(T,T),g=c.getContext('2d');
  px(g,'rgba(0,0,0,.25)',2,11,12,4);
  px(g,O,3,8,5,5);px(g,'#6f737c',4,8,3,4);px(g,O,8,9,5,4);px(g,'#5d6068',9,9,3,3);px(g,O,6,6,4,4);px(g,'#868b96',7,6,2,3);
  px(g,'#4cb3d4',4,12,1,1);px(g,'#7fe0ff',11,11,1,1);px(g,'#ffb347',7,11,1,1);return c;})();
// bush clumps are drawn per tile: a body behind whoever stands in it, plus a leafy fringe in front of their feet
function bushTile(mask,v){
  const c=mk(T,T),g=c.getContext('2d'),n=mask&1,e=mask&2,s=mask&4,w=mask&8;
  const x0=w?0:1,x1=e?T:T-1,y0=n?0:3,y1=s?T:T-2;
  px(g,O,x0,y0,x1-x0,y1-y0);
  const ix0=w?0:x0+1,ix1=e?T:x1-1,iy0=n?0:y0+1,iy1=s?T:y1-1;
  px(g,'#2f6b2d',ix0,iy0,ix1-ix0,iy1-iy0);
  for(let k=0;k<7;k++){const x=ix0+((k*5+v*3+mask)%Math.max(1,ix1-ix0-2)),y=iy0+((k*7+v*2+mask*3)%Math.max(1,iy1-iy0-1));
    px(g,'#3f8a3a',x,y,3,2);px(g,'#6cb24c',x,y,2,1);}
  if(!n)px(g,'#4f9a42',ix0,iy0,ix1-ix0,1);
  if(!s)px(g,'#1f4a20',ix0,iy1-1,ix1-ix0,1);
  return c;
}
const BUSHBODY=[0,1].map(v=>[...Array(16).keys()].map(m=>bushTile(m,v)));
const BUSHFRINGE=[0,1].map(v=>{const c=mk(T,T),g=c.getContext('2d');
  for(let x=0;x<T;x+=3){const h=2+((x*7+v*5)%3);px(g,O,x,T-h-1,3,h+1);px(g,(x/3)%2?'#2f6b2d':'#3f8a3a',x,T-h,3,h);px(g,'#6cb24c',x,T-h,1,1);}
  return c;});

let floors=[], wallImgs={};
function buildArt(){
  const kinds=[];for(let i=0;i<28;i++)kinds.push(floorTile());
  floors=[];for(let i=0;i<W*H;i++)floors.push(kinds[ri(0,kinds.length-1)]);
  for(const k of ['ruin','built','border']){wallImgs[k]=[];for(let d=0;d<3;d++){wallImgs[k][d]=[];for(let v=0;v<6;v++)wallImgs[k][d][v]=wallTile(k,d,v);}}
}

/* ---------- sound ---------- */
let ac=null,muted=false;
function beep(f,dur,type='square',vol=.05,slide=0){
  if(muted||!ac)return;
  const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;
  o.type=type;o.frequency.setValueAtTime(f,t);
  if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,f+slide),t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);
  o.connect(g).connect(ac.destination);o.start(t);o.stop(t+dur);
}
function audioOn(){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume();}catch(e){}}

/* ---------- world ---------- */
let G=null;
const idx=(x,y)=>y*W+x;
const inb=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
const solidT=(x,y)=>!inb(x,y)||G.map[idx(x,y)]!==FLOOR;
const cellX=c=>1+c*(CELL+WALLT);
const versus=()=>G.mode==='1v1'||G.mode==='3v3';

// 7x7 rooms-and-corridors maze, point-symmetric so neither base is favoured
function buildMap(){
  const map=new Uint8Array(W*H).fill(RUIN);
  for(let x=0;x<W;x++)map[idx(x,0)]=map[idx(x,H-1)]=BORDER;
  for(let y=0;y<H;y++)map[idx(0,y)]=map[idx(W-1,y)]=BORDER;
  const carve=(x,y,w,h)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)map[idx(i,j)]=FLOOR;};
  for(let cy=0;cy<N;cy++)for(let cx=0;cx<N;cx++)carve(cellX(cx),cellX(cy),CELL,CELL);
  const parent=[...Array(N*N).keys()],find=a=>parent[a]===a?a:(parent[a]=find(parent[a]));
  const edges=[];
  for(let cy=0;cy<N;cy++)for(let cx=0;cx<N;cx++){const a=cy*N+cx;if(cx<N-1)edges.push([a,a+1]);if(cy<N-1)edges.push([a,a+N]);}
  for(let i=edges.length-1;i>0;i--){const j=ri(0,i);[edges[i],edges[j]]=[edges[j],edges[i]];}
  const open=new Set(),key=(a,b)=>Math.min(a,b)+','+Math.max(a,b),mirror=a=>N*N-1-a;
  const join=(a,b)=>{open.add(key(a,b));parent[find(a)]=find(b);};
  for(const [a,b] of edges)if(find(a)!==find(b)){join(a,b);join(mirror(a),mirror(b));}
  for(const [a,b] of edges)if(!open.has(key(a,b))&&rnd()<.14){join(a,b);join(mirror(a),mirror(b));}
  for(const k of open){
    const [a,b]=k.split(',').map(Number),cx=a%N,cy=Math.floor(a/N);
    if(b===a+1)carve(cellX(cx)+CELL,cellX(cy),WALLT,CELL);else carve(cellX(cx),cellX(cy)+CELL,CELL,WALLT);
  }
  const sides=a=>[a%N<N-1&&open.has(key(a,a+1)),a%N>0&&open.has(key(a,a-1)),a+N<N*N&&open.has(key(a,a+N)),a-N>=0&&open.has(key(a,a-N))];
  return{map,sides};
}
// the doorways of an HQ room: where a defender lays bricks (2-tile gap left so friends can pass)
function chokepoints(team,sides){
  const cx=team?N-1:0,cy=team?0:N-1,[r,l,d,u]=sides(cy*N+cx),x0=cellX(cx),y0=cellX(cy),out=[];
  const add=(open,dx,dy)=>{
    if(!open)return;
    for(const k of [0,6,1,5,2]){
      const sx=dx?(dx>0?x0+CELL-1:x0):x0+k, sy=dy?(dy>0?y0+CELL-1:y0):y0+k;
      out.push({sx,sy,dx,dy,tx:sx+dx,ty:sy+dy,skip:0});
    }
  };
  add(r,1,0);add(l,-1,0);add(d,0,1);add(u,0,-1);
  return out;
}

function makeHero(id,team,r,bot,job){
  return{id,team,bot,job,role:r,element:r.element,x:0,y:0,hp:r.hp,max:r.hp,cd:0,swing:0,swingStyle:'punch',swingArc:110,aim:team?Math.PI*.75:-Math.PI/4,
    walk:0,moving:false,hurt:0,dead:0,inv:0,shield:0,regen:0,dash:null,dashCd:0,ghosts:[],weapon:-1,combo:0,comboT:0,follow:null,kb:null,bricks:5,brickT:0,exposed:0,tile:-1,gaunt:0,gauntT:0,pounceCd:0,
    brain:{target:null,react:0,err:0,strafe:1,strafeT:0,rolled:new Map(),retreat:false,stuckT:0,sx:0,sy:0,nudge:0,na:0,want:false,state:'idle'}};
}
function spawnPoint(h){
  const off=[[0,0],[1.6,1],[-.2,-1.6]][h.id%3];
  const x=(5.5+off[0])*T,y=(57+off[1])*T;
  return h.team?[W*T-x,H*T-y]:[x,y];
}
function place(h){[h.x,h.y]=spawnPoint(h);}

function newGame(mode,s){
  seed=s||(1+Math.floor(Math.random()*2147483000));
  buildArt();
  const {map,sides}=buildMap();
  const hqs={ally:{side:'ally',team:0,element:null,tx:2,ty:H-5,hp:800,max:800,flash:0,hitT:-99},
             foe:{side:'foe',team:1,element:null,tx:W-4,ty:3,hp:600,max:600,flash:0,hitT:-99}};
  if(mode==='1v1'||mode==='3v3')hqs.ally.hp=hqs.ally.max=hqs.foe.max;      // bot matches are even
  for(const q of Object.values(hqs))for(let y=0;y<2;y++)for(let x=0;x<2;x++)map[idx(q.tx+x,q.ty+y)]=HQT;
  const hp=new Float32Array(W*H),vari=new Uint8Array(W*H),props=[];
  for(let i=0;i<W*H;i++){
    if(map[i]===RUIN)hp[i]=HP_RUIN;
    vari[i]=ri(0,5);
    if(map[i]===FLOOR&&rnd()<.05)props.push({x:(i%W)*T,y:Math.floor(i/W)*T,i,k:ri(0,PROPIMG.length-1)});
  }
  const heroes=[makeHero(0,0,role,false,'player')];
  const others=()=>{const o=ROLES.filter(r=>r!==role);if(rnd()<.5)o.reverse();return o;};
  if(mode==='1v1')heroes.push(makeHero(0,1,ROLES[ri(0,2)],true,'allround'));
  if(mode==='3v3'){
    const [a,b]=others();
    heroes.push(makeHero(1,0,a,true,'defender'),makeHero(2,0,b,true,'attacker'));
    const t=[...ROLES];for(let i=2;i>0;i--){const j=ri(0,i);[t[i],t[j]]=[t[j],t[i]];}
    ['defender','attacker','attacker'].forEach((job,i)=>heroes.push(makeHero(i,1,t[i],true,job)));
  }
  heroes.forEach(place);
  G={mode,map,hp,owner:new Uint8Array(W*H),vari,props,sides,hqs,time:0,state:'play',ver:1,nav:new Map(),
     heroes,p:heroes[0],bush:new Uint8Array(W*H),bushes:[],mines:[],mineAt:new Map(),chokes:[chokepoints(0,sides),chokepoints(1,sides)],
     seen:[new Set(),new Set()],memory:[new Map(),new Map()],vis:new Uint8Array(W*H),explored:new Uint8Array(W*H),visT:0,
     foes:[],drops:[],loot:[],shots:[],bag:[],lootT:5,swings:[],fx:[],nums:[],shake:0,msg:'',msgT:0,wave:0,waveT:18,guardT:0,flow:null,flowDirty:true,pflow:null,pflowT:0,cam:{x:0,y:0}};
  placeMines();
  placeBushes();
  updateSight();refreshFog();
  say({raid:'DESTROY THE RAIDER HQ!',calm:'PRACTICE: DESTROY THE RED HQ','1v1':'1V1: DESTROY THE ENEMY HQ','3v3':'3V3: DESTROY THE ENEMY HQ'}[mode],4);
  snapCam();
}
function say(m,t=2.5){G.msg=m;G.msgT=t;}

/* ---------- collision and line of sight ---------- */
const HW=4,HH=3;
function boxHits(x,y){
  const x0=Math.floor((x-HW)/T),x1=Math.floor((x+HW-.01)/T),y0=Math.floor((y-HH)/T),y1=Math.floor((y+HH-.01)/T);
  for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++)if(solidT(tx,ty))return true;
  return false;
}
function move(e,dx,dy){
  let mx=false,my=false;
  if(dx){if(!boxHits(e.x+dx,e.y)){e.x+=dx;mx=true;}}
  if(dy){if(!boxHits(e.x,e.y+dy)){e.y+=dy;my=true;}}
  // corner assist: slide into a doorway when only clipping its edge
  if(dx&&!mx&&!dy){for(let o=1;o<=6;o++){if(!boxHits(e.x+dx,e.y-o)){if(!boxHits(e.x,e.y-1))e.y-=Math.min(1,Math.abs(dx));break;}if(!boxHits(e.x+dx,e.y+o)){if(!boxHits(e.x,e.y+1))e.y+=Math.min(1,Math.abs(dx));break;}}}
  if(dy&&!my&&!dx){for(let o=1;o<=6;o++){if(!boxHits(e.x-o,e.y+dy)){if(!boxHits(e.x-1,e.y))e.x-=Math.min(1,Math.abs(dy));break;}if(!boxHits(e.x+o,e.y+dy)){if(!boxHits(e.x+1,e.y))e.x+=Math.min(1,Math.abs(dy));break;}}}
}
// first solid tile on a segment (no slipping through diagonal corners), or null
function raycast(x0,y0,x1,y1){
  const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)*2));
  let px_=Math.floor(x0/T),py_=Math.floor(y0/T);
  for(let i=1;i<=n;i++){
    const tx=Math.floor((x0+(x1-x0)*i/n)/T),ty=Math.floor((y0+(y1-y0)*i/n)/T);
    if(tx===px_&&ty===py_)continue;
    if(tx!==px_&&ty!==py_){
      if(solidT(tx,py_))return{tx,ty:py_};
      if(solidT(px_,ty))return{tx:px_,ty};
    }
    if(solidT(tx,ty))return{tx,ty};
    px_=tx;py_=ty;
  }
  return null;
}
const hqAt=(tx,ty)=>Object.values(G.hqs).find(q=>tx>=q.tx&&tx<q.tx+2&&ty>=q.ty&&ty<q.ty+2);
const hqOf=team=>team?G.hqs.foe:G.hqs.ally;
const hqCentre=q=>({x:(q.tx+1)*T,y:(q.ty+1)*T});
// the 7x7 room around a team's HQ
function inBase(team,x,y,pad=0){
  const x0=(team?cellX(N-1):cellX(0))*T-pad,y0=(team?cellX(0):cellX(N-1))*T-pad;
  return x>=x0&&x<x0+CELL*T+pad*2&&y>=y0&&y<y0+CELL*T+pad*2;
}

/* ---------- fog of war ---------- */
// every fighter has a forward vision cone plus a small all-round awareness; walls block both
const VIEW=11*T, CONE=Math.PI/3, NEAR=3*T;
const angDiff=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function inSight(h,x,y){
  const dx=x-h.x,dy=y-h.y,d=Math.hypot(dx,dy);
  if(d>VIEW)return false;
  return d<=NEAR||angDiff(Math.atan2(dy,dx),h.aim)<=CONE;
}
const heroSees=(h,x,y)=>h.dead<=0&&inSight(h,x,y)&&!raycast(h.x,h.y,x,y);
// shared team vision: any living member, or the team's own base room
const teamSees=(team,x,y)=>inBase(team,x,y)||G.heroes.some(h=>h.team===team&&heroSees(h,x,y));
const teamsInPlay=()=>versus()?[0,1]:[0];

/* ---------- 1x1 stealth bushes ---------- */
const mirrorI=i=>W*H-1-i;                       // point symmetry: both sides get the same bushes
const ngb8=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
const roomTile=i=>{const X=(i%W+.5)*T,Y=(Math.floor(i/W)+.5)*T;return inBase(0,X,Y,T)||inBase(1,X,Y,T);};
const inCorridor=i=>{const x=i%W,y=Math.floor(i/W);return (x-1)%(CELL+WALLT)>=CELL||(y-1)%(CELL+WALLT)>=CELL;};
const cornerFlank=i=>{const x=i%W,y=Math.floor(i/W);return (solidT(x-1,y)||solidT(x+1,y))&&(solidT(x,y-1)||solidT(x,y+1));};
function placeBushes(){
  const SHAPES=[[2,2],[2,2],[1,3],[3,1],[2,3],[3,2]];
  const clumpOK=(x,y,w,h)=>{
    for(let j=y-1;j<y+h+1;j++)for(let i=x-1;i<x+w+1;i++){
      if(!inb(i,j))return false;
      const k=idx(i,j),inside=i>=x&&i<x+w&&j>=y&&j<y+h;
      if(inside){if(G.map[k]!==FLOOR||roomTile(k))return false;}
      if(G.bush[k])return false;                   // clumps never touch each other
    }
    return true;
  };
  const set=(x,y,w,h,v)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)G.bush[idx(i,j)]=1;};
  const add=(x,y,w,h,want)=>{
    if(!clumpOK(x,y,w,h)||(want&&!want(idx(x,y))))return false;
    set(x,y,w,h);
    const mx=W-x-w,my=H-y-h;                       // the mirrored clump on the other side of the map
    if(!clumpOK(mx,my,w,h)){for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)G.bush[idx(i,j)]=0;return false;}
    set(mx,my,w,h);return true;
  };
  const fill=(n,want)=>{for(let k=0,t=0;k<n&&t<8000;t++){const [w,h]=SHAPES[ri(0,SHAPES.length-1)];if(add(ri(1,W-1-w),ri(1,H-1-h),w,h,want))k++;}};
  for(const m of G.mines){                         // one beside each mine
    if(m.i>W*H-1-m.i)continue;
    for(let t=0;t<60;t++){const [w,h]=SHAPES[ri(0,SHAPES.length-1)],a=rnd()*6.283,d=2.5+rnd()*2;
      if(add(Math.round(m.tx+Math.cos(a)*d-w/2),Math.round(m.ty+Math.sin(a)*d-h/2),w,h))break;}
  }
  fill(5,inCorridor);                              // along the 7-wide corridors
  fill(4,cornerFlank);                             // flanking corners
  fill(BUSH_PAIRS-13);
  G.bushes=[];
  for(let i=0;i<W*H;i++)if(G.bush[i]){const x=i%W,y=Math.floor(i/W),B=(a,b)=>inb(a,b)&&G.bush[idx(a,b)]?1:0;
    G.bushes.push({i,tx:x,ty:y,v:(x*7+y*3)&1,mask:B(x,y-1)|B(x+1,y)<<1|B(x,y+1)<<2|B(x-1,y)<<3});}
  G.props=G.props.filter(o=>!G.bush[o.i]);
}
// a fighter on a bush tile vanishes from enemy view; being on the same tile as an enemy gives you away
function breakStealth(h){h.exposed=G.time+STEALTH_CD;}
const hidden=h=>h.dead<=0&&G.bush[tileOf(h)]===1&&G.map[tileOf(h)]===FLOOR&&G.time>=h.exposed&&
  !G.heroes.some(o=>o.team!==h.team&&o.dead<=0&&tileOf(o)===tileOf(h));
function rustle(h){
  const cols=['#6cb24c','#3f8a3a','#9bd36a','#2f6b2d'];
  for(let k=0;k<9;k++){const a=Math.random()*6.28;G.fx.push({x:h.x,y:h.y+2,z:3+Math.random()*5,vx:Math.cos(a)*(14+Math.random()*16),vy:Math.sin(a)*8,vz:20+Math.random()*30,g:90,t:.35+Math.random()*.25,c:cols[k%4]});}
  if(visibleAt(h.x,h.y))beep(900,.05,'triangle',.012,-300);
}

// who each team can currently see; the ONLY source of targets for bots
function updateSight(){
  for(const team of teamsInPlay()){
    const s=G.seen[team];s.clear();
    for(const e of G.heroes)if(e.team!==team&&e.dead<=0&&teamSees(team,e.x,e.y)&&!hidden(e)){s.add(e);G.memory[team].set(e,{x:e.x,y:e.y,t:G.time});}
    if(team===0)for(const f of G.foes)if(teamSees(0,f.x,f.y))s.add(f);
    for(const l of G.loot)if(!l.known[team]&&teamSees(team,l.x,l.y))l.known[team]=true;
    for(const m of G.mines)if(teamSeesTile(team,m.tx,m.ty))m.obs[team]={full:m.state==='full',ready:m.state==='full'?0:G.time+m.t,hp:m.hp};
  }
}
const fogCv=mk(W,H),fogCtx=fogCv.getContext('2d'),mapCv=mk(W,H),mapCtx=mapCv.getContext('2d');
// tile visibility for the player's team (drawing and minimap only)
function refreshFog(){
  const v=G.vis;v.fill(0);
  for(const h of G.heroes){
    if(h.team!==0||h.dead>0)continue;
    const cx=Math.floor(h.x/T),cy=Math.floor(h.y/T),R=11;
    for(let y=Math.max(0,cy-R);y<=Math.min(H-1,cy+R);y++)for(let x=Math.max(0,cx-R);x<=Math.min(W-1,cx+R);x++){
      const i=idx(x,y),X=(x+.5)*T,Y=(y+.5)*T;
      if(v[i]||!inSight(h,X,Y))continue;
      const hit=raycast(h.x,h.y,X,Y);
      if(!hit||(hit.tx===x&&hit.ty===y))v[i]=1;
    }
  }
  const a=G.hqs.ally;
  for(let y=cellX(N-1)-2;y<H;y++)for(let x=0;x<cellX(0)+CELL+2;x++)v[idx(x,y)]=1;
  for(const m of G.mines)if(v[m.i])m.mem={full:m.state==='full',ready:G.time+m.t,hp:m.hp};
  const fog=fogCtx.createImageData(W,H),mm=mapCtx.createImageData(W,H);
  const col={[FLOOR]:[58,52,48],[RUIN]:[132,92,76],[BUILT]:[240,189,102],[BORDER]:[90,84,96],[HQT]:[130,130,130],[MINE]:[255,154,60]};
  for(let i=0;i<W*H;i++){
    if(v[i])G.explored[i]=1;
    fog.data.set([8,6,6,v[i]?0:G.explored[i]?125:212],i*4);
    const mn=G.mineAt.get(i),c=col[mn&&!v[i]?(mn.mem.full?MINE:FLOOR):G.map[i]],k=v[i]?1:G.explored[i]?.55:0;
    mm.data.set([c[0]*k+6,c[1]*k+5,c[2]*k+5,255],i*4);
  }
  fogCtx.putImageData(fog,0,0);mapCtx.putImageData(mm,0,0);
}
const visibleAt=(x,y)=>!!G.vis[idx(clamp(Math.floor(x/T),0,W-1),clamp(Math.floor(y/T),0,H-1))];
const audible=h=>h===G.p||h.team===0||G.seen[G.p.team].has(h);

/* ---------- damage ---------- */
function burst(x,y,color,n,sp=50){for(let i=0;i<n;i++){const a=Math.random()*6.28,v=sp*(.3+Math.random());G.fx.push({x,y,z:6,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.6,vz:30+Math.random()*50,t:.35+Math.random()*.3,c:color});}}
function elementBurst(x,y,element,n=8){
  const e=ELEMENTS[element];
  for(let i=0;i<n;i++){
    const a=Math.random()*6.28,c=[e.core,e.mid,e.mid,e.edge][i%4];
    if(element==='fire')G.fx.push({x:x+Math.cos(a)*3,y,z:5,vx:Math.cos(a)*14,vy:Math.sin(a)*8,vz:18+Math.random()*35,g:-30,t:.25+Math.random()*.3,c});
    else if(element==='lightning')G.fx.push({x,y,z:6,vx:Math.cos(a)*(70+Math.random()*80),vy:Math.sin(a)*60,vz:(Math.random()-.5)*90,g:0,t:.08+Math.random()*.12,c});
    else G.fx.push({x:x+Math.cos(a)*6,y:y+Math.sin(a)*4,z:6,vx:-Math.sin(a)*75,vy:Math.cos(a)*45,vz:8,g:0,t:.18+Math.random()*.15,c,streak:true});
  }
}
function num(x,y,v,c){G.nums.push({x,y,v,c,t:.7});}
function mapChanged(){G.flowDirty=true;G.ver++;G.nav.clear();}
function damageWall(tx,ty,d,by){
  const i=idx(tx,ty),k=G.map[i],X=(tx+.5)*T,Y=(ty+.5)*T,heard=visibleAt(X,Y);
  if(k===BORDER||k===RUIN){burst(X,Y,'#8c8794',3);if(heard)beep(90,.06);return;}
  if(k===MINE){hitMine(G.mineAt.get(i),d,by);return;}
  if(k!==RUIN&&k!==BUILT)return;
  G.hp[i]-=d;
  burst(X,(ty+1)*T-4,k===BUILT?'#f0bd66':'#c07c5c',4);
  if(heard)beep(150,.07,'square',.04,-80);
  if(G.hp[i]<=0){
    G.map[i]=FLOOR;G.hp[i]=0;mapChanged();
    burst(X,Y,'#a8644a',16,70);
    if(heard){G.shake=Math.max(G.shake,.12);beep(110,.22,'sawtooth',.07,-70);}
    const n=k===BUILT?1:(Math.random()<.35?2:1);
    for(let j=0;j<n;j++)G.drops.push({x:X+(j?4:-2)+Math.random()*2,y:Y+(j?2:0),t:0});
  }
}
function damageHQ(q,d){
  if(G.state!=='play')return;
  q.hp=Math.max(0,q.hp-d);q.flash=.15;q.hitT=G.time;
  const c=hqCentre(q);
  burst(c.x,c.y+T-6,'#ffd27a',6);num(c.x,q.ty*T,Math.round(d),'#ffd27a');
  if(q.team===0||visibleAt(c.x,c.y))beep(70,.12,'square',.07,-20);
  if(q.team===0&&G.msgT<=0)say('YOUR HQ IS UNDER ATTACK!',1.5);
  if(G.mode==='raid'&&q.team===1&&G.guardT<=0&&q.hp>0){G.guardT=9;spawnFoe(false,true);spawnFoe(false,true);say('RAIDER GUARDS DEPLOYED',1.5);}
  if(q.hp<=0)finish(q.team===1);
}
function finish(won){
  G.state=won?'won':'lost';
  const q=won?G.hqs.foe:G.hqs.ally,c=hqCentre(q);burst(c.x,c.y,'#ffb347',60,110);
  const s=Math.floor(G.time);
  $('endTitle').textContent=won?'VICTORY':'DEFEAT';
  $('endTitle').style.color=won?'var(--go)':'var(--foe)';
  $('endText').textContent=(won?'The enemy HQ is rubble.':'Your HQ was levelled.')+' Battle time '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+'.';
  $('end').hidden=false;
  input.build=null;input.mouse=false;
  beep(won?520:200,.6,'square',.08,won?500:-150);
  // no button focus here: a held or late Space press must not skip this screen
}
function knockOut(h){
  h.hp=0;h.dash=null;h.follow=null;h.combo=0;h.gaunt=0;h.kb=null;
  if(h.weapon>=0){G.loot.push({id:h.weapon,x:h.x,y:h.y,known:[false,false]});h.weapon=-1;}
  h.dead=h.bot?7:5;
  elementBurst(h.x,h.y,h.element,20);
  if(h===G.p){input.build=null;say('KNOCKED OUT! RESPAWNING',5);}
  else if(h.team===1)say('ENEMY KNOCKED OUT',1.2);
  else say('ALLY DOWN',1.2);
}
function hurt(h,d,fromRaider){
  if(h.dead>0)return;
  if(!h.dash&&(h.shield>0||(fromRaider&&h.inv>0)))return;
  if(h.dash)d*=DASH_TAKEN;                 // dashing softens hits, it does not dodge them
  num(h.x,h.y-16,'-'+Math.round(d),'#ff9a8c');
  h.hp-=d;h.hurt=.2;h.regen=0;if(fromRaider)h.inv=.5;breakStealth(h);
  if(h===G.p){G.shake=.2;beep(130,.15,'sawtooth',.08,-60);}
  burst(h.x,h.y,'#e8584a',6);
  if(h.hp<=0)knockOut(h);
}
const hurtPlayer=d=>hurt(G.p,d,true);

/* ---------- weapon loot ---------- */
const tileOf=e=>idx(Math.floor(e.x/T),Math.floor(e.y/T));
// room centres with 3+ doorways count as intersections
function junctions(){
  const out=[];
  for(let a=0;a<N*N;a++)if(G.sides(a).filter(Boolean).length>=3)out.push(idx(cellX(a%N)+3,cellX(Math.floor(a/N))+3));
  return out;
}
// near = a fighter who should have a weapon within a short walk of their start
function spawnWeapon(near){
  const free=i=>G.map[i]===FLOOR&&!G.bush[i]&&!G.loot.some(l=>Math.hypot(l.x-(i%W+.5)*T,l.y-(Math.floor(i/W)+.5)*T)<5*T)&&!G.heroes.some(h=>tileOf(h)===i);
  const around=i=>i+ri(-2,2)+ri(-2,2)*W;
  let spot=-1;
  for(let tries=0;tries<40&&spot<0;tries++){
    let i;
    if(near){const a=ri(0,Math.PI*200)/100,d=ri(4,8)*T,x=near.x+Math.cos(a)*d,y=near.y+Math.sin(a)*d;if(x<T||y<T||x>(W-1)*T||y>(H-1)*T||raycast(near.x,near.y,x,y))continue;i=idx(Math.floor(x/T),Math.floor(y/T));}
    else{const j=junctions();i=around(j.length?j[ri(0,j.length-1)]:idx(cellX(ri(0,N-1))+3,cellX(ri(0,N-1))+3));}
    if(free(i))spot=i;
  }
  if(spot<0)return;
  if(G.loot.length>=24)G.loot.shift();            // oldest pickup makes way
  if(!G.bag.length){G.bag=WEAPONS.map((_,i)=>i);for(let i=9;i>0;i--){const j=ri(0,i);[G.bag[i],G.bag[j]]=[G.bag[j],G.bag[i]];}}
  const x=(spot%W+.5)*T,y=(Math.floor(spot/W)+.5)*T;
  G.loot.push({id:G.bag.pop(),x,y,known:[false,false]});
  burst(x,y,'#ffe36a',8,35);
}
const lootNear=(h=G.p)=>G.loot.find(l=>lootFree(l,h)&&Math.hypot(l.x-h.x,l.y-h.y)<11&&!raycast(h.x,h.y,l.x,l.y));
function equip(h,l){
  const old=h.weapon;
  h.weapon=l.id;h.cd=Math.max(h.cd,.15);h.combo=0;h.gaunt=0;h.follow=null;
  G.loot.splice(G.loot.indexOf(l),1);
  if(old>=0)G.loot.push({id:old,x:h.x,y:h.y,known:[true,true]});
  if(h===G.p){say('EQUIPPED '+WEAPONS[h.weapon].name,1.4);beep(520,.12,'square',.05,420);}
}
function swapWeapon(){const l=G.p.dead<=0&&lootNear();if(l)equip(G.p,l);}

/* ---------- attacks (player and bots share all of this) ---------- */
const weaponOf=h=>h.weapon<0?FIST:WEAPONS[h.weapon];
const weapon=()=>weaponOf(G.p);
// the move the next click performs (the staff alternates between two)
const nextMove=(h=G.p)=>{const w=weaponOf(h);return w.combo?{...w,...w.combo[h.combo]}:w;};
const damageOf=(m,h=G.p)=>BASE_DMG*m.pct*h.role.mult;
const isHero=t=>!!t.role;
const enemiesOf=h=>G.heroes.filter(o=>o.team!==h.team&&o.dead<=0).concat(h.team===0?G.foes:[]);
// slide a target over a few frames; walls stop it because it goes through move()
function shove(f,dx,dy,dist){
  if(dist<=0||f.dead>0)return;
  const l=Math.hypot(dx,dy)||1,d=dist*(f.brute?.5:1),t=.1;
  f.kb={vx:dx/l*d/t,vy:dy/l*d/t,t};
  if(isHero(f))f.dash=null;
}
function hitTarget(f,hit){
  const dmg=hit.dmg*elementMult(hit.element,f.element);
  elementBurst(f.x,f.y,hit.element,hit.big?18:9);
  if(isHero(f)){hurt(f,dmg,false);}
  else{f.hp-=dmg;f.hurt=.15;burst(f.x,f.y,'#b8e05a',4);num(f.x,f.y-14,Math.round(dmg),ELEMENTS[hit.element].mid);}
  if(visibleAt(f.x,f.y))beep(200,.08,'square',.05,-120);
}
// (x,y) is where the impact shows; a fighter never damages their own HQ
function hitTile(tx,ty,hit,x,y){
  const q=hqAt(tx,ty);
  if(q){if(q.team!==hit.team){elementBurst(x,y,hit.element);damageHQ(q,hit.dmg*elementMult(hit.element,q.element));}}
  else{elementBurst(x,y,hit.element,hit.big?16:6);damageWall(tx,ty,hit.dmg,hit.by||hit.owner);}
}
// melee weapons can slash and neutralize enemy projectiles
function canSlashShot(sw,s){
  const h=sw.owner;
  if(!h||h.dead>0||h.weapon<0||weaponOf(h).shot)return false;
  if(s.team===h.team)return false;
  const hitR=WEAPONS[s.id].hit;
  const dx=s.x-h.x,dy=s.y-h.y,d=Math.hypot(dx,dy);
  if(d>sw.r+hitR+1e-6)return false;
  const straight=sw.style==='thrust'||sw.style==='punch';
  if(straight){
    const ax=Math.cos(sw.a),ay=Math.sin(sw.a);
    const along=dx*ax+dy*ay,perp=Math.abs(dx*ay-dy*ax);
    if(along<-2||perp>6+hitR)return false;
  }else if(d>6+hitR){
    const pad=Math.asin(Math.min(1,hitR/d));
    if(angDiff(Math.atan2(dy,dx),sw.a)>sw.half+pad)return false;
  }
  return !raycast(h.x,h.y,s.x,s.y);
}
function neutralizeShot(s,by){
  elementBurst(s.x,s.y,by.element,10);
  burst(s.x,s.y,'#ffffff',6,45);
  if(visibleAt(s.x,s.y)){
    num(s.x,s.y-10,'SLASHED!','#fff');
    beep(680,.07,'triangle',.05,280);
  }
  if(by===G.p)G.shake=Math.max(G.shake,.06);
}
// one melee strike of move m along the fighter's aim
function strikeMelee(h,m,mirror){
  const ax=Math.cos(h.aim),ay=Math.sin(h.aim),hit={dmg:damageOf(m,h),element:h.element,team:h.team,by:h,big:!!m.heavy};
  const straight=m.style==='thrust'||(m.style==='punch'&&h.weapon>=0);
  const half=straight?.2:m.arc*Math.PI/360;
  h.swing=.16;h.swingStyle=m.style;h.swingArc=m.arc||0;
  const sw={owner:h,a:h.aim,half,r:m.range,style:m.style,heavy:!!m.heavy,pull:!!m.pull,mirror,element:h.element,t:m.heavy?.22:.15};
  G.swings.push(sw);
  G.shots=G.shots.filter(s=>{
    if(canSlashShot(sw,s)){neutralizeShot(s,h);return false;}
    return true;
  });
  if(audible(h))beep(m.heavy?130:m.range>T*1.5?220:320,m.heavy?.12:.06,m.heavy?'sawtooth':'triangle',h===G.p?.05:.02,-80);
  let struck=false;
  for(const f of enemiesOf(h)){
    const dx=f.x-h.x,dy=f.y-h.y,d=Math.hypot(dx,dy),along=dx*ax+dy*ay;
    if(d>m.range+.01)continue;
    if(d>5&&(straight?(along<0||Math.abs(dx*ay-dy*ax)>6):along/d<Math.cos(half)-1e-6))continue;
    if(raycast(h.x,h.y,f.x,f.y))continue;          // walls block attacks
    struck=true;hitTarget(f,hit);
    if(m.kb)shove(f,m.radial?dx:ax,m.radial?dy:ay,m.kb);
    if(m.pull)shove(f,-dx,-dy,Math.min(m.pull,d-10));
  }
  if(struck){if(m.heavy&&h===G.p)G.shake=Math.max(G.shake,.12);return;}
  // walls: the aimed tile first; sweeps of 150 degrees or more also catch two neighbours
  const rays=m.style==='arc'&&m.arc>=150?[0,-half/2,half/2]:[0];
  const seen=new Set();let hqDone=false;
  for(const off of rays){
    const a=h.aim+off,t=raycast(h.x,h.y,h.x+Math.cos(a)*m.range,h.y+Math.sin(a)*m.range);
    if(!t||seen.has(idx(t.tx,t.ty)))continue;
    seen.add(idx(t.tx,t.ty));
    if(hqAt(t.tx,t.ty)){if(hqDone)continue;hqDone=true;}
    const r=Math.min(m.range,11);
    hitTile(t.tx,t.ty,hit,h.x+Math.cos(a)*r,h.y+Math.sin(a)*r);
  }
}
function attack(h=G.p,landed=false){
  if(h.cd>0||h.dead>0||(h===G.p&&input.build)||(h.dash&&h.dash.leap))return;
  breakStealth(h);
  if(!landed&&h.weapon===2&&tryPounce(h))return;
  const m=nextMove(h);
  h.cd=m.cd;
  if(m.shot){
    h.swing=.16;h.swingStyle='shot';
    G.shots.push({owner:h,team:h.team,id:h.weapon,kind:m.shot,x:h.x,y:h.y,ax:Math.cos(h.aim),ay:Math.sin(h.aim),dmg:damageOf(m,h),element:h.element,big:m.shot!=='bullet',left:m.range-m.hit});
    if(audible(h)){const v=h===G.p?1:.4;if(m.shot==='bullet')beep(240,.05,'square',.035*v,-150);else if(m.shot==='bolt')beep(150,.14,'sawtooth',.06*v,-90);else beep(500,.12,'triangle',.05*v,300);}
    return;
  }
  strikeMelee(h,m,false);
  if(m.hits===2)h.follow={t:.09,m,weapon:h.weapon};
  if(h.weapon===1){h.gauntT=1.5;if(++h.gaunt>=3){h.gaunt=0;h.follow={t:.14,m:SHOCK,weapon:1};h.cd+=.3;}}
  if(weaponOf(h).combo){h.combo=(h.combo+1)%2;h.comboT=1.2;}
}
// second claw swipe, and the staff combo lapsing if you stop
function updateCombat(h,dt){
  if(h.comboT>0&&(h.comboT-=dt)<=0)h.combo=0;
  if(h.gauntT>0&&(h.gauntT-=dt)<=0)h.gaunt=0;
  if(h.follow&&(h.follow.t-=dt)<=0){
    const f=h.follow;h.follow=null;
    if(h.dead<=0&&h.weapon===f.weapon)strikeMelee(h,f.m,true);
  }
}
// claws: leap onto a visible enemy within 4 tiles on every normal attack, then rake them on landing
function tryPounce(h,tg){
  if(h.weapon!==2||h.dash||h.kb||h.dead>0)return false;
  const R=WEAPONS[2].range;let best=tg||null,bd=1e9;
  if(!best)for(const f of enemiesOf(h)){
    const d=Math.hypot(f.x-h.x,f.y-h.y);
    if(d<=LEAP_RANGE&&d<bd&&angDiff(Math.atan2(f.y-h.y,f.x-h.x),h.aim)<.6){bd=d;best=f;}
  }
  if(!best)return false;
  const dx=best.x-h.x,dy=best.y-h.y,d=Math.hypot(dx,dy);
  if(d>LEAP_RANGE||raycast(h.x,h.y,best.x,best.y))return false;
  const dirX=d>1e-4?dx/d:Math.cos(h.aim),dirY=d>1e-4?dy/d:Math.sin(h.aim);
  h.aim=Math.atan2(dirY,dirX);
  h.dash={x:dirX,y:dirY,left:Math.max(4,d-R*.45),t:0,leap:true};
  h.pounceCd=POUNCE_CD;h.combo=0;breakStealth(h);
  elementBurst(h.x,h.y,h.element,12);if(audible(h))beep(260,.16,'sawtooth',h===G.p?.05:.02,400);
  return true;
}
function updateShots(dt){
  G.shots=G.shots.filter(s=>{
    const w=WEAPONS[s.id];
    let travel=Math.min(w.speed*dt,s.left);
    const targets=enemiesOf(s.owner);
    while(travel>1e-6){
      const step=Math.min(1,travel),nx=s.x+s.ax*step,ny=s.y+s.ay*step;
      const t=raycast(s.x,s.y,nx,ny);
      if(t){hitTile(t.tx,t.ty,s,s.x,s.y);return false;}
      s.x=nx;s.y=ny;s.left-=step;travel-=step;
      const blocker=G.swings.find(sw=>canSlashShot(sw,s));
      if(blocker){neutralizeShot(s,blocker.owner);return false;}
      for(const f of targets){
        if(f.hp<=0||f.dead>0||Math.hypot(f.x-s.x,f.y-s.y)>w.hit+1e-6||raycast(s.x,s.y,f.x,f.y))continue;
        hitTarget(f,s);return false;
      }
    }
    if(Math.random()<(s.kind==='orb'?.8:s.kind==='bolt'?.6:.2))elementBurst(s.x,s.y,s.element,1);
    return s.left>1e-6;
  });
}

/* ---------- building ---------- */
// the tile in front of a fighter, and whether a wall may go there
function buildTarget(h=G.p){
  const o=Math.round(h.aim/(Math.PI/4))*(Math.PI/4);
  const dx=Math.round(Math.cos(o)),dy=Math.round(Math.sin(o));
  const cx=Math.floor(h.x/T),cy=Math.floor(h.y/T);
  const overlaps=(tx,ty,e)=>e.x+HW>tx*T&&e.x-HW<(tx+1)*T&&e.y+HH>ty*T&&e.y-HH<(ty+1)*T;
  let tx=cx+dx,ty=cy+dy;
  if(overlaps(tx,ty,h)&&!solidT(tx,ty)){tx+=dx;ty+=dy;}
  let why='';
  if(solidT(tx,ty)||G.mineAt.has(idx(tx,ty)))why='BLOCKED';
  else if(raycast(h.x,h.y,(tx+.5)*T,(ty+.5)*T))why='BLOCKED';
  else if(G.foes.some(f=>overlaps(tx,ty,f))||G.heroes.some(o=>o.dead<=0&&overlaps(tx,ty,o))||G.loot.some(l=>tileOf(l)===idx(tx,ty)))why='OCCUPIED';
  else if(h.bricks<1)why='NO BRICKS';
  return{tx,ty,ok:!why,why};
}
function placeWall(h=G.p){
  if(h.dead>0)return false;
  const b=buildTarget(h);
  if(!b.ok){if(h===G.p){say(b.why==='NO BRICKS'?'NO BRICKS: SMASH A WALL':'CANNOT BUILD THERE',1.4);beep(80,.12);}return false;}
  const i=idx(b.tx,b.ty);
  G.map[i]=BUILT;G.hp[i]=HP_BUILT;G.owner[i]=h.team;h.bricks--;mapChanged();
  G.props=G.props.filter(o=>o.i!==i);
  G.drops.forEach(d=>{if(Math.floor(d.x/T)===b.tx&&Math.floor(d.y/T)===b.ty){d.x=h.x;d.y=h.y;}});
  burst((b.tx+.5)*T,(b.ty+1)*T,'#d8cfc0',8,30);if(audible(h))beep(240,.1,'square',h===G.p?.06:.02,160);
  return true;
}

/* ---------- pathfinding ---------- */
// Dijkstra from goal tiles with a binary heap. cost(i) = price of entering tile i, 0 = impassable
function dijkstra(goals,cost,diagonal){
  const dist=new Float64Array(W*H).fill(1e9),heap=[];   // 64-bit: rounding would re-queue nodes forever
  const push=(d,i)=>{let k=heap.length;heap.push(null);while(k>0){const p=(k-1)>>1;if(heap[p][0]<=d)break;heap[k]=heap[p];k=p;}heap[k]=[d,i];};
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){let k=0;for(;;){let c=k*2+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=last[0])break;heap[k]=heap[c];k=c;}heap[k]=last;}return top;};
  for(const i of goals){dist[i]=0;push(0,i);}
  const steps=diagonal?[-1,1,-W,W,-W-1,-W+1,W-1,W+1]:[-1,1,-W,W];
  while(heap.length){
    const [d,i]=pop();
    if(d>dist[i])continue;
    const enter=cost(i)||1;
    for(let s=0;s<steps.length;s++){
      const n=i+steps[s];
      if(n<0||n>=W*H||!cost(n))continue;
      let len=1;
      if(s>3){                                // no cutting corners
        const dx=steps[s]===-W-1||steps[s]===W-1?-1:1,dy=steps[s]<0?-W:W;
        if(G.map[i+dx]!==FLOOR||G.map[i+dy]!==FLOOR||G.map[n]!==FLOOR||G.map[i]!==FLOOR)continue;
        len=1.414;
      }
      const nd=d+enter*len;
      if(nd<dist[n]){dist[n]=nd;push(nd,n);}
    }
  }
  return dist;
}
const flowField=goals=>dijkstra(goals,i=>{const k=G.map[i];return k===BORDER||k===RUIN||k===HQT||k===MINE?0:k===FLOOR?1:1+G.hp[i]*.25;},false);
// bots: cheap to break a placed brick, pre-existing map walls are indestructible to regular weapons
// (their own team's bricks are walked around: smashing them would undo the defender's work)
const botCost=team=>i=>{const k=G.map[i];return k===FLOOR?1:k===BUILT?(G.owner[i]===team?60:1+G.hp[i]*.2):0;};
function navField(team,goals){
  const key=team+':'+goals.join(',');
  let f=G.nav.get(key);
  if(!f){if(G.nav.size>60)G.nav.clear();f=dijkstra(goals,botCost(team),true);G.nav.set(key,f);}
  return f;
}
// can a body walk straight from a to b?
function clearWalk(x0,y0,x1,y1){
  const n=Math.ceil(Math.hypot(x1-x0,y1-y0)/4);
  for(let i=1;i<=n;i++)if(boxHits(x0+(x1-x0)*i/n,y0+(y1-y0)*i/n))return false;
  return true;
}

/* ---------- raiders ---------- */
function hqGoals(q){
  const out=[];
  for(let k=0;k<2;k++)out.push(idx(q.tx+k,q.ty-1),idx(q.tx+k,q.ty+2),idx(q.tx-1,q.ty+k),idx(q.tx+2,q.ty+k));
  return out.filter(i=>G.map[i]!==BORDER&&G.map[i]!==HQT);
}
function spawnFoe(brute,guard){
  if(G.foes.length>=12)return;
  const spots=hqGoals(G.hqs.foe).filter(i=>G.map[i]===FLOOR);
  if(!spots.length)return;
  const i=spots[Math.floor(Math.random()*spots.length)];
  const f={element:null,x:(i%W+.5)*T,y:(Math.floor(i/W)+.5)*T,brute,guard,hp:brute?100:40,max:brute?100:40,cd:0,wind:0,target:null,walk:0,hurt:0,flip:false,back:false};
  G.foes.push(f);burst(f.x,f.y,'#c93d34',8,40);
}
function updateFoe(f,dt){
  const p=G.p;
  f.cd-=dt;f.hurt-=dt;
  if(f.kb){                           // being shoved or dragged: no walking or swinging meanwhile
    const t=Math.min(dt,f.kb.t);move(f,f.kb.vx*t,0);move(f,0,f.kb.vy*t);
    if((f.kb.t-=dt)<=1e-6)f.kb=null;
    return;
  }
  if(f.wind>0){                       // telegraphed attack
    f.wind-=dt;
    if(f.wind<=0){
      const t=f.target;f.cd=.7;
      if(t.type==='player'){
        if(p.dead<=0&&Math.hypot(p.x-f.x,p.y-f.y)<REACH&&!raycast(f.x,f.y,p.x,p.y))hurt(p,f.brute?28:14,true);
      }else if(t.type==='wall')damageWall(t.tx,t.ty,f.brute?20:10);
      else damageHQ(G.hqs.ally,f.brute?30:20);
    }
    return;
  }
  const speed=(f.brute?32:44)*dt;
  const tx=Math.floor(f.x/T),ty=Math.floor(f.y/T),i=idx(tx,ty);
  const strike=t=>{if(f.cd<=0){f.target=t;f.wind=.4;}};
  const pd=Math.hypot(p.x-f.x,p.y-f.y);
  const sees=p.dead<=0&&pd<5*T&&!raycast(f.x,f.y,p.x,p.y)&&(!hidden(p)||tileOf(f)===tileOf(p));
  if(sees){
    f.flip=p.x<f.x;f.back=p.y<f.y-6;
    if(pd<13){strike({type:'player'});return;}
    const ox=f.x,oy=f.y;
    move(f,(p.x-f.x)/pd*speed,0);move(f,0,(p.y-f.y)/pd*speed);
    if(Math.hypot(f.x-ox,f.y-oy)>speed*.3){f.walk+=dt;return;}
  }
  const a=G.hqs.ally;
  const nearHQ=hqGoals(a).includes(i);
  let field=G.flow;
  if(f.guard){ if(p.dead<=0&&pd<9*T)field=G.pflow; else f.guard=false; }
  if(nearHQ&&!f.guard){
    // face the bunker and hit it
    const cx=clamp(f.x,a.tx*T+2,(a.tx+2)*T-2),cy=clamp(f.y,a.ty*T+2,(a.ty+2)*T-2);
    const d=Math.hypot(cx-f.x,cy-f.y);
    f.flip=cx<f.x;f.back=cy<f.y-6;
    if(d<=REACH-3){strike({type:'hq'});return;}
    move(f,(cx-f.x)/d*speed,0);move(f,0,(cy-f.y)/d*speed);f.walk+=dt;return;
  }
  let best=i,bd=field[i];
  for(const n of [i-1,i+1,i-W,i+W])if(n>=0&&n<W*H&&field[n]<bd){bd=field[n];best=n;}
  if(best===i)return;
  const nx=best%W,ny=Math.floor(best/W);
  let gx=(nx+.5)*T,gy=(ny+.5)*T;
  // line up with the tile before turning; tolerances match the free space beside the hitbox
  if(nx!==tx){if(Math.abs(f.y-gy)>4.8)gx=(tx+.5)*T;else gy=f.y;}
  if(ny!==ty){if(Math.abs(f.x-gx)>3.8)gy=(ty+.5)*T;else gx=f.x;}
  const dx=gx-f.x,dy=gy-f.y,d=Math.hypot(dx,dy)||1;
  f.flip=dx<-1;f.back=dy<-1;
  if(solidT(nx,ny)){
    const edge=Math.hypot(clamp(f.x,nx*T,(nx+1)*T)-f.x,clamp(f.y,ny*T,(ny+1)*T)-f.y);
    if(edge<=7){strike({type:'wall',tx:nx,ty:ny});return;}
  }
  const s=Math.min(speed,d);
  move(f,dx/d*s,0);move(f,0,dy/d*s);f.walk+=dt;
}

/* ---------- dash ---------- */
function inputDir(){
  const k=input.keys;
  return[(k.has('KeyD')?1:0)-(k.has('KeyA')?1:0),(k.has('KeyS')?1:0)-(k.has('KeyW')?1:0)];
}
// player: no arguments (keys, else mouse). bots pass a direction
function dash(h=G.p,dx,dy){
  if(h.dead>0||h.dash||h.dashCd>0||h.kb)return false;
  if(dx===undefined)[dx,dy]=inputDir();
  if(!dx&&!dy){dx=Math.cos(h.aim);dy=Math.sin(h.aim);}
  const l=Math.hypot(dx,dy);
  h.dash={x:dx/l,y:dy/l,left:DASH_DIST,t:0};h.dashCd=DASH_CD;breakStealth(h);
  elementBurst(h.x,h.y,h.element,10);if(audible(h))beep(300,.14,'sawtooth',h===G.p?.04:.015,500);
  return true;
}
// 1px steps; any wall, brick or HQ ends the dash on the spot (no sliding)
function updateDash(h,dt){
  const d=h.dash;
  let travel=Math.min(DASH_SPEED*dt,d.left);
  while(travel>1e-6){
    const step=Math.min(1,travel),nx=h.x+d.x*step,ny=h.y+d.y*step;
    if(boxHits(nx,ny)){endDash(h,d);burst(h.x,h.y,'#d8cfc0',6,30);return;}
    h.x=nx;h.y=ny;d.left-=step;travel-=step;
    d.t+=step;if(d.t>=7){d.t=0;h.ghosts.push({x:h.x,y:h.y,t:.22});elementBurst(h.x,h.y,h.element,3);}
  }
  if(d.left<=1e-6)endDash(h,d);
}
function endDash(h,d){h.dash=null;if(d.leap&&h.dead<=0&&h.weapon===2){h.cd=0;attack(h,true);}}
/* ---------- bot AI ---------- */
// Bots use only: G.seen[team] (shared vision), what they remember seeing, loot their team has seen,
// and the maze layout for walking. They act through the same attack / dash / placeWall as the player.
const BOT={react:.22,dodge:.65,noise:.07};
// preferred distance as a share of weapon range; "kite" weapons back off when crowded
const STYLE={'-1':{at:.75},0:{at:.75},1:{at:.6},2:{at:.65},3:{at:.82},4:{at:.6},5:{at:.94,kite:true},6:{at:.82},7:{at:.85,kite:true},8:{at:.93,kite:true},9:{at:.88,kite:true}};
const RATING=[5,4,4,7,7,7,6,5,7,6];
const steer=(b,ang,dt,k=1)=>{
  const s=b.role.speed*k*dt;
  move(b,Math.cos(ang)*s,0);move(b,0,Math.sin(ang)*s);b.walk+=dt;b.moving=true;
};
const clearDash=(b,a)=>clearWalk(b.x,b.y,b.x+Math.cos(a)*DASH_DIST,b.y+Math.sin(a)*DASH_DIST);
function turn(b,a,dt,rate=9){
  const d=Math.atan2(Math.sin(a-b.aim),Math.cos(a-b.aim));
  b.aim+=clamp(d,-rate*dt,rate*dt);
}
// walk toward goal tiles, breaking placed bricks that stand in the way
function travel(b,goals,dt,look=true){
  const br=b.brain,f=navField(b.team,goals);
  let i=tileOf(b);
  br.want=true;
  if(f[i]===0){const g=i;return steerTo(b,(g%W+.5)*T,(Math.floor(g/W)+.5)*T,dt,look);}
  let aimTile=-1;
  for(let n=0;n<7;n++){
    const x=i%W;let best=i,bd=f[i];
    for(const s of [-1,1,-W,W,-W-1,-W+1,W-1,W+1]){
      const j=i+s;if(j<0||j>=W*H||Math.abs(j%W-x)>1||f[j]>=bd)continue;
      if((s===-W-1||s===-W+1||s===W-1||s===W+1)&&(G.map[i+(j%W-x)]!==FLOOR||G.map[j-(j%W-x)]!==FLOOR||G.map[j]!==FLOOR))continue;
      bd=f[j];best=j;
    }
    if(best===i)break;
    if(G.map[best]!==FLOOR){if(aimTile<0){             // a brick (or last-resort wall) is next
        const X=(best%W+.5)*T,Y=(Math.floor(best/W)+.5)*T,d=Math.hypot(X-b.x,Y-b.y);
        if(d<=Math.max(18,weaponOf(b).range)){b.aim=Math.atan2(Y-b.y,X-b.x);const t=raycast(b.x,b.y,X,Y);if(t&&G.map[idx(t.tx,t.ty)]!==HQT)attack(b);return;}
        aimTile=best;}
      break;}
    if(n>0&&!clearWalk(b.x,b.y,(best%W+.5)*T,(Math.floor(best/W)+.5)*T))break;
    aimTile=best;i=best;
  }
  if(aimTile<0)return;
  steerTo(b,(aimTile%W+.5)*T,(Math.floor(aimTile/W)+.5)*T,dt,look);
}
function steerTo(b,x,y,dt,look=true){
  const d=Math.hypot(x-b.x,y-b.y);
  if(d<1.2)return;
  const a=Math.atan2(y-b.y,x-b.x);
  steer(b,a,dt,Math.min(1,d/(b.role.speed*dt)));
  if(look)turn(b,a+Math.sin(G.time*2.2+b.id*2+b.team)*.8,dt,6);   // sweep the cone while walking
}
// is something about to hit this bot that it can actually see?
function dodge(b){
  const br=b.brain;
  const roll=(key,again)=>{const t=br.rolled.get(key);if(t!==undefined&&G.time-t<again)return false;br.rolled.set(key,G.time);return Math.random()<BOT.dodge;};
  for(const s of G.shots){
    if(s.team===b.team||!teamSees(b.team,s.x,s.y))continue;
    const dx=b.x-s.x,dy=b.y-s.y,along=dx*s.ax+dy*s.ay,off=dx*s.ay-dy*s.ax;
    const mw=b.weapon>=0&&!weaponOf(b).shot?nextMove(b):null;
    if(mw&&b.cd<=0&&along>0&&along<=mw.range+4&&Math.abs(off)<=8&&!raycast(b.x,b.y,s.x,s.y)&&roll(s,1.2)){
      b.aim=Math.atan2(s.y-b.y,s.x-b.x);
      attack(b);
      return true;
    }
    if(b.dashCd>0||b.dash)continue;
    if(along<6||along>Math.min(46,s.left+6)||Math.abs(off)>9||!roll(s,9))continue;
    const side=off>0?-1:1;                      // step further to the side already leaning to
    for(const k of [side,-side]){const a=Math.atan2(-s.ax*k,s.ay*k);if(clearDash(b,a)){br.state='dodge';return dash(b,Math.cos(a),Math.sin(a));}}
  }
  if(b.dashCd>0||b.dash)return false;
  for(const e of G.seen[b.team]){
    const d=Math.hypot(e.x-b.x,e.y-b.y);
    let danger=false;
    if(isHero(e)){
      const m=nextMove(e);
      danger=!m.shot&&e.cd<=.08&&d<=m.range+3&&d>0&&angDiff(Math.atan2(b.y-e.y,b.x-e.x),e.aim)<.7;
      danger=danger&&(m.range>=1.7*T||b.hp<b.max*.5);       // save the dash for heavy reach or low health
    }else danger=e.wind>0&&e.wind<.3&&d<REACH+2;
    if(!danger||!roll(e,.9))continue;
    const away=Math.atan2(b.y-e.y,b.x-e.x);
    for(const o of [0,.8,-.8,1.5,-1.5])if(clearDash(b,away+o)){br.state='dodge';return dash(b,Math.cos(away+o),Math.sin(away+o));}
  }
  return false;
}
function fight(b,e,dt){
  const br=b.brain,m=nextMove(b),st=STYLE[b.weapon],r=m.range;
  const dx=e.x-b.x,dy=e.y-b.y,d=Math.hypot(dx,dy)||.01,to=Math.atan2(dy,dx);
  const open=!raycast(b.x,b.y,e.x,e.y),combatR=m.shot?Math.min(r,6.5*T):r,pref=combatR*st.at;
  if(br.target!==e){br.target=e;br.react=BOT.react;br.err=(Math.random()-.5)*2*BOT.noise;}
  br.react-=dt;br.strafeT-=dt;
  if(br.strafeT<=0){br.strafeT=.6+Math.random()*.8;br.strafe=Math.random()<.5?-1:1;br.err=(Math.random()-.5)*2*BOT.noise;}
  br.state='fight';br.want=true;
  // lead moving targets with projectiles
  let aim=to;
  if(m.shot&&e.vx!==undefined){const t=d/m.speed;aim=Math.atan2(dy+e.vy*t*.8,dx+e.vx*t*.8);}
  turn(b,aim+br.err,dt,12);
  if(!open){travel(b,[tileOf(e)],dt,false);return;}
  const meleeThreat=!isHero(e)||!weaponOf(e).shot;
  if(st.kite&&d<pref-5){
    // keep the reach advantage: back-pedal, dash out if they get right on top
    if(meleeThreat&&d<combatR*.5&&b.dashCd<=0){for(const o of [0,.7,-.7,1.4,-1.4])if(clearDash(b,to+Math.PI+o)){br.state='kite-dash';dash(b,Math.cos(to+Math.PI+o),Math.sin(to+Math.PI+o));break;}}
    for(const o of [0,.8*br.strafe,-.8*br.strafe,1.5*br.strafe]){const a=to+Math.PI+o;if(clearWalk(b.x,b.y,b.x+Math.cos(a)*10,b.y+Math.sin(a)*10)){steer(b,a,dt,d<pref*.8?1:.6);br.state='kite';break;}}
  }else if(d>pref+2){
    if(!st.kite&&d>r+4&&d<r+DASH_DIST+14&&b.dashCd<=0&&br.react<=0&&clearDash(b,to)){br.state='close-dash';dash(b,dx,dy);}
    else if(clearWalk(b.x,b.y,e.x,e.y))steer(b,to,dt);else travel(b,[tileOf(e)],dt,false);
  }else if(!m.pull||d>14){
    const a=to+br.strafe*Math.PI/2;
    if(clearWalk(b.x,b.y,b.x+Math.cos(a)*8,b.y+Math.sin(a)*8))steer(b,a,dt,.5);else br.strafe=-br.strafe;
  }
  const straight=m.shot||m.style==='thrust'||(m.style==='punch'&&b.weapon>=0);
  const lined=straight?Math.abs(Math.sin(angDiff(b.aim,aim)))*d<=(m.shot?m.hit:5.5)&&angDiff(b.aim,aim)<1:angDiff(b.aim,to)<m.arc*Math.PI/360*.8;
  if(b.weapon===2&&br.react<=0&&open&&tryPounce(b,e))return;
  if(br.react<=0&&d<=r-.3&&lined)attack(b);
}
function assault(b,dt){
  const q=hqOf(1-b.team),m=nextMove(b);
  const cx=clamp(b.x,q.tx*T+3,(q.tx+2)*T-3),cy=clamp(b.y,q.ty*T+3,(q.ty+2)*T-3),d=Math.hypot(cx-b.x,cy-b.y);
  const reach=m.shot?m.range-m.hit-2:m.range-2;       // projectiles stop a hit-radius short
  const t=d<=reach?raycast(b.x,b.y,cx,cy):null;
  b.brain.state='assault';
  if(t&&hqAt(t.tx,t.ty)===q){
    turn(b,Math.atan2(cy-b.y,cx-b.x),dt,12);
    if(angDiff(b.aim,Math.atan2(cy-b.y,cx-b.x))<.12)attack(b);
  }else if(d<3*T&&clearWalk(b.x,b.y,b.x+(cx-b.x)*.3,b.y+(cy-b.y)*.3))steerTo(b,cx,cy,dt);
  else travel(b,hqGoals(q),dt);
}
const goHome=(b,dt)=>{const q=hqOf(b.team);travel(b,hqGoals(q),dt);};
const spotOpen=s=>G.map[idx(s.tx,s.ty)]===FLOOR&&G.time>=s.skip;
// lay bricks across the doorways of our base room (never mines natural walls to do it)
function fortify(b,dt){
  if(b.bricks<1)return false;
  const spots=G.chokes[b.team].filter(s=>spotOpen(s)&&G.map[idx(s.sx,s.sy)]===FLOOR);
  if(!spots.length)return false;
  const s=spots[0],x=(s.sx+.5)*T,y=(s.sy+.5)*T,d=Math.hypot(x-b.x,y-b.y);
  b.brain.state='fortify';
  if(d>2.5){if(d<3*T&&clearWalk(b.x,b.y,x,y))steerTo(b,x,y,dt);else travel(b,[idx(s.sx,s.sy)],dt);return true;}
  b.aim=Math.atan2(s.dy,s.dx);b.brain.want=false;
  if(b.brickT>0)return true;
  if(!placeWall(b))s.skip=G.time+4;
  b.brickT=.35;
  return true;
}
// freshest sighting of an enemy that is close to something we care about
function intruder(b,x,y,radius,age){
  let best=null;
  for(const [e,m] of G.memory[b.team])if(e.dead<=0&&G.time-m.t<age&&Math.hypot(m.x-x,m.y-y)<radius&&(!best||m.t>best.t))best=m;
  return best;
}
/* ---------- resource mines ---------- */
function addMine(i){
  const m={i,tx:i%W,ty:Math.floor(i/W),hp:MINE_HP,max:MINE_HP,state:'full',t:0,flash:0,
    mem:{full:true,ready:0,hp:MINE_HP},obs:[{full:true,ready:0,hp:MINE_HP},{full:true,ready:0,hp:MINE_HP}]};   // what the player / each team last saw
  G.map[i]=MINE;G.hp[i]=MINE_HP;G.mines.push(m);G.mineAt.set(i,m);
}
// 8 mines in mirrored pairs: intersections (3+ doorways) and dead-end alcoves first, never the HQ rooms
function placeMines(){
  const rooms=[];
  for(let a=0;a<(N*N-1)/2;a++){
    if(a===N-1)continue;
    const cx=a%N,cy=Math.floor(a/N),[r,l,d,u]=G.sides(a),n=[r,l,d,u].filter(Boolean).length;
    let tx=cellX(cx)+3,ty=cellX(cy)+3;
    if(n===1){tx+=l?2:r?-2:0;ty+=u?2:d?-2:0;}          // alcove: tucked against the back wall
    rooms.push({a,cx,cy,i:idx(tx,ty),rank:(n===1||n>=3?0:1)+rnd()*.9});
  }
  rooms.sort((p,q)=>p.rank-q.rank);
  const far=(p,q)=>Math.max(Math.abs(p.cx-q.cx),Math.abs(p.cy-q.cy))>=2,mir=p=>({cx:N-1-p.cx,cy:N-1-p.cy});
  const chosen=[];
  for(const p of rooms){if(chosen.length>=MINES_N/2)break;if(chosen.every(q=>far(p,q)&&far(p,mir(q))))chosen.push(p);}
  for(const p of rooms){if(chosen.length>=MINES_N/2)break;if(!chosen.includes(p))chosen.push(p);}
  for(const p of chosen){addMine(p.i);addMine(W*H-1-p.i);}
}
function hitMine(m,d,by){
  if(!m||m.state!=='full')return;
  const X=(m.tx+.5)*T,Y=(m.ty+.5)*T;
  m.hp-=d;G.hp[m.i]=m.hp;m.flash=.12;
  burst(X,Y,'#7fe0ff',3);burst(X,(m.ty+1)*T-4,'#9aa0a8',3);
  if(visibleAt(X,Y))beep(240,.06,'square',.04,-60);
  if(m.hp<=0)breakMine(m,by);
}
// the last hit takes the bundle: 2-3 weapon pickups reserved for the killer for a few seconds, plus 2 bricks
function breakMine(m,by){
  const X=(m.tx+.5)*T,Y=(m.ty+.5)*T;
  m.hp=0;m.state='depleted';m.t=MINE_RESPAWN;G.map[m.i]=FLOOR;G.hp[m.i]=0;mapChanged();
  burst(X,Y,'#a8b0b8',18,70);burst(X,Y,'#7fe0ff',12,60);
  const heard=visibleAt(X,Y);
  if(heard){G.shake=Math.max(G.shake,.1);beep(120,.25,'sawtooth',.06,-60);}
  if(!by||!isHero(by))return;
  const k=2+(Math.random()<.5?1:0);
  by.bricks=Math.min(99,by.bricks+2);
  for(let n=0;n<k;n++){
    if(G.loot.length>=24)G.loot.shift();
    if(!G.bag.length){G.bag=WEAPONS.map((_,i)=>i);for(let i=9;i>0;i--){const j=ri(0,i);[G.bag[i],G.bag[j]]=[G.bag[j],G.bag[i]];}}
    const o=[[-5,-2],[5,-2],[0,5]][n];
    G.loot.push({id:G.bag.pop(),x:X+o[0],y:Y+o[1],known:[false,false],lock:{owner:by,until:G.time+MINE_LOCK}});
  }
  if(by===G.p){say('MINE CLAIMED: '+k+' WEAPONS +2 BRICKS',2.4);beep(700,.12,'square',.05,300);num(by.x,by.y-22,'+2 BRICKS','#f09a70');}
  else if(heard)say(by.team?'ENEMY CLAIMED A MINE':'ALLY CLAIMED A MINE',1.4);
}
const lootFree=(l,h)=>!l.lock||l.lock.owner===h||G.time>=l.lock.until;
// exactly one minute of rubble, then it grows back (waits while someone stands on the spot)
function updateMines(dt){
  for(const m of G.mines){
    m.flash-=dt;
    if(m.state!=='depleted')continue;
    m.t=Math.max(0,m.t-dt);
    const free=e=>!(e.x+HW>m.tx*T&&e.x-HW<(m.tx+1)*T&&e.y+HH>m.ty*T&&e.y-HH<(m.ty+1)*T);
    if(m.t<=0&&G.map[m.i]===FLOOR&&G.heroes.every(h=>h.dead>0||free(h))&&G.foes.every(free)){
      for(const l of G.loot)if(tileOf(l)===m.i){const j=[-1,1,-W,W].map(d=>m.i+d).find(k=>G.map[k]===FLOOR);if(j!==undefined){l.x=(j%W+.5)*T;l.y=(Math.floor(j/W)+.5)*T;}}   // pickups make way
      m.state='full';m.hp=m.max;G.map[m.i]=MINE;G.hp[m.i]=m.max;mapChanged();
      burst((m.tx+.5)*T,(m.ty+.5)*T,'#7fe0ff',14,50);
      if(visibleAt((m.tx+.5)*T,(m.ty+.5)*T))beep(380,.18,'triangle',.04,300);
    }
  }
}
function teamSeesTile(team,tx,ty){
  const X=(tx+.5)*T,Y=(ty+.5)*T;
  if(inBase(team,X,Y))return true;
  return G.heroes.some(h=>{
    if(h.team!==team||h.dead>0||!inSight(h,X,Y))return false;
    const hit=raycast(h.x,h.y,X,Y);return !hit||(hit.tx===tx&&hit.ty===ty);
  });
}
// drawing: depleted rubble with its cooldown ring (remembered countdown when out of sight)
function ring(x,y,frac,col){for(let i=0;i<36;i++){const a=-Math.PI/2+i/36*6.283;px(ctx,i<Math.round(frac*36)?col:'#3a3128',Math.round(x+Math.cos(a)*9),Math.round(y+Math.sin(a)*6.5),2,2);}}
const mineShown=m=>G.vis[m.i]?m.state==='full':(m.mem.full||m.mem.ready<=G.time);
function drawMineGround(){
  for(const m of G.mines){
    if(mineShown(m))continue;
    const vis=!!G.vis[m.i],rem=vis?m.t:Math.max(0,m.mem.ready-G.time),X=(m.tx+.5)*T,Y=(m.ty+.5)*T;
    ctx.drawImage(RUBBLEIMG,m.tx*T,m.ty*T);
    ring(X,Y+2,rem/MINE_RESPAWN,vis?'#7fe0ff':'#4a8aa0');
    text(Math.ceil(rem),X,Y-1,'#fff',1,'center');
  }
}
function mineEntries(list,x0,x1,y0,y1){
  for(const m of G.mines){
    if(m.tx<x0||m.tx>x1||m.ty<y0||m.ty>y1||!mineShown(m))continue;
    list.push({y:(m.ty+1)*T,d:()=>{
      const vis=!!G.vis[m.i],hp=vis?m.hp:m.mem.hp,dm=hp>m.max*.67?0:hp>m.max*.34?1:2;
      ctx.save();if(vis&&m.flash>0)ctx.filter='brightness(2)';ctx.drawImage(MINEIMG[dm],m.tx*T,m.ty*T-WH);ctx.restore();
      if(hp<m.max){px(ctx,'#000',m.tx*T,m.ty*T-WH-5,16,4);px(ctx,'#7fe0ff',m.tx*T+1,m.ty*T-WH-4,Math.ceil(14*hp/m.max),2);}
      if(Math.sin(G.time*3+m.i)>.93)px(ctx,'#fff',m.tx*T+5+(m.i%5),m.ty*T-WH+4,1,1);
    }});
  }
}
// bots: walk up to a mine they believe is ready and chop it; the last hit is theirs
const mineGoals=m=>[-1,1,-W,W].map(s=>m.i+s).filter(j=>G.map[j]===FLOOR);
function pickMine(b,maxHome){
  const hc=hqCentre(hqOf(b.team)),here=tileOf(b);let best=null,bs=1e9;
  for(const m of G.mines){
    const o=m.obs[b.team],X=(m.tx+.5)*T,Y=(m.ty+.5)*T;
    if(maxHome&&Math.hypot(X-hc.x,Y-hc.y)>maxHome)continue;
    const goals=mineGoals(m);if(!goals.length)continue;
    const dist=navField(b.team,goals)[here];if(dist>=1e8)continue;
    if(!o.full&&o.ready>G.time+dist/(b.role.speed/T)+2)continue;      // still on cooldown when we would arrive
    const score=dist-(1-(o.hp||m.max)/m.max)*10;                       // a half-chopped mine is worth racing for
    if(score<bs){bs=score;best=m;}
  }
  return best;
}
function mineJob(b,dt){
  const br=b.brain,defender=b.job==='defender';
  if(!(b.weapon<0||RATING[b.weapon]<6||b.bricks<4))return false;
  if(!br.mineSel||G.time>br.mineAt||br.mineSel.state!=='full'){br.mineSel=pickMine(b,defender?18*T:0);br.mineAt=G.time+1.5;}
  const m=br.mineSel;if(!m||m.state!=='full')return false;
  const X=(m.tx+.5)*T,Y=(m.ty+.5)*T,d=Math.hypot(X-b.x,Y-b.y),mv=nextMove(b),reach=mv.shot?mv.range-mv.hit-2:mv.range-2;
  br.state='mine';
  const t=d<=reach?raycast(b.x,b.y,X,Y):null;
  if(t&&t.tx===m.tx&&t.ty===m.ty){
    br.want=false;const a=Math.atan2(Y-b.y,X-b.x);turn(b,a,dt,12);
    const along=raycast(b.x,b.y,b.x+Math.cos(b.aim)*(reach+4),b.y+Math.sin(b.aim)*(reach+4));
    if(angDiff(b.aim,a)<.05&&along&&along.tx===m.tx&&along.ty===m.ty)attack(b);
  }else if(d<2.4*T){br.want=true;steer(b,Math.atan2(Y-b.y,X-b.x),dt,.7);turn(b,Math.atan2(Y-b.y,X-b.x),dt,8);}
  else travel(b,mineGoals(m),dt);
  return true;
}

function updateBot(b,dt){
  const br=b.brain,home=hqOf(b.team),hc=hqCentre(home);
  br.want=false;b.brickT-=dt;
  if(home.hitT>(br.builtAt||0)&&br.fortified)br.fortified=false;          // repair after a raid
  if(b.job==='allround'&&br.built&&!br.fortified&&(b.bricks<1||!G.chokes[b.team].some(spotOpen))){br.fortified=true;br.built=false;br.builtAt=G.time;}
  if(br.nudge>0){br.nudge-=dt;steer(b,br.na,dt);return;}
  const on=lootNear(b);
  if(on&&(b.weapon<0||RATING[on.id]>RATING[b.weapon]+1))equip(b,on);
  if(dodge(b))return;
  // retreating only pays off when home is reasonably close; far afield, respawning is quicker
  if(b.hp<b.max*.25&&Math.hypot(b.x-hc.x,b.y-hc.y)<26*T)br.retreat=true;
  if(b.hp>b.max*.8)br.retreat=false;
  // pick a target from what the team can see
  const defender=b.job==='defender',alarm=G.time-home.hitT<6;
  let target=null,best=1e9;
  for(const e of G.seen[b.team]){
    const d=Math.hypot(e.x-b.x,e.y-b.y),fromHome=Math.hypot(e.x-hc.x,e.y-hc.y);
    const wanted=defender?(fromHome<15*T||d<4*T):(d<9*T||(b.job==='allround'&&(alarm||fromHome<12*T)&&fromHome<15*T));
    const score=d+(br.target===e?-16:0)+e.hp*.15;
    if(wanted&&score<best){best=score;target=e;}
  }
  if(br.retreat&&Math.hypot(b.x-hc.x,b.y-hc.y)>2.6*T){
    br.state='retreat';
    if(target&&Math.hypot(target.x-b.x,target.y-b.y)<2.5*T&&b.dashCd<=0){const a=Math.atan2(hc.y-b.y,hc.x-b.x);if(clearDash(b,a))dash(b,Math.cos(a),Math.sin(a));}
    goHome(b,dt);
  }else if(target)fight(b,target,dt);
  else{
    br.target=null;
    const near=intruder(b,hc.x,hc.y,13*T,5);
    // loot worth a detour: something this team has actually seen
    let prize=null,pd=(b.weapon<0?18:6)*T;
    for(const l of G.loot){
      if(!l.known[b.team]||!lootFree(l,b)||(b.weapon>=0&&RATING[l.id]<=RATING[b.weapon]+1))continue;
      const d=Math.hypot(l.x-b.x,l.y-b.y);
      if(defender&&Math.hypot(l.x-hc.x,l.y-hc.y)>14*T)continue;
      if(d<pd){pd=d;prize=l;}
    }
    if((defender||b.job==='allround')&&(near||alarm)){
      br.state='defend';
      const p=near||hc,d=Math.hypot(p.x-b.x,p.y-b.y);
      if(d>2*T)travel(b,near?[tileOf(near)]:hqGoals(home),dt);else turn(b,b.aim+2,dt,3);
    }else if(prize&&(b.weapon<0||!defender)){
      br.state='loot';
      if(Math.hypot(prize.x-b.x,prize.y-b.y)<2*T&&clearWalk(b.x,b.y,prize.x,prize.y))steerTo(b,prize.x,prize.y,dt);else travel(b,[tileOf(prize)],dt);
    }else if((defender||(b.job==='allround'&&!br.fortified&&inBase(b.team,b.x,b.y,2*T)))&&fortify(b,dt)){
      br.built=true;
    }else if(mineJob(b,dt)){
    }else if(defender){
      const missing=G.chokes[b.team].some(s=>G.map[idx(s.tx,s.ty)]===FLOOR);
      if(missing&&b.bricks<1){br.state='restock';if(!inBase(b.team,b.x,b.y,-T))goHome(b,dt);else turn(b,b.aim+2,dt,2);}
      else{
        br.state='guard';
        const posts=G.chokes[b.team].filter((_,i)=>i%5===4),s=posts[Math.floor(G.time/6)%(posts.length||1)];
        if(s){const x=(s.sx-s.dx+.5)*T,y=(s.sy-s.dy+.5)*T;if(Math.hypot(x-b.x,y-b.y)>6)travel(b,[idx(s.sx-s.dx,s.sy-s.dy)],dt);else turn(b,Math.atan2(s.dy,s.dx)+Math.sin(G.time*1.5)*.7,dt,4);}
      }
    }else{
      const lead=b.job==='attacker'?intruder(b,b.x,b.y,8*T,3):null;
      if(lead&&Math.hypot(lead.x-b.x,lead.y-b.y)>T){br.state='hunt';travel(b,[tileOf(lead)],dt,false);turn(b,Math.atan2(lead.y-b.y,lead.x-b.x),dt);}
      else assault(b,dt);
    }
  }
  // unstick: wanted to move but barely did
  br.stuckT+=dt;
  if(br.stuckT>1){
    if(br.want&&br.state!=='fight'&&br.state!=='kite'&&br.state!=='assault'&&Math.hypot(b.x-br.sx,b.y-br.sy)<5){br.nudge=.35;br.na=Math.random()*6.28;}
    br.stuckT=0;br.sx=b.x;br.sy=b.y;
  }
}

/* ---------- update ---------- */
const input={keys:new Set(),mx:VW/2+40,my:VH/2-40,mouse:false,build:null,moveT:0};
// smart auto-aim: lowest-HP visible enemy in weapon reach, else nearest visible enemy in scan range, else the enemy HQ in reach.
// Walls and fog block it (only what the team can see), and it steps aside while the mouse is being moved.
const autoActive=()=>autoAim&&!input.build&&Date.now()-input.moveT>250;
function autoTarget(h){
  const rng=h.weapon===2?LEAP_RANGE:nextMove(h).range,scan=Math.min(rng+1.5*T,Math.max(4.5*T,rng)),seen=G.seen[G.p.team];
  let low=null,near=null,ld=1e9,nd=1e9;
  for(const e of enemiesOf(h)){
    if(!seen.has(e))continue;
    const d=Math.hypot(e.x-h.x,e.y-h.y);
    if(d>scan||raycast(h.x,h.y,e.x,e.y))continue;
    if(d<=rng&&e.hp<ld){ld=e.hp;low=e;}
    if(d<nd){nd=d;near=e;}
  }
  if(low||near)return low||near;
  let bt=null,bd=1e9;                                   // no players in view: nearest mine (or the HQ) within weapon reach
  for(const m of G.mines){
    if(m.state!=='full'||!G.vis[m.i])continue;
    const X=(m.tx+.5)*T,Y=(m.ty+.5)*T,d=Math.hypot(X-h.x,Y-h.y),t=d<=rng?raycast(h.x,h.y,X,Y):null;
    if(t&&t.tx===m.tx&&t.ty===m.ty&&d<bd){bd=d;bt={x:X,y:Y};}
  }
  const q=G.hqs.foe;
  if(q.hp>0){
    const cx=clamp(h.x,q.tx*T+3,(q.tx+2)*T-3),cy=clamp(h.y,q.ty*T+3,(q.ty+2)*T-3);
    const d=Math.hypot(cx-h.x,cy-h.y);
    if(d<=rng&&d<bd){const t=raycast(h.x,h.y,cx,cy);if(t&&hqAt(t.tx,t.ty)===q)return{x:cx,y:cy};}
  }
  return bt;
}
// snap = true while attacking, so the shot leaves exactly at the target; projectiles then fly straight (no homing)
function aimPlayer(h,dt,snap){
  const mouse=Math.atan2(input.my+G.cam.y-(h.y-6),input.mx+G.cam.x-h.x);
  const tg=autoActive()?autoTarget(h):null;
  if(!tg){h.aim=mouse;return;}
  const ta=Math.atan2(tg.y-h.y,tg.x-h.x),df=Math.atan2(Math.sin(ta-h.aim),Math.cos(ta-h.aim));
  h.aim=snap?ta:h.aim+clamp(df,-16*dt,16*dt);
}
function updateHero(h,dt){
  h.cd-=dt;h.swing-=dt;h.hurt-=dt;h.inv-=dt;h.shield-=dt;h.dashCd=Math.max(0,h.dashCd-dt);h.pounceCd=Math.max(0,h.pounceCd-dt);
  h.ghosts=h.ghosts.filter(g=>(g.t-=dt)>0);
  const ox=h.x,oy=h.y;
  h.moving=false;
  updateCombat(h,dt);
  if(h.dead>0){
    h.dead-=dt;
    if(h.dead<=0){place(h);h.hp=h.max;h.shield=2;h.dashCd=0;h.brain.retreat=false;if(h===G.p)say('BACK IN THE FIGHT',1.5);}
    h.vx=h.vy=0;return;
  }
  if(h===G.p&&!h.bot)aimPlayer(h,dt,input.mouse);
  if(h.kb){
    const t=Math.min(dt,h.kb.t);move(h,h.kb.vx*t,0);move(h,0,h.kb.vy*t);
    if((h.kb.t-=dt)<=1e-6)h.kb=null;
  }else if(h.dash)updateDash(h,dt);
  else if(h.bot)updateBot(h,dt);
  else{
    const [dx,dy]=inputDir();
    h.moving=!!(dx||dy);
    if(h.moving){const l=Math.hypot(dx,dy),s=h.role.speed*(input.build?.65:1)*dt;move(h,dx/l*s,0);move(h,0,dy/l*s);h.walk+=dt;}
  }
  if(h.dead>0)return;
  if(h===G.p&&!h.bot){
    if(input.mouse)attack(h);
    const l=h.weapon<0&&lootNear(h);if(l)equip(h,l);       // bare hands pick up on touch
  }
  h.vx=(h.x-ox)/dt;h.vy=(h.y-oy)/dt;
  {const ti=tileOf(h);if(ti!==h.tile){h.tile=ti;if(G.bush[ti]&&G.map[ti]===FLOOR)rustle(h);}}
  // resting at your own base heals and restocks bricks
  const c=hqCentre(hqOf(h.team));
  const near=Math.hypot(h.x-c.x,h.y-c.y)<3.2*T,home=inBase(h.team,h.x,h.y);
  if(near&&h.hp<h.max){h.regen+=dt;if(h.regen>1){h.regen=0;const v=Math.min(h.max-h.hp,Math.round(h.max*.08));h.hp+=v;num(h.x,h.y-16,'+'+v,'#7ddc6a');}}
  if(home&&h.bricks<10){h.restock=(h.restock||0)+dt;if(h.restock>2.5){h.restock=0;h.bricks++;}}
}
function update(dt){
  G.time+=dt;G.msgT-=dt;G.shake=Math.max(0,G.shake-dt);G.guardT-=dt;
  for(const q of Object.values(G.hqs))q.flash-=dt;
  updateSight();
  G.visT-=dt;if(G.visT<=0){G.visT=.1;refreshFog();}
  if(G.mode==='raid'){
    if(G.flowDirty){G.flow=flowField(hqGoals(G.hqs.ally));G.flowDirty=false;G.pflowT=0;}
    G.pflowT-=dt;
    if(G.pflowT<=0){G.pflow=flowField([tileOf(G.p)]);G.pflowT=.7;}
    G.waveT-=dt;
    if(G.waveT<=0){
      G.wave++;G.waveT=24;
      const n=Math.min(1+G.wave,5);
      for(let i=0;i<n;i++)spawnFoe(G.wave>=3&&i===0,false);
      say('RAIDER WAVE '+G.wave,2);beep(180,.35,'sawtooth',.05,120);
    }
  }
  for(const h of G.heroes){updateHero(h,dt);if(G.state!=='play')return;}
  updateShots(dt);if(G.state!=='play')return;
  updateMines(dt);
  for(const f of G.foes){updateFoe(f,dt);if(G.state!=='play')return;}
  const bodies=G.heroes.filter(h=>h.dead<=0&&!h.dash).concat(G.foes);
  for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
    const a=bodies[i],b=bodies[j];
    if(a===G.p||b===G.p)continue;
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    if(d<6){const s=8*dt,ux=d?dx/d:1,uy=d?dy/d:0;move(a,-ux*s,-uy*s);move(b,ux*s,uy*s);}
  }
  G.foes=G.foes.filter(f=>{if(f.hp>0)return true;burst(f.x,f.y,'#9dbb6a',14,70);if(Math.random()<.3)G.drops.push({x:f.x,y:f.y,t:0});if(visibleAt(f.x,f.y))beep(90,.18,'square',.06,-50);return false;});

  G.drops=G.drops.filter(d=>{
    d.t+=dt;
    if(d.t<.25)return true;
    for(const h of G.heroes){
      if(h.dead>0||h.bricks>=99)continue;
      const dist=Math.hypot(h.x-d.x,h.y-d.y);
      if(dist<26&&!raycast(h.x,h.y,d.x,d.y)){
        if(dist<7){h.bricks++;if(h===G.p){num(h.x,h.y-16,'+1','#f09a70');beep(660,.08,'square',.04,330);}return false;}
        d.x+=(h.x-d.x)/dist*80*dt;d.y+=(h.y-d.y)/dist*80*dt;
        break;
      }
    }
    return true;
  });
  updateFx(dt);
}
function updateFx(dt){
  G.swings=G.swings.filter(o=>(o.t-=dt)>0);
  G.fx=G.fx.filter(o=>{o.t-=dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.z+=o.vz*dt;o.vz-=(o.g??220)*dt;if(o.z<0){o.z=0;o.vz*=-.3;o.vx*=.6;o.vy*=.6;}return o.t>0;});
  G.nums=G.nums.filter(n=>{n.t-=dt;n.y-=18*dt;return n.t>0;});
}

/* ---------- render ---------- */
function camTarget(){return{x:clamp(G.p.x-VW/2,0,W*T-VW),y:clamp(G.p.y-VH/2-6,-WH-18,H*T-VH+36)};}
function snapCam(){G.cam=camTarget();}
function shadow(x,y,w){ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(Math.round(x-w/2),Math.round(y),w,3);ctx.fillRect(Math.round(x-w/2)+2,Math.round(y)-1,w-4,5);}
function drawChar(set,x,y,back,flip,walk,moving,hurt,scale){
  const fr=moving?[1,0,2,0][Math.floor(walk*9)%4]:0;
  const img=(back?set.back:set.front)[fr];
  const w=Math.round(img.width*scale),h=Math.round(img.height*scale);
  ctx.save();ctx.translate(Math.round(x),Math.round(y+3));if(flip)ctx.scale(-1,1);
  if(hurt)ctx.filter='brightness(2.6)';
  ctx.drawImage(img,-w/2,-h,w,h);ctx.restore();
}
function drawFist(x,y,a,ext,skin){
  const fx=Math.round(x+Math.cos(a)*ext),fy=Math.round(y-6+Math.sin(a)*ext);
  px(ctx,O,fx-3,fy-3,6,6);px(ctx,skin,fx-2,fy-2,4,4);
}
// weapon in hand, drawn along +x from the grip
function drawHeld(id,x,y,a,ext){
  const R=(c,X,Y,w,h)=>{px(ctx,O,X-1,Y-1,w+2,h+2);px(ctx,c,X,Y,w,h);};
  ctx.save();ctx.translate(Math.round(x),Math.round(y-6));ctx.rotate(a);ctx.translate(Math.round(ext),0);if(Math.cos(a)<0)ctx.scale(1,-1);
  const S='#dfe6ee',D='#7d8794',Wd='#a0673a',Go='#f0c34a';
  switch(id){
    case 0:R(Wd,-2,-1,3,2);R(Go,1,-3,1,6);R(S,3,-1,8,2);break;
    case 1:R(D,-3,-3,7,6);px(ctx,S,1,-2,3,4);px(ctx,'#c8503c',-3,-3,2,6);break;
    case 2:R('#c8503c',-3,-2,4,4);for(const Y of[-3,0,3])px(ctx,S,1,Y,6,1);break;
    case 3:R(Wd,-3,-1,5,2);R(Go,2,-4,2,8);R(S,5,-2,14,4);px(ctx,D,5,0,14,1);break;
    case 4:R(Wd,-4,-1,20,2);R(S,14,-8,3,8);px(ctx,S,10,-9,5,2);break;
    case 5:R(Wd,-8,0,24,1);R(S,17,-1,5,3);px(ctx,'#c8503c',14,-2,2,5);break;
    case 6:R(Wd,-7,-1,21,2);R('#7fe0ff',15,-3,5,5);break;
    case 7:R('#6a4a32',-2,0,3,4);R(D,-1,-2,9,3);break;
    case 8:R(Wd,-3,-1,12,3);R(D,7,-6,2,13);px(ctx,S,2,-5,1,11);px(ctx,S,3,0,10,1);px(ctx,Go,12,-1,2,3);break;
    case 9:R('#9a6bd6',-1,-5,8,9);px(ctx,'#7fe0ff',2,-2,3,3);px(ctx,S,-1,3,8,1);break;
  }
  ctx.restore();
}
function drawHero(h){
  const back=Math.sin(h.aim)<-.5,flip=Math.cos(h.aim)<0;
  const swinging=h.swing>0,swing=swinging?Math.sin((1-h.swing/.16)*Math.PI):0,st=h.swingStyle;
  const ext=!swinging?7:st==='thrust'||st==='punch'?6+swing*9:st==='shot'?7-swing*2:7;
  const a=h.aim+(swinging&&(st==='arc'||st==='claw')&&h.weapon>=0?(h.swing/.16-.5)*-h.swingArc*Math.PI/180*.8:0);
  const hand=()=>h.weapon<0?drawFist(h.x,h.y,h.aim,ext,'#e8b48a'):drawHeld(h.weapon,h.x,h.y,a,ext);
  const alpha=ctx.globalAlpha;
  for(const g of h.ghosts){ctx.globalAlpha=alpha*g.t*2.2;drawChar(HEROES[h.role.id],g.x,g.y,back,flip,0,false,false,1);px(ctx,ELEMENTS[h.element].mid,Math.round(g.x)-4,Math.round(g.y)-8,8,2);}
  ctx.globalAlpha=alpha;
  if(back)hand();
  if(!(h.shield>0&&Math.floor(G.time*14)%2))drawChar(HEROES[h.role.id],h.x,h.y,back,flip,h.walk,h.moving,h.hurt>0,1);
  if(!back)hand();
}
function drawTag(h){
  const c=h.team?'#e8584a':'#58b7e8';
  px(ctx,'#000',h.x-8,h.y-18,16,3);px(ctx,c,h.x-7,h.y-17,Math.ceil(14*h.hp/h.max),1);
  const job={defender:'DEFENDER',attacker:'ATTACKER',allround:'BOT'}[h.job];
  if(job)text(job,h.x,h.y-25,c,0.85,'center');
}
function drawShot(s){
  const e=ELEMENTS[s.element],x=s.x,y=s.y-6,nx=-s.ay,ny=s.ax;
  const dot=(c,X,Y,w=2)=>px(ctx,c,Math.round(X-w/2),Math.round(Y-w/2),w,w);
  const at=(back,side=0)=>[x-s.ax*back+nx*side,y-s.ay*back+ny*side];
  const trail=len=>{
    for(let i=len;i>1;i-=1){
      if(s.element==='fire')dot(i>len/2?e.edge:e.mid,...at(i*1.3,(Math.random()-.5)*i*.5),i<len/2?3:2);
      else if(s.element==='lightning')dot(i%3?e.mid:e.core,...at(i*1.3,(i%2?2:-2)*(Math.random()+.3)),1);
      else{const j=Math.sin(i*.8+G.time*30)*3;dot(e.edge,...at(i*1.3,j),1);dot(e.mid,...at(i*1.3,-j),1);}
    }
  };
  if(s.kind==='bullet'){                       // small fast tracer
    trail(6);dot(e.edge,x,y,4);dot(e.mid,x,y,3);dot(e.core,x,y,1);
  }else if(s.kind==='bolt'){                   // long heavy shaft with a broad head
    trail(11);
    for(let i=0;i<11;i++)dot(i<8?'#6a4a32':e.mid,...at(i),2);
    for(let i=0;i<4;i++){dot('#17110e',...at(i,i+1),2);dot('#17110e',...at(i,-i-1),2);dot(e.core,...at(i,i*.8),2);dot(e.core,...at(i,-i*.8),2);}
    dot(e.mid,...at(10,3),2);dot(e.mid,...at(10,-3),2);
  }else{                                       // spell orb, one shape per element
    trail(7);
    if(s.element==='fire'){
      dot(e.edge,x,y,8);dot(e.mid,x,y,6);dot(e.core,x,y,3);
      for(let i=0;i<5;i++)dot(i%2?e.mid:e.edge,x+(Math.random()-.5)*11,y+(Math.random()-.8)*10,2);
    }else if(s.element==='lightning'){
      dot(e.mid,x,y,5);dot(e.core,x,y,3);
      for(let k=0;k<4;k++){const a=Math.random()*6.28,m=[x+Math.cos(a)*4,y+Math.sin(a)*4],q=[x+Math.cos(a+.5)*8,y+Math.sin(a+.5)*8];line(e.mid,x,y,m[0],m[1]);line(k%2?e.core:e.mid,m[0],m[1],q[0],q[1]);}
    }else{
      for(let k=0;k<3;k++)for(let i=0;i<5;i++){const a=G.time*18+k*2.09+i*.28,r=3+i*.9;dot(i<2?e.core:i<4?e.mid:e.edge,x+Math.cos(a)*r,y+Math.sin(a)*r,2);}
      dot(e.core,x,y,2);
    }
  }
}
function line(c,x0,y0,x1,y1,w=1){
  const n=Math.max(1,Math.ceil(Math.max(Math.abs(x1-x0),Math.abs(y1-y0))));
  for(let i=0;i<=n;i++)px(ctx,c,Math.round(x0+(x1-x0)*i/n),Math.round(y0+(y1-y0)*i/n),w,w);
}
function drawSwing(o){
  const p=o.owner,X=p.x,Y=p.y-6,e=ELEMENTS[o.element],life=Math.min(1,o.t/.1);
  ctx.globalAlpha=life;
  // every effect stops at walls, so it shows exactly what the attack can reach
  const reach=a=>{for(let r=2;r<=o.r;r+=2)if(raycast(p.x,p.y,p.x+Math.cos(a)*r,p.y+Math.sin(a)*r))return r-2;return o.r;};
  const at=(a,r)=>[X+Math.cos(a)*r,Y+Math.sin(a)*r];
  const dot=(c,a,r,w=2)=>{const [x,y]=at(a,r);px(ctx,c,Math.round(x),Math.round(y),w,w);};
  const jag=()=>o.element==='lightning'?(Math.random()-.5)*3:o.element==='fire'?-Math.random()*2:0;
  if(o.style==='claw'){                        // three raking lines, mirrored on the second swipe
    const dir=o.mirror?-1:1;
    for(let k=0;k<3;k++){
      let last=null;
      for(let i=0;i<=8;i++){
        const u=i/8,a=o.a+dir*(u-.5)*o.half*2,r=reach(a);
        const rr=Math.max(0,r-k*4-(1-u)*5+jag()),pt=at(a,rr);
        if(last&&rr>3){line(k===1?e.core:e.mid,last[0],last[1],pt[0],pt[1],u>.2&&u<.85?2:1);if(o.element==='fire'&&Math.random()<.3)px(ctx,e.edge,Math.round(pt[0]),Math.round(pt[1]-3),1,3);}
        last=pt;
      }
    }
  }else if(o.style==='thrust'||o.style==='punch'){
    const r=reach(o.a),nx=-Math.sin(o.a),ny=Math.cos(o.a);
    let last=at(o.a,6);
    for(let d=8;d<=r;d+=3){
      const [x,y]=at(o.a,d);
      if(o.element==='fire'){for(let k=0;k<3;k++){const j=(Math.random()-.5)*7*(1-d/(r+8));px(ctx,[e.core,e.mid,e.edge][k],Math.round(x+nx*j),Math.round(y+ny*j-k),k?2:3,k?2:3);}}
      else if(o.element==='lightning'){const j=(Math.random()-.5)*8,pt=[x+nx*j,y+ny*j];line(e.mid,last[0],last[1],pt[0],pt[1],2);line(e.core,last[0],last[1],pt[0],pt[1]);last=pt;}
      else{const w=4*Math.sin(Math.PI*d/(r+4));px(ctx,e.core,Math.round(x),Math.round(y),2,2);px(ctx,e.mid,Math.round(x+nx*w),Math.round(y+ny*w),2,2);px(ctx,e.edge,Math.round(x-nx*w),Math.round(y-ny*w),2,2);}
    }
    if(o.style==='punch'){                     // impact ring at the end of a punch
      const [x,y]=at(o.a,Math.max(0,r-5)),R=3+(1-life)*4+2;
      for(let q=0;q<6.28;q+=.5)px(ctx,q%1<.5?e.core:e.mid,Math.round(x+Math.cos(q)*(R+jag())),Math.round(y+Math.sin(q)*(R+jag())),2,2);
    }else{const [x,y]=at(o.a,r);line(e.core,...at(o.a-.16,r-6),x,y,2);line(e.core,...at(o.a+.16,r-6),x,y,2);}   // spear point
  }else{
    const a0=o.a-o.half,a1=o.a+o.half;
    if(o.element==='fire'){
      for(let a=a0;a<=a1;a+=.07){const r=reach(a);if(r<3)continue;
        dot(e.edge,a,r,3);dot(e.mid,a,r-2-Math.random()*3,3);if(Math.random()<.6)dot(e.core,a,r-4-Math.random()*4,2);
        if(Math.random()<.18){const [x,y]=at(a,r);px(ctx,e.mid,Math.round(x),Math.round(y-3-Math.random()*5),1,3);}}
    }else if(o.element==='lightning'){
      let last=null;
      for(let a=a0;a<=a1+.01;a+=.22){const r=Math.max(0,reach(a)-Math.random()*6),pt=at(a,r);
        if(last){line(e.edge,last[0]+1,last[1]+1,pt[0]+1,pt[1]+1);line(e.mid,last[0],last[1],pt[0],pt[1],2);line(e.core,last[0],last[1],pt[0],pt[1]);}
        if(r>10&&Math.random()<.35){const q=at(a+(Math.random()-.5)*.3,r*.55);line(e.mid,pt[0],pt[1],q[0],q[1]);}
        last=pt;}
    }else{
      for(let a=a0;a<=a1;a+=.06){const r=reach(a);if(r<3)continue;
        const bulge=Math.sin(Math.PI*(a-a0)/(a1-a0));
        for(let k=0;k<1+bulge*4;k++)dot(k===0?e.core:k<3?e.mid:e.edge,a,r-k*1.5,2);
        if(r>12&&bulge>.5)dot(e.edge,a,r*.6,1);}
    }
    if(o.heavy)for(let a=a0;a<=a1;a+=.09){const r=reach(a);if(r>12){dot(e.edge,a,r-7+jag(),3);dot(e.mid,a,r-10+jag(),2);}}
    if(o.pull)for(let a=a0+.2;a<a1;a+=.55){const r=reach(a);if(r>14){const s=r*(.45+life*.4);line(e.core,...at(a,s),...at(a,s-6));line(e.mid,...at(a,s-6),...at(a-.14,s-3));}}  // inward hooks
  }
  ctx.globalAlpha=1;
}
function render(){
  ctx.setTransform(SCALE,0,0,SCALE,0,0);
  ctx.imageSmoothingEnabled=false;
  const t=camTarget();
  G.cam.x+=(t.x-G.cam.x)*.18;G.cam.y+=(t.y-G.cam.y)*.18;
  const sh=G.shake>0?G.shake*12:0;
  const cx=Math.round(G.cam.x+(Math.random()-.5)*sh),cy=Math.round(G.cam.y+(Math.random()-.5)*sh);
  px(ctx,'#0e0c0b',0,0,VW,VH);
  ctx.save();ctx.translate(-cx,-cy);
  const x0=Math.max(0,Math.floor(cx/T)),x1=Math.min(W-1,Math.floor((cx+VW)/T));
  const y0=Math.max(0,Math.floor(cy/T)-1),y1=Math.min(H-1,Math.floor((cy+VH+WH)/T)+2);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    ctx.drawImage(floors[idx(x,y)],x*T,y*T);
    if(solidT(x,y-1)&&!solidT(x,y)){ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(x*T,y*T,T,4);}
  }
  for(const o of G.props)ctx.drawImage(PROPIMG[o.k],o.x,o.y);
  drawMineGround();

  const p=G.p,seen=G.seen[G.p.team];
  const shown=h=>h.dead<=0&&(h.team===p.team||seen.has(h));     // fog hides enemies
  // Y-sorted pass
  const list=[];
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const k=G.map[idx(x,y)];
    if(k===RUIN||k===BUILT||k===BORDER)list.push({y:(y+1)*T,d:()=>{
      const i=idx(x,y),max=k===BUILT?HP_BUILT:HP_RUIN;
      const dm=k===BORDER?0:G.hp[i]>max*.67?0:G.hp[i]>max*.34?1:2;
      ctx.drawImage(wallImgs[k===RUIN?'ruin':k===BUILT?'built':'border'][dm][G.vari[i]],x*T,y*T-WH);
    }});
  }
  for(const q of Object.values(G.hqs))list.push({y:(q.ty+2)*T,d:()=>{
    const X=q.tx*T,Y=(q.ty+2)*T-46;
    if(q.hp<=0){px(ctx,'#3a3430',X+1,Y+30,30,15);px(ctx,'#5b524a',X+4,Y+26,10,8);px(ctx,'#4a423b',X+17,Y+22,9,12);return;}
    ctx.save();if(q.flash>0)ctx.filter='brightness(2)';ctx.drawImage(HQIMG[q.side],X,Y);ctx.restore();
  }});
  mineEntries(list,x0,x1,y0,y1);
  for(const b of G.bushes)if(b.tx>=x0&&b.tx<=x1&&b.ty>=y0&&b.ty<=y1&&G.map[b.i]===FLOOR){
    list.push({y:b.ty*T+1,d:()=>ctx.drawImage(BUSHBODY[b.v][b.mask],b.tx*T,b.ty*T)});
    if(!(b.mask&4))list.push({y:(b.ty+1)*T-1,d:()=>ctx.drawImage(BUSHFRINGE[b.v],b.tx*T,b.ty*T)});
  }
  for(const d of G.drops)if(visibleAt(d.x,d.y))list.push({y:d.y+2,d:()=>{
    const bob=Math.round(Math.sin(G.time*5+d.x)*1.5)+2;
    shadow(d.x,d.y,8);ctx.drawImage(BRICKIMG,Math.round(d.x-4),Math.round(d.y-4-bob));
  }});
  for(const l of G.loot)if(visibleAt(l.x,l.y))list.push({y:l.y+2,d:()=>{
    const bob=Math.round(Math.sin(G.time*3+l.x)*2)+4,X=Math.round(l.x),Y=Math.round(l.y);
    ctx.fillStyle=`rgba(255,227,106,${.18+.1*Math.sin(G.time*6)})`;ctx.fillRect(X-8,Y-3,16,8);ctx.fillRect(X-5,Y-5,10,12);
    shadow(X,Y,10);ctx.drawImage(ICONIMG[l.id],X-6,Y-10-bob);
  }});
  for(const f of G.foes)if(seen.has(f))list.push({y:f.y+3,d:()=>{
    shadow(f.x,f.y,f.brute?14:10);
    const a=Math.atan2((f.target&&f.target.type==='wall'?(f.target.ty+.5)*T:p.y)-f.y,(f.target&&f.target.type==='wall'?(f.target.tx+.5)*T:p.x)-f.x);
    drawChar(f.brute?BRUTE:RAID,f.x,f.y,f.back,f.flip,f.walk,f.wind<=0,f.hurt>0,f.brute?1.35:1);
    if(f.wind>0){drawFist(f.x,f.y,a,f.wind>.12?5:12,'#9dbb6a');text('!',f.x-1,f.y-(f.brute?27:22),'#ffd23b');}
    if(f.hp<f.max){px(ctx,'#000',f.x-7,f.y-(f.brute?20:15),14,3);px(ctx,'#e8584a',f.x-6,f.y-(f.brute?19:14),Math.ceil(12*f.hp/f.max),1);}
  }});
  for(const h of G.heroes)if(shown(h))list.push({y:h.y+3,d:()=>{
    shadow(h.x,h.y,10);
    if(versus()){ctx.strokeStyle=h.team?'#e8584a':'#58b7e8';ctx.beginPath();ctx.ellipse(Math.round(h.x),Math.round(h.y)+2,7,4,0,0,6.29);ctx.stroke();}
    if(hidden(h))ctx.globalAlpha=.5;
    drawHero(h);ctx.globalAlpha=1;
  }});
  list.sort((a,b)=>a.y-b.y);
  for(const e of list)e.d();

  // fog of war: soft shade over everything the team cannot see right now
  ctx.imageSmoothingEnabled=true;ctx.drawImage(fogCv,0,-WH/2,W*T,H*T);ctx.imageSmoothingEnabled=false;

  // silhouette so the player stays visible behind tall walls
  if(p.dead<=0){
    const tx0=Math.floor((p.x-5)/T),tx1=Math.floor((p.x+5)/T),by=Math.floor((p.y+3)/T)+1;
    let hidden=false;for(let x=tx0;x<=tx1;x++)if(inb(x,by)&&solidT(x,by)&&by*T-WH<p.y)hidden=true;
    if(hidden){const keep=p.ghosts;p.ghosts=[];ctx.globalAlpha=.4;drawHero(p);p.ghosts=keep;ctx.globalAlpha=1;}
  }
  for(const h of G.heroes)if(h!==p&&shown(h))drawTag(h);
// Đổi h.team===0 thành h.team===p.team
  for(const h of G.heroes)if(h.team===p.team&&hidden(h)){    const X=Math.round(h.x),Y=Math.round(h.y)-(h===p?25:32);
    px(ctx,'#000',X-5,Y-1,10,6);px(ctx,'#e9f5e1',X-4,Y,8,4);px(ctx,'#2b8a4a',X-2,Y,4,4);px(ctx,'#0b0b0b',X-1,Y+1,2,2);px(ctx,'#fff',X-2,Y,1,1);
  }
  // attack target outline (only destructible bricks and resource mines)
  if(p.dead<=0&&G.state==='play'&&!input.build){
    const a=raycast(p.x,p.y,p.x+Math.cos(p.aim)*weapon().range,p.y+Math.sin(p.aim)*weapon().range);
    if(a){const k=G.map[idx(a.tx,a.ty)];if(k===BUILT||k===MINE){ctx.strokeStyle='rgba(255,240,200,.75)';ctx.strokeRect(a.tx*T+.5,a.ty*T-WH+.5,T-1,T-1);}}
  }
  // build preview grid
  if(input.build&&p.dead<=0){
    const b=buildTarget(),c=b.ok?'125,220,106':'232,88,74';
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      if(solidT(b.tx+x,b.ty+y)&&(x||y))continue;
      ctx.strokeStyle=`rgba(${c},${x||y?.35:1})`;ctx.strokeRect((b.tx+x)*T+.5,(b.ty+y)*T+.5,T-1,T-1);
    }
    ctx.fillStyle=`rgba(${c},.35)`;ctx.fillRect(b.tx*T,b.ty*T,T,T);
    ctx.globalAlpha=.55;if(b.ok)ctx.drawImage(wallImgs.built[0][0],b.tx*T,b.ty*T-WH);ctx.globalAlpha=1;
    ctx.strokeStyle=`rgb(${c})`;ctx.strokeRect(b.tx*T+.5,b.ty*T-WH+.5,T-1,T+WH-1);
    if(!b.ok)text(b.why,(b.tx+.5)*T,b.ty*T-WH-7,'#ff9a8c',1,'center');
  }
  // effects are only drawn where the team can see, so fog never leaks positions
  // Đổi o.owner.team===0 thành o.owner.team===p.team
  for(const o of G.swings)if(o.owner.dead<=0&&(o.owner.team===p.team||seen.has(o.owner)))drawSwing(o);
  // Đổi o.team===0 thành o.team===p.team
  for(const o of G.shots)if(o.team===p.team||visibleAt(o.x,o.y))drawShot(o);
  if(p.dead<=0&&G.state==='play'){
    if(weapon().shot&&!input.build){        // range guide, ends at the first wall
      const maxGuide=Math.min(weapon().range,Math.hypot(W*T,H*T));
      for(let r=14;r<=maxGuide;r+=6){const X=p.x+Math.cos(p.aim)*r,Y=p.y+Math.sin(p.aim)*r;if(raycast(p.x,p.y,X,Y))break;px(ctx,'rgba(255,240,200,.55)',Math.round(X),Math.round(Y-6));}
    }
    const l=lootNear();
    if(l&&p.weapon>=0)text('F: TAKE '+WEAPONS[l.id].name,p.x,p.y-34,'#ffe36a',1.7,'center');
    for(const o of G.loot)if(o!==l&&visibleAt(o.x,o.y)&&Math.hypot(o.x-p.x,o.y-p.y)<3*T)text(WEAPONS[o.id].name,o.x,o.y-26,'#ffe36a',1.7,'center');
  }
  for(const o of G.fx){if(!visibleAt(o.x,o.y))continue;px(ctx,o.c,Math.round(o.x),Math.round(o.y-o.z),2,2);if(o.streak)px(ctx,o.c,Math.round(o.x-o.vx*.04),Math.round(o.y-o.z-o.vy*.04),2,1);}
  for(const q of Object.values(G.hqs)){        // HQ health bars, always on top
    const X=q.tx*T,Y=Math.max((q.ty+2)*T-53,cy+2);
    px(ctx,'#000',X-2,Y,36,6);px(ctx,'#3a2a26',X-1,Y+1,34,4);
    px(ctx,q.team?'#e8584a':'#58b7e8',X-1,Y+1,Math.ceil(34*q.hp/q.max),4);
  }
  for(const n of G.nums)if(visibleAt(n.x,n.y+14))text(n.v,n.x,n.y,n.c,1,'center');
  ctx.restore();
  hud(cx,cy);
}
function hud(cx,cy){
  const p=G.p,myT=p.team,a=myT?G.hqs.foe:G.hqs.ally,f=myT?G.hqs.ally:G.hqs.foe,seen=G.seen[myT];
  const bar=(x,y,w,v,max,c,label)=>{px(ctx,'#000',x,y,w+2,7);px(ctx,'#3a2f2a',x+1,y+1,w,5);px(ctx,c,x+1,y+1,Math.ceil(w*v/max),5);text(label,x,y+9,c);};
  ctx.fillStyle='rgba(12,10,9,.7)';ctx.fillRect(2,2,96,36);
  bar(6,6,86,a.hp,a.max,myT?'#e8584a':'#58b7e8','YOUR HQ '+Math.ceil(a.hp)+'/'+a.max);
  bar(6,23,86,f.hp,f.max,myT?'#58b7e8':'#e8584a',(versus()?'ENEMY HQ ':'RAIDER HQ ')+Math.ceil(f.hp)+'/'+f.max);
  G.heroes.filter(h=>h.team===myT&&h!==p).forEach((h,i)=>{
    const y=41+i*10;ctx.fillStyle='rgba(12,10,9,.7)';ctx.fillRect(2,y,106,9);
    text({defender:'DEFENDER',attacker:'ATTACKER'}[h.job],4,y+2,h.role.hex,0.82);
    if(h.dead>0)text('DOWN '+Math.ceil(h.dead),46,y+2,'#a8998a',0.82);
    else{px(ctx,'#46302d',46,y+2,58,4);px(ctx,'#5fcf62',46,y+2,Math.ceil(58*h.hp/h.max),4);}
  });
  // player panel: weapon slot, HP bar, brick count
  const w=weapon(),m=nextMove(),top=VH-36;
  ctx.fillStyle='rgba(12,10,9,.85)';ctx.fillRect(2,top,166,34);
  px(ctx,p.role.hex,5,top+3,28,28);px(ctx,'#241d19',6,top+4,26,26);
  ctx.drawImage(p.weapon<0?FISTIMG:ICONIMG[p.weapon],7,top+5,24,24);
  if(p.cd>0){ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(6,top+4,26,Math.round(26*Math.max(0,Math.min(1,p.cd/m.cd))));}
  text(w.name,37,top+3,'#ffe3a8',1.5);
  text(p.element+' '+p.role.name,165,top+3,p.role.hex,1.37,'right');
  // dash indicator: fills as the cooldown runs out
  const dx0=170,ready=p.dashCd<=0,e=ELEMENTS[p.element],fill=Math.round(32*(1-p.dashCd/DASH_CD));
  ctx.fillStyle='rgba(12,10,9,.85)';ctx.fillRect(dx0,top,32,34);
  px(ctx,ready?e.mid:'#4a3d33',dx0+1,top+1,30,32);px(ctx,'#241d19',dx0+2,top+2,28,30);
  px(ctx,ready?'#3a3128':'#33302c',dx0+2,top+32-Math.min(30,fill),28,Math.min(30,fill));
  for(const o of[6,15])for(let i=0;i<5;i++){const c=ready?e.mid:'#7a6e64';px(ctx,c,dx0+o+i,top+5+i*2,4,2);px(ctx,c,dx0+o+i,top+21-i*2,4,2);}
  text(ready?'DASH':p.dashCd.toFixed(1),dx0+16,top+26,ready?'#fff':'#ffd9b0',0.88,'center');
  px(ctx,'#000',37,top+11,90,9);px(ctx,'#46302d',38,top+12,88,7);
  px(ctx,p.hp>p.max*.3?'#5fcf62':'#e8584a',38,top+12,Math.ceil(88*p.hp/p.max),7);
  text(Math.ceil(p.hp)+'/'+p.max,165,top+12,'#fff',1.6,'right');
  ctx.drawImage(BRICKIMG,38,top+23,13,8);text('X'+p.bricks,54,top+22,p.bricks?'#ffd9b0':'#e8584a',1.75);
  text((w.combo?(p.combo?'SWEEP ':'THRUST '):'')+Math.round(damageOf(m))+(m.hits?'X'+m.hits:'')+' DAMAGE',165,top+25,'#a8998a',1.37,'right');
  // team minimap: unexplored is dark; enemies appear only while someone on the team sees them
  const mx=VW-W-5,my=5;
  const under=[...G.heroes.filter(h=>h.dead<=0&&(h===p||seen.has(h))),...G.foes.filter(f=>seen.has(f))].some(o=>o.x-cx>mx-14&&o.x-cx<VW&&o.y-cy>-8&&o.y-cy<my+H+16);
  ctx.globalAlpha=under?.4:1;
  px(ctx,'#000',mx-2,my-2,W+4,H+4);ctx.drawImage(mapCv,mx,my);
  const dot=(c,o,s=2)=>px(ctx,c,mx+Math.floor(o.x/T)-(s>>1),my+Math.floor(o.y/T)-(s>>1),s,s);
  px(ctx,'#58b7e8',mx+a.tx-1,my+a.ty-1,4,4);px(ctx,'#e8584a',mx+f.tx-1,my+f.ty-1,4,4);
  for(const l of G.loot)if(l.known[0])dot('#ffe36a',l);
  for(const m of G.mines)if(G.explored[m.i])px(ctx,mineShown(m)?'#ff9a3c':'#6a6460',mx+m.tx-1,my+m.ty-1,3,3);
  for(const o of seen)if(o.dead===undefined||o.dead<=0)dot('#ff4d3d',o,3);
  for(const h of G.heroes)if(h.team===0&&h!==p&&h.dead<=0)dot('#58b7e8',h,3);
  if(Math.floor(G.time*4)%2&&p.dead<=0)dot('#fff',p,3);
  if(!under){ctx.fillStyle='rgba(12,10,9,.7)';ctx.fillRect(mx-2,my+H+3,W+4,11);}
  text(G.mode==='raid'?'WAVE '+(G.wave+1)+' IN '+Math.max(0,Math.ceil(G.waveT)):G.mode==='calm'?'PRACTICE':G.mode,VW-5,my+H+6,'#d8cfc0',1,'right');
  ctx.globalAlpha=1;
  // pointer to the enemy HQ when it is off screen
  const ex=(f.tx+1)*T-cx,ey=(f.ty+1)*T-cy;
  if(f.hp>0&&(ex<0||ex>VW||ey<0||ey>VH)){
    const ang=Math.atan2(ey-VH/2,ex-VW/2),r=Math.min(Math.abs((VW/2-80)/Math.cos(ang)),Math.abs((VH/2-40)/Math.sin(ang)));
    const X=VW/2+Math.cos(ang)*r,Y=VH/2+Math.sin(ang)*r;
    ctx.save();ctx.translate(Math.round(X),Math.round(Y));ctx.rotate(ang);ctx.fillStyle='#e8584a';
    ctx.beginPath();ctx.moveTo(6,0);ctx.lineTo(-4,-5);ctx.lineTo(-4,5);ctx.fill();ctx.restore();
  }
  if(G.msgT>0)text(G.msg,VW/2,VH-50,'#ffe3a8',G.msg.length>30?1:2,'center');
  if(p.dead>0)text('RESPAWN IN '+Math.ceil(p.dead),VW/2,VH/2-5,'#fff',2,'center');
}

/* ---------- flow and input ---------- */
let screen='menu', lastMode='raid';
function show(s){
  screen=s;
  $('menu').hidden=s!=='menu';$('pause').hidden=s!=='pause';$('end').hidden=true;
  input.keys.clear();input.mouse=false;input.build=null;
  if(s==='play')cv.focus({preventScroll:true});
}
const cards=ROLES.map((r,i)=>{
  const b=document.createElement('button');
  b.type='button';b.className='role';b.id='role-'+r.id;b.setAttribute('role','radio');b.style.setProperty('--c',r.hex);
  b.innerHTML=`<canvas width="16" height="20"></canvas><b>${r.color.toUpperCase()} ${r.name}</b><span>Element: <strong style="color:${r.hex}">${r.element[0].toUpperCase()+r.element.slice(1)}</strong></span><span><strong>${r.hp}</strong> HP</span><span>Speed: <strong>${r.pace}</strong></span><span>Damage: <strong>${r.dmg}</strong></span>`;
  b.querySelector('canvas').getContext('2d').drawImage(HEROES[r.id].front[0],2,3);
  b.onclick=()=>pick(i);$('roles').appendChild(b);return b;
});
function pick(i){role=ROLES[i];cards.forEach((c,j)=>c.setAttribute('aria-checked',String(i===j)));}
pick(0);
function start(mode){audioOn();lastMode=mode;newGame(mode);show('play');}
$('startRaid').onclick=()=>start('raid');
$('start1v1').onclick=()=>start('1v1');
$('start3v3').onclick=()=>start('3v3');
$('startCalm').onclick=()=>start('calm');
$('again').onclick=()=>start(lastMode);
$('resume').onclick=()=>{show('play');};
$('quit').onclick=$('toMenu').onclick=()=>show('menu');
const playing=()=>screen==='play'&&G.state==='play';
addEventListener('keydown',e=>{
  if(e.code==='KeyM'){muted=!muted;if(playing())say(muted?'SOUND OFF':'SOUND ON',1);return;}
  if(e.code==='Escape'||e.code==='KeyP'){
    if(screen==='pause')show('play');
    else if(playing()){if(input.build)input.build=null;else show('pause');}
    return;
  }
  if(screen==='menu'&&/^(Digit|Numpad)[123]$/.test(e.code)){pick(+e.code.slice(-1)-1);return;}
  if(!playing())return;
  if(e.code==='Space'||e.code==='ShiftLeft'||e.code==='ShiftRight'){e.preventDefault();if(!e.repeat)dash();return;}
  if(e.code==='Tab'){e.preventDefault();if(!e.repeat){autoAim=!autoAim;say(autoAim?'AUTO-AIM ON':'AUTO-AIM OFF',1.2);beep(autoAim?600:300,.08,'square',.04);}return;}
  if(e.code==='KeyF'){if(!e.repeat)swapWeapon();return;}
  if(/^(Key[WASDE])$/.test(e.code))e.preventDefault();
  if(e.code==='KeyE'){if(!e.repeat&&!input.build&&G.p.dead<=0)input.build='key';return;}
  input.keys.add(e.code);
});
addEventListener('keyup',e=>{
  input.keys.delete(e.code);
  if(e.code==='KeyE'&&input.build==='key'){input.build=null;if(playing())placeWall();}
});
function mouseAt(e){const r=cv.getBoundingClientRect();input.mx=(e.clientX-r.left)/r.width*VW;input.my=(e.clientY-r.top)/r.height*VH;}
addEventListener('mousemove',e=>{if(!G)return;const ox=input.mx,oy=input.my;mouseAt(e);if(Math.hypot(input.mx-ox,input.my-oy)>.6)input.moveT=Date.now();});
cv.addEventListener('mousedown',e=>{
  if(!playing())return;
  e.preventDefault();audioOn();cv.focus({preventScroll:true});mouseAt(e);
  aimPlayer(G.p,1/60,true);
  if(e.button===0){if(input.build)input.build=null;else{input.mouse=true;attack();}}
  if(e.button===2&&G.p.dead<=0)input.build='mouse';
});
addEventListener('mouseup',e=>{
  if(e.button===0)input.mouse=false;
  if(e.button===2&&input.build==='mouse'){input.build=null;if(playing())placeWall();}
});
cv.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('blur',()=>{if(G&&playing())show('pause');});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&G&&playing())show('pause');});

let last=0,acc=0;
function frame(ts){
  const dt=Math.min(.1,(ts-last)/1000||0);last=ts;
  if(screen==='play'){
    acc+=dt;
    while(acc>=1/60){acc-=1/60;if(G.state==='play')update(1/60);else{updateFx(1/60);G.shake=0;}}
  }
  render();
  requestAnimationFrame(frame);
}
newGame('calm',12345);G.msgT=0;
requestAnimationFrame(frame);
window.__rubble={get G(){return G},input,start,update,attack,nextMove,render,dash,hurtPlayer,hurt,pick,makeHero,place,spawnWeapon,junctions,swapWeapon,ROLES,WEAPONS,placeWall,buildTarget,raycast,damageHQ,updateSight,teamSees,heroSees,updateBot,fight,inBase,T,W,H};
})();