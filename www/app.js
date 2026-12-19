const KEY='ddf-data-v1';
const $=id=>document.getElementById(id);
let db=JSON.parse(localStorage.getItem(KEY)||'{"draws":[],"evaluations":[]}');
const saveDB=()=>localStorage.setItem(KEY,JSON.stringify(db));
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
$('date').value=today();
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x===b));['results','discard','forecast','stats','backtest'].forEach(id=>$(id).classList.toggle('hidden',id!==b.dataset.tab));if(b.dataset.tab==='stats')renderStats();if(b.dataset.tab==='backtest')$('backtestOutput').textContent='Selecciona el horario y ejecuta la prueba.';}));
function addDraw(date,draw,result){result=String(result).trim();if(!/^\d{3}$/.test(result))return false;if(db.draws.some(x=>x.date===date&&x.draw===draw&&x.result===result))return false;db.draws.push({date,draw,result,created:Date.now()});db.draws.sort((a,b)=>(a.date+a.draw).localeCompare(b.date+b.draw));saveDB();return true;}
$('save').onclick=()=>{const ok=addDraw($('date').value,$('draw').value,$('result').value);$('result').value='';renderRecent();alert(ok?'Resultado guardado.':'Revisa la fecha y las tres cifras; puede estar repetido.');};
$('import').onclick=()=>{let tarde=0,noche=0,ignored=0;for(const line of $('bulk').value.split(/\n+/)){const s=line.trim();if(!s)continue;let m=s.match(/^(\d{4}-\d{2}-\d{2})\s*[·•|]\s*(\d{3})\b/);if(m){if(addDraw(m[1],'tarde',m[2]))tarde++;else ignored++;continue;}const p=s.split(/[,;\s]+/);if(p.length>=3&&/^\d{4}-\d{2}-\d{2}$/.test(p[0])&&/^(tarde|noche)$/i.test(p[1])&&/^\d{3}$/.test(p[2])){const draw=p[1].toLowerCase();if(addDraw(p[0],draw,p[2])){if(draw==='noche')noche++;else tarde++;}else ignored++;}else ignored++;}renderRecent();alert('Importación completada. Florida Tarde: '+tarde+' · Florida Noche: '+noche+'. Líneas repetidas o no reconocidas: '+ignored+'.');};

