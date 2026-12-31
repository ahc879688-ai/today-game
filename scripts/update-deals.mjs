// 스팀 한국 상점에서 할인 중인 온라인 멀티 게임을 찾아 deals.json을 새로 쓴다.
// 실행: node scripts/update-deals.mjs
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const text=s=>s.replace(/<[^>]+>/g,' ').replace(/&(quot|amp|lt|gt|#39|#x27|nbsp);/g,(_,c)=>({quot:'"',amp:'&',lt:'<',gt:'>','#39':"'",'#x27':"'",nbsp:' '})[c]).replace(/\s+/g,' ').trim();
const num=s=>{const d=(s||'').replace(/[^\d]/g,'');return d?Number(d):null};

// 검색 결과 HTML에서 게임 한 줄씩 읽는다. 묶음 상품은 뺀다.
export const parseRows=html=>html.split(/<a\s/).slice(1).flatMap(a=>{
 const id=/data-ds-appid="(\d+)"/.exec(a)?.[1],name=/<span class="title">([\s\S]*?)<\/span>/.exec(a)?.[1];
 if(!id||!name)return[];
 const pct=num(/class="discount_pct"[^>]*>([^<]*)</.exec(a)?.[1]),orig=num(/class="discount_original_price">([^<]*)</.exec(a)?.[1]),sale=num(/class="discount_final_price[^"]*">([^<]*)</.exec(a)?.[1]);
 return pct&&orig&&sale?[{id:Number(id),name:text(name),price:[orig,sale,pct]}]:[]});

// 소개 글에 적힌 최대 인원. 확실한 표현만 믿고, 없으면 null.
export const maxPlayers=s=>{const v=[...s.matchAll(/(?:최대|up to)\s*(\d{1,2})\s*(?:명|인|players?|friends)/gi),...s.matchAll(/\d{1,2}\s*[~\-–]\s*(\d{1,2})\s*(?:명|인용|인\b|players?)/gi)].map(m=>Number(m[1])).filter(n=>n>=2&&n<=64);return v.length?Math.max(...v):null};

export const knownIds=html=>new Set([...html.matchAll(/st\((\d+)\)/g),...html.matchAll(/',\d+,(\d{3,7})[,\]]/g),...html.matchAll(/,(\d{5,7})\]\}/g)].map(m=>Number(m[1])));

const wait=ms=>new Promise(r=>setTimeout(r,ms));
const get=async u=>{for(let i=0;i<3;i++){const r=await fetch(u,{headers:{'Accept-Language':'ko'}});if(r.ok)return r.json();await wait(5000*(i+1))}throw new Error('스팀 응답 실패: '+u)};

const main=async()=>{
 const known=knownIds(await readFile('index.html','utf8')),found=new Map();
 // 36: 온라인 대전, 38: 온라인 협동
 for(const cat of [38,36])for(let start=0;start<200;start+=50){
  const d=await get(`https://store.steampowered.com/search/results/?query&start=${start}&count=50&specials=1&category1=998&category3=${cat}&cc=kr&l=koreana&infinite=1`);
  parseRows(d.results_html||'').forEach(g=>{if(!known.has(g.id))found.set(g.id,g)});await wait(1500)}
 if(found.size<5)throw new Error('찾은 게임이 너무 적어서 기존 파일을 그대로 둡니다. 스팀 페이지 구조가 바뀌었을 수 있어요.');
 const games=[];
 for(const g of [...found.values()].slice(0,60)){
  try{const d=(await get(`https://store.steampowered.com/api/appdetails?appids=${g.id}&cc=kr&l=koreana`))[g.id]?.data;
   if(d&&d.type==='game')games.push({...g,desc:text(d.short_description||'').slice(0,90),img:d.header_image,max:maxPlayers(text((d.short_description||'')+' '+(d.about_the_game||'')))})}
  catch(e){console.warn(g.name,e.message)}
  await wait(1600)}
 if(!games.length)throw new Error('게임 정보를 하나도 못 받았습니다.');
 const updated=new Date(Date.now()+9*36e5).toISOString().slice(0,10);
 await writeFile('deals.json',JSON.stringify({updated,games},null,1));console.log(updated,games.length+'개 저장')};
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)main().catch(e=>{console.error(e.message);process.exit(1)});
