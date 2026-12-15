// 紙面閱讀及異色使用同一幅原稿的透明輪廓。預先輸出遊戲圖層，避免手機臨場運算。
// Node >=20, sharp. 不改動輸入的 PNG。RGB 表是百靈誌的月光白、金箔、青花。
const {readFileSync,writeFileSync,mkdirSync,existsSync}=require('node:fs');
const path=require('node:path'),crypto=require('node:crypto'),sharp=require('sharp');
if(!process.argv[2]) throw Error('用法：node scripts/bailing/oils/build.cjs <百靈誌原畫集> [新建輸出目錄]');
const src=path.resolve(process.argv[2]);
const target=path.resolve(process.argv[3]||'oils-output');
if(existsSync(target)) throw Error('請指定新的輸出目錄，以免舊圖混入：'+target);
const app=path.resolve(__dirname,'../../../assets/bailing');
const dest=path.join(target,'art/oils');
const readJson=f=>JSON.parse(readFileSync(f,'utf8'));
const sourceMap=readJson(path.join(src,'selection.json'));
const formMap=readJson(path.join(src,'forms.json'));
const species=readJson(path.join(app,'species.json'));
const kinds=species.species;
const rules=species.rules;
const cap=rules.art.maxKBPerSpecies*1000;
const hash=b=>crypto.createHash('sha256').update(b).digest('hex').slice(0,12);
const clamp=(v,min=0,max=255)=>Math.max(min,Math.min(max,v));
const colors={
 moon:['14182c','44516c','8a9dba','c7d3e6','eef0f4','fffde5','ffffff'],
 gold:['230c06','5a2611','a95619','d9a93c','f8da7c','fff1b2','ffffe6'],
 blue:['091329','102657','234582','2f5597','8cb3dc','e6f4ff','fffefa'],
 ink:['281708','50301c','70462c','9c7450','c39e76','e3cba7','fff6d7']
};
function table(hex){
 const cols=hex.map(s=>[0,2,4].map(i=>parseInt(s.slice(i,i+2),16)));
 return Array.from({length:256},(_,i)=>{
   const u=i*(cols.length-1)/255, a=Math.floor(u), b=Math.min(a+1,cols.length-1);
   return cols[a].map((x,k)=>Math.round(x+(u-a)*(cols[b][k]-x)));
 });
}
const lut=Object.fromEntries(Object.entries(colors).map(([k,c])=>[k,table(c)]));
const frame=(file,width)=>sharp(file).ensureAlpha().resize(width,width*.75,{fit:'contain',background:'#0000'}).raw().toBuffer();
const wrap=(data,width)=>sharp(data,{raw:{width,height:width*.75,channels:4}});
function luma(p,i){return (p[i]*54+p[i+1]*183+p[i+2]*19+128)>>8}
function grade(p,kind){
 const out=Buffer.alloc(p.length), ramp=lut[kind],keep=kind==='moon'?.06:kind==='gold'?.08:.04;
 for(let i=0;i<p.length;i+=4){
   if(!p[i+3]) continue;
   const y=luma(p,i), v=ramp[clamp(Math.round((y-128)*1.10+132))];
   for(let c=0;c<3;c++)out[i+c]=clamp(Math.round(v[c]+keep*(p[i+c]-y)));
   out[i+3]=p[i+3];
 }
 return out;
}
function silhouette(p){
 const q=Buffer.alloc(p.length);
 for(let i=0;i<p.length;i+=4)if(p[i+3]>40){q[i]=49;q[i+1]=35;q[i+2]=25;q[i+3]=p[i+3]>162?255:(p[i+3]-40)*2.08;}
 return q;
}

// 經過線稿的區域只留單色墨線。紙面保留透明，翻頁時沿用圖鑑自己的紙色和紋理。
async function study(p,w,mode){
 const size=p.length/4,lum=Buffer.alloc(size);
 const sketch=mode==='sketch', out=Buffer.alloc(p.length);
 for(let j=0;j<size;j++) { const i=j*4;lum[j]=255-Math.round((255-luma(p,i))*p[i+3]/255); }
 const blur=s=>sharp(lum,{raw:{width:w,height:w*.75,channels:1}}).blur(s).greyscale().raw().toBuffer();
 const [soft,broad]=await Promise.all([blur(.96),blur(sketch?6.6:3.8)]);
 for(let j=0;j<size;j++){
    let i=4*j;
    const mask=p[i+3]/255;
    if(!mask)continue;
    let y=(j/w)|0,x=j-y*w,L=lum[j];
    const fine=Math.max(0,soft[j]-L),edge=Math.max(0,broad[j]-soft[j]),
     tone=1-L/255, grad=Math.abs((soft[j+1]||0)-(soft[j-1]||0))+Math.abs((soft[j+w]||0)-(soft[j-w]||0));
    // 兩組隨形排線。寬度按成品解析度換算，避免細筆在 2x 顯示器上消失。
    const groove=y+.38*x+.12*soft[j]+4*Math.sin(x*.052+y*.019),
          cross=x-.51*y+.07*soft[j]+2.6*Math.cos(y*.045);
    const a=Math.cos(groove*1.34),b=Math.sin(cross*1.07);
    let ink;
    if(sketch){
      ink=(.034+.055*tone+.045*tone*tone+.065*Math.max(0,a)*tone+Math.min(.76,(fine*2.1+edge*2.44+grad*.42)/198));
      out[i]=63;out[i+1]=47;out[i+2]=37;
    }else{
      const stroke=clamp(a*1.2+tone*1.44-.87,0,1)*.34+clamp(b*1.8+tone*2.8-2.9,0,1)*.27;
      ink=.04+tone*.40+stroke+Math.min(.35,(edge*1.4+fine*1.92+grad*.23)/191);
      out[i]=66;out[i+1]=35;out[i+2]=17;
    }
    out[i+3]=clamp(Math.round(255*mask*ink));
 }
 return out;
}
function box(p,w){
 let left=w,right=0,top=w,bottom=0;
 for(let i=0;i<p.length;i+=4) if (p[i+3]>68) {
  const x=(i/4)%w,y=Math.floor(i/(4*w));
  if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;
 }
 if(right<=left||bottom<=top)throw Error('Empty alpha');
 return [left,top,right+1,bottom+1].map(n=>Math.round(1200*n/w));
}