// COPIA DE SEGURIDAD: resultados, evaluaciones y fotografías locales.
function makeBackup(){
 const backup={app:'Descarte Dorado Florida',formatVersion:1,createdAt:new Date().toISOString(),data:db};
 const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='respaldo-descarte-dorado-'+today()+'.json';
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
 alert('Copia de seguridad creada. Busca el archivo JSON en Descargas y guárdalo en un lugar seguro.');
}
$('backupExport').onclick=makeBackup;
$('backupFile').onchange=async e=>{
 const file=e.target.files&&e.target.files[0];if(!file)return;
 try{
  const backup=JSON.parse(await file.text());
  if(!backup||backup.app!=='Descarte Dorado Florida'||backup.formatVersion!==1||!backup.data||!Array.isArray(backup.data.draws)||!Array.isArray(backup.data.evaluations))throw new Error('El archivo no tiene el formato de una copia válida de Descarte Dorado Florida.');
  if(!confirm('Se encontraron '+backup.data.draws.length+' resultados y '+backup.data.evaluations.length+' evaluaciones. Al restaurar, estos datos reemplazarán los datos actuales de esta instalación. ¿Deseas continuar?'))return;
  const oldDB=localStorage.getItem(KEY);
  try{
   localStorage.setItem(KEY,JSON.stringify(backup.data));
  }catch(err){
   if(oldDB===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,oldDB);
   throw err;
  }
  db=backup.data;renderRecent();renderStats();$('backtestOutput').textContent='Copia restaurada. Ejecuta la prueba histórica cuando quieras.';$('output').textContent='Copia restaurada.';$('forecastOutput').textContent='Copia restaurada. Genera un nuevo pronóstico cuando quieras.';
  alert('Copia restaurada correctamente: '+db.draws.length+' resultados y '+db.evaluations.length+' evaluaciones.');
 }catch(err){alert('No se pudo restaurar la copia: '+err.message);}
 finally{e.target.value='';}
};
function renderRecent(){const a=[...db.draws].reverse().slice(0,12);$('recent').innerHTML=a.length?a.map(x=>'<div>'+x.date+' · '+(x.draw==='tarde'?'Tarde':'Noche')+' · <b class="gold">'+x.result+'</b></div>').join(''):'Todavía no hay resultados.';}
function decena(n){return Number(n);}function terminal(n){return Number(n)%10;}
function rangeLabel(n){return String(n*10).padStart(2,'0')+' al '+String(n*10+9).padStart(2,'0');}
function calc(history,targetDraw){
 // Métodos fijos autorizados: cinco decenas y cinco terminales de descarte.
 // Día: decenas 2,3,5,6,7; terminales 0,1,3,6,7.
 // Noche: decenas 2,3,5,6,7; terminales 0,1,2,3,7.
 const methods={tarde:{decenas:[2,3,5,6,7],terminales:[0,1,3,6,7]},noche:{decenas:[2,3,5,6,7],terminales:[0,1,2,3,7]}};
 const selected=methods[targetDraw]||methods.tarde;
 const survivorsD=Array.from({length:10},(_,i)=>i).filter(i=>!selected.decenas.includes(i));
 const survivorsT=Array.from({length:10},(_,i)=>i).filter(i=>!selected.terminales.includes(i));
 return {decenas:selected.decenas.slice(),terminales:selected.terminales.slice(),survivorsD,survivorsT,count:history.length,method:targetDraw==='tarde'?'Método fijo Florida Día':'Método fijo Florida Noche'};
}
$('generate').onclick=()=>{const src=$('source').value;const history=db.draws.filter(x=>x.draw===src);if(history.length<5){$('output').textContent='Necesitamos al menos 5 resultados históricos de ese horario para generar un análisis inicial. Guarda o importa resultados.';return;}const targetDraw=src==='tarde'?'noche':'tarde';const c=calc(history,targetDraw);const discardD=c.decenas.slice(0,5);const discardT=c.terminales.slice(0,5);if(discardD.length!==5||discardT.length!==5){$('output').textContent='Error interno: el método no devolvió exactamente cinco decenas y cinco terminales. No se guardó el pronóstico.';return;}const target=src==='tarde'?'Noche · 9:45 PM':'Tarde · 1:30 PM del día siguiente';const id=Date.now();db.evaluations.push({id,source:src,target,decenas:discardD,terminales:discardT,historyCount:c.count,method:c.method,status:'pendiente'});saveDB();$('output').innerHTML='<div>Próximo horario: <b>'+target+'</b></div><p>Decenas descartadas (5)</p><div class="numbers">'+discardD.map(rangeLabel).join(' · ')+'</div><p>Terminales descartados (5)</p><div class="numbers">'+discardT.join(' · ')+'</div><p class="muted">Método de prueba: '+c.method+'. Base analizada: '+c.count+' resultados.</p><label>Al conocer el próximo resultado, introdúcelo para evaluar el descarte</label><input id="evalResult" inputmode="numeric" maxlength="3" placeholder="Resultado Pick 3"><button class="btn primary" style="width:100%;margin-top:8px" id="check">Evaluar descarte</button>'; $('check').onclick=()=>evaluate(id,$('evalResult').value);};
function evaluate(id,r){if(!/^\d{3}$/.test(r)){alert('Escribe las tres cifras del resultado.');return;}const e=db.evaluations.find(x=>x.id===id);if(!e||e.status!=='pendiente'){alert('Esta evaluación ya fue completada.');return;}const d=decena(r[1]),t=terminal(r[2]);e.result=r;e.actualDecena=d;e.actualTerminal=t;e.decenaHit=!e.decenas.includes(d);e.terminalHit=!e.terminales.includes(t);e.status='evaluada';addDraw(today(),e.target.startsWith('Noche')?'noche':'tarde',r);saveDB();$('output').innerHTML='<p>Resultado: <b class="gold">'+r+'</b></p><p>Decena '+d+': '+(e.decenaHit?'<span class="ok">descarte acertado</span>':'<span class="danger">apareció en los descartes</span>')+'</p><p>Terminal '+t+': '+(e.terminalHit?'<span class="ok">descarte acertado</span>':'<span class="danger">apareció en los descartes</span>')+'</p>';renderRecent();renderStats();}
function statsRank(history,kind,mode){
 const vals=history.map(x=>kind==='decenas'?Number(x.result[1]):Number(x.result[2]));
 const counts=Array(10).fill(0);vals.forEach(n=>counts[n]++);
 let scores=counts;
 if(typeof mode==='number'){
  scores=Array(10).fill(0);vals.slice(-mode).forEach(n=>scores[n]++);
 }else if(mode==='60/40'){
  const recent=vals.slice(-20),rc=Array(10).fill(0);recent.forEach(n=>rc[n]++);
  scores=counts.map((n,i)=>.6*n/history.length+.4*rc[i]/Math.max(1,recent.length));
 }else if(mode==='actual'){const sample=kind==='decenas'?vals.slice(-20):vals;scores=Array(10).fill(0);sample.forEach(n=>scores[n]++);
 }else if(mode==='ausencia'){
  scores=Array(10).fill(0).map((_,i)=>{const at=vals.lastIndexOf(i);return at<0?-vals.length:-(vals.length-1-at);});
 }
 return Array.from({length:10},(_,i)=>i).sort((a,b)=>scores[a]-scores[b]||a-b).slice(0,5);
}
function monthlyMethodTest(){
 const all=db.draws.filter(x=>/^\\d{4}-\\d{2}-\\d{2}$/.test(x.date)&&/^\\d{3}$/.test(x.result)).slice().sort((a,b)=>a.date.localeCompare(b.date)||(a.draw==='tarde'?-1:1));
 if(!all.length)return {month:'',rows:[],n:0};
 const month=all[all.length-1].date.slice(0,7),modes=[['Últimos 5',5],['Últimos 10',10],['Últimos 20',20],['Últimos 30',30],['Últimos 50',50],['Todo el historial','all'],['Frecuencia: últimos 20 decenas + todo terminales','actual'],['Mayor ausencia','ausencia']];
 const rows=modes.map(([name,mode])=>({name,mode,dh:0,df:0,th:0,tf:0,n:0}));
 for(const target of all.filter(x=>x.date.slice(0,7)===month)){
  const source=target.draw==='noche'?'tarde':'noche';
  const prior=all.filter(x=>x.draw===source&&(x.date<target.date||(x.date===target.date&&source==='tarde'&&target.draw==='noche')));
  if(prior.length<10)continue;
  rows.forEach(row=>{
   const hist=row.mode==='all'||row.mode==='60/40'||row.mode==='ausencia'?prior:prior.slice(-row.mode);
   const d=Number(target.result[1]),t=Number(target.result[2]);
   if(!statsRank(hist,'decenas',row.mode).includes(d))row.dh++;else row.df++;
   if(!statsRank(hist,'terminales',row.mode).includes(t))row.th++;else row.tf++;
   row.n++;
  });
 }
 return {month,rows:rows.filter(x=>x.n),n:rows.reduce((v,x)=>Math.max(v,x.n),0)};
}
function renderStats(){
 const tracked=db.evaluations.filter(x=>x.status==='evaluada'&&x.method);
 const groups=[...new Set(tracked.map(x=>x.method))].map(name=>({name,items:tracked.filter(x=>x.method===name)}));
 const pct=(v,n)=>n?(100*v/n).toFixed(1):'0.0';
 const trialHtml='<h3 style="color:var(--gold)">Seguimiento del método fijo 5x5</h3>'+(groups.length?groups.map(g=>{const n=g.items.length,dh=g.items.filter(x=>x.decenaHit).length,th=g.items.filter(x=>x.terminalHit).length,first=new Date(Math.min(...g.items.map(x=>x.id))).toLocaleDateString('es-ES');return '<div class="stat-card"><h3>'+g.name+'</h3><p class="muted">Evaluaciones: '+n+' · Desde: '+first+'</p><b>Decenas</b><p>'+dh+' aciertos / '+(n-dh)+' fallos · <b>'+pct(dh,n)+'%</b></p><b>Terminales</b><p>'+th+' aciertos / '+(n-th)+' fallos · <b>'+pct(th,n)+'%</b></p></div>';}).join(''):'<p class="muted">Todavía no hay evaluaciones completadas. Genera los descartes y pulsa «Evaluar descarte» cuando salga el resultado para alimentar esta prueba.</p>');
 const bt=monthlyMethodTest();
 if(!bt.n){$('statistics').innerHTML=trialHtml+'<p class="muted">Aún no hay suficientes resultados anteriores del horario contrario para la comparación mensual.</p>';return;}
 const ranked=bt.rows.slice().sort((a,b)=>Math.min(b.dh/b.n,b.th/b.n)-Math.min(a.dh/a.n,a.th/a.n));
 const best=ranked[0],current=bt.rows.find(x=>x.name==='Frecuencia: últimos 20 decenas + todo terminales');
 const card=x=>'<div class="stat-card"><h3>'+x.name+'</h3><b>Decenas</b><div class="big good">'+x.dh+'</div><div class="muted">Aciertos · '+x.df+' fallos</div><p><b>'+pct(x.dh,x.n)+'%</b></p><b>Terminales</b><div class="big good">'+x.th+'</div><div class="muted">Aciertos · '+x.tf+' fallos</div><p><b>'+pct(x.th,x.n)+'%</b></p></div>';
 $('statistics').innerHTML=trialHtml+'<p><b>Mes evaluado: '+bt.month+'</b> · '+bt.n+' sorteos comprobados</p><h3 style="color:var(--gold)">Mejor equilibrio del mes</h3>'+card(best)+(best.dh>best.df&&best.th>best.tf?'<p class="ok"><b>Superó los fallos en ambas categorías este mes.</b></p>':'<p class="danger"><b>No superó los fallos en ambas categorías este mes.</b></p>')+'<h3 style="color:var(--gold);margin-top:16px">Método histórico de referencia</h3>'+(current?card(current):'<p class="muted">Sin evaluaciones suficientes.</p>')+'<details style="margin-top:12px"><summary>Comparar todos los métodos</summary><div class="stat-cards" style="margin-top:10px">'+ranked.map(card).join('')+'</div></details><p class="muted" style="margin-top:14px">Prueba cronológica: cada resultado se compara con descartes calculados solo con resultados anteriores del horario contrario. Se requieren 10 resultados previos. Esta comparación es experimental y no garantiza sorteos futuros.</p>';
}
renderRecent();

