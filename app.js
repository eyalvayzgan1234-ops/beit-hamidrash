const $=id=>document.getElementById(id);
function node(tag,cls="",text=""){
  const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;
}
function link(text,href,cls=""){const a=node("a",cls,text);a.href=href;return a;}
function button(text,cls,fn){const b=node("button",cls,text);b.type="button";b.onclick=fn;return b;}
function heb(n){
  if(!Number.isInteger(n)||n<1)return String(n);
  let s="";
  for(const [v,l] of [[400,"ת"],[300,"ש"],[200,"ר"],[100,"ק"],[90,"צ"],[80,"פ"],[70,"ע"],[60,"ס"],[50,"נ"],[40,"מ"],[30,"ל"],[20,"כ"],[10,"י"],[9,"ט"],[8,"ח"],[7,"ז"],[6,"ו"],[5,"ה"],[4,"ד"],[3,"ג"],[2,"ב"],[1,"א"]]){
    if(n===15||n===16){s+=n===15?"טו":"טז";n=0;break;}
    while(n>=v){s+=l;n-=v;}
  }
  return s.length===1?s+"׳":s.slice(0,-1)+"״"+s.slice(-1);
}
const enc=encodeURIComponent;
const samples=[
  {id:"berakhot-gemara",name:"ברכות",parts:[{id:"berakhot-gemara",name:"ברכות",section:"דף ב׳ ע״א",chapters:[[
    "תנא היכא קאי דקתני מאימתי?","ותו מאי שנא דתני בערבית ברישא? לתני דשחרית ברישא!"
  ]]}],sample:true},
  {id:"berakhot-mishnah",name:"ברכות",parts:[{id:"berakhot-mishnah",name:"ברכות",section:"פרק א׳, משנה א׳",chapters:[[
    "מאימתי קורין את שמע בערבין?","משעה שהכהנים נכנסים לאכול בתרומתן עד סוף האשמורה הראשונה, דברי רבי אליעזר.","וחכמים אומרים עד חצות. רבן גמליאל אומר עד שיעלה עמוד השחר."
  ]]}],sample:true}
];
const allBooks=(typeof TANAKH!=="undefined"?TANAKH:[]).flatMap(g=>g.books.map(b=>{b.group=g.group;return b;}));
const lookup=new Map();
CORPUS_CATALOG.talmud.push(...MISHNAH_CATALOG);
for(const book of [...allBooks,...samples]) for(const part of book.parts) lookup.set(part.id,{book,part});
for(const item of CORPUS_CATALOG.talmud){
  const len=(item.labels||[]).length;
  const part={
    id:item.id,name:item.name,kind:item.kind,file:item.file,labels:item.labels,
    chapters:len?new Array(len).fill(null):null,
    coords:len?new Array(len).fill(null):null,
    metaByChapter:{}
  };
  const book={id:item.id,name:item.name,kind:item.kind,parts:[part]};
  lookup.set(item.id,{book,part});
}
const corpusCache=new Map(),pendingChunks=new Map();
function registerCorpus(id,data){
  corpusCache.set(id,data);
  const part=lookup.get(id)?.part;
  if(part?.kind&&data.pages){
    part.chapters=data.pages;
    if(data.labels)part.labels=data.labels;
    if(data.coords)part.coords=data.coords;
  }
}
function loadCorpus(id,file){
  if(!file)return Promise.reject(Error("no_local_file"));
  if(corpusCache.has(id))return Promise.resolve(corpusCache.get(id));
  if(pendingChunks.has(id))return pendingChunks.get(id);
  const promise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");script.src=DATA_ROOT+file;
    script.onload=()=>{script.remove();corpusCache.has(id)?resolve(corpusCache.get(id)):reject(Error("missing"));};
    script.onerror=()=>{script.remove();reject(Error("load"));};
    document.head.append(script);
  });
  pendingChunks.set(id,promise);
  promise.catch(()=>pendingChunks.delete(id));
  return promise;
}
async function loadChapterSmart(part,chapter){
  // 1. Primary for speed: load immediately from local data/ file (0ms wait between verses & pages!)
  if(part.file){
    try{
      await loadCorpus(part.id,part.file);
      if(part.chapters?.[chapter-1]?.length)return {source:"local",fromCache:false};
    }catch{}
  }
  // 2. Seamless Sefaria fallback (used automatically if local data/ is missing or removed before cloud deploy)
  if(typeof SefariaService!=="undefined"){
    try{
      const res=await SefariaService.fetchChapter(part,chapter);
      if(res?.verses?.length){
        const total=Math.max(part.labels?.length||0,chapter,part.chapters?.length||0);
        if(!part.chapters)part.chapters=new Array(total).fill(null);
        part.chapters[chapter-1]=res.verses;
        if(res.coords){
          if(!part.coords)part.coords=new Array(total).fill(null);
          part.coords[chapter-1]=res.coords;
        }
        part.metaByChapter=part.metaByChapter||{};
        part.metaByChapter[chapter-1]=res.meta;
        return {source:"sefaria",fromCache:res.fromCache};
      }
    }catch{}
  }
  throw new Error("chapter_unavailable");
}
const readUrl=(id,chapter=1,verse=0)=>"#read/"+enc(id)+"/"+chapter+(verse?"/"+verse:"");
const sampleGroups={"gemara":samples[0],"mishnah":samples[1]};
const topicIcons={
  tanakh:'<path d="M16 8c-4-3-9-4-14-2v20c5-2 10-1 14 2 4-3 9-4 14-2V6c-5-2-10-1-14 2Zm0 0v20M6 12c3-.5 6 0 8 2m-8 4c3-.5 6 0 8 2m12-8c-3-.5-6 0-8 2"/>',
  gemara:'<path d="M5 4h22v24H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3m0 20h20M9 9h13M9 13h13M9 17h8"/>',
  mishnah:'<path d="M4 7h21v19H4zM8 3h20v19M8 11h13m-13 4h13m-13 4h8"/>',
  later:'<path d="M5 5v22h5V5zM13 5v22h5V5zM21 7l4-1 5 20-4 1zM5 10h5m3 11h5"/>'
};
function topicIcon(id){return '<svg viewBox="0 0 32 32" aria-hidden="true">'+topicIcons[id]+'</svg>';}
const expandIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
const collapseIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>';
const pinIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6a1 1 0 0 1 1-1V3H8v2a1 1 0 0 1 1 1z"/></svg>';
const heroArt=`<svg class="hero-art" viewBox="0 0 340 235" aria-hidden="true">
  <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6 6 0" stroke="#DFC388" stroke-width=".65" opacity=".36"/></pattern></defs>
  <g fill="none" stroke="#DFC388" stroke-linejoin="round" stroke-linecap="round">
    <path d="M55 191V95a115 115 0 0 1 230 0v96" stroke-width="1" opacity=".48"/>
    <path d="M66 187V96a104 104 0 0 1 208 0v91M76 183V97a94 94 0 0 1 188 0v86" stroke-width=".8" opacity=".35"/>
    <path d="M34 199h270M48 205h243M65 211h209" opacity=".42"/>
    <path d="m42 159 124-38 128 43-124 42Z" fill="#183152" stroke-width="2"/>
    <path d="m42 159 1 14 127 44 124-41v-12l-124 42Z" fill="url(#hatch)" stroke-width="2"/>
    <path d="m48 168 121 42 119-40m-119 40v7" stroke-width="1"/>
    <path d="m54 139 115-39 112 37-112 42Z" fill="#234570" stroke-width="2"/>
    <path d="M54 139v12l115 41 112-42v-13l-112 42Z" fill="#1B3659" stroke-width="2"/>
    <path d="m61 148 108 38 106-40m-106 33v13" stroke-width="1"/>
    <path d="M170 112c-27-24-66-33-117-21l18 43c40-8 72 3 99 24 27-21 59-32 99-24l18-43c-51-12-90-3-117 21Z" fill="#234570" stroke-width="2.3"/>
    <path d="M170 117c-27-23-66-32-110-22l15 34c39-6 69 6 95 24 26-18 56-30 95-24l15-34c-44-10-83-1-110 22Z" fill="url(#hatch)" stroke-width="1.2"/>
    <path d="M170 117v36m-7-36c-24-19-57-26-91-19m90 26c-22-17-53-24-85-18m83 25c-22-16-47-22-78-17m95 3c24-19 57-26 91-19m-90 26c22-17 53-24 85-18m-83 25c22-16 47-22 78-17" stroke-width="1.2"/>
    <path d="m165 51 5-9 5 9-5 9Zm-43 11 3-5 3 5-3 5Zm94 3 3-5 3 5-3 5Z" fill="#DFC388" stroke-width=".8"/>
    <path d="M170 32v-8m-22 20-5-5m49 5 5-5" opacity=".65"/>
  </g></svg>`;

/* ===================================================
   HEBREW NORMALIZATION & NIKUD-FREE SEARCH
   =================================================== */
function normalizeHebrew(str){
  return String(str||"")
    .replace(/[\u0591-\u05BD\u05BF-\u05C7]/g,"")
    .replace(/[\u05BE\-_/\\.,;:!?()[\]{}׃׀]/g," ")
    .replace(/[׳״'"“”‘’`´]/g,"")
    .replace(/\s+/g," ")
    .trim();
}

function mapNormalizedText(displayStr){
  const chars=[],map=[];
  for(let i=0;i<displayStr.length;i++){
    const ch=displayStr[i];
    if(/[\u0591-\u05BD\u05BF-\u05C7]/.test(ch)){
      if(map.length&&chars[chars.length-1]!==" ")map[map.length-1].end=i+1;
      continue;
    }
    if(/[׳״'"“”‘’`´]/.test(ch))continue;
    if(/[\u05BE\-_/\\.,;:!?()[\]{}׃׀\s]/.test(ch)){
      if(chars.length&&chars[chars.length-1]!==" "){
        chars.push(" ");map.push({start:i,end:i+1});
      }
      continue;
    }
    chars.push(ch);map.push({start:i,end:i+1});
  }
  while(chars.length&&chars[chars.length-1]===" "){chars.pop();map.pop();}
  return {norm:chars.join(""),map};
}

function buildHighlightedSnippet(displayStr,normQuery){
  const frag=document.createDocumentFragment();
  const {norm,map}=mapNormalizedText(displayStr);
  if(!norm||!normQuery){frag.append(document.createTextNode(displayStr));return frag;}
  const spans=[];
  const collect=term=>{
    if(!term)return;
    let pos=0;
    while((pos=norm.indexOf(term,pos))!==-1){
      const endIdx=pos+term.length-1;
      if(map[pos]&&map[endIdx])spans.push([map[pos].start,map[endIdx].end]);
      pos+=Math.max(1,term.length);
    }
  };
  collect(normQuery);
  if(!spans.length){
    for(const w of normQuery.split(" ").filter(Boolean))collect(w);
  }
  if(!spans.length){
    const text=displayStr.length>190?displayStr.slice(0,190)+"…":displayStr;
    frag.append(document.createTextNode(text));
    return frag;
  }
  spans.sort((a,b)=>a[0]-b[0]);
  const merged=[];
  for(const sp of spans){
    if(!merged.length||sp[0]>merged[merged.length-1][1])merged.push([...sp]);
    else merged[merged.length-1][1]=Math.max(merged[merged.length-1][1],sp[1]);
  }
  let winStart=0,winEnd=displayStr.length;
  if(displayStr.length>210){
    const first=merged[0][0];
    winStart=Math.max(0,first-55);
    if(winStart>0){const sp=displayStr.indexOf(" ",winStart);if(sp>0&&sp<first)winStart=sp+1;}
    winEnd=Math.min(displayStr.length,winStart+200);
    if(winEnd<displayStr.length){const sp=displayStr.lastIndexOf(" ",winEnd);if(sp>merged[0][1])winEnd=sp;}
  }
  if(winStart>0)frag.append(document.createTextNode("…"));
  let cursor=winStart;
  for(const [s,e] of merged){
    if(e<=winStart||s>=winEnd)continue;
    const cs=Math.max(s,winStart),ce=Math.min(e,winEnd);
    if(cs>cursor)frag.append(document.createTextNode(displayStr.slice(cursor,cs)));
    const mark=node("mark","search-mark",displayStr.slice(cs,ce));
    frag.append(mark);
    cursor=ce;
  }
  if(cursor<winEnd)frag.append(document.createTextNode(displayStr.slice(cursor,winEnd)));
  if(winEnd<displayStr.length)frag.append(document.createTextNode("…"));
  return frag;
}

let searchIndex=null;
let searchScope="all";
function ensureSearchIndex(){
  if(searchIndex)return searchIndex;
  const books=[];
  for(const g of TANAKH){
    for(const b of g.books){
      books.push({id:b.parts[0].id,name:b.name,sub:"תנ״ך · "+g.group,norm:normalizeHebrew(b.name+" "+g.group),href:readUrl(b.parts[0].id,1,1)});
      if(b.parts.length>1){
        for(const p of b.parts)books.push({id:p.id,name:p.name,sub:"תנ״ך · "+g.group,norm:normalizeHebrew(p.name),href:readUrl(p.id,1,1)});
      }
    }
  }
  for(const item of CORPUS_CATALOG.talmud){
    const sub=item.kind==="bavli"?"תלמוד בבלי":item.kind==="yerushalmi"?"תלמוד ירושלמי":"משנה · סדר "+(item.seder||"");
    books.push({id:item.id,name:item.name,sub,norm:normalizeHebrew(item.name+" "+sub),href:readUrl(item.id,1,1)});
  }
  const tanakhVerses=[];
  for(const b of allBooks){
    for(const part of b.parts){
      for(let c=0;c<part.chapters.length;c++){
        const ch=part.chapters[c];
        for(let v=0;v<ch.length;v++){
          const raw=ch[v];
          tanakhVerses.push({partId:part.id,partName:part.name,chapter:c+1,verse:v+1,raw,norm:normalizeHebrew(raw)});
        }
      }
    }
  }
  searchIndex={books,tanakhVerses};
  return searchIndex;
}

function matchScore(normText,normQuery,words){
  if(normText.includes(normQuery))return 2;
  if(words.length>1&&words.every(w=>normText.includes(w)))return 1;
  return 0;
}

function closeSearchResults(){
  const box=$("searchResults");
  if(box)box.hidden=true;
}

function runGlobalSearch(){
  const input=$("globalSearch"),box=$("searchResults"),clearBtn=$("searchClear");
  if(!input||!box)return;
  const rawQuery=input.value.trim();
  if(clearBtn)clearBtn.hidden=!rawQuery;
  if(!rawQuery){box.hidden=true;box.replaceChildren();return;}
  const normQuery=normalizeHebrew(rawQuery);
  if(normQuery.length<2){
    box.hidden=false;
    box.replaceChildren(node("div","search-empty","הקלידו לפחות שתי אותיות לחיפוש (אפשר בלי ניקוד או גרשיים)."));
    return;
  }
  const idx=ensureSearchIndex();
  const words=normQuery.split(" ").filter(Boolean);
  const inReader=active?.view==="read"&&active.part?.chapters;
  if(!inReader&&searchScope!=="all")searchScope="all";

  const bookMatches=searchScope==="all"
    ? idx.books.filter(b=>matchScore(b.norm,normQuery,words)>0).slice(0,8)
    : [];

  const verseMatches=[];
  const seenKeys=new Set();

  // 1. Search current open chapter / book first (supports Tanakh, Bavli, Yerushalmi, Mishnah)
  if(inReader){
    const part=active.part;
    const chStart=searchScope==="chapter"?active.chapter-1:0;
    const chEnd=searchScope==="chapter"?active.chapter:part.chapters.length;
    for(let c=chStart;c<chEnd;c++){
      const verses=part.chapters[c]||[];
      for(let v=0;v<verses.length;v++){
        const raw=verses[v];
        const norm=normalizeHebrew(raw);
        const score=matchScore(norm,normQuery,words);
        if(!score)continue;
        const key=part.id+":"+(c+1)+":"+(v+1);
        seenKeys.add(key);
        const inCh=c+1===active.chapter;
        const chLabel=part.labels?.[c]||("פרק "+heb(c+1));
        const unitLabel=part.kind==="bavli"?"שורה":part.kind==="yerushalmi"?"קטע":part.kind==="mishnah"?"משנה":"פסוק";
        verseMatches.push({
          partId:part.id,partName:part.name,chapter:c+1,verse:v+1,raw,
          ref:part.name+" · "+chLabel+" · "+unitLabel+" "+heb(v+1),
          badge:inCh?"בפרק הנוכחי":"בספר הנוכחי",
          rank:score+(inCh?4:2)
        });
      }
    }
  }

  // 2. Search whole Tanakh + any loaded Talmud/Mishnah corpora when scope === "all"
  if(searchScope==="all"){
    for(const item of idx.tanakhVerses){
      const key=item.partId+":"+item.chapter+":"+item.verse;
      if(seenKeys.has(key))continue;
      const score=matchScore(item.norm,normQuery,words);
      if(!score)continue;
      seenKeys.add(key);
      verseMatches.push({
        partId:item.partId,partName:item.partName,chapter:item.chapter,verse:item.verse,raw:item.raw,
        ref:item.partName+" · פרק "+heb(item.chapter)+" · פסוק "+heb(item.verse),
        badge:"",
        rank:score
      });
    }
    for(const [id,chunk] of corpusCache.entries()){
      const entry=lookup.get(id);
      if(!entry?.part?.kind||!chunk.pages)continue;
      const part=entry.part;
      for(let c=0;c<chunk.pages.length;c++){
        const page=chunk.pages[c]||[];
        for(let v=0;v<page.length;v++){
          const key=id+":"+(c+1)+":"+(v+1);
          if(seenKeys.has(key))continue;
          const raw=page[v];
          const score=matchScore(normalizeHebrew(raw),normQuery,words);
          if(!score)continue;
          seenKeys.add(key);
          const chLabel=part.labels?.[c]||("פרק "+heb(c+1));
          const unitLabel=part.kind==="bavli"?"שורה":part.kind==="yerushalmi"?"קטע":"משנה";
          verseMatches.push({
            partId:id,partName:part.name,chapter:c+1,verse:v+1,raw,
            ref:part.name+" · "+chLabel+" · "+unitLabel+" "+heb(v+1),
            badge:part.kind==="bavli"?"בבלי":part.kind==="yerushalmi"?"ירושלמי":"משנה",
            rank:score
          });
        }
      }
    }
  }

  verseMatches.sort((a,b)=>b.rank-a.rank);
  const totalCount=verseMatches.length;
  const shownVerses=verseMatches.slice(0,40);

  box.replaceChildren();
  const header=node("div","search-header");
  const summaryText=totalCount
    ? (totalCount>shownVerses.length?`נמצאו ${totalCount} תוצאות · מוצגות ${shownVerses.length} הראשונות`:`נמצאו ${totalCount} תוצאות`)
    : (bookMatches.length?`נמצאו ${bookMatches.length} ספרים ומסכתות`:"לא נמצאו תוצאות");
  header.append(node("span","",summaryText));

  if(inReader){
    const scopes=node("div","search-scopes");
    for(const [sc,label] of [["all","בכל הספרייה"],["book","בספר הנוכחי"],["chapter","בפרק הנוכחי"]]){
      const btn=button(label,"search-scope"+(searchScope===sc?" active":""),()=>{
        searchScope=sc;runGlobalSearch();input.focus();
      });
      scopes.append(btn);
    }
    header.append(scopes);
  }
  box.append(header);

  if(bookMatches.length){
    box.append(node("p","search-group-title","ספרים ומסכתות"));
    const list=node("div","search-book-list");
    for(const b of bookMatches){
      const a=link("",b.href,"search-book-chip");
      a.append(node("span","",b.name),node("small","",b.sub));
      a.onclick=()=>{panelClosed=false;closeSearchResults();};
      list.append(a);
    }
    box.append(list);
  }

  if(shownVerses.length){
    box.append(node("p","search-group-title","פסוקים ומקורות"));
    for(const m of shownVerses){
      const href=readUrl(m.partId,m.chapter,m.verse)+"/"+tabRoute();
      const item=link("",href,"search-item");
      const refRow=node("div","search-item-ref");
      refRow.append(node("span","",m.ref));
      if(m.badge)refRow.append(node("span","search-item-badge",m.badge));
      const textEl=node("div","search-item-text");
      textEl.append(buildHighlightedSnippet(displayText(m.raw),normQuery));
      item.append(refRow,textEl);
      item.onclick=()=>{panelClosed=false;closeSearchResults();};
      box.append(item);
    }
  } else if(!bookMatches.length){
    box.append(node("div","search-empty","לא נמצאו פסוקים או ספרים התואמים לחיפוש. נסו מילה אחרת (אפשר להקליד בלי ניקוד)."));
  }

  box.hidden=false;
}

/* ===================================================
   VIEWS & NAVIGATION
   =================================================== */
const BAVLI_SHAS_ORDER=["Berakhot","Shabbat","Eruvin","Pesachim","Yoma","Sukkah","Beitzah","Rosh Hashanah","Taanit","Megillah","Moed Katan","Chagigah","Yevamot","Ketubot","Nedarim","Nazir","Sotah","Gittin","Kiddushin","Bava Kamma","Bava Metzia","Bava Batra","Sanhedrin","Makkot","Shevuot","Avodah Zarah","Horayot","Zevachim","Menachot","Chullin","Bekhorot","Arakhin","Temurah","Keritot","Meilah","Tamid","Niddah"];
const YERU_SHAS_ORDER=["Berakhot","Peah","Demai","Kilayim","Sheviit","Terumot","Maasrot","Maaser Sheni","Challah","Orlah","Bikkurim","Shabbat","Eruvin","Pesachim","Shekalim","Yoma","Sukkah","Beitzah","Rosh Hashanah","Taanit","Megillah","Moed Katan","Chagigah","Yevamot","Ketubot","Nedarim","Nazir","Sotah","Gittin","Kiddushin","Bava Kamma","Bava Metzia","Bava Batra","Sanhedrin","Makkot","Shevuot","Avodah Zarah","Horayot","Niddah"];

function sumEntryReactions(entry){
  const r=entry?.reactions||{};
  return Object.values(r).reduce((acc,v)=>acc+(Number(v)||0),0);
}

let hebrewPartNameIndex=null;
function resolveKnownPartId(rawPartId){
  let s=String(rawPartId||"").trim();
  if(!s)return "";
  if(lookup.has(s))return s;
  try{
    const dec=decodeURIComponent(s).trim();
    if(lookup.has(dec))return dec;
    s=dec;
  }catch{}
  if(!hebrewPartNameIndex){
    hebrewPartNameIndex=new Map();
    for(const [id,val] of lookup.entries()){
      if(val?.book?.sample)continue;
      const nm=String(val?.part?.name||"").trim();
      if(nm&&!hebrewPartNameIndex.has(nm))hebrewPartNameIndex.set(nm,id);
    }
  }
  return hebrewPartNameIndex.get(s)||(lookup.has(s)?s:"");
}

function resolveEntryCoords(entry){
  const rawKey=String(entry?.unitKey||entry?.sourceKey||"").trim();
  const unitParts=rawKey?rawKey.split(":").map(x=>x.trim()):[];
  const keyPartId=resolveKnownPartId(unitParts[0])||String(unitParts[0]||"").trim();
  const keyCh=Number(unitParts[1]);
  const keyVerse=Number(unitParts[2]);
  const hasValidKeyTriple=Boolean(
    unitParts.length>=3&&
    keyPartId&&
    Number.isFinite(keyCh)&&keyCh>=1&&
    Number.isFinite(keyVerse)&&keyVerse>=1
  );

  const fbPartId=resolveKnownPartId(entry?.partId)||String(entry?.partId||"").trim();
  const fbCh=Number(entry?.chapter);
  const fbVerse=Number(entry?.verse);

  const partId=hasValidKeyTriple?keyPartId:(fbPartId||keyPartId);
  const chapter=hasValidKeyTriple
    ? Math.trunc(keyCh)
    : (Number.isFinite(fbCh)&&fbCh>=1?Math.trunc(fbCh):(Number.isFinite(keyCh)&&keyCh>=1?Math.trunc(keyCh):1));
  const verse=hasValidKeyTriple
    ? Math.trunc(keyVerse)
    : (Number.isFinite(fbVerse)&&fbVerse>=1?Math.trunc(fbVerse):(Number.isFinite(keyVerse)&&keyVerse>=1?Math.trunc(keyVerse):1));
  const unitKey=partId?(partId+":"+chapter+":"+verse):rawKey;
  return {unitKey,partId,chapter,verse};
}

function formatEntryRefShort(entry){
  if(entry?.refLabel)return stripEmojis(entry.refLabel);
  const {partId,chapter:ch,verse:v}=resolveEntryCoords(entry);
  const item=lookup.get(partId);
  if(!item)return "";
  const part=item.part;
  const chLbl=part.labels?.[ch-1]||("פרק "+heb(ch));
  const uLbl=part.kind==="bavli"?"שורה":part.kind==="yerushalmi"?"קטע":part.kind==="mishnah"?"משנה":"פסוק";
  return part.name+" · "+chLbl+" · "+uLbl+" "+heb(v);
}

function entrySourceHref(entry){
  const {partId,chapter:ch,verse:v}=resolveEntryCoords(entry);
  if(!partId||!lookup.has(partId))return "#home";
  return readUrl(partId,ch,v)+"/commentary";
}

function entryHref(entry,focusId=""){
  const {partId,chapter:ch,verse:v}=resolveEntryCoords(entry);
  if(!partId||!lookup.has(partId))return "#home";
  const tab=(entry?.kind==="h"||entry?.parentKind==="h")?"/innovations":"/discussion";
  const targetFocus=focusId||entry?.id||"";
  return readUrl(partId,ch,v)+tab+(targetFocus?"?focus="+enc(targetFocus):"");
}

function navigateToSourceHash(href,closeDlgId=""){
  if(!href)return;
  panelClosed=false;
  if(readingMode&&(href.includes("/discussion")||href.includes("/innovations")||href.includes("?focus="))){
    setReadingMode(false);
  }
  if(closeDlgId)$(closeDlgId)?.close();
  if(location.hash===href){
    cloudUnitKey="";
    render(true);
  }else{
    location.hash=href;
  }
}

function entrySnippet(entry,maxLen=135){
  const raw=stripEmojis(String(entry?.text||"")).replace(/\s+/g," ").trim();
  return raw.length>maxLen?raw.slice(0,maxLen).trim()+"…":raw;
}

async function toggleStudyUnitWithAuth(corpus,tractateId,unitNum,labelText){
  const st=getAuth();
  if(!st.signedIn){
    showToast("התחברו עם גוגל כדי לשמור את הסימון בלוח ההספקים האישי.");
    await handleGoogleLogin();
    if(!getAuth().signedIn)return false;
  }
  try{
    const res=await CloudService.toggleStudyUnit(corpus,tractateId,unitNum);
    showToast(res.completed?("סומן כנלמד: "+labelText):("הוסר הסימון מ"+labelText));
    return true;
  }catch(err){
    showToast(err?.message||"עדכון הסימון לא הצליח.");
    return false;
  }
}

function buildHomeAnchors(schedule){
  const anchors=node("section","home-anchors");
  anchors.id="homeAnchors";
  const st=getAuth();
  const daf=schedule.daf;
  const parasha=schedule.parasha;
  const dafDone=st.signedIn&&typeof CloudService!=="undefined"&&CloudService.isUnitCompleted(daf.corpus,daf.tractateId,daf.unitNum);

  // כרטיס עוגן 1: הדף היומי (בבלי)
  const dafCard=node("article","anchor-card anchor-daf"+(dafDone?" is-done":""));
  const dafHead=node("div","anchor-head");
  dafHead.append(node("span","anchor-badge","הדף היומי · תלמוד בבלי"));
  if(dafDone)dafHead.append(node("span","anchor-done-pill","נלמד"));
  dafCard.append(
    dafHead,
    node("h2","anchor-title",daf.displayTitle),
    node("p","anchor-desc",daf.desc)
  );
  const dafActions=node("div","anchor-actions");
  dafActions.append(link("כניסה לדף היומי ←","#daf-yomi","anchor-primary-btn"));
  const markBtn=button(dafDone?"נלמד היום · בטל סימון":"סמן שלמדתי","anchor-secondary-btn"+(dafDone?" is-marked":""),async ()=>{
    await toggleStudyUnitWithAuth(daf.corpus,daf.tractateId,daf.unitNum,daf.displayTitle);
  });
  dafActions.append(markBtn);
  dafCard.append(dafActions);

  // כרטיס עוגן 2: פרשת השבוע
  const parashaCard=node("article","anchor-card anchor-parasha");
  const pHead=node("div","anchor-head");
  pHead.append(
    node("span","anchor-badge","פרשת השבוע · תורה"),
    node("span","anchor-range",parasha.range)
  );
  parashaCard.append(
    pHead,
    node("h2","anchor-title","פרשת "+parasha.name),
    node("p","anchor-desc",parasha.focus)
  );
  const pActions=node("div","anchor-actions");
  pActions.append(
    link("כניסה לפרשת השבוע ←",parasha.href,"anchor-primary-btn"),
    link("דיונים על הפרשה",readUrl(parasha.bookId,parasha.chapter,parasha.verse)+"/discussion","anchor-secondary-btn")
  );
  parashaCard.append(pActions);

  anchors.append(dafCard,parashaCard);
  return anchors;
}

function refreshHomeAnchors(){
  const existing=$("homeAnchors");
  if(!existing||typeof StudyCalendar==="undefined")return;
  existing.replaceWith(buildHomeAnchors(StudyCalendar.getScheduleSync()));
}

function home(){
  const wrap=node("div","wrap home-wrap");
  const st=getAuth();

  // כותרת בית המדרש (נקייה ומזמינה)
  const hero=node("section","hero home-hero-compact");
  const copy=node("div","hero-copy");
  copy.append(
    node("div","kicker","בית המדרש הדיגיטלי"),
    node("h1","","בית המדרש"),
    node("p","","פותחים ספר, מעיינים במפרשים ולומדים יחד בשקלא וטריא, בחידושים ובמאמרים.")
  );
  const start=node("div","hero-actions");
  start.append(
    link("כניסה לדף היומי ←","#daf-yomi","hero-primary"),
    button("בחירת ספר ···","hero-secondary",libraryPicker)
  );
  if(st.signedIn){
    start.append(button("לוח הסימון שלי","hero-secondary",()=>openLearnerCard(st.user.uid,st.profile?.displayName,st.rankId,"tracker")));
  }
  copy.append(start);
  hero.append(copy);hero.insertAdjacentHTML("beforeend",heroArt);
  wrap.append(hero);

  // 1. שני כרטיסי-עוגן נוכחים: הדף היומי + פרשת השבוע
  if(typeof StudyCalendar!=="undefined"){
    const sched=StudyCalendar.getScheduleSync();
    wrap.append(buildHomeAnchors(sched));
    StudyCalendar.syncWithSefaria().then(updated=>{
      if(lastView==="home"&&updated&&(updated.daf.displayTitle!==sched.daf.displayTitle||updated.parasha.name!==sched.parasha.name)){
        refreshHomeAnchors();
      }
    }).catch(()=>{});
  }

  // המשך לימוד אחרון (אם קיים)
  try{
    const r=JSON.parse(localStorage.getItem("bm-recent")||"null");
    if(r&&lookup.has(r.id)){
      const part=lookup.get(r.id).part;
      const chLbl=part.labels?.[r.chapter-1]||part.section||("פרק "+heb(r.chapter));
      const item=node("div","recent");
      item.append(
        node("span","","המשך לימוד אחרון · "+part.name+" · "+chLbl),
        link("המשך לימוד ←",readUrl(r.id,r.chapter,1),"outline")
      );
      wrap.append(item);
    }
  }catch{}

  // תחומי הספרייה
  const heading=node("div","section-heading");
  heading.append(node("h2","","תחומי הספרייה"),node("p","","בחרו תחום לפתיחת ספר או מסכת"));
  wrap.append(heading);
  const topics=node("div","topics");
  for(const [id,title,sub] of [["tanakh","תנ״ך","כ״ד ספרים · תורה, נביאים וכתובים"],["gemara","תלמוד בבלי","ל״ז מסכתות"],["yerushalmi","תלמוד ירושלמי","ל״ט מסכתות"],["mishnah","משנה","ס״ג מסכתות · שישה סדרים"]]){
    const a=link("","#"+id,"topic");
    const icon=node("span","topic-icon");icon.innerHTML=topicIcon(id==="gemara"?"gemara":id==="yerushalmi"?"later":id);
    a.append(icon,node("strong","",title),node("small","",sub),node("span","arrow","←"));
    topics.append(a);
  }
  wrap.append(topics);

  // 2. המקור שהכי הרבה מעיינים בו עכשיו
  const spotlightSec=node("section","home-section");
  const spHead=node("div","section-heading");
  spHead.append(node("h2","","המקור שהכי הרבה מעיינים בו עכשיו"),node("p","","המקור שמרכז כעת את עיקר העיון והדיון בבית המדרש"));
  spotlightSec.append(spHead);
  const spotlightWrap=node("div","home-spotlight-wrap");
  spotlightWrap.append(node("p","empty","טוען את מוקד העיון הפעיל…"));
  spotlightSec.append(spotlightWrap);
  wrap.append(spotlightSec);

  // 3. שאלות וחידושים אחרונים
  const recentSec=node("section","home-section");
  const rHead=node("div","section-heading");
  rHead.append(node("h2","","שאלות וחידושים אחרונים"),node("p","","עיון חי ודיונים עדכניים של לומדי בית המדרש"));
  recentSec.append(rHead);
  const recentGrid=node("div","featured-grid");
  recentGrid.append(node("p","empty","טוען שאלות וחידושים אחרונים…"));
  recentSec.append(recentGrid);
  wrap.append(recentSec);

  // 4. סוגיות ב"צריך עיון"
  const tzSec=node("section","home-section");
  const tzHead=node("div","section-heading");
  tzHead.append(node("h2","","סוגיות ב״צריך עיון״"),node("p","","קושיות פתוחות ומאתגרות שממתינות לתשובה מיישבת"));
  tzSec.append(tzHead);
  const tzGrid=node("div","featured-grid");
  tzGrid.append(node("p","empty","טוען סוגיות פתוחות…"));
  tzSec.append(tzGrid);
  wrap.append(tzSec);

  // 5. חידושים ומאמרים נבחרים של השבוע
  const weeklySec=node("section","home-section");
  const wHead=node("div","section-heading");
  wHead.append(node("h2","","חידושים ומאמרים נבחרים של השבוע"),node("p","","חידושים ומאמרים שבלטו בעיון השבועי בבית המדרש"));
  weeklySec.append(wHead);
  const weeklyGrid=node("div","weekly-grid");
  weeklyGrid.append(node("p","empty","טוען חידושים ומאמרים נבחרים…"));
  weeklySec.append(weeklyGrid);
  wrap.append(weeklySec);

  const renderHomeDynamic=list=>{
    const validList=(list||[]).filter(e=>{
      if(!e)return false;
      const coords=resolveEntryCoords(e);
      return Boolean(coords.partId&&lookup.has(coords.partId));
    });

    // --- א. המקור שהכי הרבה מעיינים בו עכשיו ---
    spotlightWrap.replaceChildren();
    if(validList.length){
      const byUnit=new Map();
      for(const e of validList){
        const uKey=resolveEntryCoords(e).unitKey;
        if(!byUnit.has(uKey))byUnit.set(uKey,{key:uKey,sample:e,count:0,reacts:0,latestMs:0});
        const bucket=byUnit.get(uKey);
        bucket.count+=1;
        bucket.reacts+=sumEntryReactions(e);
        const ms=(e.createdAt?.seconds||0)*1000;
        if(ms>=bucket.latestMs){bucket.latestMs=ms;bucket.sample=e;}
      }
      const ranked=[...byUnit.values()].sort((a,b)=>(b.count*3+b.reacts)-(a.count*3+a.reacts)||(b.latestMs-a.latestMs));
      const top=ranked[0];
      const spCard=node("article","spotlight-card");
      const spMain=node("div","spotlight-main");
      const spTop=node("div","spotlight-badges");
      spTop.append(
        node("span","status-tag kind-chidush","מוקד העיון הפעיל"),
        node("span","spotlight-stat",top.count+(top.count===1?" דיון פעיל":" דיונים וחידושים"))
      );
      if(top.reacts>0)spTop.append(node("span","spotlight-stat",top.reacts+" סימונים תורניים"));
      spMain.append(
        spTop,
        node("h3","spotlight-title",formatEntryRefShort(top.sample)),
        node("p","spotlight-excerpt",entrySnippet(top.sample,180)),
        renderAuthorMeta(top.sample.authorName||"לומד",top.sample.authorUid,top.sample.authorRank,"",top.sample)
      );
      const spAct=node("div","spotlight-actions");
      spAct.append(link("כניסה לעיון במקור ←",entryHref(top.sample),"primary"));
      spCard.append(spMain,spAct);
      spotlightWrap.append(spCard);
    }else{
      const sched=typeof StudyCalendar!=="undefined"?StudyCalendar.getScheduleSync():null;
      const fallbackTitle=sched?sched.daf.displayTitle:"בראשית · פרק א׳ · פסוק א׳";
      const fallbackHref=sched?"#daf-yomi":readUrl("Genesis",1,1)+"/commentary";
      const inv=node("article","home-invite-card");
      inv.append(
        node("h3","","מוקד העיון מחכה לדיון הראשון"),
        node("p","","היכנסו ל"+fallbackTitle+" או לכל מקור אחר בספרייה, שאלו קושיה או שתפו חידוש — והמקור הפעיל ביותר יופיע כאן."),
        link("כניסה ללימוד ולעיון ←",fallbackHref,"outline")
      );
      spotlightWrap.append(inv);
    }

    // --- ב. שאלות וחידושים אחרונים ---
    recentGrid.replaceChildren();
    const latestItems=validList.slice(0,4);
    if(latestItems.length){
      for(const entry of latestItems){
        const kindLabel=entry.kind==="q"?"שקלא וטריא":(entry.subKind==="article"?"מאמר":"חידוש");
        const badgeCls=entry.kind==="q"?"kind-question":(entry.subKind==="article"?"kind-article":"kind-chidush");
        const card=node("article","featured-card");
        const cHead=node("div","featured-card-head");
        cHead.append(
          node("span","status-tag "+badgeCls,kindLabel),
          node("span","feature-ref-chip",formatEntryRefShort(entry))
        );
        card.append(
          cHead,
          node("h3","",entrySnippet(entry,130)),
          renderAuthorMeta(entry.authorName||"לומד",entry.authorUid,entry.authorRank,"",entry),
          link("פתיחת העיון ←",entryHref(entry),"feature-link")
        );
        recentGrid.append(card);
      }
    }else{
      const inv=node("article","home-invite-card full-span");
      inv.append(
        node("h3","","עדיין אין שאלות או חידושים אחרונים"),
        node("p","","פתחו מקור בתנ״ך, במשנה או בגמרא, שאלו קושיה בשקלא וטריא או כתבו חידוש ראשון לבית המדרש."),
        (() => {
          const row=node("div","invite-actions");
          row.append(
            link("פתיחת הדף היומי ←","#daf-yomi","primary"),
            link("פתיחת בראשית א׳",readUrl("Genesis",1,1)+"/discussion","outline")
          );
          return row;
        })()
      );
      recentGrid.append(inv);
    }

    // --- ג. סוגיות ב"צריך עיון" ---
    tzGrid.replaceChildren();
    const tzItems=validList.filter(e=>e.kind==="q"&&e.tzarichIyun&&!e.wasTzarichResolved).slice(0,4);
    if(tzItems.length){
      for(const entry of tzItems){
        const card=node("article","featured-card tzarich-home-card");
        const cHead=node("div","featured-card-head");
        cHead.append(
          node("span","status-tag tzarich-tag","צריך עיון"),
          node("span","feature-ref-chip",formatEntryRefShort(entry))
        );
        const reactsCount=sumEntryReactions(entry);
        card.append(
          cHead,
          node("h3","",entrySnippet(entry,135)),
          renderAuthorMeta(entry.authorName||"לומד",entry.authorUid,entry.authorRank,reactsCount?reactsCount+" תגובות תורניות":"",entry)
        );
        card.append(link("לנסות ליישב את הקושיה ←",entryHref(entry),"feature-link"));
        tzGrid.append(card);
      }
    }else{
      const inv=node("article","home-invite-card full-span quiet-invite");
      inv.append(
        node("h3","","אין כרגע סוגיות פתוחות ב״צריך עיון״"),
        node("p","","קושיות מאתגרות שמשיבים או מנהל בית המדרש מעבירים ל״צריך עיון״ מרוכזות כאן כדי שכל הלומדים יוכלו לעיין ולהציע יישוב.")
      );
      tzGrid.append(inv);
    }

    // --- ד. חידושים ומאמרים נבחרים של השבוע (2-3 כרטיסים עם כרטיס לומד) ---
    weeklyGrid.replaceChildren();
    const allH=validList.filter(e=>e.kind==="h");
    const weekAgoSec=Math.floor(Date.now()/1000)-(7*86400);
    const thisWeekH=allH.filter(e=>(e.createdAt?.seconds||0)>=weekAgoSec);
    const sortWeekly=(a,b)=>sumEntryReactions(b)-sumEntryReactions(a)||((b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    const chosen=[...thisWeekH].sort(sortWeekly).slice(0,3);
    if(chosen.length<2){
      for(const item of [...allH].sort(sortWeekly)){
        if(chosen.length>=3)break;
        if(!chosen.some(x=>x.id===item.id))chosen.push(item);
      }
    }
    if(chosen.length){
      for(const entry of chosen){
        const isArt=entry.subKind==="article";
        const card=node("article","featured-card weekly-card");
        const cHead=node("div","featured-card-head");
        cHead.append(
          node("span","status-tag "+(isArt?"kind-article":"kind-chidush"),isArt?"מאמר":"חידוש"),
          node("span","feature-ref-chip",formatEntryRefShort(entry))
        );
        const rCount=sumEntryReactions(entry);
        card.append(
          cHead,
          node("h3","",entrySnippet(entry,145)),
          renderAuthorMeta(entry.authorName||"לומד",entry.authorUid,entry.authorRank,rCount?(rCount+(isArt?" סימני מאמר יפה":" סימני חידוש יפה")):"",entry)
        );
        const foot=node("div","weekly-card-foot");
        foot.append(link(isArt?"לקריאת המאמר ←":"לקריאת החידוש ←",entryHref(entry),"feature-link"));
        if(entry.authorUid){
          foot.append(button("כרטיס הלומד","text-btn",()=>openLearnerCard(entry.authorUid,entry.authorName||"לומד",entry.authorRank||"mevakesh")));
        }
        card.append(foot);
        weeklyGrid.append(card);
      }
    }else{
      const inv=node("article","home-invite-card full-span");
      inv.append(
        node("h3","","חידושים ומאמרים נבחרים של השבוע"),
        node("p","","החידושים והמאמרים הבולטים שיפורסמו השבוע בבית המדרש יוצגו כאן עם גישה ישירה לכרטיס הלומד של הכותב."),
        link("לפרסום חידוש או מאמר על פרשת השבוע ←",typeof StudyCalendar!=="undefined"?StudyCalendar.getScheduleSync().parasha.href.replace(/\/commentary$/,"/innovations"):readUrl("Genesis",1,1)+"/innovations","outline")
      );
      weeklyGrid.append(inv);
    }
  };

  if(typeof CloudService!=="undefined"&&CloudService.isReady()){
    CloudService.fetchRecentApprovedHighlights().then(renderHomeDynamic).catch(()=>renderHomeDynamic([]));
  }else{
    renderHomeDynamic([]);
  }
  return wrap;
}
function crumb(items){
  const c=node("nav","crumb");c.setAttribute("aria-label","ניווט");
  items.forEach(([label,href],i)=>{if(i)c.append(node("span","","/"));c.append(href?link(label,href):node("span","",label));});return c;
}
let torahNavMode="parashot";
let bavliNavMode="dapim";

function collection(){
  const wrap=node("div","wrap");wrap.append(crumb([["דף הבית","#home"],["תנ״ך"]]),node("h1","page-title","תנ״ך"),node("p","sub","תורה, נביאים וכתובים · כ״ד ספרים"));
  for(const g of TANAKH){
    const section=node("section","book-group");
    if(g.group==="תורה"&&typeof StudyCalendar!=="undefined"){
      const headRow=node("div","torah-nav-head");
      headRow.append(node("h2","",g.group));
      const toggleBar=node("div","nav-mode-toggle");
      toggleBar.setAttribute("role","tablist");
      toggleBar.setAttribute("aria-label","אופן ניווט בתורה");
      const contentSlot=node("div");

      const paintTorah=()=>{
        contentSlot.replaceChildren();
        toggleBar.querySelectorAll("button").forEach(b=>{
          const act=b.dataset.mode===torahNavMode;
          b.classList.toggle("active",act);
          b.setAttribute("aria-selected",String(act));
        });
        if(torahNavMode==="parashot"){
          const booksWrap=node("div","parasha-books-list");
          for(const b of g.books){
            const part=b.parts[0];
            const parashot=StudyCalendar.getParashotForBook(part.id);
            const card=node("div","parasha-book-block");
            const bHead=node("div","parasha-book-head");
            bHead.append(
              link(b.name,readUrl(part.id,1,1),"parasha-book-title"),
              node("span","meta",parashot.length+" פרשיות")
            );
            const chips=node("div","parasha-chips-grid");
            for(const p of parashot){
              const a=link("",readUrl(p.bookId,p.chapter,p.verse),"parasha-chip");
              a.append(
                node("strong","",p.name),
                node("span","",heb(p.chapter)+", "+heb(p.verse))
              );
              a.title="פרשת "+p.name+" — פתיחה מפרק "+heb(p.chapter)+" פסוק "+heb(p.verse);
              chips.append(a);
            }
            card.append(bHead,chips);
            booksWrap.append(card);
          }
          contentSlot.append(booksWrap);
        }else{
          const grid=node("div","book-grid");
          for(const b of g.books){
            const a=link("",readUrl(b.parts[0].id,1,1),"book-card");
            const count=b.parts.reduce((n,p)=>n+p.chapters.length,0);
            a.append(node("strong","",b.name),node("small","",count+" פרקים"));grid.append(a);
          }
          contentSlot.append(grid);
        }
      };

      for(const [mId,mLbl] of [["parashot","לפי פרשיות"],["chapters","לפי פרקים"]]){
        const tb=button(mLbl,"nav-mode-btn"+(torahNavMode===mId?" active":""),()=>{
          torahNavMode=mId;
          paintTorah();
        });
        tb.dataset.mode=mId;
        tb.setAttribute("role","tab");
        tb.setAttribute("aria-selected",String(torahNavMode===mId));
        toggleBar.append(tb);
      }
      headRow.append(toggleBar);
      section.append(headRow,contentSlot);
      paintTorah();
    }else{
      section.append(node("h2","",g.group));
      const grid=node("div","book-grid");
      for(const b of g.books){
        const a=link("",readUrl(b.parts[0].id,1,1),"book-card");
        const count=b.parts.reduce((n,p)=>n+p.chapters.length,0);
        a.append(node("strong","",b.name),node("small","",count+" פרקים"));grid.append(a);
      }
      section.append(grid);
    }
    wrap.append(section);
  }
  return wrap;
}
function otherCollection(kind){
  const name={gemara:"תלמוד בבלי",yerushalmi:"תלמוד ירושלמי",mishnah:"משנה",later:"ראשונים ואחרונים"}[kind];
  const w=node("div","wrap");w.append(crumb([["דף הבית","#home"],[name]]),node("h1","page-title",name));
  if(kind==="later"){w.append(node("p","sub","הספרייה כאן תתרחב עם הוספת מקורות מורשים."));return w;}
  if(kind==="mishnah"){
    w.append(node("p","sub","שישה סדרים · ס״ג מסכתות"));
    for(const seder of ["זרעים","מועד","נשים","נזיקין","קדשים","טהרות"]){
      const sec=node("section","book-group");sec.append(node("h2","","סדר "+seder));
      const grid=node("div","book-grid");
      for(const b of MISHNAH_CATALOG.filter(x=>x.seder===seder)){
        const a=link("",readUrl(b.id,1,1),"book-card");
        a.append(node("strong","",b.name),node("small","",b.labels.length+" פרקים"));grid.append(a);
      }
      sec.append(grid);w.append(sec);
    }
    return w;
  }
  if(kind==="gemara"||kind==="yerushalmi"){
    const corpus=CORPUS_CATALOG.talmud.filter(x=>x.kind===(kind==="gemara"?"bavli":"yerushalmi"));
    const order=["Berakhot","Peah","Demai","Kilayim","Sheviit","Terumot","Maasrot","Maaser Sheni","Challah","Orlah","Bikkurim","Shabbat","Eruvin","Pesachim","Shekalim","Yoma","Sukkah","Beitzah","Rosh Hashanah","Taanit","Megillah","Moed Katan","Chagigah","Yevamot","Ketubot","Nedarim","Nazir","Sotah","Gittin","Kiddushin","Bava Kamma","Bava Metzia","Bava Batra","Sanhedrin","Makkot","Shevuot","Avodah Zarah","Horayot","Zevachim","Menachot","Chullin","Bekhorot","Arakhin","Temurah","Keritot","Meilah","Tamid","Niddah"];
    const position=id=>{const n=order.indexOf(id.replace(/^Jerusalem Talmud /,""));return n<0?999:n;};
    corpus.sort((a,b)=>position(a.id)-position(b.id));
    w.append(node("p","sub",corpus.length+" מסכתות · בחירת מסכת לפתיחת הטקסט"));
    const grid=node("div","book-grid");grid.style.marginTop="22px";
    for(const b of corpus){
      const a=link("",readUrl(b.id,1,1),"book-card");
      a.append(node("strong","",b.name),node("small","",b.kind==="bavli"?"דפי המסכת":"פרקי המסכת"));grid.append(a);
    }
    w.append(grid);return w;
  }
  const b=sampleGroups[kind];w.append(node("p","sub","קטע לדוגמה מתוך מסכת ברכות"));
  const grid=node("div","book-grid");grid.style.marginTop="22px";
  const a=link("",readUrl(b.parts[0].id,1,1),"book-card");a.append(node("strong","","ברכות"),node("small","","קטע לדוגמה"));grid.append(a);w.append(grid);return w;
}
function openPicker(title,content){
  $("pickerTitle").textContent=title;$("pickerBody").replaceChildren(content);if(!$("picker").open)$("picker").showModal();
}
function libraryPicker(){
  const body=node("div","library-picker-body");

  // 1) תנ״ך — סגור כברירת מחדל ונפתח בלחיצה (ללא שורת קיצורים כפולה מעל)
  const tanakhSec=node("details","menu-section library-accordion");
  tanakhSec.append(node("summary","","תנ״ך"));
  const tanakhWrap=node("div","library-tanakh-groups");
  for(const g of TANAKH){
    const sub=node("div","library-sub-group");
    sub.append(node("h3","",g.group));
    const list=node("div","menu-grid");
    for(const b of g.books)list.append(link(b.name,readUrl(b.parts[0].id,1,1)));
    sub.append(list);
    tanakhWrap.append(sub);
  }
  tanakhSec.append(tanakhWrap);
  body.append(tanakhSec);

  // 2) משנה — סדר קיים לפי שישה סדרים
  const mishSec=node("details","menu-section library-accordion");
  mishSec.append(node("summary","","משנה"));
  const mishList=node("div","menu-grid");
  for(const b of MISHNAH_CATALOG)mishList.append(link(b.name,readUrl(b.id,1,1)));
  mishSec.append(mishList);
  body.append(mishSec);

  // 3) תלמוד בבלי — בסדר הש״ס הקלאסי (מתחיל בברכות)
  const bavliSec=node("details","menu-section library-accordion");
  bavliSec.append(node("summary","","תלמוד בבלי"));
  const bavliItems=CORPUS_CATALOG.talmud.filter(x=>x.kind==="bavli").sort((a,b)=>{
    const ia=BAVLI_SHAS_ORDER.indexOf(a.id),ib=BAVLI_SHAS_ORDER.indexOf(b.id);
    return (ia<0?999:ia)-(ib<0?999:ib);
  });
  const bavliList=node("div","menu-grid");
  for(const b of bavliItems)bavliList.append(link(b.name,readUrl(b.id,1,1)));
  bavliSec.append(bavliList);
  body.append(bavliSec);

  // 4) תלמוד ירושלמי — בסדר הקלאסי (מתחיל בברכות)
  const yeruSec=node("details","menu-section library-accordion");
  yeruSec.append(node("summary","","תלמוד ירושלמי"));
  const yeruItems=CORPUS_CATALOG.talmud.filter(x=>x.kind==="yerushalmi").sort((a,b)=>{
    const ia=YERU_SHAS_ORDER.indexOf(a.id.replace(/^Jerusalem Talmud /,""));
    const ib=YERU_SHAS_ORDER.indexOf(b.id.replace(/^Jerusalem Talmud /,""));
    return (ia<0?999:ia)-(ib<0?999:ib);
  });
  const yeruList=node("div","menu-grid");
  for(const b of yeruItems)yeruList.append(link(b.name,readUrl(b.id,1,1)));
  yeruSec.append(yeruList);
  body.append(yeruSec);

  openPicker("בחירת מקור",body);
}

/* ===================================================
   LOCAL NOTES STORAGE
   =================================================== */
let notes={};
const noteKey="beit-midrash-notes-v2";
try{notes=JSON.parse(localStorage.getItem(noteKey)||"{}")||{};}catch{}
if(!Object.keys(notes).length){
  notes["Genesis:1:1"]=[
    {id:"seed1",kind:"q",text:"מדוע התורה פותחת בתיאור בריאת העולם?",author:"מערכת ההדגמה",source:"שאלת עיון לדוגמה",replies:[
      {text:"רש״י בתחילת בראשית שואל מדוע התורה פתחה בבריאה. אפשר לעיין בדבריו על הקשר בין הבריאה לארץ ישראל.",author:"מערכת ההדגמה",source:"רש״י לבראשית א׳, א׳"}
    ]},
    {id:"seed3",kind:"q",tzarichIyun:true,text:"מדוע הפסוק פותח במילה ״בראשית״ בלשון סמיכות, בלי לפרש מיד ראשית של מה?",author:"מערכת ההדגמה",source:"קושיה לדוגמה לעיון",replies:[
      {text:"רש״י מבאר שיש כאן מקרא קצר — ״בראשית ברוא״, כלומר בתחילת בריאת השמים והארץ.",author:"מערכת ההדגמה",source:"רש״י לבראשית א׳, א׳"}
    ]},
    {id:"seed2",kind:"h",subKind:"chidush",text:"אפשר להתבונן במילים ״השמים ואת הארץ״ כפתיחה המציגה את הבריאה כולה.",author:"מערכת ההדגמה",source:"הצעת עיון לדוגמה",replies:[]}
  ];
  try{
    const old=JSON.parse(localStorage.getItem("beit-midrash-demo-v1")||"null");
    const ids={gen1:"Genesis",ber1:"berakhot-mishnah",gem1:"berakhot-gemara"};
    for(const e of old?.entries||[]){
      if(!ids[e.book])continue;
      if(e.id==="e1"||e.id==="e2")continue;
      const k=ids[e.book]+":1:"+(e.line+1);
      (notes[k]||=[]).push({id:e.id,kind:e.category==="שאלה"||e.category==="קושיה"?"q":"h",subKind:"chidush",text:e.text,author:e.author,source:e.source,replies:e.replies||[]});
    }
  }catch{}
}else if(Array.isArray(notes["Genesis:1:1"])&&notes["Genesis:1:1"].some(e=>e.id==="seed1")&&!notes["Genesis:1:1"].some(e=>e.id==="seed3"||e.tzarichIyun||e.wasTzarichResolved)){
  notes["Genesis:1:1"].push({
    id:"seed3",kind:"q",tzarichIyun:true,
    text:"מדוע הפסוק פותח במילה ״בראשית״ בלשון סמיכות, בלי לפרש מיד ראשית של מה?",
    author:"מערכת ההדגמה",source:"קושיה לדוגמה לעיון",
    replies:[{text:"רש״י מבאר שיש כאן מקרא קצר — ״בראשית ברוא״, כלומר בתחילת בריאת השמים והארץ.",author:"מערכת ההדגמה",source:"רש״י לבראשית א׳, א׳"}]
  });
}
for(const [key,entries] of Object.entries(notes)){
  if(!/^berakhot-mishnah:1:[123]$/.test(key)||!Array.isArray(entries))continue;
  const target=notes["Mishnah Berakhot:1:1"]||=[];
  for(const entry of entries)if(!target.some(x=>x.id===entry.id))target.push(entry);
}
function saveNotes(){
  try{localStorage.setItem(noteKey,JSON.stringify(notes));return true;}
  catch{alert("השמירה בדפדפן לא הצליחה. השינויים יישארו עד סגירת הדף.");return false;}
}

/* ===================================================
   READER, SPLIT VIEW (35%/65%) & FOCUS MODE
   =================================================== */
let active=null,panelTab="c",showCantillation=false,editing=null,lastView="";
let focusMode=false,panelClosed=false;
let eraFilter="all",hFilter="all",qFilter="regular";
let expandedExtraKey="",loopToastMsg="";
const extraSefariaCache=new Map();

/* ---------- Strict Emoji Blocker (No Emojis Anywhere) ---------- */
const EMOJI_RE=/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{1F1E6}-\u{1F1FF}]/gu;
function stripEmojis(str){
  return String(str||"").replace(EMOJI_RE,"");
}
function hasEmojis(str){
  const s=String(str||"");
  return stripEmojis(s)!==s;
}

/* ---------- Safe Formatted Text (Inline Fonts, 3 Inline Size Levels, Bold, Underline) ---------- */
const ALLOWED_FONTS=new Set(["normal","handwriting","stam","rashi"]);
const ALLOWED_FONT_CLASSES=new Set(["ff-normal","ff-handwriting","ff-stam","ff-rashi"]);
const ALLOWED_SIZE_CLASSES=new Set(["fs-1","fs-2","fs-3"]);
const SIZE_LEVEL_NAMES={1:"קטן",2:"רגיל",3:"גדול"};
let editorFormat={font:"normal",size:2};
let editorQuote=null;
let savedEditorRange=null;

function clampSizeLevel(lvl){
  const n=Number(lvl);
  if(n<=1)return 1;
  if(n>=3)return 3;
  return 2;
}

function updateSizeBadgeUI(){
  const lvl=clampSizeLevel(editorFormat.size);
  editorFormat.size=lvl;
  const badge=$("fmtSizeBadge");
  if(badge){
    badge.textContent=String(lvl);
    badge.title="רמת גודל גופן: "+lvl+" ("+SIZE_LEVEL_NAMES[lvl]+")";
    badge.setAttribute("aria-label","גודל גופן רמה "+lvl+" — "+SIZE_LEVEL_NAMES[lvl]);
  }
  const inc=$("fmtIncSize"),dec=$("fmtDecSize");
  if(inc)inc.disabled=lvl>=3;
  if(dec)dec.disabled=lvl<=1;
}

function applyEditorFormatClasses(){
  const box=$("editRichText");
  if(box){
    box.className="rich-editor font-normal";
  }
  const sel=$("editFont");
  if(sel)sel.value=editorFormat.font;
  updateSizeBadgeUI();
}

function captureEditorSelection(){
  const box=$("editRichText");
  if(!box)return;
  const sel=window.getSelection?.();
  if(!sel||!sel.rangeCount)return;
  const r=sel.getRangeAt(0);
  if(box.contains(r.commonAncestorContainer)){
    savedEditorRange=r.cloneRange();
  }
}

function getEditorWorkingRange(){
  const box=$("editRichText");
  if(!box)return null;
  const sel=window.getSelection?.();
  if(!sel)return null;
  if(sel.rangeCount&&box.contains(sel.getRangeAt(0).commonAncestorContainer)){
    return sel.getRangeAt(0);
  }
  if(savedEditorRange&&box.contains(savedEditorRange.commonAncestorContainer)){
    sel.removeAllRanges();
    sel.addRange(savedEditorRange);
    return sel.getRangeAt(0);
  }
  const r=document.createRange();
  r.selectNodeContents(box);
  r.collapse(false);
  sel.removeAllRanges();
  sel.addRange(r);
  return r;
}

function findEnclosingClassSpan(nodeEl,rootBox,classSet){
  let cur=nodeEl;
  while(cur&&cur!==rootBox){
    if(cur.nodeType===1&&cur.tagName==="SPAN"){
      for(const cls of classSet){
        if(cur.classList.contains(cls))return cur;
      }
    }
    cur=cur.parentNode;
  }
  return null;
}

function findEnclosingSizeSpan(nodeEl,rootBox){
  return findEnclosingClassSpan(nodeEl,rootBox,ALLOWED_SIZE_CLASSES);
}

function findEnclosingFontSpan(nodeEl,rootBox){
  return findEnclosingClassSpan(nodeEl,rootBox,ALLOWED_FONT_CLASSES);
}

function getSizeLevelFromSpan(spanEl){
  if(!spanEl)return 2;
  if(spanEl.classList.contains("fs-1"))return 1;
  if(spanEl.classList.contains("fs-3"))return 3;
  return 2;
}

function getFontFromSpan(spanEl){
  if(!spanEl)return "normal";
  for(const f of ALLOWED_FONTS){
    if(spanEl.classList.contains("ff-"+f))return f;
  }
  return "normal";
}

function syncCurrentFormatFromCaret(){
  const box=$("editRichText");
  if(!box)return;
  const sel=window.getSelection?.();
  if(!sel||!sel.rangeCount)return;
  const anchor=sel.anchorNode;
  if(!anchor||!box.contains(anchor))return;
  captureEditorSelection();
  const baseEl=anchor.nodeType===1?anchor:anchor.parentNode;
  const sizeSpan=findEnclosingSizeSpan(baseEl,box);
  editorFormat.size=getSizeLevelFromSpan(sizeSpan);
  updateSizeBadgeUI();
  const fontSpan=findEnclosingFontSpan(baseEl,box);
  const fName=getFontFromSpan(fontSpan);
  editorFormat.font=fName;
  const fontSel=$("editFont");
  if(fontSel&&document.activeElement!==fontSel)fontSel.value=fName;
}

function unwrapNestedClassSpans(container,classSet){
  const spans=[...container.querySelectorAll("span")];
  for(const sp of spans){
    const matched=[...classSet].filter(c=>sp.classList.contains(c));
    if(!matched.length)continue;
    for(const c of matched)sp.classList.remove(c);
    if(sp.classList.length===0){
      while(sp.firstChild)sp.parentNode.insertBefore(sp.firstChild,sp);
      sp.remove();
    }
  }
}

function splitSpanAtRange(spanEl,range){
  const afterRange=document.createRange();
  afterRange.setStart(range.endContainer,range.endOffset);
  afterRange.setEndAfter(spanEl.lastChild||spanEl);
  const afterFrag=afterRange.extractContents();
  const hasAfterContent=(afterFrag.textContent||"").replace(/\u200B/g,"").length>0||Boolean(afterFrag.querySelector?.("br"));
  if(hasAfterContent){
    const clone=document.createElement("span");
    clone.className=spanEl.className;
    clone.append(afterFrag);
    spanEl.after(clone);
  }
  const hasBeforeContent=(spanEl.textContent||"").replace(/\u200B/g,"").length>0||Boolean(spanEl.querySelector?.("br"));
  if(!hasBeforeContent){
    const parent=spanEl.parentNode;
    const nextRef=spanEl.nextSibling;
    spanEl.remove();
    return {parent,beforeNode:nextRef};
  }
  return {parent:spanEl.parentNode,beforeNode:spanEl.nextSibling};
}

function applyInlineSpanStyle(className,classSet){
  const box=$("editRichText");
  if(!box)return;
  box.focus();
  const sel=window.getSelection?.();
  if(!sel)return;
  const range=getEditorWorkingRange();
  if(!range)return;

  // מצב א׳: טקסט מסומן — משנה רק את הקטע המסומן
  if(!range.collapsed){
    const extracted=range.extractContents();
    unwrapNestedClassSpans(extracted,classSet);
    const wrap=document.createElement("span");
    wrap.className=className;
    wrap.append(extracted);
    const hostSpan=findEnclosingClassSpan(range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentNode,box,classSet);
    if(hostSpan){
      const {parent,beforeNode}=splitSpanAtRange(hostSpan,range);
      parent.insertBefore(wrap,beforeNode);
    }else{
      range.insertNode(wrap);
    }
    const nextRange=document.createRange();
    nextRange.selectNodeContents(wrap);
    sel.removeAllRanges();
    sel.addRange(nextRange);
    savedEditorRange=nextRange.cloneRange();
    updateToolbarActiveStates();
    return;
  }

  // מצב ב׳: מהסמן והלאה בזמן כתיבה (בלי לשנות טקסט קודם)
  const hostSpan=findEnclosingClassSpan(range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentNode,box,classSet);
  if(hostSpan&&(hostSpan.textContent||"").replace(/\u200B/g,"").length===0){
    for(const c of classSet)hostSpan.classList.remove(c);
    hostSpan.classList.add(className);
    const zw=document.createTextNode("\u200B");
    hostSpan.replaceChildren(zw);
    const caretRange=document.createRange();
    caretRange.setStart(zw,1);
    caretRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(caretRange);
    savedEditorRange=caretRange.cloneRange();
    updateToolbarActiveStates();
    return;
  }

  const fresh=document.createElement("span");
  fresh.className=className;
  const zw=document.createTextNode("\u200B");
  fresh.append(zw);

  if(hostSpan){
    const {parent,beforeNode}=splitSpanAtRange(hostSpan,range);
    parent.insertBefore(fresh,beforeNode);
  }else{
    range.insertNode(fresh);
  }
  const caretRange=document.createRange();
  caretRange.setStart(zw,1);
  caretRange.collapse(true);
  sel.removeAllRanges();
  sel.addRange(caretRange);
  savedEditorRange=caretRange.cloneRange();
  updateToolbarActiveStates();
}

function applyInlineFontSize(targetLevel){
  const lvl=clampSizeLevel(targetLevel);
  editorFormat.size=lvl;
  updateSizeBadgeUI();
  applyInlineSpanStyle("fs-"+lvl,ALLOWED_SIZE_CLASSES);
}

function applyInlineFontFamily(targetFont){
  const font=ALLOWED_FONTS.has(targetFont)?targetFont:"normal";
  editorFormat.font=font;
  const selEl=$("editFont");
  if(selEl)selEl.value=font;
  applyInlineSpanStyle("ff-"+font,ALLOWED_FONT_CLASSES);
}

function updateToolbarActiveStates(){
  const box=$("editRichText");
  const bBtn=$("fmtBold"),uBtn=$("fmtUnderline");
  if(!box||!bBtn||!uBtn)return;
  try{
    bBtn.classList.toggle("active",document.queryCommandState("bold"));
    uBtn.classList.toggle("active",document.queryCommandState("underline"));
  }catch{}
  syncCurrentFormatFromCaret();
}

function sanitizeDomToSafeFragment(rootNode){
  const frag=document.createDocumentFragment();
  const walk=(src,target,bold,underline,sizeCls,fontCls)=>{
    for(const child of src.childNodes){
      if(child.nodeType===3){
        const clean=stripEmojis((child.nodeValue||"").replace(/\u200B/g,""));
        if(!clean)continue;
        let out=document.createTextNode(clean);
        if(underline){const u=document.createElement("u");u.append(out);out=u;}
        if(bold){const s=document.createElement("strong");s.append(out);out=s;}
        const classes=[];
        if(sizeCls&&ALLOWED_SIZE_CLASSES.has(sizeCls)&&sizeCls!=="fs-2")classes.push(sizeCls);
        if(fontCls&&ALLOWED_FONT_CLASSES.has(fontCls)&&fontCls!=="ff-normal")classes.push(fontCls);
        if(classes.length){
          const sp=document.createElement("span");
          sp.className=classes.join(" ");
          sp.append(out);
          out=sp;
        }
        target.append(out);
      }else if(child.nodeType===1){
        const tag=child.tagName.toLowerCase();
        if(tag==="br"){target.append(document.createElement("br"));continue;}
        const isBlock=(tag==="div"||tag==="p");
        if(isBlock&&target.childNodes.length>0){
          const prev=target.lastChild;
          if(!(prev&&prev.nodeType===1&&prev.tagName.toLowerCase()==="br")){
            target.append(document.createElement("br"));
          }
        }
        const st=child.style||{};
        const nextBold=bold||tag==="b"||tag==="strong"||st.fontWeight==="bold"||Number(st.fontWeight)>=600;
        const nextUnder=underline||tag==="u"||(st.textDecoration&&st.textDecoration.includes("underline"));
        let nextSize=sizeCls;
        let nextFont=fontCls;
        if(tag==="span"&&child.classList){
          for(const cls of ALLOWED_SIZE_CLASSES){
            if(child.classList.contains(cls)){nextSize=cls;break;}
          }
          for(const cls of ALLOWED_FONT_CLASSES){
            if(child.classList.contains(cls)){nextFont=cls;break;}
          }
        }
        walk(child,target,nextBold,nextUnder,nextSize,nextFont);
      }
    }
  };
  walk(rootNode,frag,false,false,"","");
  return frag;
}

function serializeSafeFragment(frag){
  const tmp=document.createElement("div");
  tmp.append(frag.cloneNode(true));
  // Trim leading/trailing empty <br>
  while(tmp.firstChild&&tmp.firstChild.nodeName==="BR")tmp.firstChild.remove();
  while(tmp.lastChild&&tmp.lastChild.nodeName==="BR")tmp.lastChild.remove();
  const html=tmp.innerHTML;
  const text=stripEmojis((tmp.innerText||tmp.textContent||"").replace(/\u200B/g,"")).trim();
  return {html,text};
}

/* ---------- Lightweight Display-Time Torah Source Auto-Linker ---------- */
const HEB_GEM_VAL={א:1,ב:2,ג:3,ד:4,ה:5,ו:6,ז:7,ח:8,ט:9,י:10,כ:20,ך:20,ל:30,מ:40,ם:40,נ:50,ן:50,ס:60,ע:70,פ:80,ף:80,צ:90,ץ:90,ק:100,ר:200,ש:300,ת:400};
function parseHebNum(str){
  const clean=String(str||"").replace(/[^א-ת0-9]/g,"");
  if(!clean)return 0;
  if(/^\d+$/.test(clean))return Number(clean);
  let sum=0;
  for(const ch of clean){
    if(!HEB_GEM_VAL[ch])return 0;
    sum+=HEB_GEM_VAL[ch];
  }
  return sum;
}

let refLinkerCache=null;
function ensureRefLinker(){
  if(refLinkerCache)return refLinkerCache;
  const escRe=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const tanakhMap=new Map();
  for(const b of allBooks){
    for(const p of b.parts){
      const n=p.name.trim();
      tanakhMap.set(n,p.id);
      const plain=n.replace(/[׳״'"]/g,"");
      tanakhMap.set(plain,p.id);
    }
  }
  if(tanakhMap.has("תהילים"))tanakhMap.set("תהלים",tanakhMap.get("תהילים"));
  if(tanakhMap.has("תהלים"))tanakhMap.set("תהילים",tanakhMap.get("תהלים"));

  const bavliMap=new Map();
  const yeruMap=new Map();
  for(const item of CORPUS_CATALOG.talmud){
    if(item.kind==="bavli")bavliMap.set(item.name.trim(),item.id);
    else if(item.kind==="yerushalmi")yeruMap.set(item.name.trim(),item.id);
  }
  const mishnahMap=new Map();
  for(const item of MISHNAH_CATALOG){
    mishnahMap.set(item.name.trim(),item.id);
  }

  const sortByLen=arr=>[...arr].filter(Boolean).sort((a,b)=>b.length-a.length).map(escRe).join("|");
  const hebNumPat="[א-ת]{1,4}(?:[׳״'\"][א-ת]?)?|[0-9]{1,3}";
  const tanakhNames=sortByLen(tanakhMap.keys());
  const bavliNames=sortByLen(bavliMap.keys());
  const mishnahNames=sortByLen(mishnahMap.keys());
  const yeruNames=sortByLen(yeruMap.keys());

  const parts=[];
  if(mishnahNames){
    parts.push(`(?<mish>משנה\\s+(?<mBook>${mishnahNames})\\s+(?:פרק\\s+)?(?<mCh>${hebNumPat})(?:\\s*[,:.]\\s*|\\s+משנה\\s+)(?<mV>${hebNumPat}))`);
  }
  if(yeruNames){
    parts.push(`(?<yeru>ירושלמי\\s+(?<yBook>${yeruNames})\\s+(?:פרק\\s+)?(?<yCh>${hebNumPat})(?:(?:\\s*[,:.]\\s*|\\s+הלכה\\s+)(?<yV>${hebNumPat}))?)`);
  }
  if(bavliNames){
    parts.push(`(?<bavli>(?<bBook>${bavliNames})\\s+(?:(?:דף\\s+)?(?<bDaf1>${hebNumPat})\\s*(?:ע[״"']?(?<bSide1>[אב])|(?<bDot>[.:]))|דף\\s+(?<bDaf2>${hebNumPat})))`);
  }
  if(tanakhNames){
    parts.push(`(?<tanakh>(?<tBook>${tanakhNames})\\s+(?:פרק\\s+)?(?<tCh>${hebNumPat})(?:\\s*[,:]\\s*|\\s+פסוק\\s+)(?<tV>${hebNumPat}))`);
  }

  const regex=parts.length?new RegExp(`(?<![א-ת])(?:${parts.join("|")})(?![א-ת])`,"g"):null;
  refLinkerCache={regex,tanakhMap,bavliMap,mishnahMap,yeruMap};
  return refLinkerCache;
}

function resolveAutoRefMatch(groups){
  const cfg=ensureRefLinker();
  if(!groups)return null;

  if(groups.tanakh){
    const partId=cfg.tanakhMap.get(groups.tBook)||cfg.tanakhMap.get(groups.tBook?.replace(/[׳״'"]/g,""));
    const entry=partId?lookup.get(partId):null;
    if(!entry)return null;
    const ch=parseHebNum(groups.tCh),v=parseHebNum(groups.tV);
    const chapters=entry.part.chapters||[];
    if(ch<1||ch>chapters.length)return null;
    const verses=chapters[ch-1]||[];
    if(v<1||v>verses.length)return null;
    return readUrl(partId,ch,v)+"/commentary";
  }

  if(groups.bavli){
    const partId=cfg.bavliMap.get(groups.bBook);
    const entry=partId?lookup.get(partId):null;
    if(!entry)return null;
    const dafNum=parseHebNum(groups.bDaf1||groups.bDaf2);
    if(dafNum<2||dafNum>200)return null;
    const isB=(groups.bSide1==="ב"||groups.bDot===":");
    const dafHeb=heb(dafNum);
    const labels=entry.part.labels||[];
    const wantLabel="דף "+dafHeb+(isB?" ע״ב":" ע״א");
    let chIdx=labels.indexOf(wantLabel);
    if(chIdx===-1&&!isB)chIdx=labels.indexOf("דף "+dafHeb+" ע״ב");
    if(chIdx===-1)return null;
    return readUrl(partId,chIdx+1,1)+"/commentary";
  }

  if(groups.mish){
    const partId=cfg.mishnahMap.get(groups.mBook);
    const entry=partId?lookup.get(partId):null;
    if(!entry)return null;
    const ch=parseHebNum(groups.mCh),v=parseHebNum(groups.mV);
    const maxCh=entry.part.labels?.length||entry.part.chapters?.length||0;
    if(ch<1||ch>maxCh||v<1||v>50)return null;
    return readUrl(partId,ch,v)+"/commentary";
  }

  if(groups.yeru){
    const partId=cfg.yeruMap.get(groups.yBook);
    const entry=partId?lookup.get(partId):null;
    if(!entry)return null;
    const ch=parseHebNum(groups.yCh);
    const v=groups.yV?Math.max(1,parseHebNum(groups.yV)):1;
    const maxCh=entry.part.labels?.length||entry.part.chapters?.length||0;
    if(ch<1||ch>maxCh)return null;
    return readUrl(partId,ch,v)+"/commentary";
  }
  return null;
}

function linkifyTorahReferences(container){
  if(!container)return;
  const {regex}=ensureRefLinker();
  if(!regex)return;
  const walker=document.createTreeWalker(container,NodeFilter.SHOW_TEXT);
  const textNodes=[];
  let n;
  while((n=walker.nextNode())){
    if(!n.nodeValue||n.nodeValue.length<5)continue;
    if(n.parentElement?.closest?.("a, button"))continue;
    textNodes.push(n);
  }
  for(const tn of textNodes){
    const str=tn.nodeValue;
    regex.lastIndex=0;
    let m,lastIdx=0,replaced=false;
    const frag=document.createDocumentFragment();
    while((m=regex.exec(str))!==null){
      const href=resolveAutoRefMatch(m.groups);
      if(!href)continue;
      if(m.index>lastIdx)frag.append(document.createTextNode(str.slice(lastIdx,m.index)));
      const a=link(m[0],href,"auto-ref-link");
      a.title="פתיחת המקור בבית המדרש";
      a.addEventListener("click",ev=>{
        ev.preventDefault();
        navigateToSourceHash(href);
      });
      frag.append(a);
      lastIdx=m.index+m[0].length;
      replaced=true;
    }
    if(replaced){
      if(lastIdx<str.length)frag.append(document.createTextNode(str.slice(lastIdx)));
      tn.parentNode.replaceChild(frag,tn);
    }
  }
}

function renderFormattedBody(item){
  const fmt=item?.format||{};
  const hasInlineFonts=typeof item?.html==="string"&&/class=["'][^"']*\bff-(?:normal|handwriting|stam|rashi)\b/.test(item.html);
  const legacyFont=(!hasInlineFonts&&ALLOWED_FONTS.has(fmt.font))?fmt.font:"normal";
  const hasInlineSizes=typeof item?.html==="string"&&/class=["'][^"']*\bfs-[123]\b/.test(item.html);
  // תמיכה לאחור ברשומות ישנות עם גודל/גופן אחיד, ורשומות חדשות משתמשות ב-fs-* ו-ff-* פנימיים
  const legacySizeClass=(!hasInlineSizes&&fmt.size&&Number(fmt.size)!==2)
    ? (" size-"+Math.max(1,Math.min(4,Number(fmt.size)||2)))
    : "";
  const div=node("div","formatted-body font-"+legacyFont+legacySizeClass);
  if(item?.html){
    const parsed=document.createElement("div");
    parsed.innerHTML=item.html;
    div.append(sanitizeDomToSafeFragment(parsed));
  }else{
    div.textContent=stripEmojis(item?.text||"");
  }
  linkifyTorahReferences(div);
  return div;
}

function quoteClosingLabel(author){
  const clean=stripEmojis(String(author||"").trim());
  return clean?"עד כאן לשון "+clean:"עד כאן לשון הציטוט";
}

function renderQuoteBlock(quoteObj){
  if(!quoteObj||!quoteObj.text)return null;
  const box=node("div","quoted-block");
  box.append(
    node("div","quoted-text",stripEmojis(quoteObj.text)),
    node("span","quoted-end",quoteClosingLabel(quoteObj.author))
  );
  return box;
}

function updateEditorQuoteUI(){
  const wrap=$("editQuotePreview");
  if(!wrap)return;
  if(!editorQuote||!editorQuote.text){
    wrap.hidden=true;
    return;
  }
  $("editQuoteText").textContent=stripEmojis(editorQuote.text);
  $("editQuoteEnd").textContent=quoteClosingLabel(editorQuote.author);
  wrap.hidden=false;
}

/* ---------- Global Toast ---------- */
let toastTimer=null;
function showToast(msg){
  const el=$("globalToast");
  if(!el||!msg)return;
  el.textContent=msg;
  el.hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{el.hidden=true;},2600);
}

/* ---------- Pinned Commentators ("המפרשים שלי") ---------- */
const PIN_KEY="bm-pinned-commentators-v1";
let pinnedCommentators=new Set();
try{
  const arr=JSON.parse(localStorage.getItem(PIN_KEY)||"[]");
  if(Array.isArray(arr))pinnedCommentators=new Set(arr);
}catch{}
function savePinned(){
  try{localStorage.setItem(PIN_KEY,JSON.stringify([...pinnedCommentators]));}catch{}
}
function pinKeyForItem(item){
  if(item.coreId)return "core:"+item.coreId;
  const base=String(item.title||"").split(" על ")[0].trim();
  return "t:"+(typeof COMMENTATOR_DATA!=="undefined"?COMMENTATOR_DATA.normTitle(base):base);
}
function isItemPinned(item){return pinnedCommentators.has(pinKeyForItem(item));}
function togglePinItem(item){
  const k=pinKeyForItem(item);
  if(pinnedCommentators.has(k)){
    pinnedCommentators.delete(k);
    savePinned();
    showToast("הוסרה הנעיצה מ"+item.title);
    return false;
  }
  pinnedCommentators.add(k);
  savePinned();
  showToast(item.title+" ננעץ לראש הרשימה");
  return true;
}

/* ---------- Reading Mode ("מצב קריאה" רציף + "כצורת הדף" בבבלי) ---------- */
const READING_MODE_KEY="bm-reading-mode-v1";
const TZURAT_HADAF_KEY="bm-tzurat-hadaf-v1";
const TZURAT_RASHI_FONT_KEY="bm-tzurat-rashi-font-v1";
let readingMode=false;
let tzuratHadafMode=false;
let tzuratRashiFont=true;
let tzuratMefarshimOpen=false;
let tzuratMefarshimEra="all";
let tzuratSelectedCommKey="";
try{readingMode=localStorage.getItem(READING_MODE_KEY)==="1";}catch{}
try{tzuratHadafMode=localStorage.getItem(TZURAT_HADAF_KEY)==="1";}catch{}
try{
  const savedFont=localStorage.getItem(TZURAT_RASHI_FONT_KEY);
  if(savedFont==="0")tzuratRashiFont=false;
}catch{}
let readingOpenVerse=0;
let readingShortSeq=0;
let tzuratRenderSeq=0;
let tzuratMefarshimSeq=0;
const readingShortCache=new Map();
const tzuratPageCache=new Map();
const tzuratDafCommsCache=new Map();
const shortBundleData=new Map();
const shortBundlePromises=new Map();

function setTzuratHadafMode(val){
  tzuratHadafMode=Boolean(val);
  if(!tzuratHadafMode)tzuratMefarshimOpen=false;
  try{localStorage.setItem(TZURAT_HADAF_KEY,tzuratHadafMode?"1":"0");}catch{}
}
function setTzuratRashiFont(val){
  tzuratRashiFont=Boolean(val);
  try{localStorage.setItem(TZURAT_RASHI_FONT_KEY,tzuratRashiFont?"1":"0");}catch{}
}

function registerShortBundle(_bundleName,map){
  if(!map||typeof map!=="object")return;
  for(const [id,entry] of Object.entries(map)){
    shortBundleData.set(id,entry);
  }
}

function loadShortBundleForPart(partId){
  if(!partId)return Promise.resolve(null);
  if(shortBundleData.has(partId))return Promise.resolve(shortBundleData.get(partId));
  const file=typeof SHORT_COMMENTARY_MANIFEST!=="undefined"?SHORT_COMMENTARY_MANIFEST[partId]:null;
  if(!file)return Promise.resolve(null);
  if(shortBundlePromises.has(file)){
    return shortBundlePromises.get(file).then(()=>shortBundleData.get(partId)||null);
  }
  const p=new Promise(resolve=>{
    const s=document.createElement("script");
    s.src=file;
    s.onload=()=>{s.remove();resolve(true);};
    s.onerror=()=>{s.remove();shortBundlePromises.delete(file);resolve(false);};
    document.head.append(s);
  });
  shortBundlePromises.set(file,p);
  return p.then(()=>shortBundleData.get(partId)||null);
}

function extractParagraphsFromShortEntry(entry,info,vNum){
  if(!entry||!entry.data)return [];
  const row=entry.data[info.chapter-1];
  if(!row)return [];
  if(entry.mode==="verse"||entry.mode==="line"||entry.mode==="mishnah"){
    const raw=row[vNum-1];
    return Array.isArray(raw)?raw.filter(Boolean):[];
  }
  if(entry.mode==="page"||entry.mode==="mishChapter"){
    const list=Array.isArray(row)?row.filter(Boolean):[];
    if(!list.length)return [];
    if(typeof SefariaService!=="undefined"&&info.verses?.length){
      const activeNorm=normalizeHebrew(displayText(info.verses[vNum-1]||""));
      const allNorm=info.verses.map(v=>normalizeHebrew(displayText(v)));
      const matched=[];
      for(const p of list){
        const res=SefariaService.matchParagraphToSentence(p,activeNorm,allNorm,vNum-1);
        if(res.matched)matched.push({text:res.text,dhEnd:res.dhEnd});
      }
      if(matched.length)return matched;
    }
    return list;
  }
  return [];
}

function setReadingMode(val){
  readingMode=Boolean(val);
  readingOpenVerse=0;
  if(!readingMode)tzuratMefarshimOpen=false;
  try{localStorage.setItem(READING_MODE_KEY,readingMode?"1":"0");}catch{}
}

function getShortCommentatorTarget(info){
  const kind=info?.part?.kind||"";
  if(kind==="mishnah"){
    return {coreId:"bartenura",label:"ברטנורא",re:/ברטנורא/};
  }
  if(kind==="yerushalmi"){
    return {coreId:null,label:"פני משה",re:/פני משה/};
  }
  return {coreId:"rashi",label:"רש״י",re:/^רש["״]י|רש["״]י/};
}

async function fetchShortCommentaryForVerse(info,vNum){
  const target=getShortCommentatorTarget(info);
  const cacheKey=info.part.id+":"+info.chapter+":"+vNum+":"+(target.coreId||target.label);
  if(readingShortCache.has(cacheKey))return readingShortCache.get(cacheKey);

  // 1. ראשי ומיידי: מחבילות רש״י וברטנורא המוטמעות ישירות באפליקציה (ללא המתנה לספריא!)
  const bundled=await loadShortBundleForPart(info.part.id);
  if(bundled){
    const paras=extractParagraphsFromShortEntry(bundled,info,vNum);
    const out={title:bundled.title||target.label,paragraphs:paras};
    readingShortCache.set(cacheKey,out);
    return out;
  }

  const unitInfo={...info,verse:vNum};
  const matchItem=item=>Boolean(item&&((target.coreId&&item.coreId===target.coreId)||target.re.test(String(item.title||""))));

  // 2. מאגר מקומי מלא (אם פתוח מקומית מהמחשב)
  let chunk=corpusCache.get(info.part.id)||null;
  if(!chunk){
    const file=info.part.file||CORPUS_CATALOG.tanakh?.[info.part.id];
    if(file){
      try{chunk=await loadCorpus(info.part.id,file);}catch{}
    }
  }
  if(chunk){
    const part=extractLocalCommentaryPartition(unitInfo,chunk);
    const hit=part.coreDirect.find(matchItem)||part.extraDirect.find(matchItem)||part.corePage.find(matchItem)||part.extraPage.find(matchItem);
    if(hit?.paragraphs?.length){
      const out={title:target.label,paragraphs:hit.paragraphs};
      readingShortCache.set(cacheKey,out);
      return out;
    }
  }

  // 3. גיבוי מספריא רק למקרים בודדים שבהם המפרש אינו קיים במאגר האפליקציה
  if(typeof SefariaService!=="undefined"&&!info.book?.sample){
    // בדיקת מטמון prefetched קיים
    const prefHit=SefariaService.getPrefetchedCoreForUnit(unitInfo).find(matchItem);
    if(prefHit?.paragraphs?.length){
      const out={title:target.label,paragraphs:prefHit.paragraphs};
      readingShortCache.set(cacheKey,out);
      return out;
    }
    // לתנ״ך ולמשנה: שליפת הפרק כולו של רש״י/ברטנורא בבקשה אחת מהירה
    const kind=info.part.kind||"";
    if((!kind||kind==="mishnah")&&target.coreId&&typeof COMMENTATOR_DATA!=="undefined"){
      const cType=COMMENTATOR_DATA.getCorpusType(unitInfo);
      const coreObj=COMMENTATOR_DATA.getCoreList(cType).find(x=>x.id===target.coreId);
      if(coreObj){
        try{
          await SefariaService.prefetchCoreForChapter(unitInfo,[coreObj]);
          const hitAfter=SefariaService.getPrefetchedCoreForUnit(unitInfo).find(matchItem);
          if(hitAfter?.paragraphs?.length){
            const out={title:target.label,paragraphs:hitAfter.paragraphs};
            readingShortCache.set(cacheKey,out);
            return out;
          }
        }catch{}
      }
    }
    // לבבלי/ירושלמי או כגיבוי: שליפה מקישורי הקטע
    try{
      const {directGroups,pageGroups}=await SefariaService.fetchCommentaryGroups(unitInfo);
      let grp=directGroups.find(g=>target.re.test(String(g.title||"")));
      if(!grp&&kind==="yerushalmi"&&directGroups.length)grp=directGroups[0];
      if(grp){
        const res=await SefariaService.fetchGroupParagraphs(grp);
        if(res?.paragraphs?.length){
          const out={title:kind==="yerushalmi"?stripEmojis(grp.title||target.label):target.label,paragraphs:res.paragraphs};
          readingShortCache.set(cacheKey,out);
          return out;
        }
      }
      const pageGrp=pageGroups.find(g=>target.re.test(String(g.title||"")));
      if(pageGrp){
        const res=await SefariaService.fetchGroupParagraphs(pageGrp);
        if(res?.paragraphs?.length){
          const activeNorm=normalizeHebrew(displayText(info.verses[vNum-1]||""));
          const allNorm=info.verses.map(v=>normalizeHebrew(displayText(v)));
          const matched=res.paragraphs.filter(p=>SefariaService.matchParagraphToSentence(p,activeNorm,allNorm,vNum-1).matched);
          const chosen=matched.length?matched:res.paragraphs.slice(0,2);
          const out={title:target.label,paragraphs:chosen};
          readingShortCache.set(cacheKey,out);
          return out;
        }
      }
    }catch{}
  }

  const emptyOut={title:target.label,paragraphs:[]};
  readingShortCache.set(cacheKey,emptyOut);
  return emptyOut;
}

function renderReadingInlineBox(info,vNum){
  document.querySelectorAll(".reading-inline-box").forEach(el=>el.remove());
  if(!readingMode||!vNum||!info)return;
  const unitEl=document.querySelector(`.verse-unit[data-verse="${vNum}"]`);
  if(!unitEl)return;

  const seq=++readingShortSeq;
  const target=getShortCommentatorTarget(info);
  const coord=info.part.coords?.[info.chapter-1]?.[vNum-1];
  const uLabel=coord?"הלכה "+heb(coord[0]+1)+" · קטע "+heb(coord[1]+1):unitName(info)+" "+heb(vNum);

  const box=node("div","reading-inline-box");
  box.setAttribute("role","region");
  box.setAttribute("aria-label",target.label+" על "+uLabel);

  const head=node("div","reading-inline-head");
  const titleSide=node("div","reading-inline-title");
  const nameEl=node("strong","",target.label);
  titleSide.append(nameEl,node("span","reading-inline-ref","· "+uLabel));

  const actSide=node("div","reading-inline-actions");
  const toStudyBtn=button("(לעיון)","reading-to-study-link",()=>{
    const targetHash=readUrl(info.part.id,info.chapter,vNum)+"/commentary";
    setReadingMode(false);
    panelClosed=false;
    focusMode=false;
    panelTab="c";
    if(location.hash===targetHash){
      active={...info,verse:vNum,hasExplicitVerse:true,commentary:true,discussion:false,innovations:false};
      updatePanel();
    }else{
      location.hash=targetHash;
    }
  });
  toStudyBtn.title="סגירת מצב קריאה וחזרה למסך העיון על קטע זה";
  const closeBtn=button("×","reading-inline-close",()=>{
    readingOpenVerse=0;
    updatePanel();
  });
  closeBtn.setAttribute("aria-label","סגירת תיבת המפרש");
  actSide.append(toStudyBtn,closeBtn);
  head.append(titleSide,actSide);

  const body=node("div","reading-inline-body");
  body.append(node("p","reading-inline-status","טוען "+target.label+"…"));
  box.append(head,body);
  unitEl.append(box);

  fetchShortCommentaryForVerse(info,vNum).then(res=>{
    if(seq!==readingShortSeq||!readingMode||readingOpenVerse!==vNum)return;
    nameEl.textContent=res.title||target.label;
    body.replaceChildren();
    if(!res.paragraphs.length){
      body.append(node("p","reading-inline-status","אין פירוש "+target.label+" על קטע זה."));
      return;
    }
    for(const p of res.paragraphs){
      const text=typeof p==="string"?p:p.text;
      const dhEnd=typeof p==="string"?0:(p.dhEnd||p.explicitDhEnd||0);
      body.append(typeof SefariaService!=="undefined"
        ? SefariaService.buildParagraphElement(text,dhEnd,true)
        : node("p","commentary-text",text));
    }
  }).catch(()=>{
    if(seq!==readingShortSeq||!readingMode)return;
    body.replaceChildren(node("p","reading-inline-status","לא ניתן לטעון כרגע את "+target.label+"."));
  });
}

async function fetchBavliDafRashiOnly(info){
  const cacheKey=info.part.id+":"+info.chapter;
  if(tzuratPageCache.has(cacheKey))return tzuratPageCache.get(cacheKey);

  const flattenParas=arr=>{
    const out=[];
    for(const item of (arr||[])){
      if(!item)continue;
      if(typeof item==="string"){
        const t=item.trim();
        if(t)out.push({text:t,dhEnd:0});
      }else if(item.text){
        out.push({text:String(item.text).trim(),dhEnd:item.dhEnd||item.explicitDhEnd||0});
      }
    }
    return out;
  };

  let rashi=[];

  // 1. רש״י מיידי מתוך חבילת short המוטמעת באפליקציה
  const bundled=await loadShortBundleForPart(info.part.id).catch(()=>null);
  if(bundled?.data?.[info.chapter-1]){
    const row=bundled.data[info.chapter-1];
    if(bundled.mode==="page"){
      rashi=flattenParas(row);
    }else if(Array.isArray(row)){
      for(const slot of row){
        if(Array.isArray(slot))rashi.push(...flattenParas(slot));
        else if(slot)rashi.push(...flattenParas([slot]));
      }
    }
  }

  // 2. גיבוי מקובץ מקומי בזיכרון
  if(!rashi.length){
    const localChunk=corpusCache.get(info.part.id);
    if(localChunk?.comments?.length){
      for(const c of localChunk.comments){
        const t=String(c.meta?.title||"");
        if(!/^רש["״]י/.test(t))continue;
        const row=c.data?.[info.chapter-1];
        if(!row)continue;
        if(c.mode==="page"){rashi=flattenParas(row);}
        else if(Array.isArray(row)){
          for(const slot of row)rashi.push(...flattenParas(Array.isArray(slot)?slot:[slot]));
        }
        if(rashi.length)break;
      }
    }
  }

  // 3. השלמת רש״י מספריא (טקסט קל בלבד — ללא תמונות סרוקות)
  if(!rashi.length&&typeof SefariaService!=="undefined"){
    const dafStr=SefariaService.parseHebrewDaf(info.part.labels?.[info.chapter-1])
      || (Math.floor((info.chapter-1)/2)+2+((info.chapter-1)%2===0?"a":"b"));
    const ref="Rashi_on_"+info.part.id.replace(/\s+/g,"_")+"."+dafStr;
    try{
      const res=await fetch("https://www.sefaria.org/api/v3/texts/"+encodeURIComponent(ref)+"?version=hebrew",{headers:{"Accept":"application/json"}});
      if(res.ok){
        const data=await res.json();
        const ver=(data.versions||[]).find(v=>v.language==="he"||v.actualLanguage==="he")||data.versions?.[0];
        if(ver&&ver.text!=null){
          const walk=x=>{
            if(x==null)return;
            if(Array.isArray(x))x.forEach(walk);
            else{
              const p=SefariaService.parseRichParagraph(x);
              if(p.text)rashi.push({text:p.text,dhEnd:p.explicitDhEnd||0});
            }
          };
          walk(ver.text);
        }
      }
    }catch{}
  }

  if(rashi.length)tzuratPageCache.set(cacheKey,rashi);
  return rashi;
}

function splitCommentaryForTzuratWrap(paragraphs,sideCharBudget){
  const side=[],bottom=[];
  let used=0;
  for(const p of (paragraphs||[])){
    const len=(p.text||"").length;
    if(!side.length||used+len<=sideCharBudget){
      side.push(p);
      used+=len;
    }else{
      bottom.push(p);
    }
  }
  return {side,bottom};
}

function appendTzuratParagraphs(container,paragraphs){
  if(!paragraphs.length){
    container.append(node("p","tzurat-empty","אין קטעים נוספים בעמוד זה."));
    return;
  }
  for(const p of paragraphs){
    const el=typeof SefariaService!=="undefined"
      ? SefariaService.buildParagraphElement(p.text,p.dhEnd||0,true)
      : node("p","commentary-text",p.text);
    el.className="tzurat-para";
    container.append(el);
  }
}

async function fetchTzuratDafCommentariesList(info){
  const cacheKey=info.part.id+":"+info.chapter;
  if(tzuratDafCommsCache.has(cacheKey))return tzuratDafCommsCache.get(cacheKey);

  const byKey=new Map();
  const isRashiTitle=t=>/^רש["״]י(?:\s|$)|רש["״]י על|כתב יד רש["״]י/.test(String(t||"").trim());
  const addItem=item=>{
    if(!item||!item.title)return;
    if(isExcludedCommentator(item.title,item.english||""))return;
    if(item.coreId==="rashi"||isRashiTitle(item.title))return;
    const key=dedupeKey(item.title,item.coreId);
    if(byKey.has(key)){
      const prev=byKey.get(key);
      if(!prev.paragraphs&&item.paragraphs)prev.paragraphs=item.paragraphs;
      if(!prev.sefariaGroup&&item.sefariaGroup)prev.sefariaGroup=item.sefariaGroup;
      return;
    }
    byKey.set(key,{...item,key});
  };

  // 1. איסוף ממפרשי המאגר המקומי אם כבר נטען בזיכרון
  const localChunk=corpusCache.get(info.part.id);
  if(localChunk?.comments?.length){
    for(const c of localChunk.comments){
      if(c.mode==="reference")continue;
      const title=String(c.meta?.title||"");
      const eng=String(c.meta?.english||"");
      if(isExcludedCommentator(title,eng)||isRashiTitle(title))continue;
      const row=c.data?.[info.chapter-1];
      if(!row)continue;
      const paras=[];
      const collect=x=>{
        if(x==null)return;
        if(Array.isArray(x))x.forEach(collect);
        else if(typeof x==="string"){const t=x.trim();if(t)paras.push({text:t,dhEnd:0});}
        else if(x.text)paras.push({text:String(x.text).trim(),dhEnd:x.dhEnd||x.explicitDhEnd||0});
      };
      collect(row);
      if(!paras.length)continue;
      const cls=classifyCommentItem(title,"gemara");
      addItem({title,english:eng,paragraphs:paras,meta:c.meta||null,...cls});
    }
  }

  // 2. איסוף מפרשי הדף ממנוע ספריא (משותף עם המטמון הקיים ב-sefaria.js)
  if(typeof SefariaService!=="undefined"&&typeof SefariaService.fetchBavliDafCommentaries==="function"){
    try{
      const groups=await SefariaService.fetchBavliDafCommentaries(info);
      for(const g of groups){
        if(isExcludedCommentator(g.title,g.english)||isRashiTitle(g.title))continue;
        const cls=classifyCommentItem(g.title,"gemara");
        addItem({title:g.title,english:g.english||"",sefariaGroup:g,...cls});
      }
    }catch{}
  }

  const list=Array.from(byKey.values()).sort((a,b)=>{
    const ao=a.coreOrder!==undefined&&a.coreOrder!==null?a.coreOrder:100+commentaryPriority(a.title);
    const bo=b.coreOrder!==undefined&&b.coreOrder!==null?b.coreOrder:100+commentaryPriority(b.title);
    if(ao!==bo)return ao-bo;
    return String(a.title||"").localeCompare(String(b.title||""),"he");
  });

  if(list.length)tzuratDafCommsCache.set(cacheKey,list);
  return list;
}

function updateTzuratMefarshimToolbarBtn(){
  const btn=$("tzuratMefarshimBtn");
  if(!btn)return;
  const isBavliTzurat=Boolean(readingMode&&tzuratHadafMode&&active?.part?.kind==="bavli"&&!active?.book?.sample);
  btn.hidden=!isBavliTzurat;
  btn.classList.toggle("is-active-tool",Boolean(isBavliTzurat&&tzuratMefarshimOpen));
  btn.setAttribute("aria-pressed",String(Boolean(isBavliTzurat&&tzuratMefarshimOpen)));
}

function renderTzuratMefarshimPanel(info,scrollToPanel=false){
  const panel=$("tzuratMefarshimPanel");
  if(!panel||!info||info.part.kind!=="bavli")return;

  if(!tzuratMefarshimOpen){
    panel.hidden=true;
    updateTzuratMefarshimToolbarBtn();
    return;
  }

  panel.hidden=false;
  updateTzuratMefarshimToolbarBtn();

  const seq=++tzuratMefarshimSeq;
  const upIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  const closeIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';

  panel.replaceChildren();
  const header=node("div","tzurat-mef-head");
  const titleWrap=node("div","tzurat-mef-title-wrap");
  titleWrap.append(
    node("h3","tzurat-mef-title","מפרשים על הדף"),
    node("span","tzurat-mef-ref",info.part.name+" · "+chapterName(info))
  );
  const actions=node("div","tzurat-mef-actions");
  const topBtn=button("","outline tzurat-mef-action-btn",()=>{
    const pageEl=document.querySelector(".text-page");
    if(pageEl)pageEl.scrollIntoView({behavior:"smooth",block:"start"});
  });
  topBtn.innerHTML=upIcon+"<span>לראש הדף</span>";
  topBtn.title="חזרה לראש הדף";

  const closeBtn=button("","outline tzurat-mef-action-btn",()=>{
    tzuratMefarshimOpen=false;
    panel.hidden=true;
    updateTzuratMefarshimToolbarBtn();
    const pageEl=document.querySelector(".text-page");
    if(pageEl)pageEl.scrollIntoView({behavior:"smooth",block:"start"});
  });
  closeBtn.innerHTML=closeIcon+"<span>סגור</span>";
  closeBtn.title="סגירת אזור המפרשים";
  actions.append(topBtn,closeBtn);
  header.append(titleWrap,actions);

  const eraBar=node("div","tzurat-mef-era-bar");
  const tabsBar=node("div","tzurat-mef-tabs");
  tabsBar.setAttribute("role","tablist");
  tabsBar.setAttribute("aria-label","בחירת מפרש לדף");

  const body=node("div","tzurat-mef-body");
  body.append(node("p","tzurat-loading","טוען את רשימת המפרשים לדף…"));

  panel.append(header,eraBar,tabsBar,body);

  if(scrollToPanel){
    requestAnimationFrame(()=>{
      panel.scrollIntoView({behavior:"smooth",block:"start"});
    });
  }

  let selectedSeq=0;
  const paintSelectedItem=async item=>{
    const curSel=++selectedSeq;
    body.replaceChildren();
    if(!item){
      body.append(node("p","tzurat-empty","אין מפרשים נוספים בסינון שנבחר."));
      return;
    }
    const subHead=node("div","tzurat-mef-selected-head");
    subHead.append(node("strong","",item.title));
    if(item.era==="rishonim")subHead.append(node("span","tzurat-mef-era-tag","ראשונים"));
    else if(item.era==="acharonim")subHead.append(node("span","tzurat-mef-era-tag","אחרונים"));
    body.append(subHead);

    const contentBox=node("div","tzurat-mef-content"+(tzuratRashiFont?" use-rashi-font":""));
    body.append(contentBox);

    if(!item.paragraphs&&item.sefariaGroup&&typeof SefariaService!=="undefined"){
      contentBox.append(node("p","tzurat-loading","טוען את דברי "+item.title+"…"));
      try{
        const res=await SefariaService.fetchWholeDafCommentaryText(item.sefariaGroup,info);
        if(curSel!==selectedSeq||seq!==tzuratMefarshimSeq||!tzuratMefarshimOpen)return;
        item.paragraphs=res.paragraphs||[];
        item.meta=res.meta||null;
      }catch{
        if(curSel!==selectedSeq||seq!==tzuratMefarshimSeq)return;
        contentBox.replaceChildren(node("p","tzurat-empty","לא ניתן לטעון כרגע את "+item.title+". נסו לבחור שוב."));
        return;
      }
    }

    contentBox.replaceChildren();
    const paras=item.paragraphs||[];
    if(!paras.length){
      contentBox.append(node("p","tzurat-empty","לא נמצאו קטעים של "+item.title+" על עמוד זה."));
    }else{
      for(const p of paras){
        const text=typeof p==="string"?p:p.text;
        const dhEnd=typeof p==="string"?0:(p.dhEnd||p.explicitDhEnd||0);
        const el=typeof SefariaService!=="undefined"
          ? SefariaService.buildParagraphElement(text,dhEnd,true)
          : node("p","commentary-text",text);
        el.className="tzurat-para";
        contentBox.append(el);
      }
    }
    if(item.meta)body.append(metadataLine(item.meta));
  };

  fetchTzuratDafCommentariesList(info).then(allItems=>{
    if(seq!==tzuratMefarshimSeq||!tzuratMefarshimOpen)return;
    if(!allItems.length){
      eraBar.hidden=true;
      tabsBar.hidden=true;
      body.replaceChildren(node("p","tzurat-empty","לא נמצאו מפרשים נוספים זמינים על עמוד זה."));
      return;
    }

    const counts={all:allItems.length,rishonim:0,acharonim:0,other:0};
    for(const it of allItems)counts[it.era||"other"]=(counts[it.era||"other"]||0)+1;
    if(tzuratMefarshimEra!=="all"&&!counts[tzuratMefarshimEra])tzuratMefarshimEra="all";

    const renderTabsAndContent=()=>{
      eraBar.replaceChildren();
      const eraDefs=[
        {id:"all",label:"הכול ("+counts.all+")"},
        {id:"rishonim",label:"ראשונים ("+counts.rishonim+")"},
        {id:"acharonim",label:"אחרונים ("+counts.acharonim+")"}
      ];
      if(counts.other>0)eraDefs.push({id:"other",label:"נוספים ("+counts.other+")"});
      for(const ed of eraDefs){
        if(ed.id!=="all"&&!counts[ed.id])continue;
        const b=button(ed.label,"tzurat-era-pill"+(tzuratMefarshimEra===ed.id?" is-active":""),()=>{
          tzuratMefarshimEra=ed.id;
          renderTabsAndContent();
        });
        eraBar.append(b);
      }

      const filtered=tzuratMefarshimEra==="all"?allItems:allItems.filter(it=>(it.era||"other")===tzuratMefarshimEra);
      let activeItem=filtered.find(it=>it.key===tzuratSelectedCommKey);
      if(!activeItem){
        activeItem=filtered.find(it=>it.coreId==="tosafot")||filtered[0]||null;
        tzuratSelectedCommKey=activeItem?activeItem.key:"";
      }

      tabsBar.replaceChildren();
      for(const it of filtered){
        const isSel=Boolean(activeItem&&it.key===activeItem.key);
        const tabBtn=button(it.title,"tzurat-mef-tab"+(isSel?" is-active":""),()=>{
          tzuratSelectedCommKey=it.key;
          tabsBar.querySelectorAll(".tzurat-mef-tab").forEach(el=>el.classList.remove("is-active"));
          tabBtn.classList.add("is-active");
          tabsBar.querySelectorAll(".tzurat-mef-tab").forEach(el=>el.setAttribute("aria-selected","false"));
          tabBtn.setAttribute("aria-selected","true");
          paintSelectedItem(it);
        });
        tabBtn.setAttribute("role","tab");
        tabBtn.setAttribute("aria-selected",String(isSel));
        tabsBar.append(tabBtn);
      }

      paintSelectedItem(activeItem);
    };

    renderTabsAndContent();
  }).catch(()=>{
    if(seq!==tzuratMefarshimSeq)return;
    body.replaceChildren(node("p","tzurat-empty","לא ניתן לטעון כרגע את רשימת המפרשים."));
  });
}

function renderTzuratHaDafSheet(info){
  const old=$("tzuratDafSheet");
  if(old)old.remove();
  const oldMef=$("tzuratMefarshimPanel");
  if(oldMef)oldMef.remove();

  const page=document.querySelector(".text-page");
  const versesEl=$("verseText");
  if(!page||!versesEl||!info||info.part.kind!=="bavli")return;

  const seq=++tzuratRenderSeq;
  const sheet=node("section","tzurat-daf-sheet"+(tzuratRashiFont?" use-rashi-font":""));
  sheet.id="tzuratDafSheet";
  sheet.setAttribute("aria-label","תצוגת עם רש״י — "+info.part.name+" "+chapterName(info));

  const upperGrid=node("div","tzurat-upper-grid");
  const rashiCol=node("aside","tzurat-col tzurat-rashi-col");
  rashiCol.append(node("div","tzurat-col-title","רש״י"));
  const rashiBody=node("div","tzurat-col-body");
  rashiBody.append(node("p","tzurat-loading","טוען רש״י…"));
  rashiCol.append(rashiBody);

  const gemaraCol=node("div","tzurat-col tzurat-gemara-col");
  gemaraCol.append(node("div","tzurat-col-title","גמרא"));
  const gemaraBody=node("div","tzurat-gemara-text");
  let gemCharTotal=0;
  info.verses.forEach((v,i)=>{
    const vNum=i+1;
    const txt=displayText(v);
    gemCharTotal+=txt.length;
    const seg=button("","tzurat-gemara-seg",()=>{
      const targetHash=readUrl(info.part.id,info.chapter,vNum)+"/commentary";
      setReadingMode(false);
      panelClosed=false;
      focusMode=false;
      panelTab="c";
      if(location.hash===targetHash){
        active={...info,verse:vNum,hasExplicitVerse:true,commentary:true,discussion:false,innovations:false};
        updatePanel();
      }else{
        location.hash=targetHash;
      }
    });
    seg.title="לחיצה לפתיחת שורה "+heb(vNum)+" בחלון העיון";
    seg.append(node("sup","",heb(vNum)),document.createTextNode(txt+" "));
    gemaraBody.append(seg);
  });
  gemaraCol.append(gemaraBody);

  upperGrid.append(rashiCol,gemaraCol);
  sheet.append(upperGrid);

  const bottomWrap=node("div","tzurat-bottom-wrap");
  bottomWrap.hidden=true;
  sheet.append(bottomWrap);

  const mefPanel=node("section","tzurat-mefarshim-panel");
  mefPanel.id="tzuratMefarshimPanel";
  mefPanel.setAttribute("aria-label","מפרשים על הדף");
  mefPanel.hidden=!tzuratMefarshimOpen;

  versesEl.after(sheet,mefPanel);

  if(tzuratMefarshimOpen){
    renderTzuratMefarshimPanel(info,false);
  }

  fetchBavliDafRashiOnly(info).then(rashi=>{
    if(seq!==tzuratRenderSeq||!readingMode||!tzuratHadafMode)return;
    const budget=Math.max(480,Math.round(gemCharTotal*0.86));
    const rSplit=splitCommentaryForTzuratWrap(rashi,budget);

    rashiBody.replaceChildren();
    appendTzuratParagraphs(rashiBody,rSplit.side);

    if(rSplit.bottom.length){
      bottomWrap.hidden=false;
      bottomWrap.replaceChildren();
      bottomWrap.append(node("div","tzurat-sub-label","המשך רש״י"));
      const botCols=node("div","tzurat-bottom-cols");
      appendTzuratParagraphs(botCols,rSplit.bottom);
      bottomWrap.append(botCols);
    }
  }).catch(()=>{
    if(seq!==tzuratRenderSeq)return;
    rashiBody.replaceChildren(node("p","tzurat-empty","לא ניתן לטעון כרגע את רש״י."));
  });
}

/* ---------- Clean Learner Mode (Spoiler-Free) ---------- */
const CLEAN_LEARNER_KEY="bm-clean-learner-v1";
let cleanLearnerMode=false;
try{cleanLearnerMode=localStorage.getItem(CLEAN_LEARNER_KEY)==="1";}catch{}
const revealedQuestions=new Set();
function setCleanLearnerMode(val){
  cleanLearnerMode=Boolean(val);
  try{localStorage.setItem(CLEAN_LEARNER_KEY,cleanLearnerMode?"1":"0");}catch{}
  if(cleanLearnerMode)revealedQuestions.clear();
}

/* ---------- Study Trail ("שביל לימוד") ---------- */
const TRAIL_KEY="bm-study-trail-v1";
const MAX_TRAIL_SOURCES=8;
let studyTrail=[];
let suppressedTrailKey="";
try{
  let rawTrail=localStorage.getItem(TRAIL_KEY);
  if(!rawTrail){
    rawTrail=sessionStorage.getItem(TRAIL_KEY);
    if(rawTrail)sessionStorage.removeItem(TRAIL_KEY);
  }
  const saved=JSON.parse(rawTrail||"[]");
  if(Array.isArray(saved)){
    const dedup=new Map();
    for(const item of saved){
      if(!item?.key||!item?.label||!item?.href)continue;
      const cleanKey=String(item.key).replace(/:(c|q|h)$/,"");
      const cleanLabel=String(item.label).replace(/\s*·\s*(שקלא וטריא|חידושים|מפרשים)\s*$/,"");
      dedup.set(cleanKey,{key:cleanKey,label:cleanLabel,href:item.href,tab:item.tab||"c",visitedAt:item.visitedAt||Date.now()});
    }
    studyTrail=[...dedup.values()].slice(-MAX_TRAIL_SOURCES);
    localStorage.setItem(TRAIL_KEY,JSON.stringify(studyTrail));
  }
}catch{}
function saveStudyTrail(){
  try{localStorage.setItem(TRAIL_KEY,JSON.stringify(studyTrail));}catch{}
}
function sourceTrailKey(info){
  return info.part.id+":"+info.chapter+":"+info.verse;
}
function shortTrailLabel(info){
  const chShort=info.part.kind==="bavli"
    ? chapterName(info).replace(/^דף\s+/,"")
    : heb(info.chapter);
  const vShort=info.verse?(info.part.kind==="bavli"?" · שורה "+heb(info.verse):", "+heb(info.verse)):"";
  return info.part.name+" "+chShort+vShort;
}
function recordStudyTrail(info){
  if(!info||info.view!=="read"||!info.verse)return;
  const sKey=sourceTrailKey(info);
  if(suppressedTrailKey===sKey)return;
  if(suppressedTrailKey&&suppressedTrailKey!==sKey)suppressedTrailKey="";
  const href=readUrl(info.part.id,info.chapter,info.verse)+"/"+tabRoute();
  const label=shortTrailLabel(info);
  const existingIdx=studyTrail.findIndex(s=>s.key===sKey);
  if(existingIdx!==-1){
    studyTrail[existingIdx].label=label;
    studyTrail[existingIdx].href=href;
    studyTrail[existingIdx].tab=panelTab;
    studyTrail[existingIdx].visitedAt=Date.now();
    saveStudyTrail();
    return;
  }
  studyTrail.push({key:sKey,label,href,tab:panelTab,visitedAt:Date.now()});
  while(studyTrail.length>MAX_TRAIL_SOURCES){
    let oldestIdx=0;
    for(let i=1;i<studyTrail.length-1;i++){
      if((studyTrail[i].visitedAt||0)<(studyTrail[oldestIdx].visitedAt||0))oldestIdx=i;
    }
    studyTrail.splice(oldestIdx,1);
  }
  saveStudyTrail();
}
function renderStudyTrailBar(){
  const existing=$("studyTrailBar");
  if(existing)existing.remove();
  if(!active||active.view!=="read"||!studyTrail.length)return;
  const wrap=document.querySelector(".wrap.reader-wrap");
  if(!wrap)return;
  const curKey=sourceTrailKey(active);
  const bar=node("nav","study-trail");
  bar.id="studyTrailBar";
  bar.setAttribute("aria-label","שביל לימוד");
  bar.append(node("span","trail-label","שביל לימוד:"));
  const itemsWrap=node("div","trail-items");
  studyTrail.forEach((step,idx)=>{
    if(idx>0)itemsWrap.append(node("span","trail-sep","←"));
    const isCur=step.key===curKey;
    const chip=node("span","trail-chip"+(isCur?" current":""));
    const a=link(step.label,step.href,"trail-link");
    a.addEventListener("click",()=>{
      suppressedTrailKey="";
      panelClosed=false;
    });
    const rmBtn=button("×","trail-remove",ev=>{
      ev.preventDefault();
      ev.stopPropagation();
      studyTrail=studyTrail.filter(s=>s.key!==step.key);
      if(step.key===curKey)suppressedTrailKey=curKey;
      saveStudyTrail();
      renderStudyTrailBar();
    });
    rmBtn.title="הסר משביל הלימוד";
    rmBtn.setAttribute("aria-label","הסר את "+step.label+" משביל הלימוד");
    chip.append(a,rmBtn);
    itemsWrap.append(chip);
  });
  const clearBtn=button("נקה","trail-clear",()=>{
    studyTrail=[];
    suppressedTrailKey=curKey;
    saveStudyTrail();
    renderStudyTrailBar();
  });
  clearBtn.title="ניקוי כל שביל הלימוד";
  bar.append(itemsWrap,clearBtn);
  const crumbEl=wrap.querySelector(".crumb");
  if(crumbEl)crumbEl.after(bar);
  else wrap.prepend(bar);
}

/* ---------- Simple Free-Text Report ("דיווח") ---------- */
const REPORTS_KEY="bm-reports-v1";
let pendingReportContext=null;
function openReportDialog(contextLabel,meta={}){
  pendingReportContext={contextLabel,meta,ref:active?refName(active):""};
  $("reportContext").textContent="דיווח על: "+contextLabel;
  $("reportText").value="";
  $("reportDialog").showModal();
}

/* ---------- First-Time Beit Midrash Rules ("כללי בית המדרש") ---------- */
const RULES_KEY="bm-rules-accepted-v1";
const RULES_DATE_KEY="bm-rules-accepted-at-v1";
let pendingAfterRules=null;
function hydrateSharedRulesContent(){
  const tpl=$("bmRulesTemplate");
  if(!tpl||!tpl.content)return;
  for(const hostId of ["rulesDialogContent","onboardingRulesContent"]){
    const host=$(hostId);
    if(host&&!host.childElementCount){
      host.append(tpl.content.cloneNode(true));
    }
  }
}
function openRulesDialogModal(isGate=false){
  hydrateSharedRulesContent();
  const dlg=$("rulesDialog");
  const btn=$("acceptRulesBtn");
  if(!dlg)return;
  if(btn){
    btn.textContent=isGate?"קראתי והבנתי, ממשיכים לכתוב":"סגירה";
    btn.className=isGate?"primary full":"outline full";
  }
  if(!dlg.open)dlg.showModal();
}
function ensureRulesBeforePost(actionFn){
  const st=getAuth();
  let accepted=Boolean(st.profile?.rulesAccepted);
  if(!accepted){
    try{accepted=localStorage.getItem(RULES_KEY)==="1";}catch{}
  }
  if(accepted){actionFn();return;}
  pendingAfterRules=actionFn;
  openRulesDialogModal(true);
}

/* ---------- Smart Quote Selection from Commentary ---------- */
let pendingQuoteSelection=null;
function hideQuotePopover(){
  const pop=$("quotePopover");
  if(pop)pop.hidden=true;
  pendingQuoteSelection=null;
}
function checkCommentarySelection(){
  const pop=$("quotePopover");
  if(!pop||!active||active.view!=="read")return;
  const sel=window.getSelection?.();
  if(!sel||sel.isCollapsed||sel.rangeCount===0){hideQuotePopover();return;}
  const text=sel.toString().replace(/\s+/g," ").trim();
  if(text.length<4||text.length>600){hideQuotePopover();return;}
  const range=sel.getRangeAt(0);
  const anchorEl=range.commonAncestorContainer.nodeType===1
    ? range.commonAncestorContainer
    : range.commonAncestorContainer.parentElement;
  const commBody=anchorEl?.closest?.(".commentary-body");
  const commCard=anchorEl?.closest?.("details.commentary");
  if(!commBody||!commCard){hideQuotePopover();return;}
  const titleEl=commCard.querySelector(".commentary-summary-title");
  const commentatorName=titleEl?titleEl.textContent.trim():"מפרש";
  const rect=range.getBoundingClientRect();
  if(!rect||(!rect.width&&!rect.height)){hideQuotePopover();return;}
  pendingQuoteSelection={quote:text,commentatorName};
  const left=Math.max(90,Math.min(window.innerWidth-90,rect.left+rect.width/2));
  const top=Math.max(54,rect.top-8);
  pop.style.left=left+"px";
  pop.style.top=top+"px";
  pop.hidden=false;
}

function tabRoute(){return panelTab==="c"?"commentary":panelTab==="h"?"innovations":panelTab==="n"?"notes":"discussion";}
function displayText(s){
  if(showCantillation)return String(s||"");
  return String(s||"").replace(/[\u0591-\u05AF\u05BD\u05C0]/g,"").replace(/\s{2,}/g," ").trim();
}

let pendingFocusItemId="";

function locationInfo(){
  const rawHash=(location.hash||"#welcome").slice(1);
  const [pathPart,queryPart=""]=rawHash.split("?");
  const params=new URLSearchParams(queryPart);
  const focusId=params.get("focus")||"";
  const p=pathPart.split("/").map(decodeURIComponent);
  if(p[0]==="personal"){
    return {view:"personal",personalTab:p[1]||"messages"};
  }
  if(p[0]==="daf-yomi"&&typeof StudyCalendar!=="undefined"){
    const {daf}=StudyCalendar.getScheduleSync();
    if(daf&&lookup.has(daf.tractateId)){
      const {book,part}=lookup.get(daf.tractateId);
      const chapter=Math.max(1,daf.chapterA||1);
      const verses=part.chapters?.[chapter-1];
      if(!verses||!verses.length)return {view:"loading",book,part,chapter};
      return {view:"read",book,part,chapter,verse:1,verses,hasExplicitVerse:true,commentary:true,innovations:false,discussion:false,isDafYomiRoute:true,focusId};
    }
  }
  if(p[0]!=="read"||!lookup.has(p[1]))return {view:p[0]||"home"};
  const {book,part}=lookup.get(p[1]);
  const totalChapters=part.chapters?.length||part.labels?.length||1;
  const chapter=Math.max(1,Math.min(totalChapters,Number(p[2])||1));
  const verses=part.chapters?.[chapter-1];
  if(!verses||!verses.length)return {view:"loading",book,part,chapter};
  const rawVerse=p[3];
  const hasExplicitVerse=rawVerse!==undefined&&rawVerse!=="";
  const parsedVerse=hasExplicitVerse?Number(rawVerse):(!panelClosed&&verses.length?1:0);
  const verse=Math.max(0,Math.min(verses.length,Number.isFinite(parsedVerse)?parsedVerse:0));
  return {view:"read",book,part,chapter,verse,verses,hasExplicitVerse,commentary:p[4]==="commentary",innovations:p[4]==="innovations",discussion:p[4]==="discussion",privateNotes:p[4]==="notes",focusId};
}
function chapterName(info){return info.part.labels?.[info.chapter-1]||(info.book.sample?info.part.section:"פרק "+heb(info.chapter));}
function unitName(info){
  if(info.part.kind==="bavli")return "שורה";
  if(info.part.kind==="yerushalmi")return "קטע";
  if(info.part.kind==="mishnah")return "משנה";
  return info.book.sample?"שורה":"פסוק";
}
function refName(info){
  const coord=info.part.coords?.[info.chapter-1]?.[info.verse-1];
  return info.part.name+" · "+chapterName(info)+(info.verse?(coord?" · הלכה "+heb(coord[0]+1)+" · קטע "+heb(coord[1]+1):" · "+unitName(info)+" "+heb(info.verse)):"");
}
function chapterPicker(info){
  const isChumash=!info.part.kind&&!info.book.sample&&typeof StudyCalendar!=="undefined"&&StudyCalendar.isTorahBook(info.part.id);
  const isBavli=info.part.kind==="bavli"&&!info.book.sample&&typeof StudyCalendar!=="undefined";

  if(isChumash){
    const wrap=node("div","picker-nav-wrap");
    const toggleBar=node("div","nav-mode-toggle picker-mode-toggle");
    toggleBar.setAttribute("role","tablist");
    const bodySlot=node("div");

    const parashot=StudyCalendar.getParashotForBook(info.part.id);
    const activeParashaKey=(()=>{
      let hit="";
      for(const p of parashot){
        if(info.chapter>p.chapter||(info.chapter===p.chapter&&(info.verse||1)>=p.verse)){
          hit=p.key;
        }
      }
      return hit;
    })();

    const paintChumashPicker=()=>{
      bodySlot.replaceChildren();
      toggleBar.querySelectorAll("button").forEach(b=>{
        const act=b.dataset.mode===torahNavMode;
        b.classList.toggle("active",act);
        b.setAttribute("aria-selected",String(act));
      });
      if(torahNavMode==="parashot"){
        const list=node("div","picker-parasha-grid");
        for(const p of parashot){
          const a=link("",readUrl(p.bookId,p.chapter,p.verse),"picker-parasha-card"+(p.key===activeParashaKey?" active":""));
          a.append(
            node("strong","",p.name),
            node("span","","מתחיל בפרק "+heb(p.chapter)+", פסוק "+heb(p.verse))
          );
          list.append(a);
        }
        bodySlot.append(list);
      }else{
        const grid=node("div","picker-grid");
        info.part.chapters.forEach((_,i)=>grid.append(link(heb(i+1),readUrl(info.part.id,i+1,1),i+1===info.chapter?"active":"")));
        bodySlot.append(grid);
      }
    };

    for(const [mId,mLbl] of [["parashot","לפי פרשיות"],["chapters","לפי פרקים"]]){
      const tb=button(mLbl,"nav-mode-btn"+(torahNavMode===mId?" active":""),()=>{
        torahNavMode=mId;
        paintChumashPicker();
      });
      tb.dataset.mode=mId;
      tb.setAttribute("role","tab");
      tb.setAttribute("aria-selected",String(torahNavMode===mId));
      toggleBar.append(tb);
    }
    wrap.append(toggleBar,bodySlot);
    paintChumashPicker();
    openPicker("פרשיות ופרקים · "+info.part.name,wrap);
    return;
  }

  if(isBavli){
    const wrap=node("div","picker-nav-wrap");
    const toggleBar=node("div","nav-mode-toggle picker-mode-toggle");
    toggleBar.setAttribute("role","tablist");
    const bodySlot=node("div");

    const paintBavliPicker=async ()=>{
      bodySlot.replaceChildren();
      toggleBar.querySelectorAll("button").forEach(b=>{
        const act=b.dataset.mode===bavliNavMode;
        b.classList.toggle("active",act);
        b.setAttribute("aria-selected",String(act));
      });
      if(bavliNavMode==="dapim"){
        const grid=node("div","picker-grid");
        info.part.chapters.forEach((_,i)=>grid.append(link(info.part.labels[i].replace("דף ",""),readUrl(info.part.id,i+1,1),i+1===info.chapter?"active":"")));
        bodySlot.append(grid);
        return;
      }

      bodySlot.append(node("p","empty","טוען את פרקי המסכת…"));
      const perakim=await StudyCalendar.fetchBavliPerakim(info.part);
      if(bavliNavMode!=="perakim")return;
      bodySlot.replaceChildren();
      if(!perakim.length){
        bodySlot.append(node("p","empty","חלוקה לפרקים אינה זמינה כרגע למסכת זו — ניתן לבחור לפי דפים."));
        return;
      }
      const pList=node("div","bavli-perakim-list");
      for(const pk of perakim){
        const containsCurrent=(info.chapter>=pk.startCh&&info.chapter<=pk.endCh);
        const det=node("details","bavli-perek-group"+(containsCurrent?" is-current":""));
        if(containsCurrent)det.open=true;
        const sum=node("summary","bavli-perek-summary");
        const titleSide=node("span","bavli-perek-title-side");
        titleSide.append(
          node("strong","","פרק "+pk.hebNum+" – "+pk.name),
          node("span","bavli-perek-range","("+pk.dafRange+")")
        );
        const startJump=link("לתחילת הפרק ←",readUrl(info.part.id,pk.startCh,1),"bavli-perek-start-link");
        startJump.addEventListener("click",ev=>ev.stopPropagation());
        sum.append(titleSide,startJump);
        det.append(sum);

        const dGrid=node("div","picker-grid bavli-perek-dapim");
        for(let ch=pk.startCh;ch<=pk.endCh;ch++){
          const lbl=(info.part.labels?.[ch-1]||"").replace("דף ","")||heb(ch);
          dGrid.append(link(lbl,readUrl(info.part.id,ch,1),ch===info.chapter?"active":""));
        }
        det.append(dGrid);
        pList.append(det);
      }
      bodySlot.append(pList);
    };

    for(const [mId,mLbl] of [["dapim","לפי דפים"],["perakim","לפי פרקים"]]){
      const tb=button(mLbl,"nav-mode-btn"+(bavliNavMode===mId?" active":""),()=>{
        bavliNavMode=mId;
        paintBavliPicker();
      });
      tb.dataset.mode=mId;
      tb.setAttribute("role","tab");
      tb.setAttribute("aria-selected",String(bavliNavMode===mId));
      toggleBar.append(tb);
    }
    wrap.append(toggleBar,bodySlot);
    paintBavliPicker();
    openPicker("דפים ופרקים · "+info.part.name,wrap);
    return;
  }

  const grid=node("div","picker-grid");
  info.part.chapters.forEach((_,i)=>grid.append(link(info.part.kind==="bavli"?info.part.labels[i].replace("דף ",""):heb(i+1),readUrl(info.part.id,i+1,1),i+1===info.chapter?"active":"")));
  openPicker("בחירת פרק · "+info.part.name,grid);
}

function enterFocusForVerse(verseNum){
  if(!active||active.view!=="read")return;
  panelClosed=false;
  focusMode=true;
  if(active.verse!==verseNum){
    location.hash=readUrl(active.part.id,active.chapter,verseNum)+"/"+tabRoute();
  }else{
    updatePanel();
  }
}

function exitFocusMode(){
  focusMode=false;
  updatePanel();
  const sel=document.querySelector(".verse-unit.is-selected");
  if(sel)sel.scrollIntoView({behavior:"smooth",block:"center"});
}

const checkMarkSvg='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 8.4 6.6 11.8 13 4.8"/></svg>';
const notePenSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const myQaSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.7-.3-3.8-.9L3 20.5l1.4-4.5A8.5 8.5 0 1 1 21 11.5Z"/><path d="M9.5 9.2a2.5 2.5 0 0 1 4.8.8c0 1.5-2.3 2-2.3 3.2"/><circle cx="12" cy="16" r="0.7" fill="currentColor"/></svg>';
const myChidushSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7c-2.2-1.5-4.8-2-7.5-1.5v12.5c2.7-.5 5.3 0 7.5 1.5 2.2-1.5 4.8-2 7.5-1.5V5.5C16.8 5 14.2 5.5 12 7Z"/><path d="M12 7v12.5"/></svg>';
const moonIconSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
const sunIconSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"/></svg>';

function isMobileViewport(){
  return typeof window!=="undefined"&&window.innerWidth<=767;
}
let mobileSheetOpen=false;

/* ---------- Unseen Activity Indicator Dot (שקלא וטריא & חידושים בלבד — בלי מספר) ---------- */
const TAB_SEEN_KEY="bm-tab-seen-v1";
function readTabSeenMap(){
  try{
    const obj=JSON.parse(localStorage.getItem(TAB_SEEN_KEY)||"{}");
    return obj&&typeof obj==="object"?obj:{};
  }catch{return {};}
}
function writeTabSeenMap(map){
  try{
    const keys=Object.keys(map);
    if(keys.length>400){
      keys.sort((a,b)=>(map[a]||0)-(map[b]||0));
      for(const k of keys.slice(0,keys.length-350))delete map[k];
    }
    localStorage.setItem(TAB_SEEN_KEY,JSON.stringify(map));
  }catch{}
}
function tsToMsSafe(ts){
  if(!ts)return 0;
  if(typeof ts.toMillis==="function")return ts.toMillis();
  if(typeof ts.seconds==="number")return ts.seconds*1000;
  return Number(ts)||0;
}
function getTabLatestActivityMs(kind){
  if(kind!=="q"&&kind!=="h")return 0;
  let maxMs=0;
  let found=false;
  for(const e of cloudEntries){
    if(e.kind!==kind)continue;
    found=true;
    maxMs=Math.max(maxMs,tsToMsSafe(e.createdAt),tsToMsSafe(e.updatedAt));
    for(const r of (e.replies||[])){
      maxMs=Math.max(maxMs,tsToMsSafe(r.createdAt),tsToMsSafe(r.updatedAt));
    }
  }
  return found?(maxMs||1):0;
}
function hasUnseenTabActivity(unitKey,kind){
  if((kind!=="q"&&kind!=="h")||!unitKey||!cloudLoaded||unitKey!==currentKey())return false;
  const latest=getTabLatestActivityMs(kind);
  if(!latest)return false;
  const seen=readTabSeenMap()[unitKey+"|"+kind]||0;
  return latest>seen;
}
function markTabActivitySeen(unitKey,kind){
  if((kind!=="q"&&kind!=="h")||!unitKey)return;
  const latest=getTabLatestActivityMs(kind);
  const map=readTabSeenMap();
  map[unitKey+"|"+kind]=Math.max(Date.now(),latest);
  writeTabSeenMap(map);
}
function refreshTabActivityDots(){
  const key=currentKey();
  const isShowingPanel=Boolean(active?.view==="read"&&!readingMode&&(isMobileViewport()?mobileSheetOpen:(!panelClosed&&active?.verse)));
  if(isShowingPanel&&key&&(panelTab==="q"||panelTab==="h")&&cloudLoaded){
    markTabActivitySeen(key,panelTab);
  }
  for(const kind of ["q","h"]){
    const showDot=hasUnseenTabActivity(key,kind);
    document.querySelectorAll(`[data-activity-tab="${kind}"]`).forEach(btn=>{
      let dot=btn.querySelector(".tab-activity-dot");
      if(showDot&&!dot){
        dot=node("span","tab-activity-dot","");
        dot.setAttribute("aria-label","קיים תוכן חדש");
        btn.append(dot);
      }else if(!showDot&&dot){
        dot.remove();
      }
    });
  }
}

const THEME_KEY="bm-theme-v1";
function getCurrentTheme(){
  return document.documentElement.dataset.theme==="night"?"night":"light";
}
function syncThemeButtons(){
  const isNight=getCurrentTheme()==="night";
  const label=isNight?"מעבר למצב יום רגיל":"מעבר למצב לילה חמים";
  document.querySelectorAll("#themeToggleBtn, [data-theme-toggle]").forEach(btn=>{
    btn.innerHTML=isNight?sunIconSvg:moonIconSvg;
    btn.setAttribute("aria-label",label);
    btn.setAttribute("aria-pressed",String(isNight));
    btn.title=isNight?"מצב יום רגיל":"מצב לילה חמים";
  });
}
function toggleWarmNightTheme(){
  const next=getCurrentTheme()==="night"?"light":"night";
  if(next==="night")document.documentElement.dataset.theme="night";
  else delete document.documentElement.dataset.theme;
  try{localStorage.setItem(THEME_KEY,next);}catch{}
  syncThemeButtons();
}

function buildPersonalMarksForVerse(partId,chapter,vNum){
  const st=getAuth();
  if(!st.signedIn||typeof CloudService==="undefined")return null;
  const key=partId+":"+chapter+":"+vNum;
  const hasNote=typeof CloudService.hasPrivateNote==="function"&&CloudService.hasPrivateNote(key);
  const myAct=typeof CloudService.getMyActivityForUnit==="function"
    ? CloudService.getMyActivityForUnit(key)
    : {hasQA:false,hasChidush:false};

  if(!hasNote&&!myAct.hasQA&&!myAct.hasChidush)return null;
  const wrap=node("span","verse-personal-marks");

  const makeMark=(cls,svg,tip,tabId,routeSlug)=>{
    const btn=button("","verse-personal-mark "+cls,ev=>{
      ev.preventDefault();
      ev.stopPropagation();
      if(readingMode)setReadingMode(false);
      panelClosed=false;
      panelTab=tabId;
      if(isMobileViewport())mobileSheetOpen=true;
      const target=readUrl(partId,chapter,vNum)+"/"+routeSlug;
      if(location.hash===target){
        if(active)active={...active,verse:vNum,hasExplicitVerse:true};
        updatePanel();
      }else{
        location.hash=target;
      }
    });
    btn.innerHTML=svg;
    btn.title=tip;
    btn.setAttribute("aria-label",tip);
    return btn;
  };

  // א. הערה אישית שלי (עט אפור-כחול)
  if(hasNote){
    wrap.append(makeMark("mark-note",notePenSvg,"כתבת כאן הערה אישית — לחיצה לפתיחה","n","notes"));
  }
  // ב. שאלה או תשובה שלי (בועת שיח תכלת שקט)
  if(myAct.hasQA){
    wrap.append(makeMark("mark-qa",myQaSvg,"כתבת כאן שאלה או תשובה בשקלא וטריא — לחיצה לפתיחה","q","discussion"));
  }
  // ג. חידוש או מאמר שלי (ספר פתוח בגוון זהב-ברונזה)
  if(myAct.hasChidush){
    wrap.append(makeMark("mark-chidush",myChidushSvg,"כתבת כאן חידוש או מאמר — לחיצה לפתיחה","h","innovations"));
  }
  return wrap;
}

function refreshVersePrivateNoteMarks(){
  if(!active||active.view!=="read")return;
  document.querySelectorAll(".verse-unit[data-verse]").forEach(unit=>{
    const vNum=Number(unit.dataset.verse);
    const vLink=unit.querySelector(".verse");
    if(!vLink)return;
    const oldWrap=vLink.querySelector(".verse-personal-marks");
    if(oldWrap)oldWrap.remove();
    const oldSingle=vLink.querySelector(".verse-note-mark");
    if(oldSingle)oldSingle.remove();

    const marks=buildPersonalMarksForVerse(active.part.id,active.chapter,vNum);
    if(marks){
      vLink.prepend(marks);
      unit.classList.add("has-private-note");
    }else{
      unit.classList.remove("has-private-note");
    }
  });
}

function readerProgressMeta(info){
  if(!info?.part||info.book?.sample)return null;
  const kind=info.part.kind;
  if(!kind){
    return {
      corpus:"tanakh",
      tractateId:info.part.id,
      unitNum:info.chapter,
      label:info.part.name+" · פרק "+heb(info.chapter)
    };
  }
  if(!["bavli","yerushalmi","mishnah"].includes(kind))return null;
  const unitNum=kind==="bavli"&&typeof StudyCalendar!=="undefined"
    ? StudyCalendar.getDafNumberFromBavliChapter(info.part,info.chapter)
    : info.chapter;
  const label=kind==="bavli"
    ? (info.part.name+" · דף "+heb(unitNum))
    : (info.part.name+" · "+chapterName(info));
  return {corpus:kind,tractateId:info.part.id,unitNum,label};
}

function setMarkButtonVisual(btn,done){
  if(!btn)return;
  btn.classList.toggle("is-marked",done);
  btn.setAttribute("aria-pressed",String(done));
  btn.innerHTML=`<span class="mark-check-box" aria-hidden="true">${checkMarkSvg}</span><span>${done?"למדתי (סומן)":"למדתי"}</span>`;
  btn.title=done?"הפרק/הדף סומן כנלמד — לחיצה לביטול":"לחיצה לסימון ״למדתי״ ושמירה בענן";
}

function updateReaderProgressButtons(){
  if(!active||active.view!=="read")return;
  const meta=readerProgressMeta(active);
  if(!meta)return;
  const st=getAuth();
  const done=st.signedIn&&typeof CloudService!=="undefined"&&CloudService.isUnitCompleted(meta.corpus,meta.tractateId,meta.unitNum);
  const toolBtn=$("readerMarkDoneBtn");
  if(toolBtn)setMarkButtonVisual(toolBtn,done);
  const dafBtn=$("dafYomiBannerMarkBtn");
  if(dafBtn){
    dafBtn.textContent=done?"נלמד היום · בטל סימון":"סמן שלמדתי";
    dafBtn.classList.toggle("is-marked",done);
  }
}

function reader(info){
  // בכל מעבר לדף חדש אזור המפרשים שמתחת לעמוד סגור כברירת מחדל
  tzuratMefarshimOpen=false;
  tzuratSelectedCommKey="";
  tzuratMefarshimEra="all";
  const w=node("div","wrap reader-wrap");
  const collectionHash=info.part.kind==="bavli"?"#gemara":info.part.kind==="yerushalmi"?"#yerushalmi":info.part.kind==="mishnah"||info.book.sample?"#mishnah":"#tanakh";
  const collectionName=info.part.kind==="bavli"?"תלמוד בבלי":info.part.kind==="yerushalmi"?"תלמוד ירושלמי":info.part.kind==="mishnah"||info.book.sample?"משנה":"תנ״ך";
  w.append(crumb([["דף הבית","#home"],[collectionName,collectionHash],[info.book.name,readUrl(info.part.id,info.chapter,1)]]));
  const head=node("div","reader-head");const title=node("div");
  title.append(node("div","kicker","קריאה במקור"),node("h1","",info.part.name));head.append(title);
  w.append(head);

  const isTodayDaf=typeof StudyCalendar!=="undefined"&&StudyCalendar.isTodayDafYomi(info.part,info.chapter);

  // חיווי הדף היומי הייעודי כשקוראים את דף היום (ללא תג "נלמד" סטטי וללא כפילות כפתור)
  if(isTodayDaf){
    const {daf}=StudyCalendar.getScheduleSync();
    const st=getAuth();
    const isDone=st.signedIn&&typeof CloudService!=="undefined"&&CloudService.isUnitCompleted(daf.corpus,daf.tractateId,daf.unitNum);
    const banner=node("section","daf-yomi-banner");
    const bInfo=node("div","daf-yomi-banner-info");
    const bTags=node("div","daf-yomi-banner-tags");
    bTags.append(node("span","anchor-badge","הדף היומי"));
    bInfo.append(
      bTags,
      node("strong","",daf.displayTitle),
      node("span","",daf.desc)
    );
    const bActs=node("div","daf-yomi-banner-actions");
    if(info.part.kind==="bavli"&&daf.chapterB){
      const aBtn=link("עמוד א׳",readUrl(info.part.id,daf.chapterA,1)+"/"+tabRoute(),"daf-amud-btn"+(info.chapter===daf.chapterA?" active":""));
      const bBtn=link("עמוד ב׳",readUrl(info.part.id,daf.chapterB,1)+"/"+tabRoute(),"daf-amud-btn"+(info.chapter===daf.chapterB?" active":""));
      bActs.append(aBtn,bBtn);
    }
    const dMark=button(isDone?"נלמד היום · בטל סימון":"סמן שלמדתי","daf-banner-mark-btn"+(isDone?" is-marked":""),async ()=>{
      await toggleStudyUnitWithAuth(daf.corpus,daf.tractateId,daf.unitNum,daf.displayTitle);
    });
    dMark.id="dafYomiBannerMarkBtn";
    bActs.append(dMark);
    banner.append(bInfo,bActs);
    w.append(banner);
  }

  const layout=node("div","read-layout");layout.id="readLayout";
  const page=node("article","text-page");const bar=node("div","chapter-bar");
  bar.append(node("h2","",chapterName(info)));
  if(!info.book.sample){
    const nav=node("div","chapter-nav");
    const prev=button("הקודם","",()=>{focusMode=false;location.hash=readUrl(info.part.id,info.chapter-1,1);});prev.disabled=info.chapter===1;
    const next=button("הבא","",()=>{focusMode=false;location.hash=readUrl(info.part.id,info.chapter+1,1);});next.disabled=info.chapter===info.part.chapters.length;
    nav.append(prev,next);bar.append(nav);
  }
  page.append(bar);

  // שורת הכפתורים מיושרת לימין ממש מעל הטקסט/הפסוקים
  const tools=node("div","reader-tools reader-text-toolbar");tools.id="readerTools";
  if(info.book.parts.length>1){
    const sel=node("select");sel.setAttribute("aria-label","בחירת ספר");
    for(const p of info.book.parts){const o=node("option","",p.name);o.value=p.id;o.selected=p.id===info.part.id;sel.append(o);}
    sel.onchange=()=>{panelClosed=false;focusMode=false;location.hash=readUrl(sel.value,1,1);};tools.append(sel);
  }
  const progMeta=readerProgressMeta(info);
  if(progMeta&&!info.book.sample&&!isTodayDaf){
    const st=getAuth();
    const isDone=st.signedIn&&typeof CloudService!=="undefined"&&CloudService.isUnitCompleted(progMeta.corpus,progMeta.tractateId,progMeta.unitNum);
    const markBtn=button("","outline reader-mark-btn",async ()=>{
      await toggleStudyUnitWithAuth(progMeta.corpus,progMeta.tractateId,progMeta.unitNum,progMeta.label);
    });
    markBtn.id="readerMarkDoneBtn";
    setMarkButtonVisual(markBtn,isDone);
    tools.append(markBtn);
  }
  const readModeBtn=button("מצב קריאה","outline reading-mode-btn"+(readingMode?" is-active":""),()=>{
    setReadingMode(!readingMode);
    if(!readingMode){
      panelClosed=false;
      if(active&&!active.verse&&active.verses?.length){
        location.hash=readUrl(active.part.id,active.chapter,1)+"/"+tabRoute();
        return;
      }
    }
    updatePanel();
  });
  readModeBtn.id="readingModeBtn";
  readModeBtn.setAttribute("aria-pressed",String(readingMode));
  readModeBtn.title="מעבר בין תצוגת קריאה רציפה לבין מסך העיון";
  tools.append(readModeBtn);

  if(info.part.kind==="bavli"&&!info.book.sample){
    const tzuratBtn=button("עם רש״י","outline tzurat-toggle-btn tzurat-desktop-only"+(tzuratHadafMode?" is-active-tool":""),()=>{
      setTzuratHadafMode(!tzuratHadafMode);
      updatePanel();
    });
    tzuratBtn.id="tzuratHadafBtn";
    tzuratBtn.hidden=!readingMode;
    tzuratBtn.setAttribute("aria-pressed",String(tzuratHadafMode));
    tzuratBtn.title="תצוגת גמרא ורש״י זה לצד זה (למסכים רחבים)";
    tools.append(tzuratBtn);

    const rashiFontBtn=button(tzuratRashiFont?"כתב רש״י":"כתב רגיל","outline tzurat-font-btn tzurat-desktop-only"+(tzuratRashiFont?" is-active-tool":""),()=>{
      setTzuratRashiFont(!tzuratRashiFont);
      const sh=$("tzuratDafSheet");
      if(sh)sh.classList.toggle("use-rashi-font",tzuratRashiFont);
      const mefContent=document.querySelector(".tzurat-mef-content");
      if(mefContent)mefContent.classList.toggle("use-rashi-font",tzuratRashiFont);
      rashiFontBtn.textContent=tzuratRashiFont?"כתב רש״י":"כתב רגיל";
      rashiFontBtn.classList.toggle("is-active-tool",tzuratRashiFont);
      rashiFontBtn.setAttribute("aria-pressed",String(tzuratRashiFont));
    });
    rashiFontBtn.id="tzuratFontBtn";
    rashiFontBtn.hidden=!(readingMode&&tzuratHadafMode);
    rashiFontBtn.setAttribute("aria-pressed",String(tzuratRashiFont));
    rashiFontBtn.title="החלפה בין כתב רש״י לכתב רגיל";
    tools.append(rashiFontBtn);

    const mefarshimBtn=button("מפרשים","outline tzurat-mefarshim-btn tzurat-desktop-only"+(tzuratMefarshimOpen?" is-active-tool":""),()=>{
      tzuratMefarshimOpen=!tzuratMefarshimOpen;
      if(active)renderTzuratMefarshimPanel(active,tzuratMefarshimOpen);
    });
    mefarshimBtn.id="tzuratMefarshimBtn";
    mefarshimBtn.hidden=!(readingMode&&tzuratHadafMode);
    mefarshimBtn.setAttribute("aria-pressed",String(tzuratMefarshimOpen));
    mefarshimBtn.title="הצגת תוספות ושאר המפרשים מתחת לעמוד הגמרא";
    tools.append(mefarshimBtn);
  }
  if(!info.book.sample){
    const isChumashBtn=!info.part.kind&&typeof StudyCalendar!=="undefined"&&StudyCalendar.isTorahBook(info.part.id);
    const pickerLbl=info.part.kind==="bavli"?"דפים / פרקים":isChumashBtn?"פרשיות / פרקים":"בחירת פרק";
    tools.append(button(pickerLbl,"outline",()=>chapterPicker(info)));
    if(!info.part.kind){
      const cantBtn=button(showCantillation?"הסתרת טעמים":"הצגת טעמים","outline"+(showCantillation?" is-active-tool":""),()=>{showCantillation=!showCantillation;render(true);});
      cantBtn.setAttribute("aria-pressed",String(showCantillation));
      tools.append(cantBtn);
    }
  }
  page.append(tools);

  const isTanakh=!info.part.kind&&!info.book.sample;
  const verses=node("div","verses"+(isTanakh?" is-tanakh":"")+(isTanakh&&showCantillation?" with-cantillation":""));verses.id="verseText";
  info.verses.forEach((v,i)=>{
    const vNum=i+1;
    const unit=node("div","verse-unit"+(info.verse===vNum?" is-selected":""));
    unit.dataset.verse=String(vNum);
    const a=link("",readUrl(info.part.id,info.chapter,vNum),"verse"+(info.verse===vNum?" selected":""));
    const coord=info.part.coords?.[info.chapter-1]?.[i];
    const label=coord?"הלכה "+heb(coord[0]+1)+" · קטע "+heb(coord[1]+1):unitName(info)+" "+heb(vNum);
    a.setAttribute("aria-label",label+" "+displayText(v));
    a.title="לחיצה לעיון · לחיצה כפולה למצב מיקוד";
    const personalMarks=buildPersonalMarksForVerse(info.part.id,info.chapter,vNum);
    if(personalMarks){
      unit.classList.add("has-private-note");
      a.append(personalMarks);
    }
    a.append(node("sup","",coord?label:heb(vNum)),document.createTextNode(displayText(v)));
    a.addEventListener("click",ev=>{
      ev.preventDefault();
      if(readingMode){
        readingOpenVerse=readingOpenVerse===vNum?0:vNum;
        updatePanel();
        return;
      }
      if(isMobileViewport()){
        // בטלפון בלבד: לחיצה על פסוק מסמנת אותו בצורה נקייה בלי לפתוח אוטומטית את המגירה — המשתמש פותח דרך הסרגל התחתון
        if(active)active={...active,verse:vNum,hasExplicitVerse:true};
        const nextHash=readUrl(info.part.id,info.chapter,vNum);
        if(location.hash!==nextHash)history.replaceState(null,"",nextHash);
        updatePanel();
        return;
      }
      panelClosed=false;
      location.hash=readUrl(info.part.id,info.chapter,vNum)+"/"+tabRoute();
    });
    a.addEventListener("dblclick",ev=>{
      ev.preventDefault();
      if(readingMode||isMobileViewport())return;
      window.getSelection?.()?.removeAllRanges?.();
      enterFocusForVerse(vNum);
    });
    unit.append(a);
    verses.append(unit);
  });
  const hintEl=node("div","read-hint","לחיצה על פסוק או קטע פותחת אותו בחלון הלימוד · לחיצה כפולה פותחת מצב מיקוד על כל המסך.");
  hintEl.id="readHint";
  page.append(verses,hintEl);
  const source=info.part.metaByChapter?.[info.chapter-1]||corpusCache.get(info.part.id)?.meta;
  if(source){const credit=node("div","source-credit");credit.append(metadataLine(source));page.append(credit);}
  layout.append(page);w.append(layout);return w;
}
function currentKey(){
  if(!active||!active.part?.id||!active.verse)return "";
  const ch=Math.max(1,Math.trunc(Number(active.chapter)||1));
  const v=Math.max(1,Math.trunc(Number(active.verse)||1));
  return String(active.part.id).trim()+":"+ch+":"+v;
}
function external(text,url){
  const a=link(text,url,"text-btn");a.target="_blank";a.rel="noreferrer";return a;
}
function sefariaUrl(title){return "https://www.sefaria.org/"+enc(String(title||"").replaceAll(" ","_"));}
function metadataLine(meta){
  const line=node("div","commentary-meta");
  const parts=[meta.version,meta.license].filter(Boolean).join(" · ");
  line.append(node("span","",(parts?parts+" · ":"")),external("ספריא",sefariaUrl(meta.english)));
  const licenses={"CC-BY":"https://creativecommons.org/licenses/by/","CC-BY-SA":"https://creativecommons.org/licenses/by-sa/","CC0":"https://creativecommons.org/publicdomain/zero/1.0/"};
  if(licenses[meta.license])line.append(document.createTextNode(" · "),external("רישיון",licenses[meta.license]));
  if(/^https?:\/\//i.test(meta.source||""))line.append(document.createTextNode(" · "),external("מקור הנוסח",meta.source));
  return line;
}
function commentaryPriority(t){
  const s=String(t||"");
  if(/^רש["״]י/.test(s))return 0;
  if(/^תוספות/.test(s)&&!/יום טוב/.test(s))return 1;
  if(/ברטנורא/.test(s))return 1;
  if(/רמב["״]ן/.test(s))return 2;
  if(/רשב["״]א/.test(s))return 3;
  if(/ריטב["״]א/.test(s))return 4;
  if(/אבן עזרא/.test(s))return 5;
  if(/ספורנו/.test(s))return 6;
  if(/תוספות יום טוב/.test(s))return 6;
  if(/פני יהושע|פני משה/.test(s))return 7;
  if(/מהרש["״]א|חידושי הלכות/.test(s))return 8;
  return 20;
}
function commentaryText(comment,info,chunk){
  const row=comment.data?.[info.chapter-1];
  if(comment.mode==="verse"||comment.mode==="line"||comment.mode==="mishnah")return row?.[info.verse-1]||[];
  if(comment.mode==="page")return row||[];
  if(comment.mode==="mishChapter")return row||[];
  const coord=chunk.coords?.[info.chapter-1]?.[info.verse-1];
  if(comment.mode==="segment"&&coord)return row?.[coord[0]]?.[coord[1]]||[];
  if(comment.mode==="halakhah"&&coord)return row?.[coord[0]]||[];
  return [];
}

let commentaryRenderSeq=0;
function buildCommentaryCard(item,autoOpen=false,onPinChange=null){
  const pinned=isItemPinned(item);
  const detail=node("details","commentary"+(pinned?" is-pinned":""));
  const summary=node("summary");
  const titleSpan=node("span","commentary-summary-title",item.title);
  summary.append(titleSpan);

  const leftTools=node("span","commentary-summary-left");
  if(item.badge){
    const bCls="scope-badge"+(item.isDhMatch?" dh-match":"");
    leftTools.append(node("span",bCls,item.badge));
  }
  const pinBtn=button("","pin-btn"+(pinned?" pinned":""),ev=>{
    ev.preventDefault();
    ev.stopPropagation();
    togglePinItem(item);
    if(typeof onPinChange==="function")onPinChange();
  });
  pinBtn.innerHTML=pinIcon;
  pinBtn.title=pinned?"הסר נעיצה (המפרשים שלי)":"נעץ לראש הרשימה (המפרשים שלי)";
  pinBtn.setAttribute("aria-label",pinBtn.title+" · "+item.title);
  pinBtn.setAttribute("aria-pressed",String(pinned));
  leftTools.append(pinBtn);
  summary.append(leftTools);
  detail.append(summary);

  const body=node("div","commentary-body");
  let loaded=false;

  const paintParagraphs=(paragraphs,meta)=>{
    body.replaceChildren();
    if(!paragraphs.length){
      body.append(node("p","empty","לא נמצא טקסט עברי למפרש זה."));
    }else{
      for(const p of paragraphs){
        const text=typeof p==="string"?p:p.text;
        const dhEnd=typeof p==="string"?0:(p.dhEnd||p.explicitDhEnd||0);
        const boldDh=typeof SefariaService!=="undefined";
        body.append(boldDh
          ? SefariaService.buildParagraphElement(text,dhEnd,true)
          : node("p","commentary-text",text));
      }
    }
    if(meta)body.append(metadataLine(meta));
  };

  const loadAndFill=async ()=>{
    if(loaded)return;
    loaded=true;
    if(item.paragraphs){
      paintParagraphs(item.paragraphs,item.meta);
      return;
    }
    if(item.sefariaGroup&&typeof SefariaService!=="undefined"){
      body.replaceChildren(node("p","empty","טוען את דברי המפרש מספריא…"));
      try{
        const res=await SefariaService.fetchGroupParagraphs(item.sefariaGroup);
        item.paragraphs=res.paragraphs;
        item.meta=res.meta;
        paintParagraphs(res.paragraphs,res.meta);
      }catch{
        loaded=false;
        body.replaceChildren(node("p","empty","לא הצלחנו לטעון כרגע את המפרש מספריא. נסו לפתוח שוב."));
      }
    }
  };

  detail.append(body);
  detail.addEventListener("toggle",()=>{if(detail.open)loadAndFill();});
  if(autoOpen){detail.open=true;loadAndFill();}
  return detail;
}

function itemSortOrder(item){
  const pinBonus=isItemPinned(item)?-1000:0;
  if(item.coreOrder!==undefined&&item.coreOrder!==null)return pinBonus+item.coreOrder;
  return pinBonus+100+commentaryPriority(item.title);
}

function classifyCommentItem(title,corpusType){
  const core=typeof COMMENTATOR_DATA!=="undefined"?COMMENTATOR_DATA.matchCore(title,corpusType):null;
  const era=typeof COMMENTATOR_DATA!=="undefined"?COMMENTATOR_DATA.getEra(title,corpusType):"other";
  return {
    isCore:Boolean(core),
    coreId:core?core.id:null,
    coreOrder:core?core.order:null,
    era
  };
}

function dedupeKey(title,coreId){
  if(coreId)return "core:"+coreId;
  return "t:"+(typeof COMMENTATOR_DATA!=="undefined"?COMMENTATOR_DATA.normTitle(title):String(title||""));
}

function isExcludedCommentator(title,english=""){
  if(typeof COMMENTATOR_DATA!=="undefined"&&typeof COMMENTATOR_DATA.isExcluded==="function"){
    return COMMENTATOR_DATA.isExcluded(title,english);
  }
  return /שטיינזלץ|שוטנשטיין|steinsaltz|schottenstein|william davidson|artscroll/i.test(String(title||"")+" "+String(english||""));
}

function extractLocalCommentaryPartition(info,chunk){
  const corpusType=typeof COMMENTATOR_DATA!=="undefined"?COMMENTATOR_DATA.getCorpusType(info):"torah";
  const activeSentenceNorm=normalizeHebrew(displayText(info.verses[info.verse-1]||""));
  const allSentencesNorm=info.verses.map(v=>normalizeHebrew(displayText(v)));
  const activeIdx=info.verse-1;

  const coreDirect=[],corePage=[],extraDirect=[],extraPage=[],references=[];
  const presentCoreIds=new Set();

  for(const c of chunk.comments||[]){
    if(isExcludedCommentator(c.meta?.title,c.meta?.english))continue;
    if(c.mode==="reference"){references.push(c);continue;}
    const cls=classifyCommentItem(c.meta.title,corpusType);
    if(cls.isCore)presentCoreIds.add(cls.coreId);

    const texts=commentaryText(c,info,chunk);
    if(!texts.length)continue;

    const isPageMode=(c.mode==="page"||c.mode==="mishChapter"||c.mode==="halakhah");
    if(!isPageMode){
      const item={
        title:c.meta.title,
        badge:c.mode==="mishnah"?"על המשנה":c.mode==="line"?"על השורה":"על הקטע",
        isDhMatch:false,
        paragraphs:texts.map(t=>({text:t,dhEnd:0})),
        meta:c.meta,
        ...cls
      };
      (cls.isCore?coreDirect:extraDirect).push(item);
    }else{
      const matched=[],unmatched=[];
      for(const rawText of texts){
        const res=typeof SefariaService!=="undefined"
          ? SefariaService.matchParagraphToSentence(rawText,activeSentenceNorm,allSentencesNorm,activeIdx)
          : {matched:false,text:rawText,dhEnd:0};
        if(res.matched)matched.push({text:res.text,dhEnd:res.dhEnd});
        else unmatched.push({text:res.text,dhEnd:res.dhEnd});
      }
      if(matched.length){
        const item={
          title:c.meta.title,
          badge:"הותאם לפי ד״ה",
          isDhMatch:true,
          paragraphs:matched,
          meta:c.meta,
          ...cls
        };
        (cls.isCore?coreDirect:extraDirect).push(item);
      }
      if(unmatched.length){
        const scope=c.mode==="page"?"על העמוד":c.mode==="halakhah"?"על ההלכה":"על הפרק";
        const item={
          title:c.meta.title,
          badge:scope,
          isDhMatch:false,
          paragraphs:unmatched,
          meta:c.meta,
          ...cls
        };
        (cls.isCore?corePage:extraPage).push(item);
      }
    }
  }
  return {corpusType,coreDirect,corePage,extraDirect,extraPage,references,presentCoreIds};
}

function triggerBackgroundCorePrefetch(info,presentCoreIds){
  if(typeof SefariaService==="undefined"||typeof COMMENTATOR_DATA==="undefined"||info.book?.sample)return;
  const corpusType=COMMENTATOR_DATA.getCorpusType(info);
  const allCore=COMMENTATOR_DATA.getCoreList(corpusType);
  const missing=allCore.filter(c=>!presentCoreIds.has(c.id));
  if(!missing.length)return;
  const snapId=info.part.id,snapCh=info.chapter;
  SefariaService.prefetchCoreForChapter(info,missing,()=>{
    if(panelTab==="c"&&active?.part?.id===snapId&&active?.chapter===snapCh){
      const panel=$("studyPanel");
      if(panel){
        const oldHost=panel.querySelector(".commentaries-host");
        if(oldHost){oldHost.remove();renderCommentaries(panel,active);}
      }
    }
  });
}

function paintCommentaryView(container,info,state){
  const {coreDirect,corePage,extraDirect,extraPage,references,showExtra,extraLoading,hasMoreAvailable,sourcePill,onExpandExtra}=state;
  container.replaceChildren();

  // Combine visible direct & page items depending on whether extra commentaries are expanded
  const allVisibleDirect=[...coreDirect,...(showExtra?extraDirect:[])];
  const allVisiblePage=[...corePage,...(showExtra?extraPage:[])];

  // Count eras across visible items
  const allForCount=[...allVisibleDirect,...allVisiblePage];
  const counts={all:allForCount.length,rishonim:0,acharonim:0,other:0};
  for(const item of allForCount){
    if(item.era==="rishonim")counts.rishonim++;
    else if(item.era==="acharonim")counts.acharonim++;
    else counts.other++;
  }
  if(eraFilter==="other"&&counts.other===0)eraFilter="all";

  // 1. Era Filter Bar: הכול | ראשונים | אחרונים (+ נוספים if present)
  const filterBar=node("div","sub-filter-bar");
  const filterDefs=[
    ["all","הכול",counts.all],
    ["rishonim","ראשונים",counts.rishonim],
    ["acharonim","אחרונים",counts.acharonim]
  ];
  if(counts.other>0)filterDefs.push(["other","נוספים",counts.other]);

  for(const [id,label,cnt] of filterDefs){
    const b=button("","filter-pill"+(eraFilter===id?" active":""),()=>{
      eraFilter=id;
      paintCommentaryView(container,info,state);
    });
    b.setAttribute("aria-pressed",String(eraFilter===id));
    b.append(document.createTextNode(label),node("span","pill-count","("+cnt+")"));
    filterBar.append(b);
  }
  container.append(filterBar);

  const keepByEra=item=>eraFilter==="all"||item.era===eraFilter;
  const shownCoreDirect=coreDirect.filter(keepByEra).sort((a,b)=>itemSortOrder(a)-itemSortOrder(b)||a.title.localeCompare(b.title,"he"));
  const shownExtraDirect=showExtra?extraDirect.filter(keepByEra).sort((a,b)=>itemSortOrder(a)-itemSortOrder(b)||a.title.localeCompare(b.title,"he")):[];
  const shownPage=allVisiblePage.filter(keepByEra).sort((a,b)=>itemSortOrder(a)-itemSortOrder(b)||a.title.localeCompare(b.title,"he"));
  const repaint=()=>paintCommentaryView(container,info,state);

  const status=node("div","source-status");
  const totalDirect=shownCoreDirect.length+shownExtraDirect.length;
  status.append(node("span","",totalDirect?totalDirect+" מפרשים מוצגים לקטע הזה":"אין מפרשים מתאימים לסינון הנבחר לקטע הזה."));
  if(sourcePill)status.append(node("span","source-pill",sourcePill));
  container.append(status);

  // 2. Core Direct Commentaries (Pinned first, then Rashi always #1)
  if(shownCoreDirect.length){
    shownCoreDirect.forEach((item,i)=>container.append(buildCommentaryCard(item,i===0,repaint)));
  }else if(!shownExtraDirect.length){
    container.append(node("p","empty",eraFilter==="all"
      ? "לא נמצאו מפרשים עיקריים המשויכים ישירות לקטע הזה."
      : "אין מפרשים בקטגוריה זו לקטע הנבחר. אפשר לעבור ל״הכול״ או להרחיב למפרשים נוספים."));
  }

  // 3. Extra Direct Commentaries (only after clicking the quiet button!)
  if(showExtra&&shownExtraDirect.length){
    container.append(node("div","extra-section-label","מפרשים נוספים לקטע הזה ("+shownExtraDirect.length+")"));
    shownExtraDirect.forEach((item,i)=>container.append(buildCommentaryCard(item,!shownCoreDirect.length&&i===0,repaint)));
  }

  // 4. Collapsed-by-default section for whole-page / whole-chapter commentaries
  const showRefs=showExtra&&references.length>0;
  const totalPageBox=shownPage.length+(showRefs?references.length:0);
  if(totalPageBox>0){
    const box=node("details","page-commentaries-box");
    box.append(node("summary","","מפרשים נוספים על העמוד / הפרק כולו ("+totalPageBox+")"));
    const boxBody=node("div","page-commentaries-body");
    boxBody.append(node("p","page-commentaries-note","מפרשים וקטעים השייכים לעמוד או לפרק כולו ולא ניתן לשייך אותם בוודאות לשורה אחת בלבד."));
    for(const item of shownPage)boxBody.append(buildCommentaryCard(item,false,repaint));
    if(showRefs){
      const more=node("details","commentary");
      more.append(node("summary","","חיבורים נוספים על הספר ("+references.length+")"));
      const rBody=node("div","commentary-body");
      for(const c of references)rBody.append(external(c.meta.title,sefariaUrl(c.meta.english)),document.createElement("br"));
      more.append(rBody);
      boxBody.append(more);
    }
    box.append(boxBody);
    container.append(box);
  }

  // 5. Quiet Bottom Button: "הצג מפרשים נוספים מספריא"
  if(!showExtra&&hasMoreAvailable){
    const wrap=node("div","quiet-more-wrap");
    const btn=button(extraLoading?"טוען מפרשים נוספים מספריא…":"הצג מפרשים נוספים מספריא","quiet-more-btn",onExpandExtra);
    btn.disabled=Boolean(extraLoading);
    wrap.append(btn);
    container.append(wrap);
  }else if(showExtra&&extraLoading){
    container.append(node("p","form-note","משלים מפרשים נוספים מספריא…"));
  }
}

function renderCommentaries(panel,info){
  const seq=++commentaryRenderSeq;
  const host=node("div","commentaries-host");
  panel.append(host);

  const unitKey=info.part.id+":"+info.chapter+":"+info.verse;
  const isStale=()=>seq!==commentaryRenderSeq||panelTab!=="c"||!active||active.part.id!==info.part.id||active.chapter!==info.chapter||active.verse!==info.verse;

  const paintFromLocalChunk=chunk=>{
    const part=extractLocalCommentaryPartition(info,chunk);
    const coreDirect=[...part.coreDirect];
    const corePage=[...part.corePage];
    const extraDirect=[...part.extraDirect];
    const extraPage=[...part.extraPage];
    const seenCore=new Set(coreDirect.map(i=>dedupeKey(i.title,i.coreId)));
    const seenAll=new Set([...coreDirect,...corePage,...extraDirect,...extraPage].map(i=>dedupeKey(i.title,i.coreId)));

    // Merge any silently prefetched missing core commentators from Sefaria (e.g. Rashba on Berakhot, Rambam on Mishnah)
    let hasPrefetchedCore=false;
    if(typeof SefariaService!=="undefined"){
      const pref=SefariaService.getPrefetchedCoreForUnit(info);
      for(const p of pref){
        const k=dedupeKey(p.title,p.coreId);
        if(seenCore.has(k))continue;
        seenCore.add(k);seenAll.add(k);
        const cls=classifyCommentItem(p.title,part.corpusType);
        coreDirect.push({...p,...cls,isCore:true});
        hasPrefetchedCore=true;
      }
    }

    // Trigger silent background prefetch of any missing core commentators for this chapter/daf
    triggerBackgroundCorePrefetch(info,part.presentCoreIds);

    const showExtra=(expandedExtraKey===unitKey);
    const cachedExtra=extraSefariaCache.get(unitKey);
    if(showExtra&&cachedExtra){
      for(const it of cachedExtra.extraDirect){
        const k=dedupeKey(it.title,it.coreId);
        if(!seenAll.has(k)){seenAll.add(k);extraDirect.push(it);}
      }
      for(const it of cachedExtra.extraPage){
        const k=dedupeKey(it.title,it.coreId);
        if(!seenAll.has(k)){seenAll.add(k);extraPage.push(it);}
      }
    }

    const state={
      coreDirect,corePage,extraDirect,extraPage,
      references:part.references,
      showExtra,
      extraLoading:false,
      hasMoreAvailable:true,
      sourcePill:hasPrefetchedCore?"מיידי · מקומי + ספריא":"פתיחה מיידית",
      onExpandExtra:async ()=>{
        expandedExtraKey=unitKey;
        if(extraSefariaCache.has(unitKey)||typeof SefariaService==="undefined"||info.book?.sample){
          paintFromLocalChunk(chunk);
          return;
        }
        state.showExtra=true;
        state.extraLoading=true;
        paintCommentaryView(host,info,state);
        try{
          const {directGroups,pageGroups}=await SefariaService.fetchCommentaryGroups(info);
          if(isStale())return;
          const eDirect=[],ePage=[];
          for(const g of directGroups){
            if(isExcludedCommentator(g.title,g.english))continue;
            const cls=classifyCommentItem(g.title,part.corpusType);
            eDirect.push({
              title:g.title,
              badge:info.part.kind==="mishnah"?"על המשנה":info.part.kind?"על השורה":"על הפסוק",
              isDhMatch:false,
              sefariaGroup:g,
              ...cls
            });
          }
          for(const g of pageGroups){
            if(isExcludedCommentator(g.title,g.english))continue;
            const cls=classifyCommentItem(g.title,part.corpusType);
            ePage.push({
              title:g.title,
              badge:info.part.kind==="bavli"?"על העמוד":"על הפרק",
              isDhMatch:false,
              sefariaGroup:g,
              ...cls
            });
          }
          extraSefariaCache.set(unitKey,{extraDirect:eDirect,extraPage:ePage});
        }catch{}
        if(!isStale())paintFromLocalChunk(chunk);
      }
    };
    paintCommentaryView(host,info,state);
  };

  // 1. Instant synchronous path if local chunk is already in memory (0ms!)
  const existingChunk=corpusCache.get(info.part.id);
  if(existingChunk){
    paintFromLocalChunk(existingChunk);
    return;
  }

  // 2. Load local file from disk (~15ms once per book!) -> then instant forever
  const file=info.part.file||CORPUS_CATALOG.tanakh?.[info.part.id];
  if(file){
    host.append(node("p","empty","טוען מפרשים…"));
    loadCorpus(info.part.id,file).then(chunk=>{
      if(!isStale())paintFromLocalChunk(chunk);
    }).catch(()=>{
      if(!isStale())loadCommentariesSefariaOnly(host,info,unitKey,isStale);
    });
    return;
  }

  // 3. Pure Sefaria fallback (if data/ is deleted in future before cloud deploy)
  loadCommentariesSefariaOnly(host,info,unitKey,isStale);
}

async function loadCommentariesSefariaOnly(host,info,unitKey,isStale){
  if(typeof SefariaService==="undefined"||info.book?.sample){
    host.replaceChildren(node("p","empty","לא נמצאו מפרשים לקטע הזה."));
    return;
  }
  host.replaceChildren(node("p","empty","טוען מפרשים…"));
  try{
    const corpusType=typeof COMMENTATOR_DATA!=="undefined"?COMMENTATOR_DATA.getCorpusType(info):"torah";
    // טוענים במקביל גם את חבילת רש״י/ברטנורא המוטמעת באפליקציה וגם את שאר המפרשים מספריא
    const [groupsRes,bundledShort]=await Promise.all([
      SefariaService.fetchCommentaryGroups(info).catch(()=>null),
      loadShortBundleForPart(info.part.id).catch(()=>null)
    ]);
    if(isStale())return;
    const directGroups=groupsRes?.directGroups||[];
    const pageGroups=groupsRes?.pageGroups||[];
    const fromCache=Boolean(groupsRes?.fromCache);

    const coreDirect=[],corePage=[],extraDirect=[],extraPage=[];
    for(const g of directGroups){
      if(isExcludedCommentator(g.title,g.english))continue;
      const cls=classifyCommentItem(g.title,corpusType);
      const item={
        title:g.title,
        badge:info.part.kind==="mishnah"?"על המשנה":info.part.kind?"על השורה":"על הפסוק",
        isDhMatch:false,
        sefariaGroup:g,
        ...cls
      };
      (cls.isCore?coreDirect:extraDirect).push(item);
    }
    for(const g of pageGroups){
      if(isExcludedCommentator(g.title,g.english))continue;
      const cls=classifyCommentItem(g.title,corpusType);
      const item={
        title:g.title,
        badge:info.part.kind==="bavli"?"על העמוד":"על הפרק",
        isDhMatch:false,
        sefariaGroup:g,
        ...cls
      };
      (cls.isCore?corePage:extraPage).push(item);
    }

    // הטמעת רש״י/ברטנורא מיידי מהאפליקציה גם במצב העיון (פתיחה ב-0ms וגיבוי מלא אם חסר בקישור)
    if(bundledShort){
      const paras=extractParagraphsFromShortEntry(bundledShort,info,info.verse);
      if(paras.length){
        const shortTarget=getShortCommentatorTarget(info);
        const targetCoreId=shortTarget.coreId;
        const normalizedParas=paras.map(p=>typeof p==="string"?{text:p,dhEnd:0}:p);
        const existingIdx=coreDirect.findIndex(it=>(targetCoreId&&it.coreId===targetCoreId)||shortTarget.re.test(String(it.title||"")));
        if(existingIdx!==-1){
          coreDirect[existingIdx].paragraphs=normalizedParas;
        }else{
          const cls=classifyCommentItem(bundledShort.title||shortTarget.label,corpusType);
          coreDirect.unshift({
            title:bundledShort.title||shortTarget.label,
            badge:info.part.kind==="mishnah"?"על המשנה":info.part.kind?"על השורה":"על הפסוק",
            isDhMatch:false,
            paragraphs:normalizedParas,
            meta:{english:info.part.id,version:"מאגר בית המדרש",license:"",source:""},
            ...cls,
            isCore:true,
            coreId:targetCoreId||cls.coreId,
            coreOrder:0
          });
        }
      }
    }

    if(!groupsRes&&!coreDirect.length){
      throw new Error("no_commentaries");
    }

    const showExtra=(expandedExtraKey===unitKey);
    const state={
      coreDirect,corePage,extraDirect,extraPage,
      references:[],
      showExtra,
      extraLoading:false,
      hasMoreAvailable:(extraDirect.length+extraPage.length)>0,
      sourcePill:fromCache?"ספריא · מטמון מהיר":"ספריא",
      onExpandExtra:()=>{
        expandedExtraKey=unitKey;
        state.showExtra=true;
        paintCommentaryView(host,info,state);
      }
    };
    paintCommentaryView(host,info,state);
  }catch{
    if(isStale())return;
    host.replaceChildren(
      node("p","empty","לא ניתן לטעון כרגע מפרשים מספריא. בדקו את החיבור לאינטרנט ונסו שוב."),
      button("ניסיון נוסף","outline",()=>updatePanel())
    );
  }
}

/* ===================================================
   CLOUD AUTH UI, LEARNER CARD & MODERATION / ADMIN
   =================================================== */
let cloudUnitKey="";
let cloudEntries=[];
let cloudLoaded=false;
let pendingModData={entries:[],replies:[],nameRequests:[],actionRequests:[],messageTotal:0,total:0};
let notificationsData={items:[],unreadCount:0};
let notifDropdownOpen=false;
let chatsData={items:[],totalUnread:0};
let activeChatState={chatId:"",otherUid:"",otherName:"",otherRank:"mevakesh",messages:[],loading:false,pickerOpen:false,directory:[]};
let chatMessagesUnsub=null;
let adminActiveTab="pending";
let adminModSubTab="pending";

const bellIconSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0a3 3 0 0 1-6 0m6 0H9"/></svg>';
const chatIconSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.7-.3-3.9-.9L3 21l1.4-4.7A8.5 8.5 0 1 1 21 12Z"/><path d="M8.5 11.5h7M8.5 14.5h4.5"/></svg>';

const HEB_WEEKDAYS=["יום ראשון","יום שני","יום שלישי","יום רביעי","יום חמישי","יום שישי","שבת"];
let hebCalendarFormatter=null;

function formatFullHebrewDateTime(ts){
  if(!ts)return "";
  let d=null;
  if(ts instanceof Date)d=ts;
  else if(typeof ts.toDate==="function")d=ts.toDate();
  else if(typeof ts.seconds==="number")d=new Date(ts.seconds*1000);
  else if(typeof ts==="number"&&Number.isFinite(ts)&&ts>0)d=new Date(ts);
  if(!d||Number.isNaN(d.getTime()))return "";

  const weekday=HEB_WEEKDAYS[d.getDay()]||"";
  const hh=String(d.getHours()).padStart(2,"0");
  const mm=String(d.getMinutes()).padStart(2,"0");
  const timeStr=hh+":"+mm;

  try{
    if(!hebCalendarFormatter){
      hebCalendarFormatter=new Intl.DateTimeFormat("he-IL-u-ca-hebrew",{
        day:"numeric",
        month:"long",
        year:"numeric"
      });
    }
    const parts=hebCalendarFormatter.formatToParts(d);
    const dayRaw=parts.find(p=>p.type==="day")?.value||"";
    const monthRaw=(parts.find(p=>p.type==="month")?.value||"").trim();
    const yearRaw=parts.find(p=>p.type==="year")?.value||"";

    const dayNum=parseInt(dayRaw.replace(/[^\d]/g,""),10);
    const yearNum=parseInt(yearRaw.replace(/[^\d]/g,""),10);
    const dayStr=Number.isInteger(dayNum)&&dayNum>=1?heb(dayNum):dayRaw;
    const cleanMonth=monthRaw.replace(/^ב(?=תשרי|חשוון|חשון|כסלו|כסליו|טבת|שבט|אדר|ניסן|אייר|סיוון|סיון|תמוז|אב|אלול)/,"");
    const monthWithBet=cleanMonth?("ב"+cleanMonth):"";
    const yearStr=Number.isInteger(yearNum)&&yearNum>1000?heb(yearNum%1000):(yearRaw||"");
    const hebDate=[dayStr,monthWithBet,yearStr].filter(Boolean).join(" ");
    if(hebDate)return weekday+", "+hebDate+" • "+timeStr;
  }catch{}

  return weekday+", "+d.toLocaleDateString("he-IL")+" • "+timeStr;
}

function renderPostTimestamps(item){
  const createdStr=formatFullHebrewDateTime(item?.createdAt||item?.updatedAt);
  const editedStr=item?.editedAt?formatFullHebrewDateTime(item.editedAt):"";
  if(!createdStr&&!editedStr)return null;
  const wrap=node("div","post-time-line");
  if(createdStr)wrap.append(node("span","post-date-stamp",createdStr));
  if(editedStr)wrap.append(node("span","post-edited-stamp","(נערך • "+editedStr+")"));
  return wrap;
}

function formatRelativeHebrewTime(ts){
  if(!ts)return "עכשיו";
  const ms=typeof ts.toMillis==="function"?ts.toMillis():(typeof ts.seconds==="number"?ts.seconds*1000:Number(ts)||0);
  if(!ms)return "עכשיו";
  const diffSec=Math.max(0,Math.floor((Date.now()-ms)/1000));
  if(diffSec<60)return "לפני רגע";
  const diffMin=Math.floor(diffSec/60);
  if(diffMin<60)return diffMin===1?"לפני דקה":"לפני "+diffMin+" דקות";
  const diffHr=Math.floor(diffMin/60);
  if(diffHr<24)return diffHr===1?"לפני שעה":"לפני "+diffHr+" שעות";
  const diffDays=Math.floor(diffHr/24);
  if(diffDays===1)return "אתמול";
  if(diffDays<7)return "לפני "+diffDays+" ימים";
  return new Date(ms).toLocaleDateString("he-IL");
}

function navigateToNotification(notif){
  notifDropdownOpen=false;
  renderAuthBar();
  if(notif?.id&&typeof CloudService!=="undefined"){
    CloudService.markNotificationRead(notif.id);
  }
  const target=notif?.targetHash||"#home";
  if(target==="#admin/pending"){openAdminDialog("pending");return;}
  if(target==="#admin/requests"){openAdminDialog("requests");return;}
  if(target==="#admin/names"){openAdminDialog("names");return;}
  if(target==="#admin/reports"){openAdminDialog("reports");return;}
  if(target.startsWith("#chat/")){
    const cId=decodeURIComponent(target.slice(6));
    openChatInboxByChatId(cId);
    return;
  }
  if(target.startsWith("#personal")){
    navigateToSourceHash(target);
    return;
  }
  navigateToSourceHash(target);
}

function closeNotifDropdown(){
  if(!notifDropdownOpen)return;
  notifDropdownOpen=false;
  const dd=document.querySelector(".notif-dropdown");
  if(dd)dd.hidden=true;
  const btn=document.querySelector(".notif-bell-btn");
  if(btn)btn.setAttribute("aria-expanded","false");
}

const lockIconSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

function syncReadNotificationsForCurrentView(){
  if(typeof CloudService==="undefined"||!CloudService.isReady())return;
  const st=getAuth();
  if(!st.signedIn||!active||active.view!=="read"||readingMode||panelClosed)return;
  if(panelTab!=="q"&&panelTab!=="h")return;
  const key=currentKey();
  if(!key)return;

  const openSet=panelTab==="q"?expandedQuestionIds:expandedChidushIds;
  const openEntries=cloudEntries.filter(e=>e.kind===panelTab&&openSet.has(e.id));
  if(!openEntries.length)return;

  const entryIds=[];
  const replyIds=[];
  for(const e of openEntries){
    entryIds.push(e.id);
    for(const r of (e.replies||[])){
      if(r?.id)replyIds.push(r.id);
    }
  }
  CloudService.markNotificationsReadForContext({
    unitKey:key,
    entryIds,
    replyIds,
    tab:panelTab
  });
}

function buildNotifBellWidget(){
  const wrap=node("div","notif-wrap");
  const bellBtn=button("","notif-bell-btn"+(notificationsData.unreadCount>0?" has-unread":""),ev=>{
    ev.stopPropagation();
    notifDropdownOpen=!notifDropdownOpen;
    const dd=wrap.querySelector(".notif-dropdown");
    if(dd){
      dd.hidden=!notifDropdownOpen;
      if(notifDropdownOpen&&window.innerWidth<=720){
        const rect=bellBtn.getBoundingClientRect();
        dd.style.top=Math.max(56,Math.round(rect.bottom+8))+"px";
      }else{
        dd.style.top="";
      }
    }
    bellBtn.setAttribute("aria-expanded",String(notifDropdownOpen));
  });
  bellBtn.setAttribute("aria-label","התראות"+(notificationsData.unreadCount>0?" ("+notificationsData.unreadCount+" חדשות)":""));
  bellBtn.setAttribute("aria-expanded",String(notifDropdownOpen));
  bellBtn.title="התראות";
  bellBtn.innerHTML=bellIconSvg;
  if(notificationsData.unreadCount>0){
    bellBtn.append(node("span","notif-badge",notificationsData.unreadCount>99?"99+":String(notificationsData.unreadCount)));
  }

  const dd=node("div","notif-dropdown");
  dd.hidden=!notifDropdownOpen;
  dd.setAttribute("role","region");
  dd.setAttribute("aria-label","רשימת התראות");

  // שורה עליונה קבועה תמיד — הכותרת "התראות" וכפתור "סמן הכל כנקרא" גלויים ונגישים גם בטלפון וגם במחשב
  const head=node("div","notif-dd-head");
  head.append(node("strong","","התראות"));
  const markAllBtn=button("סמן הכל כנקרא","notif-mark-all-btn",async ev=>{
    ev.stopPropagation();
    if(notificationsData.unreadCount<=0)return;
    await CloudService.markAllNotificationsRead();
  });
  markAllBtn.disabled=notificationsData.unreadCount<=0;
  head.append(markAllBtn);
  dd.append(head);

  const listWrap=node("div","notif-dd-list");
  const items=notificationsData.items||[];
  const unread=items.filter(n=>!n.isRead);
  const read=items.filter(n=>n.isRead);

  if(!items.length){
    listWrap.append(node("p","notif-empty","אין התראות עדיין."));
  }else{
    const appendGroup=(label,arr,isUnread)=>{
      if(!arr.length)return;
      listWrap.append(node("div","notif-group-title",label));
      for(const n of arr){
        const row=button("","notif-item"+(isUnread?" is-unread":" is-read"),()=>navigateToNotification(n));
        const top=node("div","notif-item-top");
        if(isUnread)top.append(node("span","notif-unread-dot",""));
        top.append(node("strong","notif-item-title",stripEmojis(n.title||"התראה")));
        row.append(top);
        if(n.body)row.append(node("p","notif-item-body",stripEmojis(n.body)));
        const nTime=formatFullHebrewDateTime(n.createdAt)||formatRelativeHebrewTime(n.createdAt);
        row.append(node("span","notif-item-time",nTime));
        listWrap.append(row);
      }
    };
    appendGroup("חדשות ("+unread.length+")",unread,true);
    appendGroup("נקראו",read,false);
  }
  dd.append(listWrap);
  wrap.append(bellBtn,dd);
  return wrap;
}

function buildChatInboxButton(){
  const btn=button("","chat-inbox-btn"+(chatsData.totalUnread>0?" has-unread":""),()=>{
    closeNotifDropdown();
    openChatDialog();
  });
  btn.setAttribute("aria-label","הודעות פרטיות"+(chatsData.totalUnread>0?" ("+chatsData.totalUnread+" שלא נקראו)":""));
  btn.title="הודעות פרטיות";
  btn.innerHTML=chatIconSvg;
  if(chatsData.totalUnread>0){
    btn.append(node("span","notif-badge chat-unread-badge",chatsData.totalUnread>99?"99+":String(chatsData.totalUnread)));
  }
  return btn;
}

function appendSafeTextWithLinks(container,rawText){
  const text=stripEmojis(String(rawText||""));
  const urlRe=/(https?:\/\/[^\s<>"']+|#(?:read|daf-yomi|home|tanakh|gemara|yerushalmi|mishnah)[^\s<>"']*)/gi;
  let lastIdx=0,m;
  while((m=urlRe.exec(text))!==null){
    if(m.index>lastIdx)container.append(document.createTextNode(text.slice(lastIdx,m.index)));
    const href=m[0];
    const a=document.createElement("a");
    a.className="chat-msg-link";
    a.textContent=href;
    if(href.startsWith("#")){
      a.href=href;
      a.addEventListener("click",ev=>{
        ev.preventDefault();
        $("chatDialog")?.close();
        navigateToSourceHash(href);
      });
    }else{
      a.href=href;
      a.target="_blank";
      a.rel="noopener noreferrer";
    }
    container.append(a);
    lastIdx=m.index+href.length;
  }
  if(lastIdx<text.length)container.append(document.createTextNode(text.slice(lastIdx)));
}

function stopActiveChatSubscription(){
  if(chatMessagesUnsub){chatMessagesUnsub();chatMessagesUnsub=null;}
}

function selectActiveChat(otherUid,otherName,otherRank="mevakesh"){
  const st=getAuth();
  if(!st.signedIn||!otherUid||otherUid===st.user?.uid)return;
  const chatId=CloudService.buildChatId(st.user.uid,otherUid);
  activeChatState.chatId=chatId;
  activeChatState.otherUid=otherUid;
  activeChatState.otherName=stripEmojis(otherName||"לומד");
  activeChatState.otherRank=otherRank||"mevakesh";
  activeChatState.pickerOpen=false;
  activeChatState.loading=true;
  activeChatState.messages=[];

  stopActiveChatSubscription();
  CloudService.markChatAsRead(chatId);
  chatMessagesUnsub=CloudService.subscribeChatMessages(chatId,(msgs,loaded)=>{
    if(activeChatState.chatId!==chatId)return;
    activeChatState.messages=msgs||[];
    activeChatState.loading=!loaded;
    if($("chatDialog")?.open){
      CloudService.markChatAsRead(chatId);
      renderChatActivePane();
    }
  });
  renderChatDialog();
}

function openChatDialog(targetPeer=null){
  const st=getAuth();
  if(!st.signedIn){
    showToast("יש להתחבר עם גוגל כדי להשתמש בהודעות פרטיות.");
    return;
  }
  const dlg=$("chatDialog");
  if(!dlg)return;
  $("learnerCardDialog")?.close();
  closeNotifDropdown();
  if(!dlg.open)dlg.showModal();
  if(targetPeer&&targetPeer.uid&&targetPeer.uid!==st.user.uid){
    selectActiveChat(targetPeer.uid,targetPeer.name,targetPeer.rank);
    return;
  }
  if(!activeChatState.chatId&&chatsData.items.length){
    const first=chatsData.items[0];
    selectActiveChat(first.otherUid,first.otherName,first.otherRank);
    return;
  }
  renderChatDialog();
}

async function openChatInboxByChatId(chatId){
  const st=getAuth();
  if(!st.signedIn){showToast("יש להתחבר עם גוגל כדי לצפות בהודעות פרטיות.");return;}
  const hit=chatsData.items.find(c=>c.id===chatId);
  if(hit){
    openChatDialog({uid:hit.otherUid,name:hit.otherName,rank:hit.otherRank});
    return;
  }
  const parts=String(chatId||"").split("__");
  const otherUid=parts.find(u=>u&&u!==st.user.uid);
  if(otherUid){
    const prof=await CloudService.fetchUserProfile(otherUid);
    openChatDialog({uid:otherUid,name:prof?.displayName||"לומד",rank:prof?.rank||"mevakesh"});
    return;
  }
  openChatDialog();
}

function renderChatListPane(){
  const pane=$("chatListPane");
  if(!pane)return;
  pane.replaceChildren();

  if(activeChatState.pickerOpen){
    const pHead=node("div","chat-picker-head");
    pHead.append(
      node("strong","","בחירת לומד לשיחה חדשה"),
      button("חזרה","text-btn",()=>{activeChatState.pickerOpen=false;renderChatDialog();})
    );
    pane.append(pHead);
    const searchInp=document.createElement("input");
    searchInp.type="search";
    searchInp.className="chat-picker-search";
    searchInp.placeholder="חיפוש לפי שם או כינוי...";
    const listWrap=node("div","chat-picker-list");
    const paintDir=q=>{
      listWrap.replaceChildren();
      const normQ=stripEmojis(q||"").trim().toLowerCase();
      const matched=(activeChatState.directory||[]).filter(u=>{
        if(!normQ)return true;
        return u.displayName.toLowerCase().includes(normQ)||(u.nickname||"").toLowerCase().includes(normQ);
      });
      if(!matched.length){
        listWrap.append(node("p","chat-empty-note","לא נמצאו לומדים תואמים."));
        return;
      }
      for(const u of matched){
        const publicName=getPublicLearnerName(u);
        const row=button("","chat-conv-item",()=>selectActiveChat(u.uid,publicName,u.rank));
        const top=node("div","chat-conv-top");
        top.append(
          node("strong","",publicName),
          node("span","rank-badge rank-"+u.rank,getRankLabel(u.rank))
        );
        row.append(top);
        listWrap.append(row);
      }
    };
    searchInp.addEventListener("input",()=>paintDir(searchInp.value));
    pane.append(searchInp,listWrap);
    paintDir("");
    return;
  }

  const items=chatsData.items||[];
  if(!items.length){
    const emp=node("div","chat-list-empty");
    emp.append(
      node("p","","עדיין אין לך שיחות פרטיות."),
      button("פתיחת שיחה חדשה","primary",openNewChatPicker)
    );
    pane.append(emp);
    return;
  }

  for(const c of items){
    const isAct=activeChatState.chatId===c.id;
    const row=button("","chat-conv-item"+(isAct?" is-active":"")+(c.unread>0?" has-unread":""),()=>{
      selectActiveChat(c.otherUid,c.otherName,c.otherRank);
    });
    const top=node("div","chat-conv-top");
    top.append(
      node("strong","",c.otherName),
      node("span","chat-conv-time",formatRelativeHebrewTime(c.lastMessageAt||c.updatedAt))
    );
    const bot=node("div","chat-conv-bottom");
    bot.append(node("span","chat-conv-preview",stripEmojis(c.lastMessage||"")));
    if(c.unread>0)bot.append(node("span","chat-conv-unread",String(c.unread)));
    row.append(top,bot);
    pane.append(row);
  }
}

function renderChatActivePane(){
  const pane=$("chatActivePane");
  if(!pane)return;
  const st=getAuth();
  const shell=$("chatShell");
  if(shell)shell.classList.toggle("has-active-chat",Boolean(activeChatState.otherUid));

  if(!activeChatState.otherUid){
    pane.replaceChildren(node("div","chat-placeholder","בחרו שיחה מהרשימה מימין או לחצו על ״שיחה חדשה״ להתחלת שיחה פרטית."));
    return;
  }

  pane.replaceChildren();
  const header=node("div","chat-active-head");
  const mobileBack=button("חזרה לשיחות ←","outline chat-mobile-back",()=>{
    stopActiveChatSubscription();
    activeChatState.chatId="";
    activeChatState.otherUid="";
    renderChatDialog();
  });
  const peerInfo=node("div","chat-peer-info");
  const peerBtn=button(activeChatState.otherName,"author-link",()=>{
    $("chatDialog")?.close();
    openLearnerCard(activeChatState.otherUid,activeChatState.otherName,activeChatState.otherRank);
  });
  peerInfo.append(peerBtn,node("span","rank-badge rank-"+activeChatState.otherRank,getRankLabel(activeChatState.otherRank)));
  header.append(mobileBack,peerInfo);
  pane.append(header);

  const msgsWrap=node("div","chat-messages-list");
  if(activeChatState.loading){
    msgsWrap.append(node("p","chat-empty-note","טוען הודעות…"));
  }else if(!activeChatState.messages.length){
    msgsWrap.append(node("p","chat-empty-note","עדיין אין הודעות בשיחה זו. כתבו הודעה ראשונה למטה."));
  }else{
    for(const m of activeChatState.messages){
      const isMine=m.senderUid===st.user?.uid;
      const bubble=node("div","chat-bubble "+(isMine?"is-mine":"is-peer"));
      const txt=node("div","chat-bubble-text");
      appendSafeTextWithLinks(txt,m.text);
      bubble.append(txt,node("span","chat-bubble-time",formatRelativeHebrewTime(m.createdAt)));
      msgsWrap.append(bubble);
    }
  }
  pane.append(msgsWrap);
  setTimeout(()=>{msgsWrap.scrollTop=msgsWrap.scrollHeight;},20);

  const form=node("form","chat-composer");
  const ta=document.createElement("textarea");
  ta.rows=2;
  ta.maxLength=1500;
  ta.placeholder="כתבו הודעה פרטית (טקסט או קישור, ללא אימוג׳ים)...";
  ta.addEventListener("input",()=>{
    const clean=stripEmojis(ta.value);
    if(clean!==ta.value){ta.value=clean;showToast("אימוג׳ים אינם מותרים באתר והוסרו אוטומטית.");}
  });
  ta.addEventListener("keydown",ev=>{
    if(ev.key==="Enter"&&!ev.shiftKey){
      ev.preventDefault();
      form.requestSubmit();
    }
  });
  const sendBtn=node("button","primary chat-send-btn","שליחה");
  sendBtn.type="submit";
  form.onsubmit=async ev=>{
    ev.preventDefault();
    const val=stripEmojis(ta.value).trim();
    if(!val)return;
    sendBtn.disabled=true;
    try{
      await CloudService.sendPrivateMessage(activeChatState.otherUid,activeChatState.otherName,activeChatState.otherRank,val);
      ta.value="";
      ta.focus();
    }catch(err){
      showToast(err?.message||"שליחת ההודעה לא הצליחה.");
    }finally{
      sendBtn.disabled=false;
    }
  };
  form.append(ta,sendBtn);
  pane.append(form);
}

function renderChatDialog(){
  renderChatListPane();
  renderChatActivePane();
}

async function openNewChatPicker(){
  activeChatState.pickerOpen=true;
  activeChatState.directory=[];
  renderChatListPane();
  const dir=await CloudService.fetchLearnersDirectory();
  activeChatState.directory=dir;
  if(activeChatState.pickerOpen)renderChatListPane();
}

function syncOnboardingSubmitState(){
  const nInp=$("onboardingName");
  const agreeChk=$("onboardingAgree");
  const btn=$("onboardingSubmitBtn");
  if(!btn)return;
  const val=stripEmojis(nInp?.value||"").trim();
  const ready=val.length>=2&&Boolean(agreeChk?.checked);
  btn.disabled=!ready;
}

function checkAndOpenOnboarding(){
  const st=getAuth();
  const dlg=$("onboardingDialog");
  if(!dlg)return;
  if(st.signedIn&&st.needsNameSetup){
    hydrateSharedRulesContent();
    if(!dlg.open){
      const nInp=$("onboardingName"),agreeChk=$("onboardingAgree");
      if(nInp)nInp.value="";
      if(agreeChk)agreeChk.checked=false;
      syncOnboardingSubmitState();
      dlg.showModal();
      nInp?.focus();
    }
  }else if(dlg.open){
    dlg.close();
  }
}

function getPublicLearnerName(profile,fallback="לומד"){
  const nick=stripEmojis(profile?.nickname||"").trim();
  if(nick)return nick;
  const name=stripEmojis(profile?.displayName||"").trim();
  return name||fallback;
}

function getAuth(){
  return typeof CloudService!=="undefined"
    ? CloudService.getAuthState()
    : {ready:false,authResolved:false,signedIn:false,user:null,profile:null,rankId:null,rank:null,isModerator:false,isAdmin:false,canTzarich:false,canAutoPublish:false,needsNameSetup:false};
}

async function handleGoogleLogin(){
  if(typeof CloudService==="undefined"){showToast("חיבור הענן אינו זמין כרגע.");return;}
  try{
    const res=await CloudService.signInWithGoogle();
    if(res?.signedIn){
      if(res.needsNameSetup){
        checkAndOpenOnboarding();
      }else{
        showToast("התחברת בהצלחה כ"+getPublicLearnerName(res.profile)+" ("+getRankLabel(res.rankId)+").");
      }
    }
  }catch(err){
    showToast(err?.message||"ההתחברות לא הצליחה.");
  }
}

function renderAuthBar(){
  const box=$("authArea");
  if(!box)return;
  box.replaceChildren();
  const st=getAuth();
  if(!st.ready||!st.signedIn){
    box.append(button("התחברות עם גוגל","auth-login-btn",handleGoogleLogin));
    return;
  }

  // אייקון הודעות פרטיות (SVG) + פעמון התראות (SVG) ליד שם המשתמש
  box.append(buildChatInboxButton(),buildNotifBellWidget());

  // השם שמוצג באתר הוא הכינוי (ואם אין כינוי — השם שנבחר), ללא הדבקת "שם · כינוי"
  const shownName=getPublicLearnerName(st.profile);
  const chip=button("","auth-user-chip",()=>openLearnerCard(st.user.uid,shownName,st.rankId));
  chip.append(
    node("span","",shownName),
    node("span","rank-badge rank-"+(st.rankId||"mevakesh"),getRankLabel(st.rankId))
  );
  chip.title="פתיחת כרטיס הלומד והאזור האישי";
  box.append(chip);

  // Moderation / Admin button ONLY for משיב and מנהל בית המדרש
  if(st.isModerator){
    const modBtn=button("","auth-mod-btn",()=>openAdminDialog("pending"));
    modBtn.append(document.createTextNode(st.isAdmin?"ניהול ואישורים":"ממתינות לאישור"));
    if(pendingModData.total>0){
      modBtn.append(node("span","auth-badge-num",String(pendingModData.total)));
    }
    box.append(modBtn);
  }

  box.append(button("יציאה","auth-logout-btn",async ()=>{
    notifDropdownOpen=false;
    stopActiveChatSubscription();
    $("chatDialog")?.close();
    await CloudService.signOut();
    showToast("התנתקת מבית המדרש.");
  }));
}

function renderAuthorMeta(authorName,authorUid,authorRank,source,timeItem=null){
  const box=node("div","author-meta-block");
  const wrap=node("div","author-line");
  const cleanAuthor=stripEmojis(authorName||"לומד");
  if(authorUid){
    const aBtn=button(cleanAuthor,"author-link",()=>openLearnerCard(authorUid,cleanAuthor,authorRank));
    aBtn.title="פתיחת כרטיס הלומד";
    wrap.append(aBtn);
  }else{
    wrap.append(node("span","",cleanAuthor));
  }
  if(authorRank){
    wrap.append(node("span","rank-badge rank-"+authorRank,getRankLabel(authorRank)));
  }
  const cleanSrc=stripEmojis(source||"");
  if(cleanSrc){
    wrap.append(node("span","","· "+cleanSrc));
  }
  box.append(wrap);
  if(timeItem){
    const tLine=renderPostTimestamps(timeItem);
    if(tLine)box.append(tLine);
  }
  return box;
}

const REACTION_LABELS={
  mitztaref:"מצטרף לקושיה",
  tzarichGadol:"צריך עיון גדול",
  yishavta:"יישבת לי",
  mahalach:"מהלך אדיר / חידוש עצום",
  sfatayim:"שפתיים יישק!",
  chidushYafe:"חידוש יפה",
  maamarYafe:"מאמר יפה",
  todahRaba:"תודה רבה"
};

let personalAreaState={uid:null,tab:"messages",msgSubTab:"list",innovFilter:"all",notesQuery:"",trackerCorpus:"bavli",trackerTanakhView:"books",openTractate:"",activity:null,nameRequests:[]};

function getCorpusCatalogForTracker(corpus){
  if(corpus==="tanakh"){
    const list=[];
    for(const g of (typeof TANAKH!=="undefined"?TANAKH:[])){
      for(const b of g.books){
        for(const p of b.parts){
          const chCount=p.chapters?.length||0;
          list.push({
            id:p.id,
            name:p.name,
            seder:g.group||"",
            units:Array.from({length:chCount},(_,i)=>i+1),
            unitWord:"פרק",
            unitPlural:"פרקים"
          });
        }
      }
    }
    return list;
  }
  if(corpus==="bavli"){
    const list=CORPUS_CATALOG.talmud.filter(x=>x.kind==="bavli");
    list.sort((a,b)=>{
      const ia=BAVLI_SHAS_ORDER.indexOf(a.id),ib=BAVLI_SHAS_ORDER.indexOf(b.id);
      return (ia<0?999:ia)-(ib<0?999:ib);
    });
    return list.map(item=>{
      const part=lookup.get(item.id)?.part||item;
      const units=typeof StudyCalendar!=="undefined"
        ? StudyCalendar.getUniqueDafNumbersForBavli(part)
        : Array.from({length:Math.ceil((item.labels?.length||2)/2)},(_,i)=>i+2);
      return {id:item.id,name:item.name,seder:"",units,unitWord:"דף",unitPlural:"דפים"};
    });
  }
  if(corpus==="yerushalmi"){
    const list=CORPUS_CATALOG.talmud.filter(x=>x.kind==="yerushalmi");
    list.sort((a,b)=>{
      const ia=YERU_SHAS_ORDER.indexOf(a.id.replace(/^Jerusalem Talmud /,""));
      const ib=YERU_SHAS_ORDER.indexOf(b.id.replace(/^Jerusalem Talmud /,""));
      return (ia<0?999:ia)-(ib<0?999:ib);
    });
    return list.map(item=>({
      id:item.id,name:item.name,seder:"",
      units:Array.from({length:(item.labels?.length||1)},(_,i)=>i+1),
      unitWord:"פרק",unitPlural:"פרקים"
    }));
  }
  return MISHNAH_CATALOG.map(item=>({
    id:item.id,name:item.name,seder:item.seder||"",
    units:Array.from({length:(item.labels?.length||1)},(_,i)=>i+1),
    unitWord:"פרק",unitPlural:"פרקים"
  }));
}

function countTrackerTotals(progress){
  const p=progress||{tanakh:{},bavli:{},yerushalmi:{},mishnah:{}};
  let tanakhDone=0,bavliDone=0,yeruDone=0,mishDone=0;
  for(const arr of Object.values(p.tanakh||{}))if(Array.isArray(arr))tanakhDone+=arr.length;
  for(const arr of Object.values(p.bavli||{}))if(Array.isArray(arr))bavliDone+=arr.length;
  for(const arr of Object.values(p.yerushalmi||{}))if(Array.isArray(arr))yeruDone+=arr.length;
  for(const arr of Object.values(p.mishnah||{}))if(Array.isArray(arr))mishDone+=arr.length;
  return {tanakhDone,bavliDone,yeruDone,mishDone,allDone:tanakhDone+bavliDone+yeruDone+mishDone};
}

function renderPersonalTrackerTab(container){
  container.replaceChildren();
  const progress=CloudService.getStudyProgress();
  const activeCorpus=personalAreaState.trackerCorpus||"bavli";
  const tanakhView=personalAreaState.trackerTanakhView||"books";

  const corpusDefs=[
    ["bavli","תלמוד בבלי","דפים"],
    ["tanakh","תנ״ך","פרקים"],
    ["yerushalmi","תלמוד ירושלמי","פרקים"],
    ["mishnah","משנה","פרקים"]
  ];

  // 1. ארבעה כרטיסי מסלולים לחיצים (בבלי, תנ״ך, ירושלמי, משנה)
  const overviewGrid=node("div","tracker-overview-grid");
  const catalogsByCorpus={};
  const totalsByCorpus={};

  for(const [cid,label,unitPlural] of corpusDefs){
    const items=getCorpusCatalogForTracker(cid);
    catalogsByCorpus[cid]=items;
    const total=items.reduce((s,t)=>s+t.units.length,0);
    const doneMap=progress[cid]||{};
    let done=0;
    for(const tr of items){
      const arr=Array.isArray(doneMap[tr.id])?doneMap[tr.id]:[];
      done+=arr.length;
    }
    totalsByCorpus[cid]={done,total,label,unitPlural};

    const pct=total?Math.round((done/total)*100):0;
    const isActive=activeCorpus===cid;
    const card=button("","tracker-overview-card is-clickable"+(done>0?" has-progress":"")+(isActive?" is-active":""),()=>{
      personalAreaState.trackerCorpus=cid;
      personalAreaState.openTractate="";
      renderPersonalTrackerTab(container);
    });
    card.setAttribute("aria-pressed",String(isActive));
    card.setAttribute("aria-label","לחיצה להצגת פירוט וסימון ב"+label);
    const cHead=node("div","tracker-overview-head");
    cHead.append(node("strong","",label),node("span","tracker-pct",pct+"%"));
    const cSub=node("div","tracker-overview-sub",done+" / "+total+" "+unitPlural);
    const track=node("div","tracker-progress-track");
    const fill=node("div","tracker-progress-fill");
    fill.style.width=pct+"%";
    track.append(fill);
    card.append(cHead,cSub,track);
    overviewGrid.append(card);
  }
  container.append(overviewGrid);

  // 2. פירוט מלא וסימון ישיר למסלול שנבחר
  const activeSummary=totalsByCorpus[activeCorpus]||totalsByCorpus.bavli;
  const sectionBar=node("div","tracker-selected-head");
  sectionBar.append(
    node("h4","personal-sub-title",activeSummary.label+" — "+activeSummary.done+" מתוך "+activeSummary.total+" "+activeSummary.unitPlural)
  );
  if(activeCorpus==="tanakh"&&typeof StudyCalendar!=="undefined"&&typeof StudyCalendar.getAllParashot==="function"){
    const modePills=node("div","sub-filter-bar tracker-tanakh-switch");
    for(const [vid,vLabel] of [["books","לפי ספרים"],["parashot","לפי פרשות השבוע"]]){
      const pb=button(vLabel,"filter-pill"+(tanakhView===vid?" active":""),()=>{
        personalAreaState.trackerTanakhView=vid;
        personalAreaState.openTractate="";
        renderPersonalTrackerTab(container);
      });
      pb.setAttribute("aria-pressed",String(tanakhView===vid));
      modePills.append(pb);
    }
    sectionBar.append(modePills);
  }
  container.append(sectionBar);

  const doneMap=progress[activeCorpus]||{};

  const renderTractateCard=(tr,openKey=tr.id,startChapter=1,startVerse=1)=>{
    const doneSet=new Set(Array.isArray(doneMap[tr.id])?doneMap[tr.id]:[]);
    const doneInTr=tr.units.filter(u=>doneSet.has(u));
    const doneCnt=doneInTr.length;
    const totalCnt=tr.units.length;
    const allDone=totalCnt>0&&doneCnt>=totalCnt;
    const isOpen=personalAreaState.openTractate===openKey;

    const det=node("details","tracker-tractate"+(allDone?" is-complete":""));
    det.open=isOpen;

    const sum=node("summary","tracker-tractate-head");
    const left=node("div","tracker-tractate-title");
    left.append(
      node("strong","",tr.name),
      node("span","tracker-tractate-count",doneCnt+" / "+totalCnt+" "+tr.unitPlural+(tr.rangeNote?" · "+tr.rangeNote:""))
    );
    const miniTrack=node("span","tracker-mini-bar");
    const miniFill=node("span","tracker-mini-fill");
    miniFill.style.width=(totalCnt?Math.round((doneCnt/totalCnt)*100):0)+"%";
    miniTrack.append(miniFill);
    sum.append(left,miniTrack);
    det.append(sum);

    det.addEventListener("toggle",()=>{
      if(det.open)personalAreaState.openTractate=openKey;
      else if(personalAreaState.openTractate===openKey)personalAreaState.openTractate="";
    });

    const body=node("div","tracker-tractate-body");
    const actionsRow=node("div","tracker-tractate-actions");
    const toggleAllBtn=button(allDone?"נקה סימון":"סמן הכול","outline tracker-bulk-btn",async ()=>{
      try{
        let nextUnits;
        if(tr.isPartialBook){
          const merged=new Set(doneSet);
          if(allDone){for(const u of tr.units)merged.delete(u);}
          else{for(const u of tr.units)merged.add(u);}
          nextUnits=[...merged];
        }else{
          nextUnits=allDone?[]:tr.units;
        }
        await CloudService.setTractateUnits(activeCorpus,tr.id,nextUnits);
        showToast(allDone?("נוקה הסימון מ"+tr.name):(tr.name+" סומן כהושלם."));
      }catch(err){showToast(err?.message||"העדכון לא הצליח.");}
    });
    const openLink=link("פתיחה ללימוד ←",readUrl(tr.id,startChapter,startVerse)+"/commentary","text-btn");
    openLink.onclick=()=>$("learnerCardDialog")?.close();
    actionsRow.append(toggleAllBtn,openLink);
    body.append(actionsRow);

    const grid=node("div","tracker-unit-grid");
    for(const u of tr.units){
      const marked=doneSet.has(u);
      const cell=button(heb(u),"tracker-unit-btn"+(marked?" marked":""),async ()=>{
        await toggleStudyUnitWithAuth(activeCorpus,tr.id,u,tr.name+" · "+tr.unitWord+" "+heb(u));
      });
      cell.setAttribute("aria-pressed",String(marked));
      cell.title=tr.name+" · "+tr.unitWord+" "+heb(u)+(marked?" (נלמד — לחיצה לביטול)":" (לחיצה לסימון כנלמד)");
      grid.append(cell);
    }
    body.append(grid);
    det.append(body);
    return det;
  };

  if(activeCorpus==="tanakh"&&tanakhView==="parashot"&&typeof StudyCalendar!=="undefined"&&typeof StudyCalendar.getAllParashot==="function"){
    const allParashot=StudyCalendar.getAllParashot();
    for(const bookName of ["בראשית","שמות","ויקרא","במדבר","דברים"]){
      const group=allParashot.filter(p=>p.bookName===bookName);
      if(!group.length)continue;
      const gWrap=node("div","tracker-seder-group");
      gWrap.append(node("h4","tracker-seder-title","חומש "+bookName));
      for(const p of group){
        const tr={
          id:p.bookId,
          name:"פרשת "+p.name,
          rangeNote:p.range,
          units:p.chapters,
          unitWord:"פרק",
          unitPlural:"פרקים",
          isPartialBook:true
        };
        gWrap.append(renderTractateCard(tr,"parasha:"+p.key,p.chapter,p.verse));
      }
      container.append(gWrap);
    }
  }else if(activeCorpus==="tanakh"){
    const activeTractates=catalogsByCorpus.tanakh||[];
    for(const grp of ["תורה","נביאים","כתובים"]){
      const group=activeTractates.filter(t=>t.seder===grp);
      if(!group.length)continue;
      const gWrap=node("div","tracker-seder-group");
      gWrap.append(node("h4","tracker-seder-title",grp));
      for(const tr of group)gWrap.append(renderTractateCard(tr));
      container.append(gWrap);
    }
  }else if(activeCorpus==="mishnah"){
    const activeTractates=catalogsByCorpus.mishnah||[];
    for(const seder of ["זרעים","מועד","נשים","נזיקין","קדשים","טהרות"]){
      const group=activeTractates.filter(t=>t.seder===seder);
      if(!group.length)continue;
      const gWrap=node("div","tracker-seder-group");
      gWrap.append(node("h4","tracker-seder-title","סדר "+seder));
      for(const tr of group)gWrap.append(renderTractateCard(tr));
      container.append(gWrap);
    }
  }else{
    const activeTractates=catalogsByCorpus[activeCorpus]||[];
    const listWrap=node("div","tracker-list");
    for(const tr of activeTractates)listWrap.append(renderTractateCard(tr));
    container.append(listWrap);
  }
}

function renderPersonalItemsList(container,items,emptyText,isPage=false){
  if(!items.length){
    container.append(node("p","empty",emptyText));
    return;
  }
  const list=node("div","personal-items-list");
  for(const item of items){
    const card=node("article","personal-item-card personal-clean-card"+(item.status==="pending"?" is-pending":""));
    const kindLabel=item.itemType==="reply"
      ? (item.parentKind==="h"?"תגובה":"תשובה")
      : (item.kind==="q"?"קושיה":item.subKind==="article"?"מאמר":"חידוש");

    const refLbl=formatEntryRefShort(item)||"מקור בבית המדרש";
    const sourceHref=entrySourceHref(item);
    const directHref=entryHref(item,item.id);
    const dateStr=formatFullHebrewDateTime(item.createdAt||item.updatedAt);

    // שורה עליונה נקייה: מימין שם המקור ככותרת לחיצה, משמאל סוג ההודעה והתאריך העברי בקטן
    const head=node("div","personal-clean-head");
    const srcLink=link(refLbl,sourceHref,"personal-source-heading");
    srcLink.title="פתיחת המקור בבית המדרש";
    srcLink.onclick=ev=>{ev.preventDefault();navigateToSourceHash(sourceHref,isPage?"":"learnerCardDialog");};

    const metaSide=node("div","personal-clean-meta");
    metaSide.append(node("span","personal-meta-kind",kindLabel));
    if(item.status==="pending"){
      metaSide.append(node("span","status-tag pending-tag","ממתין לאישור"));
    }else if(item.status==="rejected"){
      metaSide.append(node("span","status-tag rejected-tag","נדחה"));
    }
    if(dateStr){
      metaSide.append(node("span","personal-meta-date",dateStr));
    }
    if(item.totalReactions>0){
      metaSide.append(node("span","personal-react-pill",item.totalReactions+" סימונים"));
    }
    head.append(srcLink,metaSide);

    // מתחת לכותרת: ההודעה שהמשתמש כתב — לחיצה קופצת ישירות להודעה בתוך הדיון
    const textLink=link("",directHref,"personal-clean-body-link");
    textLink.title="מעבר ישיר להודעה בתוך הדיון";
    if(item.title){
      textLink.append(node("strong","personal-item-subject",stripEmojis(item.title)));
    }
    textLink.append(node("span","personal-item-snippet",entrySnippet(item,180)));
    textLink.onclick=ev=>{ev.preventDefault();navigateToSourceHash(directHref,isPage?"":"learnerCardDialog");};

    card.append(head,textLink);

    const replies=Array.isArray(item.incomingReplies)?item.incomingReplies:[];
    if(replies.length){
      const repWrap=node("div","personal-replies-strip");
      const shownReplies=replies.slice(0,3);
      for(const r of shownReplies){
        const rName=stripEmojis(r.authorName||"לומד");
        const verb=item.kind==="h"?"הגיב":"ענה";
        const rHref=entryHref(item,r.id);
        const rRow=link("",rHref,"personal-reply-link");
        rRow.append(
          node("strong","",rName+" "+verb+":"),
          node("span","personal-reply-snippet",entrySnippet(r,85)),
          node("span","personal-reply-arrow","צפייה בתשובה ←")
        );
        rRow.onclick=ev=>{ev.preventDefault();navigateToSourceHash(rHref,isPage?"":"learnerCardDialog");};
        repWrap.append(rRow);
      }
      if(replies.length>shownReplies.length){
        const moreLink=link("ועוד "+(replies.length-shownReplies.length)+" תגובות נוספות ←",directHref,"text-btn");
        moreLink.onclick=ev=>{ev.preventDefault();navigateToSourceHash(directHref,isPage?"":"learnerCardDialog");};
        repWrap.append(moreLink);
      }
      card.append(repWrap);
    }

    list.append(card);
  }
  container.append(list);
}

function renderPersonalNotesTab(container,isPage=false){
  container.replaceChildren();
  const allNotes=typeof CloudService!=="undefined"?CloudService.getAllPrivateNotes():[];

  const privacyBar=node("div","personal-notes-privacy");
  const lockSpan=node("span","personal-lock-icon");
  lockSpan.innerHTML=lockIconSvg;
  privacyBar.append(
    lockSpan,
    node("span","","הערות אישיות פרטיות — רק את/ה רואה אותן. אינן גלויות לשאר הלומדים או למנהלים.")
  );
  container.append(privacyBar);

  const searchWrap=node("div","personal-notes-search-wrap");
  const searchInp=document.createElement("input");
  searchInp.type="search";
  searchInp.className="personal-notes-search";
  searchInp.value=personalAreaState.notesQuery||"";
  searchInp.placeholder="חיפוש בהערות לפי כותרת, תוכן או שם מקור (למשל: כתובות)...";
  searchInp.setAttribute("aria-label","חיפוש בהערות האישיות");
  searchWrap.append(searchInp);
  container.append(searchWrap);

  const resultsHost=node("div","personal-items-list");
  container.append(resultsHost);

  const paintList=()=>{
    resultsHost.replaceChildren();
    const rawQ=String(personalAreaState.notesQuery||"").trim();
    const normQ=normalizeHebrew(rawQ);
    const filtered=normQ
      ? allNotes.filter(n=>{
          const refStr=n.refLabel||formatEntryRefShort(n)||"";
          const hay=normalizeHebrew([n.title||"",n.text||"",refStr].join(" "));
          return hay.includes(normQ);
        })
      : allNotes;

    if(!allNotes.length){
      resultsHost.append(node("p","empty","עדיין לא כתבת הערות אישיות. פתחו כל פסוק או שורה ועברו ללשונית ״הערות אישיות״."));
      return;
    }
    if(!filtered.length){
      resultsHost.append(node("p","empty","לא נמצאו הערות אישיות התואמות לחיפוש ״"+stripEmojis(rawQ)+"״."));
      return;
    }

    for(const note of filtered){
      const card=node("article","personal-item-card personal-clean-card personal-note-list-card");
      const {partId,chapter:ch,verse:v}=resolveEntryCoords(note.sourceKey?note:{...note,sourceKey:note.id});
      const noteHref=(partId&&lookup.has(partId))?(readUrl(partId,ch,v)+"/notes"):"#home";
      const refLbl=note.refLabel||formatEntryRefShort(note)||"מקור בבית המדרש";
      const dateStr=formatFullHebrewDateTime(note.createdAt||note.updatedAt);

      const head=node("div","personal-clean-head");
      const srcLink=link(refLbl,noteHref,"personal-source-heading");
      srcLink.title="פתיחת ההערות על מקור זה";
      srcLink.onclick=ev=>{
        ev.preventDefault();
        if(noteHref!=="#home")navigateToSourceHash(noteHref,isPage?"":"learnerCardDialog");
      };
      const metaSide=node("div","personal-clean-meta");
      if(dateStr)metaSide.append(node("span","personal-meta-date",dateStr));
      head.append(srcLink,metaSide);

      const bodyLink=link("",noteHref,"personal-clean-body-link");
      if(note.title){
        bodyLink.append(node("strong","personal-item-subject",stripEmojis(note.title)));
      }
      bodyLink.append(node("span","personal-item-snippet",entrySnippet(note,185)));
      bodyLink.onclick=ev=>{
        ev.preventDefault();
        if(noteHref!=="#home")navigateToSourceHash(noteHref,isPage?"":"learnerCardDialog");
      };

      card.append(head,bodyLink);
      resultsHost.append(card);
    }
  };

  searchInp.addEventListener("input",()=>{
    personalAreaState.notesQuery=searchInp.value;
    paintList();
  });
  paintList();
}

function renderPersonalMessagesTab(container,activity,isPage=false){
  container.replaceChildren();
  const qaItems=(activity?.items||[]).filter(it=>it.itemType==="reply"||it.kind==="q");
  const totalReacts=activity?.totalReceived||0;
  const subBar=node("div","sub-filter-bar personal-sub-pills");
  const sub=personalAreaState.msgSubTab==="reactions"?"reactions":"list";

  for(const [sid,lbl] of [["list","הודעות ותגובות שלי ("+qaItems.length+")"],["reactions","סימונים שקיבלתי ("+totalReacts+")"]]){
    const b=button(lbl,"filter-pill"+(sub===sid?" active":""),()=>{
      personalAreaState.msgSubTab=sid;
      renderPersonalMessagesTab(container,activity,isPage);
    });
    b.setAttribute("aria-pressed",String(sub===sid));
    subBar.append(b);
  }
  container.append(subBar);

  if(sub==="reactions"){
    const host=node("div");
    renderPersonalReactionsTab(host,activity,isPage);
    container.append(host);
    return;
  }
  renderPersonalItemsList(
    container,
    qaItems,
    "עדיין לא שלחת שאלות, תשובות או תגובות. פתחו מקור והתחילו להשתתף בשקלא וטריא.",
    isPage
  );
}

function renderPersonalInnovationsTab(container,activity,isPage=false){
  container.replaceChildren();
  const allH=(activity?.items||[]).filter(it=>it.itemType==="entry"&&it.kind==="h");
  const chidushim=allH.filter(it=>(it.subKind||"chidush")!=="article");
  const articles=allH.filter(it=>it.subKind==="article");
  const cur=personalAreaState.innovFilter||"all";

  const subBar=node("div","sub-filter-bar personal-sub-pills");
  for(const [fid,lbl] of [["all","הכול ("+allH.length+")"],["chidush","חידושים ("+chidushim.length+")"],["article","מאמרים ("+articles.length+")"]]){
    const b=button(lbl,"filter-pill"+(cur===fid?" active":""),()=>{
      personalAreaState.innovFilter=fid;
      renderPersonalInnovationsTab(container,activity,isPage);
    });
    b.setAttribute("aria-pressed",String(cur===fid));
    subBar.append(b);
  }
  container.append(subBar);

  const shown=cur==="chidush"?chidushim:cur==="article"?articles:allH;
  renderPersonalItemsList(
    container,
    shown,
    cur==="article"
      ? "עדיין לא כתבת מאמרים בבית המדרש."
      : cur==="chidush"
        ? "עדיין לא כתבת חידושים בבית המדרש."
        : "עדיין לא כתבת חידושים או מאמרים. פתחו מקור ושתפו חידוש או מאמר.",
    isPage
  );
}

function renderPersonalReactionsTab(container,activity,isPage=false){
  container.replaceChildren();
  const total=activity?.totalReceived||0;
  const breakdown=activity?.receivedBreakdown||{};
  const events=Array.isArray(activity?.receivedEvents)?activity.receivedEvents:[];

  const banner=node("div","received-total-banner");
  banner.append(
    node("strong","",String(total)),
    node("span","","סימונים תורניים שצברת על השאלות, התשובות, החידושים והמאמרים שלך")
  );
  container.append(banner);

  const grid=node("div","received-breakdown-grid");
  for(const [key,label] of Object.entries(REACTION_LABELS)){
    const cnt=breakdown[key]||0;
    const box=node("div","received-box"+(cnt>0?" has-count":""));
    box.append(node("strong","",String(cnt)),node("span","",label));
    grid.append(box);
  }
  container.append(grid);

  if(events.length){
    container.append(node("h4","personal-sub-title","פירוט הסימונים שקיבלת"));
    const list=node("div","personal-items-list");
    for(const ev of events){
      const card=node("article","personal-item-card received-event-card");
      const head=node("div","personal-item-head");
      const whoWrap=node("div","personal-item-tags");
      const reactorBtn=button(stripEmojis(ev.reactorName||"לומד"),"author-link",()=>{
        openLearnerCard(ev.reactorUid,ev.reactorName||"לומד",ev.reactorRank||"mevakesh");
      });
      whoWrap.append(
        reactorBtn,
        node("span","personal-react-pill",ev.reactionLabel)
      );
      head.append(whoWrap);

      const refLbl=formatEntryRefShort(ev.item)||"מקור בבית המדרש";
      const srcLinkHref=entrySourceHref(ev.item);
      const itemLink=entryHref(ev.item,ev.item.id);
      const srcJump=link(refLbl,srcLinkHref,"personal-source-heading");
      srcJump.onclick=e=>{e.preventDefault();navigateToSourceHash(srcLinkHref,isPage?"":"learnerCardDialog");};
      head.append(srcJump);

      const evTextLink=link(entrySnippet(ev.item,150),itemLink,"personal-clean-body-link");
      evTextLink.onclick=e=>{e.preventDefault();navigateToSourceHash(itemLink,isPage?"":"learnerCardDialog");};
      card.append(head,evTextLink);
      list.append(card);
    }
    container.append(list);
  }else{
    container.append(node("p","empty","כאשר לומדים יסמנו את השאלות, התשובות או החידושים שלך — שם המסמן, סוג הסימון והקישור הישיר יופיעו כאן."));
  }
}

const IDENTITY_REQ_LABELS={
  displayName:"שינוי שם רשמי",
  nickname:"שינוי כינוי",
  both:"שינוי שם וכינוי"
};

function renderPersonalIdentityTab(container,{name,nickname,myNameReqs,onRefresh}){
  container.replaceChildren();
  const st=getAuth();

  const summaryBox=node("div","identity-summary-box");
  summaryBox.append(
    (() => {
      const r=node("div","identity-summary-row");
      r.append(node("span","identity-label","השם המוצג באתר:"),node("strong","",getPublicLearnerName({displayName:name,nickname})));
      return r;
    })(),
    (() => {
      const r=node("div","identity-summary-row");
      r.append(node("span","identity-label","שם תצוגה רשמי:"),node("strong","",stripEmojis(name||"לומד")));
      return r;
    })(),
    (() => {
      const r=node("div","identity-summary-row");
      r.append(node("span","identity-label","כינוי אישי:"),node("strong","",stripEmojis(nickname||"")||"לא הוגדר"));
      return r;
    })()
  );
  container.append(summaryBox);

  const reqBox=node("div","name-request-box");
  if(st.isAdmin){
    const titleRow=node("div","name-request-head");
    titleRow.append(
      node("strong","","עדכון שם וכינוי (מנהל בית המדרש)"),
      node("span","","אם מוגדר כינוי — הוא מוצג באתר במקום השם הרשמי")
    );
    reqBox.append(titleRow);
    const form=node("form","identity-request-form");
    const nameLbl=node("label","identity-field-label","שם תצוגה רשמי");
    const nameInp=document.createElement("input");
    nameInp.type="text";nameInp.maxLength=60;nameInp.required=true;
    nameInp.value=stripEmojis(name||"");
    nameInp.placeholder="שם תצוגה רשמי";
    nameInp.addEventListener("input",()=>{nameInp.value=stripEmojis(nameInp.value);});
    nameLbl.append(nameInp);

    const nickLbl=node("label","identity-field-label","כינוי (יוצג באתר אם הוזן)");
    const nickInp=document.createElement("input");
    nickInp.type="text";nickInp.maxLength=40;
    nickInp.value=stripEmojis(nickname||"");
    nickInp.placeholder="כינוי (השאירו ריק להצגת השם הרשמי)";
    nickInp.addEventListener("input",()=>{nickInp.value=stripEmojis(nickInp.value);});
    nickLbl.append(nickInp);

    const saveBtn=node("button","primary","שמירת פרטים");
    saveBtn.type="submit";
    form.onsubmit=async ev=>{
      ev.preventDefault();
      try{
        await CloudService.updateOwnIdentity({displayName:nameInp.value,nickname:nickInp.value});
        showToast("פרטי השם והכינוי עודכנו.");
        onRefresh(nameInp.value,personalAreaState.tab);
      }catch(err){
        showToast(err?.message||"העדכון לא הצליח.");
      }
    };
    form.append(nameLbl,nickLbl,saveBtn);
    reqBox.append(form);
    container.append(reqBox);
    return;
  }

  const titleRow=node("div","name-request-head");
  titleRow.append(
    node("strong","","בקשה לשינוי שם, כינוי או שם תצוגה רשמי"),
    node("span","","באישור מנהל בית המדרש בלבד")
  );
  reqBox.append(titleRow);
  reqBox.append(node("p","name-rule-notice","כלל בית המדרש: לאחר ההרשמה, שינוי שם תצוגה רשמי ושינוי כינוי ננעלים לעריכה ישירה ומתאפשרים רק דרך בקשה המאושרת על ידי מנהל בית המדרש. השם שיוצג באתר הוא הכינוי (ואם אין כינוי — השם הרשמי)."));

  const pendingReq=(myNameReqs||[]).find(r=>r.status==="pending");
  const latestReq=(myNameReqs||[])[0];

  if(pendingReq){
    const rType=pendingReq.requestType||"displayName";
    const typeLbl=IDENTITY_REQ_LABELS[rType]||"שינוי שם";
    const parts=[];
    if(pendingReq.requestedName)parts.push("שם רשמי: ״"+stripEmojis(pendingReq.requestedName)+"״");
    if(pendingReq.requestedNickname)parts.push("כינוי: ״"+stripEmojis(pendingReq.requestedNickname)+"״");
    const row=node("div","name-request-pending");
    row.append(
      node("span","status-tag pending-tag","ממתין לאישור מנהל · "+typeLbl),
      node("span","","הבקשה שלך ("+parts.join(" · ")+") הועברה לאישור מנהל בית המדרש.")
    );
    reqBox.append(row);
  }else{
    if(latestReq?.status==="rejected"){
      const rType=latestReq.requestType||"displayName";
      reqBox.append(node("p","name-request-note","הבקשה הקודמת ("+(IDENTITY_REQ_LABELS[rType]||"שינוי שם")+") לא אושרה. ניתן לשלוח בקשה חדשה."));
    }

    const form=node("form","identity-request-form");
    const typeWrap=node("div","choice-pills identity-type-pills");
    typeWrap.setAttribute("role","radiogroup");
    typeWrap.setAttribute("aria-label","סוג הבקשה");

    let selectedType="nickname";
    const nameLbl=node("label","identity-field-label","שם תצוגה רשמי חדש");
    const nameInp=document.createElement("input");
    nameInp.type="text";nameInp.maxLength=60;
    nameInp.placeholder="הזינו את השם הרשמי המבוקש...";
    nameInp.addEventListener("input",()=>{nameInp.value=stripEmojis(nameInp.value);});
    nameLbl.append(nameInp);

    const nickLbl=node("label","identity-field-label","כינוי חדש (יוצג באתר)");
    const nickInp=document.createElement("input");
    nickInp.type="text";nickInp.maxLength=40;
    nickInp.placeholder="הזינו את הכינוי המבוקש...";
    nickInp.addEventListener("input",()=>{nickInp.value=stripEmojis(nickInp.value);});
    nickLbl.append(nickInp);

    const syncVisibility=()=>{
      nameLbl.hidden=(selectedType==="nickname");
      nickLbl.hidden=(selectedType==="displayName");
      nameInp.required=(selectedType==="displayName"||selectedType==="both");
      nickInp.required=(selectedType==="nickname"||selectedType==="both");
    };

    for(const [val,lbl] of [["nickname","שינוי כינוי"],["displayName","שינוי שם רשמי"],["both","שינוי שניהם"]]){
      const p=node("label","choice-pill");
      const r=document.createElement("input");
      r.type="radio";r.name="identityReqType";r.value=val;r.checked=(val===selectedType);
      r.onchange=()=>{selectedType=val;syncVisibility();};
      p.append(r,node("span","",lbl));
      typeWrap.append(p);
    }
    syncVisibility();

    const reqBtn=node("button","primary","שליחת בקשה לאישור מנהל");
    reqBtn.type="submit";
    form.onsubmit=async ev=>{
      ev.preventDefault();
      reqBtn.disabled=true;
      try{
        await CloudService.requestIdentityChange({
          requestType:selectedType,
          requestedName:nameInp.value,
          requestedNickname:nickInp.value
        });
        showToast("הבקשה נשלחה וממתינה לאישור מנהל בית המדרש.");
        onRefresh(name,personalAreaState.tab);
      }catch(err){
        showToast(err?.message||"שליחת הבקשה לא הצליחה.");
      }finally{
        reqBtn.disabled=false;
      }
    };
    form.append(typeWrap,nameLbl,nickLbl,reqBtn);
    reqBox.append(form);
  }
  container.append(reqBox);
}

function buildPersonalAreaContent(body,{uid,name,nickname,rankId,stats,activity,myNameReqs,isPage=false,initialTab,onRefresh}){
  personalAreaState.uid=uid;
  if(initialTab==="reactions"){
    personalAreaState.tab="messages";
    personalAreaState.msgSubTab="reactions";
  }else{
    personalAreaState.tab=["messages","innovations","notes","tracker","details"].includes(initialTab)?initialTab:"messages";
    if(personalAreaState.tab==="messages")personalAreaState.msgSubTab="list";
  }
  personalAreaState.activity=activity||{items:[],receivedBreakdown:{},receivedEvents:[],totalReceived:0};
  personalAreaState.nameRequests=myNameReqs||[];

  const allItems=personalAreaState.activity.items||[];
  const qaCount=allItems.filter(it=>it.itemType==="reply"||it.kind==="q").length;
  const reactCount=personalAreaState.activity.totalReceived||0;
  const innovCount=allItems.filter(it=>it.itemType==="entry"&&it.kind==="h").length||((stats.chidushim||0)+(stats.articles||0));
  const notesCount=typeof CloudService!=="undefined"?CloudService.getAllPrivateNotes().length:0;
  const progTotals=countTrackerTotals(CloudService.getStudyProgress());
  const pendingReqCount=(personalAreaState.nameRequests||[]).filter(r=>r.status==="pending").length;

  // ריבועי הניווט הראשיים באזור האישי (כולל לשונית הערות אישיות פרטיות)
  const grid=node("div","learner-stats-grid personal-stats-grid");
  const tabBody=node("div","personal-tab-body"+(isPage?" personal-page-tab-body":""));
  tabBody.id=isPage?"personalPageTabBody":"personalTabBody";

  const navButtons=new Map();

  const renderActiveSection=()=>{
    for(const [tid,btnEl] of navButtons.entries()){
      const isAct=personalAreaState.tab===tid;
      btnEl.classList.toggle("is-active",isAct);
      btnEl.setAttribute("aria-pressed",String(isAct));
    }
    if(personalAreaState.tab==="messages"){
      renderPersonalMessagesTab(tabBody,personalAreaState.activity,isPage);
    }else if(personalAreaState.tab==="innovations"){
      renderPersonalInnovationsTab(tabBody,personalAreaState.activity,isPage);
    }else if(personalAreaState.tab==="notes"){
      renderPersonalNotesTab(tabBody,isPage);
    }else if(personalAreaState.tab==="details"){
      renderPersonalIdentityTab(tabBody,{name,nickname,myNameReqs:personalAreaState.nameRequests,onRefresh});
    }else{
      renderPersonalTrackerTab(tabBody);
    }
  };

  const switchTab=targetTab=>{
    personalAreaState.tab=targetTab;
    if(isPage){
      const nextHash="#personal/"+targetTab;
      if(location.hash!==nextHash)history.replaceState(null,"",nextHash);
    }
    renderActiveSection();
  };

  const tileDefs=[
    {
      id:"messages",
      val:String(qaCount+reactCount),
      lbl:"הודעות ותגובות",
      sub:reactCount?(qaCount+" הודעות · "+reactCount+" סימונים"):"הודעות, תגובות וסימונים",
      numId:""
    },
    {
      id:"innovations",
      val:String(innovCount),
      lbl:"חידושים ומאמרים",
      sub:"החידושים והמאמרים שלי",
      numId:""
    },
    {
      id:"notes",
      val:String(notesCount),
      lbl:"הערות אישיות",
      sub:"פרטי · גלוי לך בלבד",
      numId:isPage?"personalPageNotesTotalStat":"personalNotesTotalStat",
      isPrivate:true
    },
    {
      id:"tracker",
      val:String(progTotals.allDone),
      lbl:"הספק בלוח הסימון",
      sub:"בבלי, תנ״ך, ירושלמי ומשנה",
      numId:isPage?"personalPageTrackerTotalStat":"personalTrackerTotalStat"
    },
    {
      id:"details",
      val:pendingReqCount?"ממתין":getPublicLearnerName({displayName:name,nickname}),
      lbl:"שם וכינוי",
      sub:pendingReqCount?"יש בקשה ממתינה לאישור":"ניהול שם, כינוי ובקשות",
      numId:"",
      isTextVal:true
    }
  ];

  for(const t of tileDefs){
    const box=button("","learner-stat-box personal-nav-tile is-clickable",()=>switchTab(t.id));
    const numEl=node("span","learner-stat-num"+(t.isTextVal?" is-text-val":""),t.val);
    if(t.numId)numEl.id=t.numId;
    const lblEl=node("span","learner-stat-label");
    if(t.isPrivate){
      const lIcon=node("span","tile-lock-icon");
      lIcon.innerHTML=lockIconSvg;
      lblEl.append(lIcon,document.createTextNode(t.lbl));
    }else{
      lblEl.textContent=t.lbl;
    }
    box.append(
      numEl,
      lblEl,
      node("span","learner-stat-sub",t.sub)
    );
    navButtons.set(t.id,box);
    grid.append(box);
  }

  const personalFooter=node("div","personal-area-footer");
  const rulesBtn=button("כללי המקום","text-btn personal-rules-btn",()=>{
    pendingAfterRules=null;
    openRulesDialogModal(false);
  });
  personalFooter.append(rulesBtn);

  body.append(grid,tabBody,personalFooter);
  renderActiveSection();
}

function personalAreaPage(initialTab="messages"){
  const wrap=node("div","wrap personal-page-wrap");
  const st=getAuth();

  const topBar=node("div","personal-page-topbar");
  topBar.append(
    crumb([["דף הבית","#home"],["האזור האישי שלי"]]),
    link("חזרה לבית המדרש ←","#home","outline personal-back-btn")
  );
  wrap.append(topBar);

  if(!st.authResolved&&st.ready){
    wrap.append(node("p","empty","טוען את האזור האישי שלך…"));
    return wrap;
  }

  if(!st.signedIn){
    const card=node("section","home-invite-card personal-guest-card");
    card.append(
      node("h2","","האזור האישי שלי"),
      node("p","","התחברו עם חשבון גוגל כדי לצפות בהודעות שלכם, בסימונים התורניים שקיבלתם ובלוח הסימון האישי."),
      (() => {
        const row=node("div","invite-actions");
        row.append(
          button("התחברות עם גוגל","primary",handleGoogleLogin),
          link("חזרה לבית המדרש ←","#home","outline")
        );
        return row;
      })()
    );
    wrap.append(card);
    return wrap;
  }

  const uid=st.user.uid;
  const fallbackName=stripEmojis(st.profile?.displayName||"לומד");
  const fallbackNick=stripEmojis(st.profile?.nickname||"");
  const fallbackRank=st.rankId||"mevakesh";

  const surface=node("section","personal-page-card");
  surface.append(node("p","empty","טוען את נתוני האזור האישי שלך…"));
  wrap.append(surface);

  Promise.all([
    CloudService.fetchUserProfile(uid),
    CloudService.fetchUserActivity(uid),
    CloudService.fetchMyNameRequests()
  ]).then(([prof,activity,myNameReqs])=>{
    if(lastView!=="personal")return;
    const name=stripEmojis(prof?.displayName||fallbackName);
    const nickname=stripEmojis(prof?.nickname??fallbackNick);
    const publicName=getPublicLearnerName({displayName:name,nickname});
    const rankId=prof?.rank||fallbackRank;
    const stats=prof?.stats||{messages:0,reactions:0,chidushim:0,articles:0};

    surface.replaceChildren();
    const header=node("div","personal-page-header");
    const titleWrap=node("div","learner-head");
    titleWrap.append(
      node("h1","personal-page-title",publicName),
      node("span","rank-badge rank-"+rankId,getRankLabel(rankId))
    );
    header.append(titleWrap);
    surface.append(header);

    buildPersonalAreaContent(surface,{
      uid,name,nickname,rankId,stats,
      activity:activity||{items:[],receivedBreakdown:{},receivedEvents:[],totalReceived:0},
      myNameReqs:Array.isArray(myNameReqs)?myNameReqs:[],
      isPage:true,
      initialTab,
      onRefresh:()=>render(true)
    });
  }).catch(()=>{
    surface.replaceChildren(node("p","empty","לא ניתן לטעון כרגע את הנתונים מהענן. נסו לרענן את הדף."));
  });

  return wrap;
}

async function openLearnerCard(uid,fallbackName="לומד",fallbackRank="mevakesh",initialTab="messages"){
  const dlg=$("learnerCardDialog");
  const body=$("learnerCardBody");
  if(!dlg||!body)return;
  const st=getAuth();
  const isSelf=st.signedIn&&st.user?.uid===uid;
  dlg.classList.toggle("personal-area-dialog",isSelf);
  const titleEl=dlg.querySelector(".dialog-head h2");
  if(titleEl)titleEl.textContent=isSelf?"האזור האישי שלי":"כרטיס לומד";

  body.replaceChildren(node("p","empty","טוען נתוני לומד…"));
  if(!dlg.open)dlg.showModal();

  let prof=null;
  let activity=null;
  let myNameReqs=[];
  if(typeof CloudService!=="undefined"&&uid){
    const tasks=[CloudService.fetchUserProfile(uid)];
    if(isSelf){
      tasks.push(CloudService.fetchUserActivity(uid));
      tasks.push(CloudService.fetchMyNameRequests());
    }
    const [pRes,aRes,nRes]=await Promise.all(tasks);
    prof=pRes;
    activity=aRes||null;
    myNameReqs=Array.isArray(nRes)?nRes:[];
  }
  const name=stripEmojis(prof?.displayName||fallbackName||"לומד");
  const nickname=stripEmojis(prof?.nickname||"");
  const publicName=getPublicLearnerName({displayName:name,nickname},fallbackName||"לומד");
  const rankId=prof?.rank||fallbackRank||"mevakesh";
  const stats=prof?.stats||{messages:0,reactions:0,chidushim:0,articles:0};

  body.replaceChildren();
  const head=node("div","learner-head");
  head.append(
    node("h3","learner-name",publicName),
    node("span","rank-badge rank-"+rankId,getRankLabel(rankId))
  );

  if(isSelf){
    const fullLink=link("לאזור האישי ←","#personal","learner-open-full");
    fullLink.onclick=()=>{dlg.close();};
    head.append(fullLink);
  }
  body.append(head);

  if(!isSelf){
    const grid=node("div","learner-stats-grid");
    for(const [val,lbl] of [
      [stats.messages||0,"הודעות (שאלות ותשובות)"],
      [stats.reactions||0,"סימונים תורניים שנתן"],
      [stats.chidushim||0,"חידושים שכתב"],
      [stats.articles||0,"מאמרים שכתב"]
    ]){
      const box=node("div","learner-stat-box");
      box.append(node("span","learner-stat-num",String(val)),node("span","learner-stat-label",lbl));
      grid.append(box);
    }
    body.append(grid);
    if(st.signedIn&&uid&&uid!==st.user?.uid){
      const msgBtn=button("","primary full learner-dm-btn",()=>{
        dlg.close();
        openChatDialog({uid,name:publicName,rank:rankId});
      });
      msgBtn.innerHTML=chatIconSvg+"<span>שלח הודעה פרטית</span>";
      body.append(msgBtn);
    }
    return;
  }

  buildPersonalAreaContent(body,{
    uid,name,nickname,rankId,stats,
    activity:activity||{items:[],receivedBreakdown:{},receivedEvents:[],totalReceived:0},
    myNameReqs,
    isPage:false,
    initialTab,
    onRefresh:(newName,tab)=>openLearnerCard(uid,newName,rankId,tab)
  });
}

function openAdminDialog(initialTab="pending"){
  const st=getAuth();
  if(!st.isModerator){showToast("אזור זה זמין למשיבים ולמנהל בית המדרש בלבד.");return;}
  if(initialTab==="approved"||initialTab==="rejected"){
    adminActiveTab="pending";
    adminModSubTab=initialTab;
  }else{
    adminActiveTab=(!st.isAdmin&&initialTab!=="pending")?"pending":initialTab;
    if(initialTab==="pending")adminModSubTab="pending";
  }
  const dlg=$("adminDialog");
  $("adminDialogTitle").textContent=st.isAdmin?"ניהול בית המדרש ואישורים":"אישור הודעות";
  renderAdminDialogContent();
  if(!dlg.open)dlg.showModal();
}

function renderAdminDialogContent(){
  const st=getAuth();
  const tabsEl=$("adminDialogTabs");
  const bodyEl=$("adminDialogBody");
  if(!tabsEl||!bodyEl)return;

  tabsEl.replaceChildren();
  const msgPendingCnt=pendingModData.messageTotal??(pendingModData.entries.length+pendingModData.replies.length);
  const actPendingCnt=(pendingModData.actionRequests||[]).length;
  const namePendingCnt=(pendingModData.nameRequests||[]).length;
  const tabDefs=[["pending","אישור הודעות ("+msgPendingCnt+")"]];
  if(st.isAdmin){
    tabDefs.push(
      ["requests","בקשות מחיקה וצ״ע ("+actPendingCnt+")"],
      ["names","בקשות שינוי שם / כינוי ("+namePendingCnt+")"],
      ["users","ניהול משתמשים"],
      ["reports","דיווחים"]
    );
  }
  for(const [id,label] of tabDefs){
    const b=button(label,"tab"+(adminActiveTab===id?" active":""),()=>{
      adminActiveTab=id;
      renderAdminDialogContent();
    });
    tabsEl.append(b);
  }

  bodyEl.replaceChildren();
  if(adminActiveTab==="pending"){
    renderAdminApprovalsView(bodyEl);
  }else if(adminActiveTab==="requests"&&st.isAdmin){
    renderAdminActionRequestsTab(bodyEl);
  }else if(adminActiveTab==="names"&&st.isAdmin){
    renderAdminNameRequestsTab(bodyEl);
  }else if(adminActiveTab==="users"&&st.isAdmin){
    renderAdminUsersTab(bodyEl);
  }else if(adminActiveTab==="reports"&&st.isAdmin){
    renderAdminReportsTab(bodyEl);
  }
}

function renderAdminActionRequestsTab(bodyEl){
  const list=pendingModData.actionRequests||[];
  if(!list.length){
    bodyEl.append(node("p","empty","אין כרגע בקשות מחיקה או בקשות להעברה ל״צריך עיון״ הממתינות לאישור."));
    return;
  }
  for(const req of list){
    const isDelete=(req.type==="delete");
    const card=node("article","admin-card");
    const directHref=entryHref(req,req.itemId);
    const refLbl=req.refLabel||formatEntryRefShort(req)||"מקור בבית המדרש";
    const reqTimeStr=formatFullHebrewDateTime(req.createdAt);

    const head=node("div","admin-card-head");
    const left=node("div","admin-card-meta-stack");
    const badgeText=isDelete
      ? ("בקשת מחיקה · "+(req.itemKind||"הודעה"))
      : "בקשה להעברה ל״צריך עיון״";
    left.append(
      node("span","status-tag "+(isDelete?"rejected-tag":"tzarich-tag"),badgeText),
      renderAuthorMeta(req.requesterName||"לומד",req.requesterUid,req.requesterRank,"")
    );
    if(reqTimeStr){
      left.append(node("div","post-time-line","נשלח: "+reqTimeStr));
    }
    head.append(left);
    if(directHref!=="#home"){
      const jump=link(refLbl+" ←",directHref,"source-jump-link");
      jump.onclick=ev=>{ev.preventDefault();navigateToSourceHash(directHref,"adminDialog");};
      head.append(jump);
    }else{
      head.append(node("span","admin-source-chip","מקור: "+refLbl));
    }
    card.append(head);

    if(req.itemTitle){
      card.append(node("h4","admin-card-subject",stripEmojis(req.itemTitle)));
    }
    if(req.itemText){
      card.append(node("p","admin-req-excerpt",stripEmojis(req.itemText)));
    }
    if(req.itemAuthorName&&req.itemAuthorName!==req.requesterName){
      card.append(node("div","meta","נכתב על ידי: "+stripEmojis(req.itemAuthorName)));
    }

    const modBar=node("div","inline-mod-bar");
    modBar.append(
      button(isDelete?"אישור והעברה לסל מחיקה":"אישור והעברה ל״צריך עיון״","mod-approve-btn",async ()=>{
        try{
          await CloudService.resolveActionRequest(req.id,true);
          showToast(isDelete?"הפריט הועבר לסל המחיקה (ניתן לשחזר משם).":"השאלה הועברה ל״צריך עיון״.");
        }catch(err){showToast(err?.message||"אישור הבקשה לא הצליח.");}
      }),
      button("דחייה","mod-reject-btn",async ()=>{
        try{
          await CloudService.resolveActionRequest(req.id,false);
          showToast("הבקשה נדחתה.");
        }catch(err){showToast(err?.message||"דחיית הבקשה לא הצליחה.");}
      })
    );
    card.append(modBar);
    bodyEl.append(card);
  }
}

function renderAdminApprovalsView(bodyEl){
  const msgPendingCnt=pendingModData.messageTotal??(pendingModData.entries.length+pendingModData.replies.length);
  const subBar=node("div","sub-filter-bar admin-mod-subtabs");
  const subDefs=[
    ["pending","ממתין לאישור ("+msgPendingCnt+")"],
    ["approved","אושרו"],
    ["rejected","סל מחיקה · נדחו והוסרו"]
  ];
  for(const [id,label] of subDefs){
    const b=button(label,"filter-pill"+(adminModSubTab===id?" active":""),()=>{
      adminModSubTab=id;
      renderAdminDialogContent();
    });
    b.setAttribute("aria-pressed",String(adminModSubTab===id));
    subBar.append(b);
  }
  bodyEl.append(subBar);

  const listWrap=node("div","admin-mod-list");
  bodyEl.append(listWrap);

  if(adminModSubTab==="pending"){
    renderAdminPendingTab(listWrap);
  }else if(adminModSubTab==="approved"){
    renderAdminHistoryTab(listWrap,"approved");
  }else{
    renderAdminHistoryTab(listWrap,"rejected");
  }
}

function renderAdminNameRequestsTab(bodyEl){
  const list=pendingModData.nameRequests||[];
  if(!list.length){
    bodyEl.append(node("p","empty","אין כרגע בקשות שינוי שם או כינוי הממתינות לאישור."));
    return;
  }
  for(const req of list){
    const rType=["displayName","nickname","both"].includes(req.requestType)?req.requestType:"displayName";
    const typeLbl=IDENTITY_REQ_LABELS[rType]||"שינוי שם רשמי";
    const card=node("article","admin-card");
    const head=node("div","admin-card-head");
    const left=node("div","author-line");
    left.append(
      node("span","status-tag pending-tag",typeLbl),
      node("span","rank-badge rank-"+(req.userRank||"mevakesh"),getRankLabel(req.userRank||"mevakesh"))
    );
    head.append(left);
    card.append(head);

    if(rType==="displayName"||rType==="both"){
      const diffName=node("div","name-change-arrow");
      diffName.append(
        node("span","name-field-tag","שם רשמי:"),
        node("span","name-old",stripEmojis(req.currentName||"לומד")),
        node("span","name-arrow-sep","←"),
        node("strong","name-new",stripEmojis(req.requestedName||""))
      );
      card.append(diffName);
    }
    if(rType==="nickname"||rType==="both"){
      const diffNick=node("div","name-change-arrow");
      diffNick.append(
        node("span","name-field-tag","כינוי:"),
        node("span","name-old",stripEmojis(req.currentNickname||"")||"ללא כינוי"),
        node("span","name-arrow-sep","←"),
        node("strong","name-new",stripEmojis(req.requestedNickname||""))
      );
      card.append(diffNick);
    }

    const modBar=node("div","inline-mod-bar");
    modBar.append(
      button("אישור ועדכון","mod-approve-btn",async ()=>{
        try{
          await CloudService.resolveNameRequest(req.id,true);
          showToast("הבקשה אושרה והפרטים עודכנו בפרופיל הלומד.");
        }catch(err){showToast(err?.message||"אישור הבקשה לא הצליח.");}
      }),
      button("דחייה","mod-reject-btn",async ()=>{
        try{
          await CloudService.resolveNameRequest(req.id,false);
          showToast("הבקשה נדחתה.");
        }catch(err){showToast(err?.message||"דחיית הבקשה לא הצליחה.");}
      })
    );
    card.append(modBar);
    bodyEl.append(card);
  }
}

function formatAdminItemKind(item){
  return item.itemType==="reply"
    ? (item.parentKind==="h"?"תגובה לחידוש/מאמר":"תשובה")
    : (item.kind==="q"?"קושיה":item.subKind==="article"?"מאמר":"חידוש");
}

function renderAdminPendingTab(bodyEl){
  const allPending=[...pendingModData.entries,...pendingModData.replies]
    .sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
  if(!allPending.length){
    bodyEl.append(node("p","empty","אין כרגע הודעות הממתינות לאישור."));
    return;
  }
  for(const item of allPending){
    const card=node("article","admin-card");
    const kindLabel=formatAdminItemKind(item);
    const refLbl=item.refLabel||formatEntryRefShort(item);
    const directHref=entryHref(item,item.id);

    const head=node("div","admin-card-head");
    const left=node("div","admin-card-meta-stack");
    left.append(
      node("span","status-tag pending-tag",kindLabel+" · ממתין לאישור"),
      renderAuthorMeta(item.authorName,item.authorUid,item.authorRank,"",item)
    );
    head.append(left);
    if(refLbl){
      if(directHref!=="#home"){
        const jump=link(refLbl+" ←",directHref,"source-jump-link");
        jump.onclick=ev=>{ev.preventDefault();navigateToSourceHash(directHref,"adminDialog");};
        head.append(jump);
      }else{
        head.append(node("span","meta",refLbl));
      }
    }
    card.append(head);
    if(item.title)card.append(node("h4","admin-card-subject",stripEmojis(item.title)));
    const qBlock=renderQuoteBlock(item.quote);
    if(qBlock)card.append(qBlock);
    card.append(renderFormattedBody(item));

    const modBar=node("div","inline-mod-bar");
    modBar.append(
      button("אישור לפרסום","mod-approve-btn",async ()=>{
        try{
          await CloudService.setItemStatus(item.itemType,item.id,"approved");
          showToast("ההודעה אושרה ופורסמה במקור שלה.");
        }catch(err){showToast(err?.message||"האישור לא הצליח.");}
      }),
      button("דחייה","mod-reject-btn",async ()=>{
        try{
          await CloudService.setItemStatus(item.itemType,item.id,"rejected");
          showToast("ההודעה הועברה ללשונית נדחו / הוסרו.");
        }catch(err){showToast(err?.message||"הדחייה לא הצליחה.");}
      })
    );
    card.append(modBar);
    bodyEl.append(card);
  }
}

async function renderAdminHistoryTab(bodyEl,targetStatus){
  const st=getAuth();
  const isApprovedTab=targetStatus==="approved";
  bodyEl.append(node("p","empty",isApprovedTab?"טוען היסטוריית הודעות שאושרו…":"טוען היסטוריית הודעות שנדחו או הוסרו…"));
  try{
    const list=await CloudService.fetchModerationHistory(targetStatus);
    bodyEl.replaceChildren();
    if(!list.length){
      bodyEl.append(node("p","empty",isApprovedTab?"עדיין אין הודעות שאושרו.":"אין הודעות שנדחו או הוסרו."));
      return;
    }
    for(const item of list){
      const card=node("article","admin-card"+(isApprovedTab?"":" is-rejected-card"));
      const kindLabel=formatAdminItemKind(item);
      const refLbl=item.refLabel||formatEntryRefShort(item)||"מקור לא צוין";
      const directHref=entryHref(item,item.id);
      const actionTs=isApprovedTab
        ? (item.approvedAt||item.updatedAt||item.createdAt)
        : (item.rejectedAt||item.updatedAt||item.createdAt);
      const actionTimeStr=formatFullHebrewDateTime(actionTs);

      const head=node("div","admin-card-head");
      const left=node("div","admin-card-meta-stack");
      const badgeRow=node("div","admin-card-badges");
      badgeRow.append(
        node("span","status-tag "+(isApprovedTab?"approved-tag":"rejected-tag"),kindLabel+" · "+(isApprovedTab?"אושר":"נדחה / הוסר"))
      );
      left.append(
        badgeRow,
        renderAuthorMeta(item.authorName,item.authorUid,item.authorRank,"")
      );
      if(actionTimeStr){
        left.append(node("div","post-time-line",(isApprovedTab?"אושר: ":"נדחה / הוסר: ")+actionTimeStr));
      }
      head.append(left);
      head.append(node("span","admin-source-chip","מקור: "+refLbl));
      card.append(head);

      if(item.title)card.append(node("h4","admin-card-subject",stripEmojis(item.title)));
      const qBlock=renderQuoteBlock(item.quote);
      if(qBlock)card.append(qBlock);
      card.append(renderFormattedBody(item));

      const modBar=node("div","inline-mod-bar admin-history-bar");
      if(isApprovedTab){
        if(directHref!=="#home"){
          const openLive=link("פתיחת ההודעה במקור ←",directHref,"source-jump-link");
          openLive.onclick=ev=>{ev.preventDefault();navigateToSourceHash(directHref,"adminDialog");};
          modBar.append(openLive);
        }
        modBar.append(button("הסרה מהאתר","mod-reject-btn",async ()=>{
          try{
            await CloudService.setItemStatus(item.itemType,item.id,"rejected");
            showToast("ההודעה הוסרה מהאתר והועברה ללשונית נדחו / הוסרו.");
            renderAdminHistoryTab(bodyEl,"approved");
          }catch(err){showToast(err?.message||"ההסרה לא הצליחה.");}
        }));
      }else{
        modBar.append(button("אישור ושחזור לפרסום","mod-approve-btn",async ()=>{
          try{
            await CloudService.setItemStatus(item.itemType,item.id,"approved");
            showToast("ההודעה אושרה ושוחזרה למקור שלה באתר.");
            renderAdminHistoryTab(bodyEl,"rejected");
          }catch(err){showToast(err?.message||"השחזור לא הצליח.");}
        }));
        if(st.isAdmin){
          modBar.append(button("מחיקה סופית לצמיתות","quiet-report-btn",async ()=>{
            if(!window.confirm("למחוק את הפריט לצמיתות ממסד הנתונים? לא ניתן יהיה לשחזר לאחר מכן."))return;
            try{
              await CloudService.deleteItemPermanently(item.itemType,item.id);
              showToast("ההודעה נמחקה לצמיתות.");
              renderAdminHistoryTab(bodyEl,"rejected");
            }catch(err){showToast(err?.message||"המחיקה לא הצליחה.");}
          }));
        }
      }
      card.append(modBar);
      bodyEl.append(card);
    }
  }catch(err){
    bodyEl.replaceChildren(node("p","empty",err?.message||"לא ניתן לטעון את היסטוריית האישורים."));
  }
}

async function renderAdminUsersTab(bodyEl){
  bodyEl.append(node("p","empty","טוען את רשימת הלומדים…"));
  try{
    const users=await CloudService.fetchAllUsersForAdmin();
    bodyEl.replaceChildren();
    if(!users.length){
      bodyEl.append(node("p","empty","עדיין אין לומדים רשומים."));
      return;
    }
    for(const u of users){
      const row=node("div","admin-user-row");
      const info=node("div","admin-user-info");
      const top=node("div","author-line");
      top.append(
        button(stripEmojis(u.displayName),"author-link",()=>openLearnerCard(u.uid,u.displayName,u.rank)),
        node("span","rank-badge rank-"+u.rank,getRankLabel(u.rank))
      );
      const statsLine=`הודעות: ${u.stats.messages||0} · חידושים: ${u.stats.chidushim||0} · מאמרים: ${u.stats.articles||0} · סימונים: ${u.stats.reactions||0}`;
      info.append(top);
      if(u.email)info.append(node("div","admin-user-meta",u.email));
      info.append(node("div","admin-user-meta",statsLine));
      row.append(info);

      if(u.rank==="admin"||isAdminEmail(u.email)){
        row.append(node("span","rank-badge rank-admin",getRankLabel("admin")));
      }else{
        const sel=node("select","admin-rank-select");
        sel.setAttribute("aria-label","שינוי דרגה עבור "+u.displayName);
        for(const rId of ASSIGNABLE_RANKS){
          const opt=node("option","",getRankLabel(rId));
          opt.value=rId;
          opt.selected=u.rank===rId;
          sel.append(opt);
        }
        sel.onchange=async ()=>{
          try{
            await CloudService.setUserRank(u.uid,sel.value);
            showToast("דרגת "+u.displayName+" עודכנה ל"+getRankLabel(sel.value)+".");
            renderAdminUsersTab(bodyEl);
          }catch(err){
            showToast(err?.message||"שינוי הדרגה לא הצליח.");
            sel.value=u.rank;
          }
        };
        row.append(sel);
      }
      bodyEl.append(row);
    }
  }catch(err){
    bodyEl.replaceChildren(node("p","empty",err?.message||"לא ניתן לטעון את רשימת הלומדים."));
  }
}

async function renderAdminReportsTab(bodyEl){
  bodyEl.append(node("p","empty","טוען דיווחים…"));
  try{
    const list=await CloudService.fetchReportsForAdmin();
    bodyEl.replaceChildren();
    if(!list.length){
      bodyEl.append(node("p","empty","אין דיווחים פתוחים כרגע."));
      return;
    }
    for(const r of list){
      const card=node("article","admin-card");
      const head=node("div","admin-card-head");
      const dateStr=r.createdAt?.toDate?r.createdAt.toDate().toLocaleString("he-IL"):"";
      head.append(
        node("strong","",stripEmojis(r.context||r.ref||"דיווח")),
        node("span","meta",[stripEmojis(r.reporterName||"קורא"),dateStr].filter(Boolean).join(" · "))
      );
      card.append(head);
      card.append(node("p","",stripEmojis(r.text||"")));
      const bar=node("div","inline-mod-bar");
      bar.append(button("מחיקת דיווח","mod-reject-btn",async ()=>{
        try{
          await CloudService.deleteReport(r.id);
          showToast("הדיווח נמחק.");
          renderAdminReportsTab(bodyEl);
        }catch(err){showToast(err?.message||"המחיקה לא הצליחה.");}
      }));
      card.append(bar);
      bodyEl.append(card);
    }
  }catch(err){
    bodyEl.replaceChildren(node("p","empty",err?.message||"לא ניתן לטעון דיווחים."));
  }
}

/* ===================================================
   TORAH REACTIONS & DISCUSSIONS / CHIDUSHIM HELPERS
   =================================================== */
function makeCloudReactionButton(collectionName,obj,rKey,label,extraCls,extraSettleContext=null){
  const st=getAuth();
  const uid=st.signedIn?st.user?.uid:"";
  const usersArr=Array.isArray(obj.reactionUsers?.[rKey])?obj.reactionUsers[rKey]:[];
  const isOn=Boolean(uid&&usersArr.includes(uid));
  const count=Number(obj.reactions?.[rKey])||usersArr.length||0;

  const btn=button("","react-btn "+(extraCls||"")+(isOn?" active":""),async ()=>{
    if(!st.signedIn){
      showToast("יש להתחבר עם גוגל כדי לסמן תגובה תורנית.");
      return;
    }
    btn.disabled=true;
    try{
      const res=await CloudService.toggleReaction(collectionName,obj.id,rKey,extraSettleContext);
      if(res?.resolvedTzarich){
        qFilter="regular";
        loopToastMsg="השאלה יושבה ועברה לשאלות הרגילות עם התגית ״הייתה צ״ע • יושבה״.";
      }
    }catch(err){
      showToast(err?.message||"לא ניתן לשמור את הסימון כרגע.");
    }finally{
      btn.disabled=false;
    }
  });
  btn.setAttribute("aria-pressed",String(isOn));
  btn.append(document.createTextNode(label));
  if(count>0)btn.append(node("span","react-count",String(count)));
  return btn;
}

async function handleDeleteItemAction(itemType,item){
  const st=getAuth();
  if(!st.signedIn||!item?.id)return;
  if(st.isAdmin){
    if(!window.confirm("להעביר פריט זה לסל המחיקה? (ניתן יהיה לשחזר אותו מפאנל המנהל)"))return;
    try{
      await CloudService.softDeleteItem(itemType,item.id);
      showToast("הפריט הועבר לסל המחיקה (ניתן לשחזר מפאנל המנהל).");
    }catch(err){showToast(err?.message||"המחיקה לא הצליחה.");}
    return;
  }
  if(item.authorUid!==st.user?.uid){
    showToast("ניתן לבקש מחיקה אך ורק על תוכן שכתבת בעצמך.");
    return;
  }
  try{
    const res=await CloudService.submitActionRequest({type:"delete",itemType,item});
    showToast(res?.alreadyPending
      ? "בקשת מחיקה עבור פריט זה כבר ממתינה לאישור מנהל."
      : "בקשת המחיקה נשלחה וממתינה לאישור מנהל בית המדרש.");
  }catch(err){showToast(err?.message||"שליחת בקשת המחיקה לא הצליחה.");}
}

function isOpenTzarich(e){
  return Boolean(e.tzarichIyun&&!e.wasTzarichResolved);
}

const chevronDownSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const expandedQuestionIds=new Set();
const expandedChidushIds=new Set();

function getEntryTitle(entry,maxLen=84){
  const t=stripEmojis(String(entry?.title||"").replace(/\s+/g," ")).trim();
  if(t)return t;
  return entrySnippet(entry,maxLen)||"ללא נושא";
}

function makeCollapsibleHeader(card,isOpen,onToggle,buildInner){
  const head=node("div","collapsible-card-head"+(isOpen?" is-open":""));
  head.setAttribute("role","button");
  head.setAttribute("tabindex","0");
  head.setAttribute("aria-expanded",String(isOpen));
  head.addEventListener("click",ev=>{
    if(ev.target.closest("a, button"))return;
    onToggle();
  });
  head.addEventListener("keydown",ev=>{
    if(ev.target!==head)return;
    if(ev.key==="Enter"||ev.key===" "){
      ev.preventDefault();
      onToggle();
    }
  });
  buildInner(head);
  card.append(head);
}

function ensureUnitCloudSubscription(){
  const key=currentKey();
  if(!key||typeof CloudService==="undefined"||!CloudService.isReady())return;
  if(cloudUnitKey===key){
    refreshTabActivityDots();
    return;
  }
  cloudUnitKey=key;
  cloudEntries=[];
  cloudLoaded=false;
  expandedQuestionIds.clear();
  expandedChidushIds.clear();
  CloudService.subscribeUnit(key,(entries,loaded)=>{
    if(currentKey()!==key)return;
    cloudEntries=entries;
    cloudLoaded=loaded;
    refreshTabActivityDots();
    const panelVisible=!readingMode&&(isMobileViewport()?mobileSheetOpen:(!panelClosed&&active?.verse));
    if(panelVisible&&(panelTab==="q"||panelTab==="h"))updatePanel();
  });
}

function renderGuestLoginBanner(panel){
  const st=getAuth();
  if(st.signedIn)return;
  const bar=node("div","guest-banner");
  bar.append(
    node("span","","כדי לכתוב שאלה, תשובה, חידוש או לסמן תגובה — התחברו עם חשבון גוגל."),
    button("התחברות עם גוגל","primary",handleGoogleLogin)
  );
  panel.append(bar);
}

function renderInlineModerationControls(container,itemType,docId){
  const st=getAuth();
  if(!st.isModerator)return;
  const bar=node("div","inline-mod-bar");
  bar.append(
    button("אישור לפרסום","mod-approve-btn",async ()=>{
      try{
        await CloudService.setItemStatus(itemType,docId,"approved");
        showToast("ההודעה אושרה ופורסמה באתר.");
      }catch(err){showToast(err?.message||"האישור לא הצליח.");}
    }),
    button("דחייה","mod-reject-btn",async ()=>{
      try{
        await CloudService.setItemStatus(itemType,docId,"rejected");
        showToast("ההודעה נדחתה.");
      }catch(err){showToast(err?.message||"הדחייה לא הצליחה.");}
    })
  );
  container.append(bar);
}

function applyPendingFocusHighlight(panel){
  if(!pendingFocusItemId||!cloudLoaded||!panel)return;
  const target=panel.querySelector(`[data-entry-id="${CSS.escape(pendingFocusItemId)}"], [data-reply-id="${CSS.escape(pendingFocusItemId)}"]`);
  if(!target)return;
  pendingFocusItemId="";
  target.classList.add("focus-highlight-pulse");
  setTimeout(()=>{
    try{target.scrollIntoView({behavior:"smooth",block:"center"});}catch{}
  },50);
  setTimeout(()=>target.classList.remove("focus-highlight-pulse"),3200);
}

function renderDiscussionsTab(panel){
  const st=getAuth();
  const allQ=cloudEntries.filter(e=>e.kind!=="h");
  const regularList=allQ.filter(e=>!isOpenTzarich(e));
  const tzarichList=allQ.filter(e=>isOpenTzarich(e));

  if(pendingFocusItemId&&cloudLoaded){
    const matchIn=list=>list.find(e=>e.id===pendingFocusItemId||(e.replies||[]).some(r=>r.id===pendingFocusItemId));
    const hitTz=matchIn(tzarichList);
    const hitReg=matchIn(regularList);
    if(hitTz){qFilter="tzarich";revealedQuestions.add(hitTz.id);expandedQuestionIds.add(hitTz.id);}
    else if(hitReg){qFilter="regular";revealedQuestions.add(hitReg.id);expandedQuestionIds.add(hitReg.id);}
  }

  const topBar=node("div","clean-learner-bar");
  const filterBar=node("div","sub-filter-bar");
  filterBar.style.marginBottom="0";

  const regBtn=button("","filter-pill"+(qFilter==="regular"?" active":""),()=>{qFilter="regular";updatePanel();});
  regBtn.setAttribute("aria-pressed",String(qFilter==="regular"));
  regBtn.append(document.createTextNode("שאלות ותשובות"),node("span","pill-count","("+regularList.length+")"));

  const tzBtn=button("","filter-pill gold-pill"+(qFilter==="tzarich"?" active":""),()=>{qFilter="tzarich";updatePanel();});
  tzBtn.setAttribute("aria-pressed",String(qFilter==="tzarich"));
  tzBtn.append(document.createTextNode("צריך עיון"),node("span","pill-count","("+tzarichList.length+")"));

  filterBar.append(regBtn,tzBtn);

  // Clean Learner Spoiler-Free Toggle ("הסתר תשובות" / "גלה תשובות")
  const eyeOffSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.1A10.7 10.7 0 0 1 12 5c5.2 0 9.3 3.4 10.5 7-.5 1.5-1.5 2.9-2.8 4"/><path d="M6.6 6.6C4.4 8 2.8 9.9 2 12c1.2 3.6 5.3 7 10 7 1.6 0 3.1-.4 4.5-1"/></svg>';
  const eyeOpenSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const spoilerBtn=button("","spoiler-toggle"+(cleanLearnerMode?" is-hidden-state":""),()=>{
    setCleanLearnerMode(!cleanLearnerMode);
    updatePanel();
  });
  spoilerBtn.setAttribute("aria-pressed",String(cleanLearnerMode));
  spoilerBtn.innerHTML=(cleanLearnerMode?eyeOpenSvg:eyeOffSvg)+"<span>"+(cleanLearnerMode?"גלה תשובות":"הסתר תשובות")+"</span>";

  topBar.append(filterBar,spoilerBtn);
  panel.append(topBar);

  if(loopToastMsg){
    panel.append(node("div","loop-toast",loopToastMsg));
    loopToastMsg="";
  }

  renderGuestLoginBanner(panel);

  // New questions are ALWAYS created as regular questions (never pre-created inside "צריך עיון")
  if(qFilter==="regular"&&st.signedIn){
    panel.append(button("＋ שאלה חדשה","primary full",()=>openEditorWithRules("new")));
  }

  if(!cloudLoaded&&CloudService.isReady()){
    panel.append(node("p","empty","טוען דיונים מבית המדרש…"));
    return;
  }

  const shown=qFilter==="tzarich"?tzarichList:regularList;
  if(!shown.length){
    panel.append(node("p","empty",qFilter==="tzarich"
      ? "אין כרגע קושיות פתוחות ב״צריך עיון״ על הקטע הזה."
      : "עדיין אין שאלות על הקטע הזה."));
    return;
  }

  // כפתור קטן ועדין "פתח הכל / סגור הכל" בראש רשימת השאלות
  const allOpen=shown.every(e=>expandedQuestionIds.has(e.id));
  const listTools=node("div","list-expand-bar");
  listTools.append(
    button(allOpen?"סגור הכל":"פתח הכל","quiet-expand-btn",()=>{
      if(allOpen){
        for(const item of shown)expandedQuestionIds.delete(item.id);
      }else{
        for(const item of shown)expandedQuestionIds.add(item.id);
      }
      updatePanel();
    })
  );
  panel.append(listTools);

  for(const e of shown){
    const isPending=e.status==="pending";
    const isOpen=expandedQuestionIds.has(e.id);
    const replies=e.replies||[];
    const replyCountLbl=replies.length===0?"אין תשובות":replies.length===1?"תשובה אחת":replies.length+" תשובות";

    const card=node("article","entry collapsible-entry"+(isPending?" is-pending":"")+(isOpen?" is-expanded":" is-collapsed"));
    card.dataset.entryId=e.id;

    makeCollapsibleHeader(card,isOpen,()=>{
      if(expandedQuestionIds.has(e.id))expandedQuestionIds.delete(e.id);
      else expandedQuestionIds.add(e.id);
      updatePanel();
    },head=>{
      const topRow=node("div","collapsible-top-row");
      const tags=node("div","entry-head");
      if(isPending)tags.append(node("span","status-tag pending-tag","ממתין לאישור"));
      if(e.wasTzarichResolved)tags.append(node("span","status-tag resolved-tag","הייתה צ״ע • יושבה"));
      else if(isOpenTzarich(e))tags.append(node("span","status-tag tzarich-tag","צריך עיון"));
      tags.append(node("span","reply-count-pill",replyCountLbl));
      const chev=node("span","collapsible-chevron");
      chev.innerHTML=chevronDownSvg;
      topRow.append(tags,chev);

      const subj=node("h3","collapsible-subject",getEntryTitle(e));
      const meta=renderAuthorMeta(e.authorName||e.author,e.authorUid,e.authorRank,"",e);
      head.append(topRow,subj,meta);
    });

    if(!isOpen){
      panel.append(card);
      continue;
    }

    const bodyWrap=node("div","collapsible-card-body");
    const qBlock=renderQuoteBlock(e.quote);
    if(qBlock)bodyWrap.append(qBlock);
    bodyWrap.append(renderFormattedBody(e));

    // 2-tier exclusive Question Reactions: "מצטרף לקושיה" & "צריך עיון גדול"
    if(!isPending){
      const qReacts=node("div","react-row");
      qReacts.append(
        makeCloudReactionButton("entries",e,"mitztaref","מצטרף לקושיה",""),
        makeCloudReactionButton("entries",e,"tzarichGadol","צריך עיון גדול","react-gold")
      );
      bodyWrap.append(qReacts);
    }

    if(isPending)renderInlineModerationControls(bodyWrap,"entry",e.id);

    // Answer Branches (שקלא וטריא המשכי — כל תשובה ענף משלה עם תגובות בקו אנכי נקי)
    const hideReplies=cleanLearnerMode&&replies.length>0&&!revealedQuestions.has(e.id);
    if(hideReplies){
      const revealBtn=button("הצג תשובות ("+replies.length+")","reveal-replies-btn",()=>{
        revealedQuestions.add(e.id);
        updatePanel();
      });
      bodyWrap.append(revealBtn);
    }else if(replies.length){
      const rootIds=new Set(replies.filter(r=>!r.branchRootId).map(r=>r.id));
      const rootAnswers=[];
      const branchMap=new Map();
      for(const r of replies){
        if(!r.branchRootId||!rootIds.has(r.branchRootId)){
          rootAnswers.push(r);
        }else{
          if(!branchMap.has(r.branchRootId))branchMap.set(r.branchRootId,[]);
          branchMap.get(r.branchRootId).push(r);
        }
      }

      for(const r of rootAnswers){
        const branch=node("div","answer-branch");
        const rPending=r.status==="pending";
        const reply=node("div","reply"+(rPending?" is-pending":""));
        reply.dataset.replyId=r.id;
        if(rPending||r.settledQuestion){
          const rh=node("div","entry-head");
          if(rPending)rh.append(node("span","status-tag pending-tag","ממתין לאישור"));
          if(r.settledQuestion)rh.append(node("span","settled-reply-badge","תשובה מיישבת"));
          reply.append(rh);
        }
        const rQuote=renderQuoteBlock(r.quote);
        if(rQuote)reply.append(rQuote);
        reply.append(
          renderFormattedBody(r),
          renderAuthorMeta(r.authorName||r.author,r.authorUid,r.authorRank,"",r)
        );

        const rFoot=node("div","reply-footer");
        if(!rPending){
          const rReacts=node("div","react-row");
          rReacts.append(
            makeCloudReactionButton("replies",r,"yishavta","יישבת לי","react-settle",{parentEntry:e}),
            makeCloudReactionButton("replies",r,"mahalach","מהלך אדיר / חידוש עצום","react-strong"),
            makeCloudReactionButton("replies",r,"sfatayim","שפתיים יישק!","react-gold")
          );
          rFoot.append(rReacts);
        }
        const rTools=node("div","reply-footer-tools");
        if(st.signedIn&&!rPending&&!isPending){
          rTools.append(button("הגב לתשובה זו","text-btn",()=>openEditorWithRules("replyToReply",{parentEntry:e,targetReply:r})));
        }
        const canEditReply=st.signedIn&&(r.authorUid===st.user?.uid||st.isAdmin);
        if(canEditReply){
          rTools.append(button("עריכה","text-btn",()=>editNote("editReply",r)));
          rTools.append(button("מחיקה","quiet-delete-btn",()=>handleDeleteItemAction("reply",r)));
        }
        rTools.append(button("דיווח","quiet-report-btn",()=>openReportDialog("תשובה ("+refName(active)+")",{type:"reply",entryId:e.id,replyId:r.id})));
        rFoot.append(rTools);
        reply.append(rFoot);
        if(rPending)renderInlineModerationControls(reply,"reply",r.id);
        branch.append(reply);

        // תגובות המשך בענף התשובה — בקו אנכי עדין בצד ללא הזחה מצטברת
        const subReplies=branchMap.get(r.id)||[];
        if(subReplies.length){
          const subList=node("div","branch-replies");
          for(const sr of subReplies){
            const srPending=sr.status==="pending";
            const subCard=node("div","branch-reply"+(srPending?" is-pending":""));
            subCard.dataset.replyId=sr.id;

            const srTop=node("div","branch-reply-top");
            if(srPending)srTop.append(node("span","status-tag pending-tag","ממתין לאישור"));
            const replyTargetName=stripEmojis(sr.replyToAuthorName||r.authorName||"לומד");
            srTop.append(node("span","reply-to-label","בתגובה ל"+replyTargetName));
            subCard.append(srTop);

            const srQuote=renderQuoteBlock(sr.quote);
            if(srQuote)subCard.append(srQuote);
            subCard.append(
              renderFormattedBody(sr),
              renderAuthorMeta(sr.authorName||sr.author,sr.authorUid,sr.authorRank,"",sr)
            );

            const srFoot=node("div","reply-footer");
            const srTools=node("div","reply-footer-tools");
            if(st.signedIn&&!srPending&&!isPending){
              srTools.append(button("הגב","text-btn",()=>openEditorWithRules("replyToReply",{parentEntry:e,targetReply:sr})));
            }
            const canEditSub=st.signedIn&&(sr.authorUid===st.user?.uid||st.isAdmin);
            if(canEditSub){
              srTools.append(button("עריכה","text-btn",()=>editNote("editReply",sr)));
              srTools.append(button("מחיקה","quiet-delete-btn",()=>handleDeleteItemAction("reply",sr)));
            }
            srTools.append(button("דיווח","quiet-report-btn",()=>openReportDialog("תגובה בדיון ("+refName(active)+")",{type:"reply",entryId:e.id,replyId:sr.id})));
            srFoot.append(srTools);
            subCard.append(srFoot);
            if(srPending)renderInlineModerationControls(subCard,"reply",sr.id);
            subList.append(subCard);
          }
          branch.append(subList);
        }
        bodyWrap.append(branch);
      }
    }

    const actions=node("div","entry-actions");
    const mainActs=node("div","entry-actions-main");
    if(st.signedIn&&!isPending){
      mainActs.append(button("הוספת תשובה","text-btn",()=>openEditorWithRules("reply",e)));
    }
    const canEdit=st.signedIn&&(e.authorUid===st.user?.uid||st.isAdmin);
    if(canEdit){
      if(mainActs.childNodes.length)mainActs.append(document.createTextNode("·"));
      mainActs.append(button("עריכה","text-btn",()=>editNote("edit",e)));
      mainActs.append(document.createTextNode("·"));
      mainActs.append(button("מחיקה","quiet-delete-btn",()=>handleDeleteItemAction("entry",e)));
    }
    // העברה ל"צריך עיון" וביטול — ישירות למנהל בית המדרש בלבד; למשתמשים רגילים שליחת בקשה לאישור מנהל
    if(st.isAdmin&&!isPending){
      if(!isOpenTzarich(e)){
        mainActs.append(button("העבר ל״צריך עיון״","tzarich-move-btn",async ()=>{
          try{
            await CloudService.moveEntryToTzarich(e.id);
            loopToastMsg="הקושיה הועברה ללשונית ״צריך עיון״.";
          }catch(err){showToast(err?.message||"הפעולה לא הצליחה.");}
        }));
      }else{
        mainActs.append(button("החזר לרגילות","tzarich-move-btn",async ()=>{
          try{
            await CloudService.removeEntryFromTzarich(e.id);
            qFilter="regular";
            loopToastMsg="הקושיה הוחזרה לשאלות הרגילות.";
          }catch(err){showToast(err?.message||"הפעולה לא הצליחה.");}
        }));
      }
    }else if(st.signedIn&&!isPending&&!isOpenTzarich(e)){
      mainActs.append(button("בקשה ל״צריך עיון״","tzarich-move-btn",async ()=>{
        try{
          const res=await CloudService.submitActionRequest({type:"tzarich",itemType:"entry",item:e});
          showToast(res?.alreadyPending
            ? "בקשה להעברת קושיה זו ל״צריך עיון״ כבר ממתינה לאישור מנהל."
            : "הבקשה להעברה ל״צריך עיון״ נשלחה לאישור מנהל בית המדרש.");
        }catch(err){showToast(err?.message||"שליחת הבקשה לא הצליחה.");}
      }));
    }

    const quietActs=node("div","entry-actions-quiet");
    quietActs.append(
      button("דיווח","quiet-report-btn",()=>openReportDialog("קושיה ("+refName(active)+")",{type:"question",entryId:e.id}))
    );

    actions.append(mainActs,quietActs);
    bodyWrap.append(actions);
    card.append(bodyWrap);
    panel.append(card);
  }
  applyPendingFocusHighlight(panel);
  syncReadNotificationsForCurrentView();
}

function renderChidushimTab(panel){
  const st=getAuth();
  const allH=cloudEntries.filter(e=>e.kind==="h");
  const chidushList=allH.filter(e=>(e.subKind||"chidush")==="chidush");
  const articleList=allH.filter(e=>e.subKind==="article");

  if(pendingFocusItemId&&cloudLoaded){
    const hit=allH.find(e=>e.id===pendingFocusItemId||(e.replies||[]).some(r=>r.id===pendingFocusItemId));
    if(hit){hFilter="all";expandedChidushIds.add(hit.id);}
  }

  const filterBar=node("div","sub-filter-bar");
  for(const [id,label,cnt] of [["all","הכול",allH.length],["chidush","חידוש",chidushList.length],["article","מאמר",articleList.length]]){
    const b=button("","filter-pill"+(hFilter===id?" active":""),()=>{hFilter=id;updatePanel();});
    b.setAttribute("aria-pressed",String(hFilter===id));
    b.append(document.createTextNode(label),node("span","pill-count","("+cnt+")"));
    filterBar.append(b);
  }
  panel.append(filterBar);

  renderGuestLoginBanner(panel);

  if(st.signedIn){
    panel.append(button(hFilter==="article"?"＋ מאמר חדש":"＋ חידוש / מאמר חדש","primary full",()=>openEditorWithRules("new")));
  }

  if(!cloudLoaded&&CloudService.isReady()){
    panel.append(node("p","empty","טוען חידושים ומאמרים…"));
    return;
  }

  const shown=hFilter==="chidush"?chidushList:hFilter==="article"?articleList:allH;
  if(!shown.length){
    panel.append(node("p","empty",hFilter==="article"
      ? "עדיין אין מאמרים על הקטע הזה."
      : hFilter==="chidush"
        ? "עדיין אין חידושים על הקטע הזה."
        : "עדיין אין חידושים או מאמרים על הקטע הזה."));
    return;
  }

  for(const e of shown){
    const isArticle=e.subKind==="article";
    const isPending=e.status==="pending";
    const isOpen=expandedChidushIds.has(e.id);
    const replies=e.replies||[];

    const card=node("article","entry collapsible-entry"+(isPending?" is-pending":"")+(isOpen?" is-expanded":" is-collapsed"));
    card.dataset.entryId=e.id;

    makeCollapsibleHeader(card,isOpen,()=>{
      if(expandedChidushIds.has(e.id))expandedChidushIds.delete(e.id);
      else expandedChidushIds.add(e.id);
      updatePanel();
    },head=>{
      const topRow=node("div","collapsible-top-row");
      const tags=node("div","entry-head");
      tags.append(node("span","status-tag "+(isArticle?"kind-article":"kind-chidush"),isArticle?"מאמר":"חידוש"));
      if(isPending)tags.append(node("span","status-tag pending-tag","ממתין לאישור"));
      if(replies.length>0){
        tags.append(node("span","reply-count-pill",replies.length===1?"תגובה אחת":replies.length+" תגובות"));
      }
      const chev=node("span","collapsible-chevron");
      chev.innerHTML=chevronDownSvg;
      topRow.append(tags,chev);

      const subj=node("h3","collapsible-subject",getEntryTitle(e));
      const meta=renderAuthorMeta(e.authorName||e.author,e.authorUid,e.authorRank,"",e);
      head.append(topRow,subj,meta);
    });

    if(!isOpen){
      panel.append(card);
      continue;
    }

    const bodyWrap=node("div","collapsible-card-body");
    const eQuote=renderQuoteBlock(e.quote);
    if(eQuote)bodyWrap.append(eQuote);
    bodyWrap.append(renderFormattedBody(e));

    // Quick reaction button matching the entry type ("חידוש יפה" / "מאמר יפה")
    if(!isPending){
      const hReacts=node("div","react-row");
      hReacts.append(
        isArticle
          ? makeCloudReactionButton("entries",e,"maamarYafe","מאמר יפה","react-gold")
          : makeCloudReactionButton("entries",e,"chidushYafe","חידוש יפה","")
      );
      bodyWrap.append(hReacts);
    }

    if(isPending)renderInlineModerationControls(bodyWrap,"entry",e.id);

    for(const r of replies){
      const rPending=r.status==="pending";
      const reply=node("div","reply"+(rPending?" is-pending":""));
      reply.dataset.replyId=r.id;
      const isAuthorThanked=Boolean(
        r.authorThanked
        ||(e.authorUid&&Array.isArray(r.reactionUsers?.todahRaba)&&r.reactionUsers.todahRaba.includes(e.authorUid))
      );
      if(rPending||isAuthorThanked){
        const rh=node("div","entry-head");
        if(rPending)rh.append(node("span","status-tag pending-tag","ממתין לאישור"));
        if(isAuthorThanked)rh.append(node("span","author-thanks-badge","יישר כוח מהמחבר"));
        reply.append(rh);
      }
      const rQuote=renderQuoteBlock(r.quote);
      if(rQuote)reply.append(rQuote);
      reply.append(
        renderFormattedBody(r),
        renderAuthorMeta(r.authorName||r.author,r.authorUid,r.authorRank,"",r)
      );
      const rFoot=node("div","reply-footer");
      if(!rPending){
        const rReacts=node("div","react-row");
        rReacts.append(makeCloudReactionButton("replies",r,"todahRaba","תודה רבה","react-thanks"));
        rFoot.append(rReacts);
      }
      const rTools=node("div","reply-footer-tools");
      const canEditReply=st.signedIn&&(r.authorUid===st.user?.uid||st.isAdmin);
      if(canEditReply){
        rTools.append(button("עריכה","text-btn",()=>editNote("editReply",r)));
        rTools.append(button("מחיקה","quiet-delete-btn",()=>handleDeleteItemAction("reply",r)));
      }
      rTools.append(button("דיווח","quiet-report-btn",()=>openReportDialog("תגובה ("+refName(active)+")",{type:"reply",entryId:e.id,replyId:r.id})));
      rFoot.append(rTools);
      reply.append(rFoot);
      if(rPending)renderInlineModerationControls(reply,"reply",r.id);
      bodyWrap.append(reply);
    }

    const actions=node("div","entry-actions");
    const mainActs=node("div","entry-actions-main");
    if(st.signedIn&&!isPending){
      mainActs.append(button("הוספת תגובה","text-btn",()=>openEditorWithRules("reply",e)));
    }
    const canEdit=st.signedIn&&(e.authorUid===st.user?.uid||st.isAdmin);
    if(canEdit){
      if(mainActs.childNodes.length)mainActs.append(document.createTextNode("·"));
      mainActs.append(button("עריכה","text-btn",()=>editNote("edit",e)));
      mainActs.append(document.createTextNode("·"));
      mainActs.append(button("מחיקה","quiet-delete-btn",()=>handleDeleteItemAction("entry",e)));
    }
    const quietActs=node("div","entry-actions-quiet");
    quietActs.append(
      button("דיווח","quiet-report-btn",()=>openReportDialog((isArticle?"מאמר":"חידוש")+" ("+refName(active)+")",{type:"chidush",entryId:e.id}))
    );
    actions.append(mainActs,quietActs);
    bodyWrap.append(actions);
    card.append(bodyWrap);
    panel.append(card);
  }
  applyPendingFocusHighlight(panel);
  syncReadNotificationsForCurrentView();
}

function updateReopenToolButton(){
  const tools=$("readerTools");if(!tools)return;
  const existing=$("reopenStudyBtn");
  const needReopen=active?.view==="read"&&!readingMode&&(panelClosed||!active.verse);
  if(needReopen&&!existing){
    const b=button("פתיחת חלון לימוד","outline",()=>{
      panelClosed=false;
      const targetVerse=active.verse||1;
      location.hash=readUrl(active.part.id,active.chapter,targetVerse)+"/"+tabRoute();
    });
    b.id="reopenStudyBtn";
    tools.prepend(b);
  }else if(!needReopen&&existing){
    existing.remove();
  }
}

function removeMobileStudyChrome(){
  $("mobileStudyBar")?.remove();
  $("mobileSheetBackdrop")?.remove();
  document.body?.classList.remove("mobile-sheet-open");
}

function renderMobileStudyBar(){
  $("mobileStudyBar")?.remove();
  if(!isMobileViewport()||!active||active.view!=="read"||readingMode)return;
  const bar=node("nav","mobile-study-bar");
  bar.id="mobileStudyBar";
  bar.setAttribute("aria-label","ניווט חלון הלימוד");
  const defs=[["c","מפרשים"],["q","שקלא וטריא"],["h","חידושים"],["n","הערות"]];
  const key=currentKey();
  for(const [id,label] of defs){
    const isAct=Boolean(mobileSheetOpen&&panelTab===id);
    const b=button("","mobile-bar-btn"+(isAct?" is-active":""),()=>{
      if(!active.verse&&active.verses?.length){
        active={...active,verse:1,hasExplicitVerse:true};
      }
      if(mobileSheetOpen&&panelTab===id){
        mobileSheetOpen=false;
        updatePanel();
        return;
      }
      panelTab=id;
      mobileSheetOpen=true;
      if(id==="q"||id==="h")markTabActivitySeen(currentKey(),id);
      updatePanel();
    });
    if(id==="q"||id==="h")b.dataset.activityTab=id;
    b.setAttribute("aria-pressed",String(isAct));
    b.append(node("span","mobile-bar-label",label));
    if((id==="q"||id==="h")&&hasUnseenTabActivity(key,id)){
      const dot=node("span","tab-activity-dot","");
      dot.setAttribute("aria-label","קיים תוכן חדש");
      b.append(dot);
    }
    bar.append(b);
  }
  document.body.append(bar);
}

function updatePanel(){
  hideQuotePopover();
  removeMobileStudyChrome();
  const layout=$("readLayout");if(!layout)return;
  const oldPanel=$("studyPanel");if(oldPanel)oldPanel.remove();
  const oldFocus=$("focusVerseBar");if(oldFocus)oldFocus.remove();
  document.querySelectorAll(".reading-inline-box").forEach(el=>el.remove());

  const rmBtn=$("readingModeBtn");
  if(rmBtn){
    rmBtn.textContent="מצב קריאה";
    rmBtn.classList.toggle("is-active",readingMode);
    rmBtn.setAttribute("aria-pressed",String(readingMode));
  }
  const isBavliTzurat=Boolean(readingMode&&tzuratHadafMode&&active?.part?.kind==="bavli"&&!active?.book?.sample);
  const tzBtn=$("tzuratHadafBtn");
  if(tzBtn){
    tzBtn.hidden=!(readingMode&&active?.part?.kind==="bavli");
    tzBtn.textContent="עם רש״י";
    tzBtn.classList.toggle("is-active-tool",isBavliTzurat);
    tzBtn.setAttribute("aria-pressed",String(isBavliTzurat));
  }
  const tzFontBtn=$("tzuratFontBtn");
  if(tzFontBtn){
    tzFontBtn.hidden=!isBavliTzurat;
    tzFontBtn.textContent=tzuratRashiFont?"כתב רש״י":"כתב רגיל";
    tzFontBtn.classList.toggle("is-active-tool",tzuratRashiFont);
    tzFontBtn.setAttribute("aria-pressed",String(tzuratRashiFont));
  }
  updateTzuratMefarshimToolbarBtn();

  const hintEl=$("readHint");
  if(hintEl){
    hintEl.textContent=isBavliTzurat
      ? "גמרא ורש״י · לחצו על שורה בגמרא למעבר לעיון מלא, או על ״מפרשים״ להצגת תוספות ושאר המפרשים."
      : readingMode
        ? "מצב קריאה רציף · לחצו על פסוק או קטע להצגת המפרש הקצר מתחתיו, או על (לעיון) לחזרה למסך העיון."
        : "לחיצה על פסוק או קטע פותחת אותו בחלון הלימוד · לחיצה כפולה פותחת מצב מיקוד על כל המסך.";
  }

  layout.classList.toggle("reading-mode",readingMode);
  layout.classList.toggle("tzurat-hadaf",isBavliTzurat);

  if(!isBavliTzurat){
    const oldSheet=$("tzuratDafSheet");
    if(oldSheet)oldSheet.remove();
    const oldMef=$("tzuratMefarshimPanel");
    if(oldMef)oldMef.remove();
  }

  if(readingMode){
    focusMode=false;
    layout.classList.remove("with-panel","focus-mode");
    // טעינה מוקדמת שקטה של חבילת רש״י/ברטנורא מהאפליקציה כך שכל לחיצה על פסוק תהיה מיידית (0ms)
    if(active?.part?.id)loadShortBundleForPart(active.part.id).catch(()=>{});
    document.querySelectorAll(".verse-unit").forEach((u,i)=>{
      u.classList.remove("is-selected");
      u.classList.toggle("is-reading-open",readingOpenVerse===i+1);
      const vLink=u.querySelector(".verse");
      if(vLink)vLink.classList.remove("selected");
    });
    updateReopenToolButton();
    if(isBavliTzurat&&active){
      renderTzuratHaDafSheet(active);
      return;
    }
    if(readingOpenVerse>0&&active){
      renderReadingInlineBox(active,readingOpenVerse);
    }
    return;
  }

  const mobileMode=isMobileViewport();
  if(mobileMode&&active&&!active.verse&&active.verses?.length){
    active={...active,verse:1};
  }
  const hasOpenPanel=mobileMode
    ? Boolean(active?.verse&&mobileSheetOpen)
    : Boolean(active?.verse&&!panelClosed);
  if(!hasOpenPanel||mobileMode)focusMode=false;

  layout.classList.toggle("with-panel",!mobileMode&&hasOpenPanel&&!focusMode);
  layout.classList.toggle("focus-mode",!mobileMode&&hasOpenPanel&&focusMode);

  document.querySelectorAll(".verse-unit").forEach((u,i)=>{
    u.classList.remove("is-reading-open");
    const sel=(mobileMode?Boolean(active?.verse):hasOpenPanel)&&active.verse===i+1;
    u.classList.toggle("is-selected",sel);
    const vLink=u.querySelector(".verse");
    if(vLink)vLink.classList.toggle("selected",sel);
  });

  if(mobileMode){
    ensureUnitCloudSubscription();
    renderMobileStudyBar();
    if(active?.verse){
      recordStudyTrail(active);
      renderStudyTrailBar();
    }
    if(!mobileSheetOpen){
      refreshTabActivityDots();
      return;
    }
  }else{
    updateReopenToolButton();
    if(hasOpenPanel){
      recordStudyTrail(active);
      renderStudyTrailBar();
    }
    if(!hasOpenPanel)return;
  }

  // Slim top verse strip in Focus Mode
  if(focusMode){
    const focusBar=node("section","focus-verse-bar");
    focusBar.id="focusVerseBar";
    focusBar.setAttribute("aria-label","המקור הנבחר במצב מיקוד");

    const topRow=node("div","focus-bar-top");
    const meta=node("div","focus-bar-meta");
    meta.append(node("span","focus-ref-pill",refName(active)));

    const nav=node("div","focus-verse-nav");
    const uName=unitName(active);
    const prevBtn=button("→ "+uName+" קודם","",()=>{
      if(active.verse>1)location.hash=readUrl(active.part.id,active.chapter,active.verse-1)+"/"+tabRoute();
    });
    prevBtn.disabled=active.verse<=1;
    const nextBtn=button(uName+" הבא ←","",()=>{
      if(active.verse<active.verses.length)location.hash=readUrl(active.part.id,active.chapter,active.verse+1)+"/"+tabRoute();
    });
    nextBtn.disabled=active.verse>=active.verses.length;
    nav.append(prevBtn,nextBtn);
    meta.append(nav);

    const exitBtn=button("","focus-btn exit-btn",exitFocusMode);
    exitBtn.innerHTML=collapseIcon+"<span>חזרה לתצוגה המפוצלת</span>";
    topRow.append(meta,exitBtn);

    const isTanakhActive=!active.part.kind&&!active.book.sample;
    const verseLine=node("p","focus-verse-text"+(isTanakhActive?" is-tanakh":""),displayText(active.verses[active.verse-1]));
    focusBar.append(topRow,verseLine);
    layout.append(focusBar);
  }

  const panel=node("aside","study-panel"+(mobileMode?" mobile-study-drawer":""));panel.id="studyPanel";
  if(mobileMode){
    document.body?.classList.add("mobile-sheet-open");
    const backdrop=node("div","mobile-sheet-backdrop");
    backdrop.id="mobileSheetBackdrop";
    backdrop.addEventListener("click",()=>{
      mobileSheetOpen=false;
      updatePanel();
    });
    document.body.append(backdrop);
    panel.append(node("div","mobile-drawer-handle"));
  }
  const head=node("div","panel-head");
  head.append(node("h2","",mobileMode?({c:"מפרשים",q:"שקלא וטריא",h:"חידושים ומאמרים",n:"הערות אישיות"}[panelTab]||"חלון לימוד"):(focusMode?"מצב מיקוד · מפרשים ודיונים":"חלון לימוד")));
  const headActions=node("div","panel-head-actions");

  if(!focusMode&&!mobileMode){
    const expandBtn=button("","focus-btn",()=>{focusMode=true;updatePanel();window.scrollTo({top:0,behavior:"smooth"});});
    expandBtn.id="expandFocusBtn";
    expandBtn.innerHTML=expandIcon+"<span>הרחב למיקוד</span>";
    expandBtn.title="הרחבת חלון הלימוד על כל רוחב המסך";
    headActions.append(expandBtn);
  }

  const closeBtn=button(mobileMode?"סגירה ×":"×",mobileMode?"outline mobile-drawer-close":"close",()=>{
    if(mobileMode){
      mobileSheetOpen=false;
      updatePanel();
      return;
    }
    panelClosed=true;
    focusMode=false;
    location.hash=readUrl(active.part.id,active.chapter);
  });
  closeBtn.setAttribute("aria-label","סגירת חלון הלימוד");
  headActions.append(closeBtn);
  head.append(headActions);
  panel.append(head);

  if(!focusMode){
    const isTanakhActive=!active.part.kind&&!active.book.sample;
    panel.append(node("p","panel-ref",refName(active)));
    panel.append(node("div","panel-quote"+(isTanakhActive?" is-tanakh":""),displayText(active.verses[active.verse-1])));
  }

function renderPrivateNotesTab(panel,info){
  const st=getAuth();
  if(!st.signedIn){
    renderGuestLoginBanner(panel);
    return;
  }
  const key=currentKey();
  const notes=typeof CloudService!=="undefined"?CloudService.getPrivateNotesForSource(key):[];

  const box=node("section","private-note-box");
  const head=node("div","private-note-head");
  const headTitle=node("div","private-note-title");
  const iconSpan=node("span","private-note-icon");
  iconSpan.innerHTML=notePenSvg;
  headTitle.append(iconSpan,node("strong","","מחברת הערות אישיות"));
  head.append(headTitle,node("span","private-note-badge","פרטי · גלוי לך בלבד"));

  const newBtn=button("＋ הערה אישית חדשה","primary full private-note-add-btn",()=>openNoteComposer(null));
  const composerSlot=node("div","private-note-composer-slot");
  const listSlot=node("div","private-notes-list");

  const openNoteComposer=(editingNote=null)=>{
    composerSlot.replaceChildren();
    const form=node("form","private-note-form");
    form.append(node("div","private-note-form-title",editingNote?"עריכת הערה אישית":"הערה אישית חדשה"));

    const titleLbl=node("label","private-note-title-label","כותרת קצרה (לא חובה)");
    const titleInp=document.createElement("input");
    titleInp.type="text";
    titleInp.maxLength=120;
    titleInp.value=stripEmojis(editingNote?.title||"");
    titleInp.placeholder="למשל: קושיה על רש״י, סיכום הסוגיה...";
    titleInp.addEventListener("input",()=>{
      const clean=stripEmojis(titleInp.value);
      if(clean!==titleInp.value){titleInp.value=clean;showToast("אימוג׳ים אינם מותרים באתר והוסרו אוטומטית.");}
    });
    titleLbl.append(titleInp);

    const ta=document.createElement("textarea");
    ta.rows=5;
    ta.maxLength=5000;
    ta.value=stripEmojis(editingNote?.text||"");
    ta.placeholder="כתבו כאן הערה אישית על הפסוק או השורה... אפשר לציין מראי מקומות כמו ״בראשית א׳, א׳״ או ״ברכות ב׳ ע״א״ והם יהפכו לקישור אוטומטי.";
    ta.addEventListener("input",()=>{
      const clean=stripEmojis(ta.value);
      if(clean!==ta.value){ta.value=clean;showToast("אימוג׳ים אינם מותרים באתר והוסרו אוטומטית.");}
    });
    ta.addEventListener("keydown",ev=>{
      if((ev.ctrlKey||ev.metaKey)&&ev.key==="Enter"){
        ev.preventDefault();
        form.requestSubmit();
      }
    });

    const acts=node("div","private-note-form-actions");
    const saveBtn=node("button","primary",editingNote?"שמירת שינויים":"שמירת הערה");
    saveBtn.type="submit";
    acts.append(saveBtn,button("ביטול","outline",()=>{composerSlot.replaceChildren();}));

    form.onsubmit=async ev=>{
      ev.preventDefault();
      const bodyVal=stripEmojis(ta.value).trim();
      if(!bodyVal){
        showToast("נא לכתוב תוכן להערה האישית.");
        ta.focus();
        return;
      }
      saveBtn.disabled=true;
      try{
        if(editingNote){
          await CloudService.updatePrivateNote(editingNote.id,{title:titleInp.value,text:bodyVal});
          showToast("ההערה האישית עודכנה.");
        }else{
          await CloudService.createPrivateNote(key,{title:titleInp.value,text:bodyVal},{
            refLabel:refName(info),
            partId:info.part.id,
            chapter:info.chapter,
            verse:info.verse
          });
          showToast("ההערה האישית נשמרה בענן.");
        }
        updatePanel();
      }catch(err){
        showToast(err?.message||"שמירת ההערה לא הצליחה.");
      }finally{
        saveBtn.disabled=false;
      }
    };
    form.append(titleLbl,ta,acts);
    composerSlot.append(form);
    ta.focus();
  };

  if(!notes.length){
    listSlot.append(node("p","empty","עדיין אין לך הערות אישיות על הקטע הזה. לחצו על ״＋ הערה אישית חדשה״ כדי לכתוב."));
  }else{
    for(const note of notes){
      const card=node("article","private-note-saved");
      if(note.title){
        card.append(node("h4","private-note-card-title",stripEmojis(note.title)));
      }
      const bodyEl=node("div","private-note-body");
      bodyEl.textContent=stripEmojis(note.text||"");
      linkifyTorahReferences(bodyEl);
      const foot=node("div","private-note-foot");
      const noteTs=renderPostTimestamps(note)||node("span","meta","נשמר בענן");
      const acts=node("div","private-note-actions");
      acts.append(
        button("עריכה","outline",()=>openNoteComposer(note)),
        button("מחיקה","mod-reject-btn",async ()=>{
          try{
            await CloudService.deletePrivateNoteById(note.id);
            showToast("ההערה האישית נמחקה.");
            updatePanel();
          }catch(err){showToast(err?.message||"המחיקה לא הצליחה.");}
        })
      );
      foot.append(noteTs,acts);
      card.append(bodyEl,foot);
      listSlot.append(card);
    }
  }

  box.append(head,newBtn,composerSlot,listSlot);
  panel.append(box);
}

  const stAuth=getAuth();
  if(!mobileMode&&panelTab==="n"&&!stAuth.signedIn)panelTab="c";
  if(panelTab==="q"||panelTab==="h")markTabActivitySeen(currentKey(),panelTab);

  if(!mobileMode){
    const tabs=node("div","tabs");
    const tabDefs=[["c","מפרשים"],["q","שקלא וטריא"],["h","חידושים ומאמרים"]];
    if(stAuth.signedIn)tabDefs.push(["n","הערות אישיות"]);
    const curUnitKey=currentKey();
    for(const [id,label] of tabDefs){
      const b=button("","tab"+(panelTab===id?" active":""),()=>{
        panelTab=id;
        if(id==="q"||id==="h")markTabActivitySeen(currentKey(),id);
        updatePanel();
      });
      b.append(document.createTextNode(label));
      // נקודת חיווי נקייה אך ורק על "שקלא וטריא" ו-"חידושים ומאמרים" כשיש תוכן שלא נצפה (בלי מספר!)
      if(id==="q"||id==="h"){
        b.dataset.activityTab=id;
        if(hasUnseenTabActivity(curUnitKey,id)){
          const dot=node("span","tab-activity-dot","");
          dot.setAttribute("aria-label","קיים תוכן חדש");
          b.append(dot);
        }
      }
      b.setAttribute("aria-pressed",String(panelTab===id));tabs.append(b);
    }
    panel.append(tabs);
  }
  layout.append(panel);

  ensureUnitCloudSubscription();
  refreshTabActivityDots();
  if(panelTab==="c"){renderCommentaries(panel,active);return;}
  if(panelTab==="q"){renderDiscussionsTab(panel);return;}
  if(panelTab==="n"){renderPrivateNotesTab(panel,active);return;}
  renderChidushimTab(panel);
}

function openEditorWithRules(mode,e=null,prefill=null){
  const st=getAuth();
  if(!st.signedIn){
    showToast("יש להתחבר עם גוגל כדי לכתוב בבית המדרש.");
    return;
  }
  ensureRulesBeforePost(()=>editNote(mode,e,prefill));
}

function editNote(mode,e=null,prefill=null){
  const isEditingExisting=(mode==="edit"||mode==="editReply");
  const isReplyMode=(mode==="reply"||mode==="replyToReply"||mode==="editReply");
  const targetDoc=(mode==="replyToReply"&&e?.parentEntry)?e.parentEntry:e;
  let snapCoords;
  let snapRefLabel="";
  if(targetDoc&&(targetDoc.unitKey||targetDoc.partId)){
    snapCoords=resolveEntryCoords(targetDoc);
    snapRefLabel=targetDoc.refLabel||formatEntryRefShort(targetDoc)||"";
  }else{
    const pId=String(active?.part?.id||"").trim();
    const ch=Math.max(1,Math.trunc(Number(active?.chapter)||1));
    const v=Math.max(1,Math.trunc(Number(active?.verse)||1));
    snapCoords={unitKey:pId?(pId+":"+ch+":"+v):currentKey(),partId:pId,chapter:ch,verse:v};
    snapRefLabel=(active&&pId)?refName({...active,chapter:ch,verse:v}):"";
  }
  editing={
    mode,
    e,
    key:snapCoords.unitKey,
    partId:snapCoords.partId,
    chapter:snapCoords.chapter,
    verse:snapCoords.verse,
    refLabel:snapRefLabel,
    kind:panelTab
  };
  savedEditorRange=null;
  $("editTitle").textContent=mode==="replyToReply"
    ? ("תגובה ל"+stripEmojis(e?.targetReply?.authorName||"לומד"))
    : mode==="reply"
      ? (panelTab==="q"?"הוספת תשובה":"הוספת תגובה")
      : mode==="editReply"
        ? (panelTab==="q"?"עריכת תשובה":"עריכת תגובה")
        : mode==="edit"
          ? (panelTab==="q"?"עריכת שאלה":"עריכת חידוש / מאמר")
          : panelTab==="q"?"שאלה חדשה":"הוספת חידוש או מאמר";
  const editorDlg=$("editor");
  if(editorDlg){
    editorDlg.classList.toggle("editor-wide",panelTab==="h"&&!isReplyMode);
  }

  const subjWrap=$("editSubjectWrap");
  const subjLabel=$("editSubjectLabel");
  const subjInput=$("editSubject");
  const needSubject=!isReplyMode;
  if(subjWrap&&subjInput){
    subjWrap.hidden=!needSubject;
    subjInput.required=needSubject;
    if(needSubject){
      if(subjLabel)subjLabel.textContent=panelTab==="q"?"נושא השאלה":"נושא";
      subjInput.placeholder=panelTab==="q"
        ? "כמה מילים שמתארות את רעיון השאלה..."
        : "נושא או כותרת קצרה לחידוש / למאמר...";
      subjInput.value=mode==="edit"?stripEmojis(e?.title||""):stripEmojis(prefill?.title||"");
    }else{
      subjInput.value="";
    }
  }

  const richBox=$("editRichText");
  editorFormat={font:"normal",size:2};
  if(isEditingExisting&&e){
    editorQuote=e.quote?{text:stripEmojis(e.quote.text),author:stripEmojis(e.quote.author||"")}:null;
    if(richBox){
      richBox.replaceChildren();
      const legacyFont=ALLOWED_FONTS.has(e.format?.font)?e.format.font:"normal";
      const hasInlineFonts=typeof e.html==="string"&&/class=["'][^"']*\bff-(?:normal|handwriting|stam|rashi)\b/.test(e.html);
      const frag=document.createDocumentFragment();
      if(e.html){
        const tmp=document.createElement("div");tmp.innerHTML=e.html;
        frag.append(sanitizeDomToSafeFragment(tmp));
      }else{
        frag.append(document.createTextNode(stripEmojis(e.text||"")));
      }
      if(!hasInlineFonts&&legacyFont!=="normal"){
        const wrap=document.createElement("span");
        wrap.className="ff-"+legacyFont;
        wrap.append(frag);
        richBox.append(wrap);
      }else{
        richBox.append(frag);
      }
    }
  }else{
    editorQuote=prefill?.quote?{text:stripEmojis(prefill.quote.text),author:stripEmojis(prefill.quote.author||"")}:null;
    if(richBox){
      richBox.replaceChildren();
      if(prefill?.text)richBox.textContent=stripEmojis(prefill.text);
    }
  }
  applyEditorFormatClasses();
  updateEditorQuoteUI();

  const st=getAuth();
  const realUserName=getPublicLearnerName(st.profile,localProfile()||"לומד");
  const publishAsEl=$("editPublishAs");
  if(publishAsEl){
    const displayAs=(isEditingExisting&&e?.authorUid&&e.authorUid!==st.user?.uid)
      ? stripEmojis(e.authorName||realUserName)
      : realUserName;
    publishAsEl.textContent="יפורסם בשם: "+displayAs;
  }

  const subWrap=$("editSubKindWrap");
  const showSub=(panelTab==="h"&&!isReplyMode);
  if(subWrap){
    subWrap.hidden=!showSub;
    if(showSub){
      const val=mode==="edit"?(e.subKind||"chidush"):(hFilter==="article"?"article":"chidush");
      const radio=subWrap.querySelector(`input[name="editSubKind"][value="${val}"]`);
      if(radio)radio.checked=true;
    }
  }

  $("editor").showModal();
  if(needSubject&&subjInput&&!subjInput.value){
    subjInput.focus();
  }else if(richBox){
    richBox.focus();
    updateToolbarActiveStates();
  }
}
$("editForm").onsubmit=async ev=>{
  ev.preventDefault();
  if(!editing)return;
  const st=getAuth();
  if(!st.signedIn){
    showToast("יש להתחבר עם גוגל כדי לשמור.");
    return;
  }
  const {mode,e,key,kind}=editing;
  const isReplyMode=(mode==="reply"||mode==="replyToReply"||mode==="editReply");
  const subjInput=$("editSubject");
  const subjectText=!isReplyMode?stripEmojis(subjInput?.value||"").trim():"";
  if(!isReplyMode&&!subjectText){
    showToast(kind==="q"?"נא להזין נושא לשאלה.":"נא להזין נושא לחידוש או למאמר.");
    subjInput?.focus();
    return;
  }

  const richBox=$("editRichText");
  const safeFrag=richBox?sanitizeDomToSafeFragment(richBox):document.createDocumentFragment();
  const {html,text}=serializeSafeFragment(safeFrag);
  if(!text){
    showToast("נא לכתוב תוכן לפני השמירה.");
    richBox?.focus();
    return;
  }
  const subChecked=document.querySelector('input[name="editSubKind"]:checked');
  const resolvedCoords=resolveEntryCoords({
    unitKey:key,
    partId:editing.partId||active?.part?.id||"",
    chapter:editing.chapter||active?.chapter||1,
    verse:editing.verse||active?.verse||1
  });
  const payload={
    unitKey:resolvedCoords.unitKey,
    refLabel:editing.refLabel||(active?refName(active):"")||formatEntryRefShort(resolvedCoords),
    partId:resolvedCoords.partId,
    chapter:resolvedCoords.chapter,
    verse:resolvedCoords.verse,
    kind,
    subKind:(kind==="h"&&!isReplyMode)?(subChecked?subChecked.value:"chidush"):"",
    title:subjectText,
    text,
    html,
    format:{font:"normal",size:2},
    existingAuthorUid:e?.authorUid||"",
    quote:(editorQuote&&editorQuote.text)?{text:stripEmojis(editorQuote.text),author:stripEmojis(editorQuote.author||"")}:null
  };

  const submitBtn=$("editForm").querySelector('button[type="submit"]');
  if(submitBtn)submitBtn.disabled=true;
  try{
    if(mode==="edit"){
      await CloudService.updateEntryContent(e.id,payload);
      showToast("הרשומה עודכנה.");
    }else if(mode==="editReply"){
      await CloudService.updateReplyContent(e.id,payload);
      showToast(kind==="q"?"התשובה עודכנה.":"התגובה עודכנה.");
    }else if(mode==="replyToReply"){
      const res=await CloudService.createReply(e.parentEntry,payload,e.targetReply);
      if(e.parentEntry?.id){
        revealedQuestions.add(e.parentEntry.id);
        expandedQuestionIds.add(e.parentEntry.id);
      }
      showToast(res.status==="pending"
        ? "התגובה נשלחה וממתינה לאישור משיב או מנהל בית המדרש."
        : "התגובה פורסמה בענף התשובה.");
    }else if(mode==="reply"){
      const res=await CloudService.createReply(e,payload);
      if(e.id){
        revealedQuestions.add(e.id);
        if(kind==="q")expandedQuestionIds.add(e.id);
        else expandedChidushIds.add(e.id);
      }
      showToast(res.status==="pending"
        ? "התגובה נשלחה וממתינה לאישור משיב או מנהל בית המדרש."
        : "התגובה פורסמה.");
    }else{
      const res=await CloudService.createEntry(payload);
      if(kind==="q"){
        qFilter="regular";
        if(res?.id)expandedQuestionIds.add(res.id);
      }
      if(kind==="h"){
        if(hFilter!=="all")hFilter=payload.subKind||"chidush";
        if(res?.id)expandedChidushIds.add(res.id);
      }
      showToast(res.status==="pending"
        ? "ההודעה נשלחה וממתינה לאישור משיב או מנהל בית המדרש."
        : "פורסם בבית המדרש.");
    }
    $("editor").close();
    updatePanel();
  }catch(err){
    showToast(err?.message||"השמירה בענן לא הצליחה. בדקו חיבור לאינטרנט וכללי אבטחה.");
  }finally{
    if(submitBtn)submitBtn.disabled=false;
  }
};
function render(keepScroll=false){
  let info;try{info=locationInfo();}catch{info={view:"home"};}
  document.body?.classList.toggle("welcoming",info.view==="welcome");
  if(info.view==="loading"){
    active=null;lastView="";focusMode=false;
    const w=node("div","wrap");
    const label=info.part.labels?.[info.chapter-1]||("פרק "+heb(info.chapter));
    w.append(node("p","sub","טוען את "+info.part.name+" · "+label+"…"));
    $("app").replaceChildren(w);
    loadChapterSmart(info.part,info.chapter).then(()=>render()).catch(()=>{
      const cur=locationInfo();
      if(cur.view==="loading"&&cur.part.id===info.part.id&&cur.chapter===info.chapter){
        w.replaceChildren(
          node("p","empty","לא ניתן לטעון כרגע את "+info.part.name+" מספריא. בדקו את החיבור לאינטרנט ונסו שוב."),
          button("ניסיון נוסף","outline",()=>render())
        );
      }
    });
    return;
  }
  const viewKey=info.view==="read"?["read",info.part.id,info.chapter].join("/"):info.view;
  const same=viewKey===lastView;
  if(info.view==="read"){
    if(!same){
      focusMode=false;
      readingOpenVerse=0;
      // בטלפון בלבד: פתיחה נקייה רק עם המקור (אלא אם הגענו מקישור ישיר לדיון/התראה או הערה)
      mobileSheetOpen=Boolean(info.focusId||info.privateNotes);
    }else if(info.focusId){
      mobileSheetOpen=true;
    }
    if(info.hasExplicitVerse&&info.verse>0)panelClosed=false;
    if(info.focusId||info.discussion||info.innovations||info.privateNotes||info.isDafYomiRoute){
      if(readingMode)setReadingMode(false);
    }
    if(info.focusId)pendingFocusItemId=info.focusId;
    if(!same||keepScroll){$("app").replaceChildren(reader(info));}
    if(info.commentary)panelTab="c";
    else if(info.innovations)panelTab="h";
    else if(info.discussion)panelTab="q";
    else if(info.privateNotes)panelTab="n";
    else if(!same&&!panelTab)panelTab="c";
    active=info;updatePanel();
    if(info.hasExplicitVerse&&info.verse>1&&!focusMode){
      const sel=document.querySelector(`.verse-unit[data-verse="${info.verse}"]`);
      if(sel&&!same)setTimeout(()=>sel.scrollIntoView({behavior:"smooth",block:"center"}),40);
    }
    try{localStorage.setItem("bm-recent",JSON.stringify({id:info.part.id,chapter:info.chapter}));}catch{}
  }else{
    active=null;focusMode=false;mobileSheetOpen=false;
    removeMobileStudyChrome();
    const content=info.view==="welcome"
      ? welcomePage()
      : info.view==="personal"
        ? personalAreaPage(info.personalTab)
        : info.view==="tanakh"
          ? collection()
          : ["gemara","yerushalmi","mishnah","later"].includes(info.view)
            ? otherCollection(info.view)
            : home();
    $("app").replaceChildren(content);
  }
  lastView=viewKey;
  if(!same&&!keepScroll)window.scrollTo(0,0);
}

/* ===================================================
   EVENT WIRING
   =================================================== */
$("themeToggleBtn")?.addEventListener("click",toggleWarmNightTheme);
syncThemeButtons();
$("libraryMenu").onclick=libraryPicker;
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$("pickerBody").addEventListener("click",ev=>{if(ev.target.closest("a")){panelClosed=false;$("picker").close();}});

const globalSearchInput=$("globalSearch");
let searchTimer=null;
if(globalSearchInput){
  globalSearchInput.addEventListener("input",()=>{
    clearTimeout(searchTimer);
    searchTimer=setTimeout(runGlobalSearch,90);
  });
  globalSearchInput.addEventListener("focus",()=>{
    if(globalSearchInput.value.trim())runGlobalSearch();
  });
  globalSearchInput.addEventListener("keydown",ev=>{
    if(ev.key==="Enter"){
      const first=$("searchResults")?.querySelector(".search-item, .search-book-chip");
      if(first){ev.preventDefault();first.click();location.hash=first.getAttribute("href");}
    }else if(ev.key==="Escape"){
      closeSearchResults();globalSearchInput.blur();
    }
  });
}
$("searchClear")?.addEventListener("click",()=>{
  if(globalSearchInput){globalSearchInput.value="";globalSearchInput.focus();}
  closeSearchResults();
  $("searchClear").hidden=true;
});
document.addEventListener("click",ev=>{
  if(!ev.target.closest("#searchBox"))closeSearchResults();
  if(!ev.target.closest(".notif-wrap"))closeNotifDropdown();
  if(!ev.target.closest("#quotePopover")&&!ev.target.closest(".commentary-body"))hideQuotePopover();
});
document.addEventListener("mouseup",ev=>{
  if(ev.target.closest("#quotePopover"))return;
  setTimeout(checkCommentarySelection,10);
});
document.addEventListener("keyup",ev=>{
  if(ev.key==="Shift"||ev.key.startsWith("Arrow"))setTimeout(checkCommentarySelection,10);
});
window.addEventListener("scroll",()=>hideQuotePopover(),{passive:true,capture:true});

$("quoteAskBtn")?.addEventListener("click",()=>{
  if(!pendingQuoteSelection||!active)return;
  const {quote,commentatorName}=pendingQuoteSelection;
  hideQuotePopover();
  window.getSelection?.()?.removeAllRanges?.();
  const shortAuthor=stripEmojis(String(commentatorName||"").split(" על ")[0].trim());
  panelTab="q";
  qFilter="regular";
  updatePanel();
  openEditorWithRules("new",null,{
    quote:{text:stripEmojis(quote),author:shortAuthor}
  });
});

/* ---------- Formatting Toolbar & Live Emoji Blocking ---------- */
$("removeEditQuote")?.addEventListener("click",()=>{
  editorQuote=null;
  updateEditorQuoteUI();
});
$("editFont")?.addEventListener("mousedown",()=>captureEditorSelection());
$("editFont")?.addEventListener("focus",()=>captureEditorSelection());
$("editFont")?.addEventListener("change",ev=>{
  const val=ev.target.value;
  if(ALLOWED_FONTS.has(val)){
    applyInlineFontFamily(val);
  }
});
$("fmtIncSize")?.addEventListener("mousedown",ev=>ev.preventDefault());
$("fmtIncSize")?.addEventListener("click",()=>{
  applyInlineFontSize(clampSizeLevel(editorFormat.size+1));
});
$("fmtDecSize")?.addEventListener("mousedown",ev=>ev.preventDefault());
$("fmtDecSize")?.addEventListener("click",()=>{
  applyInlineFontSize(clampSizeLevel(editorFormat.size-1));
});
for(const [btnId,cmd] of [["fmtBold","bold"],["fmtUnderline","underline"]]){
  const b=$(btnId);
  if(!b)continue;
  b.addEventListener("mousedown",ev=>ev.preventDefault());
  b.addEventListener("click",()=>{
    $("editRichText")?.focus();
    try{document.execCommand(cmd,false,null);}catch{}
    updateToolbarActiveStates();
  });
}

/* ---------- First-Time Onboarding Name & Rules Setup + Chat Dialog Events ---------- */
$("onboardingDialog")?.addEventListener("cancel",ev=>{
  if(getAuth().needsNameSetup)ev.preventDefault();
});
$("onboardingName")?.addEventListener("input",ev=>{
  const clean=stripEmojis(ev.target.value);
  if(clean!==ev.target.value)ev.target.value=clean;
  syncOnboardingSubmitState();
});
$("onboardingAgree")?.addEventListener("change",()=>{
  syncOnboardingSubmitState();
});
$("onboardingForm")?.addEventListener("submit",async ev=>{
  ev.preventDefault();
  const nInp=$("onboardingName");
  const agreeChk=$("onboardingAgree");
  const chosen=stripEmojis(nInp?.value||"").trim();
  if(chosen.length<2){
    showToast("נא לבחור שם או כינוי תורני (לפחות שתי אותיות).");
    nInp?.focus();
    syncOnboardingSubmitState();
    return;
  }
  if(!agreeChk?.checked){
    showToast("יש לסמן אישור לכללי בית המדרש לפני הכניסה.");
    agreeChk?.focus();
    syncOnboardingSubmitState();
    return;
  }
  const btn=$("onboardingSubmitBtn")||$("onboardingForm").querySelector('button[type="submit"]');
  if(btn)btn.disabled=true;
  try{
    await CloudService.completeInitialNameSetup(chosen,chosen,true);
    try{
      localStorage.setItem(RULES_KEY,"1");
      localStorage.setItem(RULES_DATE_KEY,new Date().toISOString());
    }catch{}
    $("onboardingDialog")?.close();
    showToast("ברוך הבא לבית המדרש, "+chosen+"!");
  }catch(err){
    showToast(err?.message||"שמירת הפרטים לא הצליחה.");
    syncOnboardingSubmitState();
  }
});

$("chatNewBtn")?.addEventListener("click",()=>{
  if(activeChatState.pickerOpen){
    activeChatState.pickerOpen=false;
    renderChatListPane();
  }else{
    openNewChatPicker();
  }
});
$("chatDialog")?.addEventListener("close",()=>{
  stopActiveChatSubscription();
  activeChatState.pickerOpen=false;
});

const richEditorEl=$("editRichText");
if(richEditorEl){
  richEditorEl.addEventListener("paste",ev=>{
    ev.preventDefault();
    const raw=ev.clipboardData?.getData("text/plain")||"";
    const clean=stripEmojis(raw);
    if(clean!==raw)showToast("אימוג׳ים אינם מותרים באתר והוסרו אוטומטית.");
    try{document.execCommand("insertText",false,clean);}
    catch{richEditorEl.append(document.createTextNode(clean));}
  });
  richEditorEl.addEventListener("input",()=>{
    const rawTxt=richEditorEl.textContent||"";
    if(hasEmojis(rawTxt)){
      const cleanedFrag=sanitizeDomToSafeFragment(richEditorEl);
      richEditorEl.replaceChildren(cleanedFrag);
      showToast("אימוג׳ים אינם מותרים באתר והוסרו אוטומטית.");
    }
    updateToolbarActiveStates();
  });
  richEditorEl.addEventListener("keyup",updateToolbarActiveStates);
  richEditorEl.addEventListener("mouseup",updateToolbarActiveStates);
  document.addEventListener("selectionchange",()=>{
    if($("editor")?.open&&document.activeElement===richEditorEl){
      updateToolbarActiveStates();
    }
  });
}

for(const inputId of ["editSubject","reportText","profileName"]){
  const el=$(inputId);
  if(!el)continue;
  el.addEventListener("input",()=>{
    const v=el.value;
    const clean=stripEmojis(v);
    if(clean!==v){
      el.value=clean;
      showToast("אימוג׳ים אינם מותרים באתר והוסרו אוטומטית.");
    }
  });
}

$("reportForm")?.addEventListener("submit",async ev=>{
  ev.preventDefault();
  const text=stripEmojis($("reportText").value).trim();
  if(!text)return;
  const payload={
    text,
    context:pendingReportContext?.contextLabel||"",
    ref:pendingReportContext?.ref||"",
    meta:pendingReportContext?.meta||{}
  };
  try{
    if(typeof CloudService!=="undefined"&&CloudService.isReady()){
      await CloudService.submitReport(payload);
    }else{
      const list=JSON.parse(localStorage.getItem(REPORTS_KEY)||"[]");
      list.push({id:Date.now().toString(36),...payload,at:new Date().toISOString()});
      localStorage.setItem(REPORTS_KEY,JSON.stringify(list));
    }
    $("reportDialog").close();
    pendingReportContext=null;
    showToast("תודה, הדיווח נשלח למנהל בית המדרש.");
  }catch(err){
    showToast(err?.message||"שליחת הדיווח לא הצליחה.");
  }
});

$("openRulesMenuBtn")?.addEventListener("click",()=>{
  pendingAfterRules=null;
  openRulesDialogModal(false);
});

$("acceptRulesBtn")?.addEventListener("click",()=>{
  if(typeof pendingAfterRules==="function"){
    try{
      localStorage.setItem(RULES_KEY,"1");
      localStorage.setItem(RULES_DATE_KEY,new Date().toISOString());
    }catch{}
  }
  $("rulesDialog").close();
  const fn=pendingAfterRules;
  pendingAfterRules=null;
  if(typeof fn==="function")fn();
});

document.addEventListener("keydown",ev=>{
  if(ev.key==="Escape"){
    hideQuotePopover();
    closeNotifDropdown();
    const box=$("searchResults");
    if(box&&!box.hidden){closeSearchResults();return;}
    if(focusMode&&!document.querySelector("dialog[open]")){exitFocusMode();}
  }
});

let lastWasMobileViewport=isMobileViewport();
window.addEventListener("resize",()=>{
  const nowMob=isMobileViewport();
  if(nowMob!==lastWasMobileViewport){
    lastWasMobileViewport=nowMob;
    if(active?.view==="read")updatePanel();
    else removeMobileStudyChrome();
  }
});
window.addEventListener("hashchange",()=>render());
if(typeof CloudService!=="undefined"){
  CloudService.init();
  CloudService.onAuthChange(()=>{
    renderAuthBar();
    checkAndOpenOnboarding();
    if(active?.view==="read"){
      updateReaderProgressButtons();
      refreshVersePrivateNoteMarks();
      updatePanel();
    }else if(lastView==="welcome"||lastView==="home"||lastView==="personal"){
      render(true);
    }
  });
  CloudService.onPrivateNotesChange(()=>{
    refreshVersePrivateNoteMarks();
    const notesTotal=String(CloudService.getAllPrivateNotes().length);
    const nStat=$("personalNotesTotalStat");
    if(nStat)nStat.textContent=notesTotal;
    const npStat=$("personalPageNotesTotalStat");
    if(npStat)npStat.textContent=notesTotal;
    if($("learnerCardDialog")?.open&&personalAreaState.tab==="notes"){
      const tb=$("personalTabBody");
      if(tb)renderPersonalNotesTab(tb,false);
    }
    if(lastView==="personal"&&personalAreaState.tab==="notes"){
      const ptb=$("personalPageTabBody");
      if(ptb)renderPersonalNotesTab(ptb,true);
    }
    if(active?.view==="read"&&panelTab==="n"&&!document.querySelector(".private-note-form")){
      updatePanel();
    }
  });
  CloudService.onMyActivityChange(()=>{
    refreshVersePrivateNoteMarks();
  });
  CloudService.onProgressChange(prog=>{
    if(lastView==="home")refreshHomeAnchors();
    if(active?.view==="read")updateReaderProgressButtons();
    const totalStr=String(countTrackerTotals(prog).allDone);
    const statEl=$("personalTrackerTotalStat");
    if(statEl)statEl.textContent=totalStr;
    const pageStatEl=$("personalPageTrackerTotalStat");
    if(pageStatEl)pageStatEl.textContent=totalStr;
    if($("learnerCardDialog")?.open&&personalAreaState.tab==="tracker"){
      const tb=$("personalTabBody");
      if(tb)renderPersonalTrackerTab(tb);
    }
    if(lastView==="personal"&&personalAreaState.tab==="tracker"){
      const ptb=$("personalPageTabBody");
      if(ptb)renderPersonalTrackerTab(ptb);
    }
  });
  CloudService.onNotificationsChange(data=>{
    notificationsData=data;
    renderAuthBar();
    syncReadNotificationsForCurrentView();
  });
  CloudService.onChatsChange(data=>{
    chatsData=data;
    renderAuthBar();
    if($("chatDialog")?.open){
      renderChatListPane();
    }
  });
  CloudService.onPendingChange(data=>{
    pendingModData=data;
    renderAuthBar();
    if($("adminDialog")?.open&&(adminActiveTab==="names"||adminActiveTab==="requests"||(adminActiveTab==="pending"&&adminModSubTab==="pending"))){
      renderAdminDialogContent();
    }
  });
}
hydrateSharedRulesContent();
renderAuthBar();
initializeWelcome();
render();