const specs=[
 // 油畫、異色、形態、線稿寬度和色彩品質
 [1200,92,840,81,900,85,800],
 [1152,90,768,78,848,79,736],
 [1104,89,704,76,800,78,688],
 [1024,87,640,73,720,77,640],
 [944,85,576,70,640,75,592],
 [896,82,544,65,608,71,544]
];
const metadataBytes=6000;
const outDir=id=>path.join(dest,id);
const filepath=(id,k,h)=>path.join(outDir(id),k+'.'+h+'.webp');
async function build(s){
 const id=s.id, base=sourceMap[id];
 if(!base)throw Error('缺少原貌 '+id);
 const file=path.join(src,base+'.png');
 const forms=(s.forms||[]).map(f=>{
   const stem=formMap[id+'-'+f.key];
   if(!stem)throw Error('缺少形態 '+id+'-'+f.key);
   return [f.key,path.join(src,stem+'.png')];
 });
 const m=await sharp(file).metadata();if(!m.hasAlpha)throw Error(file+' 不透明');
 for (const [w,q,w2,q2,w3,q3,w4] of specs) {
    const p=await frame(file,w),sized=await frame(file,w2),lines=await frame(file,w4);
    const encode=(qbuf,width,quality,alphaQuality=81)=>wrap(qbuf,width).webp({quality,alphaQuality,effort:5,smartSubsample:true}).toBuffer();
    const bytes={};
    bytes.plate=await encode(p,w,q,91);
    for(const name of ['moon','gold','blue'])bytes[name]=await encode(grade(sized,name),w2,q2);
    for(const [k,f]of forms)bytes['form-'+k]=await encode(await frame(f,w3),w3,q3);
    bytes.silhouette=await encode(silhouette(lines),w4,60,83);
    for(const mode of ['sketch','engraving'])bytes[mode]=await encode(await study(lines,w4,mode),w4,70,mode==='sketch'?48:52);
    const total=Object.values(bytes).reduce((a,x)=>a+x.length,0);
    if(total+metadataBytes>cap)continue;
    const files={};
    mkdirSync(outDir(id),{recursive:true});
    for(const [k,b] of Object.entries(bytes)){
       const h=hash(b);files[k]=h;
       writeFileSync(filepath(id,k,h),b);
    }
    const out={files,bbox:box(p,w),width:w,total};
    console.log(id, w, Math.ceil(total/1000)+'KB',Object.keys(bytes).length);
    return out;
 }
 throw Error(id+' 圖層超出上限');
}
async function main(){
 const rig=await require('./rig.cjs')(src,sourceMap,formMap);
 const meta={},queue=[...kinds];
 const worker=async()=>{while(queue.length){const s=queue.shift();meta[s.id]=await build(s);}};
 await Promise.all(Array.from({length:3},worker));
 const catalog={};let sum=0,count=0,worst=0;
 for(const s of kinds){
  const id=s.id, entry=meta[id];
  const {files,bbox,total}=entry;
  catalog[id]={files,bbox,...rig[id]};
  const cost=Buffer.byteLength(JSON.stringify(catalog[id]))+total;
  if(cost>cap) throw Error('oversize '+id);
  count+=Object.keys(entry.files).length;
  sum+=cost;worst=Math.max(cost,worst);
 }
 writeFileSync(path.join(target,'oil-catalog.js'),'// Generated by scripts/bailing/oils/build.cjs.\nexport const catalog = {\n'+Object.entries(catalog).map(([id,val])=>'  '+JSON.stringify(id)+': '+JSON.stringify(val)+',').join('\n')+'\n};\n');
 await require('./objects.cjs')(src,target,sourceMap);
 console.log('完成',Object.keys(catalog).length,'種',count,'張',Math.ceil(sum/1e6),'MB','最大',Math.ceil(worst/1000),'KB');
}
main().catch(e=>{console.error(e);process.exitCode=1});