const EXCEL_HISTORY_VERSION='excel-2010-2026-12-19-v4';
async function installExcelHistory(){
 const status=$('historyStatus');
 if(db.draws.length>=12165){localStorage.setItem('ddf-history-source',EXCEL_HISTORY_VERSION);if(status)status.textContent='Historial Excel instalado correctamente: '+db.draws.length.toLocaleString('es-ES')+' resultados. Se conservaron los datos locales.';return;}
 if(status)status.textContent='Comprobando e instalando el historial completo de Florida…';
 const historyUrl=new URL('./history-data.csv.gz',document.baseURI); const response=await fetch(historyUrl.href,{cache:'no-store'});
 if(!response.ok)throw new Error('El archivo comprimido del historial respondió HTTP '+response.status+'.');
 if(!('DecompressionStream' in window))throw new Error('Este navegador no admite descomprimir el historial. Actualiza Chrome e inténtalo otra vez.');
 const csv=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text();
 const imported=[];
 for(const line of csv.trim().split(/\r?\n+/)){
  const p=line.replace(/^\uFEFF/,'').split(',');
  if(p.length<3||!/^\d{4}-\d{2}-\d{2}$/.test((p[0]||'').trim())||!/^\d{3}$/.test((p[2]||'').trim()))continue;
  const draw=(p[1]||'').trim()==='D'?'tarde':(p[1]||'').trim()==='N'?'noche':null;
  if(draw)imported.push({date:p[0].trim(),draw,result:p[2].trim()});
 }
 if(!imported.length)throw new Error('El archivo se descargó, pero no contiene filas reconocibles. Revisa el formato del CSV.');
 const merged=new Map();
 for(const x of [...imported,...db.draws])merged.set(x.date+'|'+x.draw,{...x});
 db.draws=[...merged.values()];
 db.draws.sort((a,b)=>(a.date+a.draw).localeCompare(b.date+b.draw));
 saveDB();
 localStorage.setItem('ddf-history-source',EXCEL_HISTORY_VERSION);
 renderRecent();renderStats();
 const message='Historial histórico cargado correctamente: '+imported.length.toLocaleString('es-ES')+' sorteos importados. Se conservaron tus resultados y evaluaciones locales.';
 if(status)status.textContent=message;
 $('output').textContent=message;
 $('forecastOutput').textContent='Historial actualizado. Ya puedes generar un pronóstico.';
 $('backtestOutput').textContent='Historial Excel instalado. Ejecuta la prueba histórica.';
}
installExcelHistory().catch(err=>{console.error('No se pudo instalar el historial Excel:',err);const msg='No se pudo instalar el historial histórico: '+(err&&err.message?err.message:String(err));const status=$('historyStatus');if(status)status.textContent=msg;$('output').textContent=msg;});
window.addEventListener('online',()=>installExcelHistory().catch(()=>{}));

