const fs=require("node:fs"),path=require("node:path");
// 跟著露台油畫的屋脊走。觀測鏡讀同一道 clipPath，月亮與七座星座由遊戲按時刻畫。
const skyline="M0 0H1200V351L1181 343L1174 326L1167 342L1145 345L1117 337L1111 307L1102 343L1089 344L1071 366L1053 358L1021 361L950 360L946 312L942 326L935 264L930 280L916 151L914 100L911 151L899 268L895 261L891 321L885 306L879 359L832 356L823 336L820 356L692 345L690 331L688 346L633 356L624 350L622 358L529 375L423 380L418 354L412 377L402 384L382 374Q371 337 334 324L334 314L328 314L328 294Q328 282 314 279L311 247L309 279Q298 281 295 293L295 317L289 323Q249 336 241 373L231 382L212 377L205 350L198 376L190 387L125 383L111 332L102 377L70 386L0 371Z";
function stageLayers(dir,tags,signature){
 const sizes=[1200,1200];
 const image=(key,x,y,w,h,extra="")=>`<image x="${x}" y="${y}" width="${w}" height="${h}" ${extra} href="data:image/webp;base64,${fs.readFileSync(path.join(dir,key+"."+tags[key]+".webp")).toString("base64")}"/>`;
 const layer=(name,content)=>{
   const svg=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 ${sizes.join(" ")}">${content}</svg>`);
   const key="field-"+name,sig=signature(svg),dest=path.join(dir,key+"."+sig+".svg");
   if(!fs.existsSync(dest))fs.writeFileSync(dest,svg);
   tags[key]=sig;
 };
 if(tags["scene-firmament"]){
   layer("sky-night",`<defs><clipPath id="sky"><path d="${skyline}"/></clipPath></defs><g clip-path="url(#sky)">${image("scene-firmament",0,0,1200,404,'preserveAspectRatio="none"')}</g>`);
 }
 if(tags.moss)layer("moss",image("moss",850,769,227,180));
 if(tags.drip){
   const drops=[318,468,602,744,884].map((x,i)=>{
     const s=[44,29,48,24,38][i];
     return `<use href="#dew" transform="translate(${x} ${119+i%3*2}) scale(${s/48})"/>`;
   });
   layer("drip",`<defs>${image("drip",-14,0,28,48,'id="dew"')}</defs>${drops.join("")}`);
 }
 if(tags.haze){
   layer("fog",`<defs>${image("haze",0,0,1200,445,'preserveAspectRatio="none" id="veil"')}</defs><use href="#veil" transform="translate(-52 145) scale(1.1 1)" opacity=".58"/><use href="#veil" transform="translate(1275 430) scale(-1.2 .85)" opacity=".38"/><use href="#veil" transform="translate(-30 822) scale(1.08 1)" opacity=".65"/>`);
 }
 // 融合雲、鏡框與前景的雨絲，靜態圖塊上下無縫，實際方向和速度由原有動畫控制。
 let seed=27129;
 const rnd=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
 let rain="";
 for(let i=0;i<196;i++){
   const x=Math.round(rnd()*1200),y=Math.round(rnd()*1200),h=Math.round(15+rnd()*52);
   const stroke=`<path d="M${x} ${y}l${-Math.round(h*.17)} ${h}" stroke="${i%4===0?'#ffdca9':i%4===1?'#bae6fa':'#fffef3'}" stroke-width="${(.9+1.8*rnd()).toFixed(2)}" opacity="${(.24+.54*rnd()).toFixed(2)}"/>`;
   rain+=stroke;
   if(y+h>1198)rain+=`<g transform="translate(0 -1200)">${stroke}</g>`;
 }
 layer("rain",'<g stroke-linecap="round" fill="none">'+rain+'</g>');
}
module.exports=stageLayers;
