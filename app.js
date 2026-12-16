const KEY='ddf-data-v1';
const $=id=>document.getElementById(id);
let db=JSON.parse(localStorage.getItem(KEY)||'{"draws":[],"evaluations":[]}');
const saveDB=()=>localStorage.setItem(KEY,JSON.stringify(db));
const today=()=>new Date().toLocaleDateString('en-CA');
$('date').value=today();
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x===b));['results','discard','stats'].forEach(id=>$(id).classList.toggle('hidden',id!==b.dataset.tab));if(b.dataset.tab==='stats')renderStats();}));
function addDraw(date,draw,result){result=String(result).trim();if(!/^\d{3}$/.test(result))return false;if(db.draws.some(x=>x.date===date&&x.draw===draw&&x.result===result))return false;db.draws.push({date,draw,result,created:Date.now()});db.draws.sort((a,b)=>(a.date+a.draw).localeCompare(b.date+b.draw));saveDB();return true;}
$('save').onclick=()=>{const ok=addDraw($('date').value,$('draw').value,$('result').value);$('result').value='';renderRecent();alert(ok?'Resultado guardado.':'Revisa la fecha y las tres cifras; puede estar repetido.');};
$('import').onclick=()=>{let count=0;for(const line of $('bulk').value.split(/\n+/)){const p=line.trim().split(/[,;\s]+/);if(p.length>=3&&addDraw(p[0],p[1].toLowerCase().startsWith('n')?'noche':'tarde',p[2]))count++;}renderRecent();alert('Se importaron '+count+' resultados válidos.');};
function renderRecent(){const a=[...db.draws].reverse().slice(0,12);$('recent').innerHTML=a.length?a.map(x=>'<div>'+x.date+' · '+(x.draw==='tarde'?'Tarde':'Noche')+' · <b class="gold">'+x.result+'</b></div>').join(''):'Todavía no hay resultados.';}
function decena(n){return Number(n);}function terminal(n){return Number(n)%10;}
function calc(history){let ds=Array(10).fill(0),ts=Array(10).fill(0);history.forEach(x=>{ds[decena(x.result[1])]++;ts[terminal(x.result[2])]++;});let recent=history.slice(-20);let rd=Array(10).fill(0),rt=Array(10).fill(0);recent.forEach(x=>{rd[decena(x.result[1])]++;rt[terminal(x.result[2])]++;});const rank=(all,rec)=>Array.from({length:10},(_,i)=>i).sort((a,b)=>(all[a]*0.6+rec[a]*0.4)-(all[b]*0.6+rec[b]*0.4)||a-b).slice(0,7);return {decenas:rank(ds,rd),terminales:rank(ts,rt),count:history.length};}
$('generate').onclick=()=>{const src=$('source').value;const history=db.draws.filter(x=>x.draw===src);if(history.length<5){$('output').textContent='Necesitamos al menos 5 resultados históricos de ese horario para generar un análisis inicial. Guarda o importa resultados.';return;}const c=calc(history);const target=src==='tarde'?'Noche · 9:45 PM':'Tarde · 1:30 PM del día siguiente';const id=Date.now();db.evaluations.push({id,source:src,target,decenas:c.decenas,terminales:c.terminales,historyCount:c.count,status:'pendiente'});saveDB();$('output').innerHTML='<div>Próximo horario: <b>'+target+'</b></div><p>Decenas descartadas</p><div class="numbers">'+c.decenas.map(n=>String(n).padStart(2,'0')).join(' · ')+'</div><p>Terminales descartados</p><div class="numbers">'+c.terminales.join(' · ')+'</div><p class="muted">Base analizada: '+c.count+' resultados. Los dígitos se ordenan por menor frecuencia histórica y reciente combinada (60% histórica, 40% últimos 20).</p><label>Al conocer el próximo resultado, introdúcelo para evaluar el descarte</label><input id="evalResult" inputmode="numeric" maxlength="3" placeholder="Resultado Pick 3"><button class="btn primary" style="width:100%;margin-top:8px" id="check">Evaluar descarte</button>'; $('check').onclick=()=>evaluate(id,$('evalResult').value);};
function evaluate(id,r){if(!/^\d{3}$/.test(r)){alert('Escribe las tres cifras del resultado.');return;}const e=db.evaluations.find(x=>x.id===id);if(!e||e.status!=='pendiente'){alert('Esta evaluación ya fue completada.');return;}const d=decena(r[1]),t=terminal(r[2]);e.result=r;e.actualDecena=d;e.actualTerminal=t;e.decenaHit=!e.decenas.includes(d);e.terminalHit=!e.terminales.includes(t);e.status='evaluada';addDraw(today(),e.target.startsWith('Noche')?'noche':'tarde',r);saveDB();$('output').innerHTML='<p>Resultado: <b class="gold">'+r+'</b></p><p>Decena '+d+': '+(e.decenaHit?'<span class="ok">descarte acertado</span>':'<span class="danger">apareció en los descartes</span>')+'</p><p>Terminal '+t+': '+(e.terminalHit?'<span class="ok">descarte acertado</span>':'<span class="danger">apareció en los descartes</span>')+'</p>';renderRecent();renderStats();}
function rankLeast(history,kind,mode){
 const values=history.map(x=>kind==='decenas'?Number(x.result[1]):Number(x.result[2]));
 const counts=Array(10).fill(0);values.forEach(n=>counts[n]++);
 let score=counts;
 if(mode==='60/40'){
  const recent=values.slice(-20),rc=Array(10).fill(0);recent.forEach(n=>rc[n]++);
  score=counts.map((n,i)=>n*0.6+rc[i]*0.4);
 }else if(mode==='ausencia'){
  score=Array(10).fill(0).map((_,i)=>{const at=values.lastIndexOf(i);return at<0?-history.length:-(values.length-1-at);});
 }
 return Array.from({length:10},(_,i)=>i).sort((a,b)=>score[a]-score[b]||a-b).slice(0,7);
}
function backtest(){
 const all=[...db.draws].filter(x=>/^\\d{4}-\\d{2}-\\d{2}$/.test(x.date)&&/^\\d{3}$/.test(x.result)).sort((a,b)=>a.date.localeCompare(b.date)||(a.draw==='tarde'?-1:1));
 if(!all.length)return {month:'',methods:[],total:0};
 const month=all[all.length-1].date.slice(0,7);
 const modes=['Últimos 5','Últimos 10','Últimos 20','Últimos 30','Últimos 50','Todo el historial','Combinado 60/40','Mayor ausencia'];
 const config=[5,10,20,30,50,'all','60/40','ausencia'];
 const stats=config.map((m,i)=>({name:modes[i],d:0,df:0,t:0,tf:0,n:0}));
 let total=0;
 for(const target of all.filter(x=>x.date.slice(0,7)===month)){
  const source=target.draw==='noche'?'tarde':'noche';
  const prior=all.filter(x=>x.draw===source&&(x.date<target.date||(x.date===target.date&&source==='tarde'&&target.draw==='noche')));
  if(prior.length<10)continue;
  total++;
  config.forEach((mode,i)=>{
   const hist=mode==='all'||mode==='60/40'||mode==='ausencia'?prior:prior.slice(-mode);
   const ds=rankLeast(hist,'decenas',mode),ts=rankLeast(hist,'terminales',mode);
   const dh=!ds.includes(Number(target.result[1])),th=!ts.includes(Number(target.result[2]));
   if(dh)stats[i].d++;else stats[i].df++;
   if(th)stats[i].t++;else stats[i].tf++;
   stats[i].n++;
  });
 }
 return {month,methods:stats.filter(x=>x.n),total};
}
function renderStats(){
 const bt=backtest();
 if(!bt.total){$('statistics').innerHTML='Todavía no hay suficientes resultados ordenados para hacer una comprobación histórica. Se necesitan al menos 10 resultados del horario contrario antes de cada sorteo.';return;}
 const pct=(a,n)=>n?(100*a/n).toFixed(1):'0.0';
 const ranked=[...bt.methods].sort((a,b)=>Math.min(b.d/b.n,b.t/b.n)-Math.min(a.d/a.n,a.t/a.n));
 const best=ranked[0];
 const current=bt.methods.find(x=>x.name==='Combinado 60/40');
 const row=x=>'<div style="padding:10px 0;border-bottom:1px solid var(--line)"><b>'+x.name+'</b><br>Decenas: <span class="ok">'+x.d+' aciertos</span> / <span class="danger">'+x.df+' fallos</span> · '+pct(x.d,x.n)+'%<br>Terminales: <span class="ok">'+x.t+' aciertos</span> / <span class="danger">'+x.tf+' fallos</span> · '+pct(x.t,x.n)+'%</div>';
 $('statistics').innerHTML='<p>Mes analizado: <b class="gold">'+bt.month+'</b></p><p>Sorteos comprobados: <b>'+bt.total+'</b></p><h3 style="color:var(--gold)">Método con mejor equilibrio</h3>'+row(best)+(best.d>best.df&&best.t>best.tf?'<p class="ok"><b>En este mes superó los fallos en ambas categorías.</b></p>':'<p class="danger"><b>En este mes no superó los fallos en ambas categorías.</b></p>')+'<h3 style="color:var(--gold);margin-top:18px">Método actual (60/40)</h3>'+(current?row(current):'Sin datos suficientes')+'<details style="margin-top:12px"><summary>Ver todos los métodos probados</summary>'+ranked.map(row).join('')+'</details><p class="muted" style="margin-top:14px">Comprobación retrospectiva: cada sorteo se analiza usando únicamente resultados anteriores del horario contrario; nunca se usa el propio resultado para crear su descarte. Se requieren 10 resultados previos. Es una prueba histórica, no una garantía para sorteos futuros.</p>';
}
renderRecent();
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}