if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}


// PRUEBA HISTORICA: usa solo resultados previos a cada sorteo evaluado.
function runHistoricalTest(){
 const draw=$('backtestDraw').value,mode=$('backtestRange').value;
 const history=db.draws.filter(x=>x.draw===draw).slice().sort((a,b)=>a.date.localeCompare(b.date));
 const warmup=5;
 if(history.length<=warmup){$('backtestOutput').innerHTML='Hay '+history.length+' resultados de este horario. Se necesitan al menos '+(warmup+1)+' para realizar una primera evaluación retrospectiva.';return;}
 const start=mode==='100'?Math.max(warmup,history.length-100):warmup;
 let evaluated=0,decenaHits=0,terminalHits=0,details=[];
 for(let i=start;i<history.length;i++){const prediction=calc(history.slice(0,i),draw);const actual=history[i];const d=decena(actual.result[1]),t=terminal(actual.result[2]);const dh=!prediction.decenas.includes(d),th=!prediction.terminales.includes(t);evaluated++;if(dh)decenaHits++;if(th)terminalHits++;details.push({date:actual.date,result:actual.result,dh,th});}
 const pct=n=>(100*n/evaluated).toFixed(1),label=draw==='tarde'?'TARDE · 1:30 PM':'NOCHE · 9:45 PM',range=mode==='100'?'Últimos 100 sorteos disponibles':'Todo el historial disponible';
 $('backtestOutput').innerHTML='<p><b>FLORIDA '+label+'</b></p><p>'+range+' · Resultados disponibles: <b>'+history.length+'</b> · Sorteos evaluados: <b>'+evaluated+'</b></p><div class="stat-cards"><div class="stat-card"><h3>Decenas</h3><div class="big good">'+decenaHits+'</div><div class="muted">Aciertos</div><div class="big bad">'+(evaluated-decenaHits)+'</div><div class="muted">Fallos</div><p><b>'+pct(decenaHits)+'%</b> de acierto</p><p class="muted">Referencia teórica aleatoria: 50%</p></div><div class="stat-card"><h3>Terminales</h3><div class="big good">'+terminalHits+'</div><div class="muted">Aciertos</div><div class="big bad">'+(evaluated-terminalHits)+'</div><div class="muted">Fallos</div><p><b>'+pct(terminalHits)+'%</b> de acierto</p><p class="muted">Referencia teórica aleatoria: 50%</p></div></div><p class="muted">Cada pronóstico se calcula únicamente con los resultados anteriores a ese sorteo. Método fijo de cinco descartes por posición, según el horario evaluado. Los primeros cinco resultados sirven como base inicial y no se evalúan. La prueba retrospectiva no garantiza resultados futuros.</p><details><summary>Ver sorteos evaluados</summary><div>'+details.map(x=>'<p>'+x.date+' · '+x.result+' · Decena: '+(x.dh?'acierto':'fallo')+' · Terminal: '+(x.th?'acierto':'fallo')+'</p>').join('')+'</div></details>';
}
$('runBacktest').onclick=runHistoricalTest;



