const fs=require("node:fs"),sharp=require("sharp"),path=require("node:path");
const rig=JSON.parse(fs.readFileSync(path.join(__dirname,"pivots.json"),"utf8"));
// 設計稿的座標以整張圖的百分比記錄，輸出時換成原觀測鏡使用的 1200×900。
function sample(data,x,y,r){
 const candidates=[];
 for(let i=0;i<24;i++){
  const t=Math.PI*i/12;
  const px=Math.round((x+Math.cos(t)*r*1.48)*6),py=Math.round(y*4.5+Math.sin(t)*r*7.8);
  const off=(py*600+px)*4;
  if(px<0||px>=600||py<0||py>=450||data[off+3]<167)continue;
  candidates.push([data[off],data[off+1],data[off+2]]);
 }
 if(!candidates.length)return '513927';
 candidates.sort((a,b)=>a[1]-b[1]);
 return candidates[Math.floor(candidates.length*.56)].map(c=>c.toString(16).padStart(2,"0")).join("");
}
module.exports=async function rigPortraits(src, subjects, forms) {
 const result={};
 for(const [id,[eyes,...limbs]] of Object.entries(rig)){
   const file=subjects[id] || forms[id];
   if(!file)throw Error('缺少動作原稿 '+id);
   const png=path.join(src,file+'.png');
   const px=await sharp(png).resize(600,450,{fit:"contain",background:"#0000"}).ensureAlpha().raw().toBuffer();
   const prop=(i,dim)=>Math.round(i*dim);
   const r={eye:[prop(eyes[0],12),prop(eyes[1],9)]};
   const lids=[];
   for(let i=0;i<eyes.length;i+=3){
    const [x,y,sz]=eyes.slice(i,i+3);
    if(sz>0)lids.push([prop(x,12),prop(y,9),Math.ceil(sz*12),sample(px,x,y,sz)]);
   }
   if(lids.length)r.eyes=lids;
   if(limbs.length)r.pieces=limbs;
   if(id.includes("-")){
     const [base,key]=id.split("-");
     const poses=(result[base]||={}).poses||={};
     let l=600,t=450,h=0,b=0;
     for(let i=0;i<px.length;i+=4)if(px[i+3]>68){
       const x=(i/4)%600,y=Math.floor(i/2400);
       l=Math.min(l,x);t=Math.min(t,y);h=Math.max(h,x+1);b=Math.max(b,y+1);
     }
     r.bbox=[l*2,t*2,h*2,b*2]; poses[key]=r;
   }else result[id]=Object.assign(result[id]||{},r);
 }
 return result;
};