$('compareMethods').addEventListener('click',function(){const out=$('backtestOutput');out.textContent='Calculando la comparación con el historial de Florida…';try{compareDiscardMethods();}catch(error){out.textContent='Error al comparar: '+(error&&error.message?error.message:String(error));console.error('Comparación de métodos:',error);}});
function compareDiscardMethods(){
 const draw=$('backtestDraw').value;
 const history=db.draws.filter(x=>x.draw===draw).slice().sort((a,b)=>a.date.localeCompare(b.date));
 const warmup=100;
 if(history.length<=warmup){$('backtestOutput').innerHTML='Se necesitan más de 100 resultados de este horario para comparar los métodos en las mismas condiciones.';return;}
 const methods=[{name:'Método fijo autorizado 5x5',fixed:true},{name:'Frecuencia últimos 5',dWindow:5,tWindow:5},{name:'Frecuencia últimos 20',dWindow:20,tWindow:20},{name:'Frecuencia últimos 50',dWindow:50,tWindow:50},{name:'Frecuencia últimos 100',dWindow:100,tWindow:100},{name:'Frecuencia todo el historial',dWindow:'all',tWindow:'all'}];
 const fixed={tarde:{decenas:[2,3,5,6,7],terminales:[0,1,3,6,7]},noche:{decenas:[2,3,5,6,7],terminales:[0,1,2,3,7]}};
 const results=methods.map(m=>({...m,dh:0,th:0,n:0}));
 const rank5=(arr,pos)=>{const counts=Array(10).fill(0);arr.forEach(x=>counts[Number(x.result[pos])]++);return Array.from({length:10},(_,i)=>i).sort((x,y)=>counts[x]-counts[y]||x-y).slice(0,5);};
 for(let i=warmup;i<history.length;i++){const prior=history.slice(0,i),actual=history[i],d=Number(actual.result[1]),t=Number(actual.result[2]);for(const m of results){const dset=m.fixed?fixed[draw].decenas:rank5(m.dWindow==='all'?prior:prior.slice(-m.dWindow),1);const tset=m.fixed?fixed[draw].terminales:rank5(m.tWindow==='all'?prior:prior.slice(-m.tWindow),2);if(!dset.includes(d))m.dh++;if(!tset.includes(t))m.th++;m.n++;}}
 const pct=(v,n)=>(100*v/n).toFixed(2),label=draw==='tarde'?'TARDE · 1:30 PM':'NOCHE · 9:45 PM';
 const rows=results.map(m=>'<tr><td>'+m.name+'</td><td><b>'+pct(m.dh,m.n)+'%</b><br><small>'+m.dh+' aciertos / '+(m.n-m.dh)+' fallos</small></td><td><b>'+pct(m.th,m.n)+'%</b><br><small>'+m.th+' aciertos / '+(m.n-m.th)+' fallos</small></td></tr>').join('');
 $('backtestOutput').innerHTML='<p><b>COMPARACIÓN DE MÉTODOS · FLORIDA '+label+'</b></p><p>Prueba común: '+results[0].n.toLocaleString('es-ES')+' sorteos evaluados después de los primeros 100 resultados. Cada método usa solo datos anteriores a cada sorteo.</p><div style="overflow-x:auto"><table><thead><tr><th>Método</th><th>Decenas</th><th>Terminales</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="muted">Referencia aleatoria: 50% de acierto en cada categoría al descartar cinco de diez cifras. El método fijo utiliza exactamente las selecciones autorizadas para Día o Noche. Las comparaciones son retrospectivas y no garantizan resultados futuros.</p>';
}
// PRONÓSTICO FLORIDA: combina 5 decenas supervivientes x 5 terminales supervivientes.
let currentForecast=null;
function datePlus(date,days){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+days);return d.toISOString().slice(0,10);}
function makeForecast(){const src=$('forecastSource').value,history=db.draws.filter(x=>x.draw===src);if(history.length<5){$('forecastOutput').textContent='Necesitamos al menos 5 resultados de ese horario. Guarda o importa resultados primero.';return;}const targetDraw=src==='tarde'?'noche':'tarde';const c=calc(history,targetDraw);const nums=c.survivorsD.flatMap(d=>c.survivorsT.map(t=>String(d)+String(t)));const target=src==='tarde'?'NOCHE':'TARDE';const time=src==='tarde'?'9:45 PM':'1:30 PM';const date=src==='tarde'?today():datePlus(today(),1);currentForecast={nums,target,time,date,decenas:c.survivorsD,terminales:c.survivorsT,discardDecenas:c.decenas,discardTerminales:c.terminales};$('forecastOutput').innerHTML='<p><b>'+target+' · '+time+'</b> · '+date+'</p><p>Decenas que quedan: <span class="gold">'+c.survivorsD.map(rangeLabel).join(' · ')+'</span></p><p>Terminales que quedan: <span class="gold">'+c.survivorsT.join(' · ')+'</span></p><div class="forecast-grid">'+nums.map(n=>'<span>'+n+'</span>').join('')+'</div><p class="muted">Método aplicado: '+c.method+'. Cruce de las 5 decenas restantes con los 5 terminales restantes: 25 números. Base: '+c.count+' resultados del horario de referencia.</p>';}
$('makeForecast').onclick=makeForecast;
function roundedRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
let pendingPosterFile=null;let pendingPosterUrl=null;
function createPoster(){
 if(!currentForecast||!Array.isArray(currentForecast.nums)||currentForecast.nums.length!==25){alert('Primero genera un pronóstico válido de exactamente 25 números.');return;}
 const status=$('posterShareStatus');
 status.textContent='Preparando la plantilla…';
 const template=new Image();
 template.onload=()=>{
  const canvas=document.createElement('canvas');canvas.width=template.naturalWidth;canvas.height=template.naturalHeight;
  const ctx=canvas.getContext('2d');ctx.drawImage(template,0,0);
  // Plantilla limpia 1404 x 1536. Coordenadas medidas sobre los centros reales.
  // No se borra ni se cubre ninguna parte del diseño original.
  // Coordenadas medidas sobre el archivo real: 1199 x 1312 píxeles.
  // Centros de las cinco columnas y cinco filas de la cuadrícula.
  const cellX=[554,694,835,975,1116],cellY=[745,829,913,997,1081];
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.strokeStyle='#090909';ctx.lineWidth=2.5;
  ctx.font='bold 39px Georgia, "Times New Roman", serif';
  currentForecast.nums.forEach((n,i)=>{const row=Math.floor(i/5),col=i%5;const label=String(n).padStart(2,'0');ctx.strokeText(label,cellX[col],cellY[row]);ctx.fillText(label,cellX[col],cellY[row]);});
  const dateParts=String(currentForecast.date||'').match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  const dateLabel=dateParts?dateParts[3]+'/'+dateParts[2]+'/'+dateParts[1]:String(currentForecast.date||'').replaceAll('-','/');
  ctx.font='bold 36px Georgia, "Times New Roman", serif';ctx.lineWidth=2.5;ctx.strokeText(dateLabel,903,490,390);ctx.fillText(dateLabel,903,490,390);
  // Cinco descartes centrados en la zona libre de cada recuadro.
  const drawValues=(values,centers,y,formatter)=>{ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.strokeStyle='#090909';ctx.lineWidth=2;ctx.font='900 25px Arial Black, Arial, sans-serif';values.slice(0,5).forEach((v,i)=>{const label=formatter(v);ctx.strokeText(label,centers[i],y);ctx.fillText(label,centers[i],y);});ctx.restore();};
  drawValues(currentForecast.discardDecenas||[],[650,700,750,800,850],602,v=>String(Number(v)*10).padStart(2,'0'));
  drawValues(currentForecast.discardTerminales||[],[995,1032,1069,1106,1143],602,v=>String(v));
  // Firma centrada en la cinta inferior dorada.
  ctx.font='italic bold 36px Georgia, "Times New Roman", serif';ctx.fillStyle='#4a2100';ctx.strokeStyle='#f8d77b';ctx.lineWidth=1.2;
  ctx.strokeText('MENTE MAESTRA',775,1207);ctx.fillText('MENTE MAESTRA',775,1207);
  ctx.restore();
  canvas.toBlob(async blob=>{
   if(!blob){status.textContent='No se pudo crear la imagen.';return;}
   const fileName='mentes-maestras-florida-'+currentForecast.date+'.png';
   pendingPosterFile=new File([blob],fileName,{type:'image/png'});
   if(pendingPosterUrl)URL.revokeObjectURL(pendingPosterUrl);
   pendingPosterUrl=URL.createObjectURL(blob);
   status.innerHTML='<p><b>Vista previa:</b> revisa aquí la imagen antes de compartirla.</p><img id="posterPreview" alt="Vista previa del pronóstico" style="display:block;width:100%;height:auto;max-width:560px;margin:10px auto;border:1px solid #c9a64b;border-radius:12px"><button class="btn primary" id="sharePosterNow" style="width:100%;margin-top:8px">Compartir por WhatsApp</button><button class="btn" id="savePosterNow" style="width:100%;margin-top:8px">Guardar en Descargas (opcional)</button>';
   $('posterPreview').src=pendingPosterUrl;
   $('sharePosterNow').onclick=async()=>{
    if(!pendingPosterFile)return;
    try{
     const cap=window.Capacitor;
     const nativeBridge=window.NativeShareBridge;
     if(cap&&cap.isNativePlatform&&cap.isNativePlatform()&&nativeBridge&&nativeBridge.Filesystem&&nativeBridge.Share){
      const Filesystem=nativeBridge.Filesystem;
      const Share=nativeBridge.Share;
      const base64=await new Promise((resolve,reject)=>{
       const reader=new FileReader();
       reader.onload=()=>resolve(String(reader.result).split(',')[1]||'');
       reader.onerror=()=>reject(new Error('No se pudo preparar la imagen para Android.'));
       reader.readAsDataURL(pendingPosterFile);
      });
      if(!base64)throw new Error('La imagen quedó vacía al prepararla.');
      const saved=await Filesystem.writeFile({path:fileName,data:base64,directory:'CACHE',recursive:true});
      const uri=saved&&saved.uri;
      if(!uri)throw new Error('Android no devolvió la ubicación temporal de la imagen.');
      await Share.share({title:'Pronóstico Florida · Mentes Maestras',text:'Pronóstico Florida · '+currentForecast.target+' · '+currentForecast.date,files:[uri],dialogTitle:'Compartir imagen'});
      status.textContent='Se abrió el menú de Android. Selecciona WhatsApp.';
      return;
     }
     if(!navigator.share){status.textContent='Este navegador no permite compartir archivos directamente. Guarda la imagen y usa Compartir desde Descargas.';return;}
     if(navigator.canShare&&!navigator.canShare({files:[pendingPosterFile]})){status.textContent='Este navegador no admite compartir archivos desde la aplicación. Usa Guardar en Descargas y luego Compartir desde el visor.';return;}
     await navigator.share({files:[pendingPosterFile],title:'Pronóstico Florida · Mentes Maestras',text:'Pronóstico Florida · '+currentForecast.target+' · '+currentForecast.date});
     status.textContent='Se abrió el menú para compartir. Selecciona WhatsApp.';
    }catch(e){
     if(e&&e.name==='AbortError'){status.textContent='Se canceló el menú de compartir. Puedes volver a pulsar Compartir imagen.';return;}
     console.error('Error al compartir la imagen:',e);
     status.textContent='Android no pudo abrir el menú de compartir. Puedes usar Guardar en Descargas como alternativa.';
    }
   };
   $('savePosterNow').onclick=()=>{
    if(!pendingPosterFile)return;
    const url=URL.createObjectURL(pendingPosterFile),a=document.createElement('a');
    a.href=url;a.download=fileName;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
    status.textContent='Imagen guardada en Descargas. Abre el archivo y pulsa el icono Compartir.';
   };
  },'image/png');
 };
 template.onerror=()=>{status.textContent='No se pudo cargar la plantilla original. Comprueba la conexión e inténtalo otra vez.';};
 template.src='./file_000000002b9c81f59d2845edb6ea2482.png?v=1';
}
$('sharePoster').onclick=createPoster;
