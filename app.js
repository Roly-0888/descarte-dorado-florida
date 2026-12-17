const KEY='ddf-data-v1';
const $=id=>document.getElementById(id);
let db=JSON.parse(localStorage.getItem(KEY)||'{"draws":[],"evaluations":[]}');
const saveDB=()=>localStorage.setItem(KEY,JSON.stringify(db));
const today=()=>new Date().toLocaleDateString('en-CA');
$('date').value=today();
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x===b));['results','discard','forecast','stats','backtest'].forEach(id=>$(id).classList.toggle('hidden',id!==b.dataset.tab));if(b.dataset.tab==='stats')renderStats();if(b.dataset.tab==='backtest')$('backtestOutput').textContent='Selecciona el horario y ejecuta la prueba.';}));
function addDraw(date,draw,result){result=String(result).trim();if(!/^\d{3}$/.test(result))return false;if(db.draws.some(x=>x.date===date&&x.draw===draw&&x.result===result))return false;db.draws.push({date,draw,result,created:Date.now()});db.draws.sort((a,b)=>(a.date+a.draw).localeCompare(b.date+b.draw));saveDB();return true;}
$('save').onclick=()=>{const ok=addDraw($('date').value,$('draw').value,$('result').value);$('result').value='';renderRecent();alert(ok?'Resultado guardado.':'Revisa la fecha y las tres cifras; puede estar repetido.');};
$('import').onclick=()=>{let tarde=0,noche=0,ignored=0;for(const line of $('bulk').value.split(/\n+/)){const s=line.trim();if(!s)continue;let m=s.match(/^(\d{4}-\d{2}-\d{2})\s*[·•|]\s*(\d{3})\b/);if(m){if(addDraw(m[1],'tarde',m[2]))tarde++;else ignored++;continue;}const p=s.split(/[,;\s]+/);if(p.length>=3&&/^\d{4}-\d{2}-\d{2}$/.test(p[0])&&/^(tarde|noche)$/i.test(p[1])&&/^\d{3}$/.test(p[2])){const draw=p[1].toLowerCase();if(addDraw(p[0],draw,p[2])){if(draw==='noche')noche++;else tarde++;}else ignored++;}else ignored++;}renderRecent();alert('Importación completada. Florida Tarde: '+tarde+' · Florida Noche: '+noche+'. Líneas repetidas o no reconocidas: '+ignored+'.');};

// COPIA DE SEGURIDAD: resultados, evaluaciones y fotografías locales.
function makeBackup(){
 const backup={app:'Descarte Dorado Florida',formatVersion:1,createdAt:new Date().toISOString(),data:db,photos:{left:localStorage.getItem(PHOTO_LEFT)||null,right:localStorage.getItem(PHOTO_RIGHT)||null}};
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
  const oldDB=localStorage.getItem(KEY),oldLeft=localStorage.getItem(PHOTO_LEFT),oldRight=localStorage.getItem(PHOTO_RIGHT);
  try{
   localStorage.setItem(KEY,JSON.stringify(backup.data));
   if(backup.photos&&backup.photos.left)localStorage.setItem(PHOTO_LEFT,backup.photos.left);else localStorage.removeItem(PHOTO_LEFT);
   if(backup.photos&&backup.photos.right)localStorage.setItem(PHOTO_RIGHT,backup.photos.right);else localStorage.removeItem(PHOTO_RIGHT);
  }catch(err){
   if(oldDB===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,oldDB);
   if(oldLeft===null)localStorage.removeItem(PHOTO_LEFT);else localStorage.setItem(PHOTO_LEFT,oldLeft);
   if(oldRight===null)localStorage.removeItem(PHOTO_RIGHT);else localStorage.setItem(PHOTO_RIGHT,oldRight);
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
 // Método experimental de prueba durante siete días:
 // Tarde: todo el historial para decenas y últimos 5 para terminales.
 // Noche: últimos 100 para decenas y todo el historial para terminales.
 const dWindow=targetDraw==='tarde'?history:history.slice(-100);
 const tWindow=targetDraw==='tarde'?history.slice(-5):history;
 const count=(items,pos)=>{const c=Array(10).fill(0);items.forEach(x=>c[Number(x.result[pos])]++);return c;};
 const dc=count(dWindow,1),tc=count(tWindow,2);
 const rank=c=>Array.from({length:10},(_,i)=>i).sort((a,b)=>c[a]-c[b]||a-b).slice(0,7);
 const survivors=c=>Array.from({length:10},(_,i)=>i).sort((a,b)=>c[b]-c[a]||a-b).slice(0,3);
 return {decenas:rank(dc),terminales:rank(tc),survivorsD:survivors(dc),survivorsT:survivors(tc),count:history.length,method:targetDraw==='tarde'?'Tarde: todo decenas + últimos 5 terminales':'Noche: últimos 100 decenas + todo terminales'};
}
$('generate').onclick=()=>{const src=$('source').value;const history=db.draws.filter(x=>x.draw===src);if(history.length<5){$('output').textContent='Necesitamos al menos 5 resultados históricos de ese horario para generar un análisis inicial. Guarda o importa resultados.';return;}const targetDraw=src==='tarde'?'noche':'tarde';const c=calc(history,targetDraw);const target=src==='tarde'?'Noche · 9:45 PM':'Tarde · 1:30 PM del día siguiente';const id=Date.now();db.evaluations.push({id,source:src,target,decenas:c.decenas,terminales:c.terminales,historyCount:c.count,method:c.method,status:'pendiente'});saveDB();$('output').innerHTML='<div>Próximo horario: <b>'+target+'</b></div><p>Decenas descartadas</p><div class="numbers">'+c.decenas.map(rangeLabel).join(' · ')+'</div><p>Terminales descartados</p><div class="numbers">'+c.terminales.join(' · ')+'</div><p class="muted">Método de prueba: '+c.method+'. Base analizada: '+c.count+' resultados.</p><label>Al conocer el próximo resultado, introdúcelo para evaluar el descarte</label><input id="evalResult" inputmode="numeric" maxlength="3" placeholder="Resultado Pick 3"><button class="btn primary" style="width:100%;margin-top:8px" id="check">Evaluar descarte</button>'; $('check').onclick=()=>evaluate(id,$('evalResult').value);};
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
 return Array.from({length:10},(_,i)=>i).sort((a,b)=>scores[a]-scores[b]||a-b).slice(0,7);
}
function monthlyMethodTest(){
 const all=db.draws.filter(x=>/^\\d{4}-\\d{2}-\\d{2}$/.test(x.date)&&/^\\d{3}$/.test(x.result)).slice().sort((a,b)=>a.date.localeCompare(b.date)||(a.draw==='tarde'?-1:1));
 if(!all.length)return {month:'',rows:[],n:0};
 const month=all[all.length-1].date.slice(0,7),modes=[['Últimos 5',5],['Últimos 10',10],['Últimos 20',20],['Últimos 30',30],['Últimos 50',50],['Todo el historial','all'],['Método actual (20 decenas + todo terminales)','actual'],['Mayor ausencia','ausencia']];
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
 const trialHtml='<h3 style="color:var(--gold)">Seguimiento de la prueba de 7 días</h3>'+(groups.length?groups.map(g=>{const n=g.items.length,dh=g.items.filter(x=>x.decenaHit).length,th=g.items.filter(x=>x.terminalHit).length,first=new Date(Math.min(...g.items.map(x=>x.id))).toLocaleDateString('es-ES');return '<div class="stat-card"><h3>'+g.name+'</h3><p class="muted">Evaluaciones: '+n+' · Desde: '+first+'</p><b>Decenas</b><p>'+dh+' aciertos / '+(n-dh)+' fallos · <b>'+pct(dh,n)+'%</b></p><b>Terminales</b><p>'+th+' aciertos / '+(n-th)+' fallos · <b>'+pct(th,n)+'%</b></p></div>';}).join(''):'<p class="muted">Todavía no hay evaluaciones completadas. Genera los descartes y pulsa «Evaluar descarte» cuando salga el resultado para alimentar esta prueba.</p>');
 const bt=monthlyMethodTest();
 if(!bt.n){$('statistics').innerHTML=trialHtml+'<p class="muted">Aún no hay suficientes resultados anteriores del horario contrario para la comparación mensual.</p>';return;}
 const ranked=bt.rows.slice().sort((a,b)=>Math.min(b.dh/b.n,b.th/b.n)-Math.min(a.dh/a.n,a.th/a.n));
 const best=ranked[0],current=bt.rows.find(x=>x.name==='Método actual (20 decenas + todo terminales)');
 const card=x=>'<div class="stat-card"><h3>'+x.name+'</h3><b>Decenas</b><div class="big good">'+x.dh+'</div><div class="muted">Aciertos · '+x.df+' fallos</div><p><b>'+pct(x.dh,x.n)+'%</b></p><b>Terminales</b><div class="big good">'+x.th+'</div><div class="muted">Aciertos · '+x.tf+' fallos</div><p><b>'+pct(x.th,x.n)+'%</b></p></div>';
 $('statistics').innerHTML=trialHtml+'<p><b>Mes evaluado: '+bt.month+'</b> · '+bt.n+' sorteos comprobados</p><h3 style="color:var(--gold)">Mejor equilibrio del mes</h3>'+card(best)+(best.dh>best.df&&best.th>best.tf?'<p class="ok"><b>Superó los fallos en ambas categorías este mes.</b></p>':'<p class="danger"><b>No superó los fallos en ambas categorías este mes.</b></p>')+'<h3 style="color:var(--gold);margin-top:16px">Método histórico de referencia</h3>'+(current?card(current):'<p class="muted">Sin evaluaciones suficientes.</p>')+'<details style="margin-top:12px"><summary>Comparar todos los métodos</summary><div class="stat-cards" style="margin-top:10px">'+ranked.map(card).join('')+'</div></details><p class="muted" style="margin-top:14px">Prueba cronológica: cada resultado se compara con descartes calculados solo con resultados anteriores del horario contrario. Se requieren 10 resultados previos. Esta comparación es experimental y no garantiza sorteos futuros.</p>';
}
renderRecent();

const EXCEL_HISTORY_VERSION='excel-2010-2026-12-16-v1';
async function installExcelHistory(){
 const status=$('historyStatus');
 if(localStorage.getItem('ddf-history-source')===EXCEL_HISTORY_VERSION){if(status)status.textContent='Historial Excel instalado correctamente: '+db.draws.length.toLocaleString('es-ES')+' resultados.';return;}
 if(status)status.textContent='Comprobando e instalando el historial completo de Florida…';
 const response=await fetch('./www/history-data.csv.gz');
 if(!response.ok)throw new Error('No se encontró history-data.csv.gz');
 if(!('DecompressionStream' in window))throw new Error('Este navegador no permite importar el historial comprimido.');
 const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
 const csv=await new Response(stream).text();
 const imported=[];
 for(const line of csv.trim().split(/\n+/)){
  const p=line.split(',');
  if(p.length!==3||!/^\d{4}-\d{2}-\d{2}$/.test(p[0])||!/^\d{3}$/.test(p[2]))continue;
  const draw=p[1]==='D'?'tarde':p[1]==='N'?'noche':null;
  if(draw)imported.push({date:p[0],draw,result:p[2]});
 }
 if(imported.length!==12165)throw new Error('El historial importado no está completo: '+imported.length+' de 12165 registros.');
 db={draws:imported,evaluations:[]};
 db.draws.sort((a,b)=>(a.date+a.draw).localeCompare(b.date+b.draw));
 saveDB();
 localStorage.setItem('ddf-history-source',EXCEL_HISTORY_VERSION);
 renderRecent();renderStats();
 const message='Historial Excel instalado: 12.163 resultados originales más los dos resultados del 16 de diciembre. La base anterior fue sustituida.';
 if(status)status.textContent=message;
 $('output').textContent=message;
 $('forecastOutput').textContent='Historial actualizado. Ya puedes generar un pronóstico.';
 $('backtestOutput').textContent='Historial Excel instalado. Ejecuta la prueba histórica.';
}
installExcelHistory().catch(err=>{console.error('No se pudo instalar el historial Excel:',err);const msg='No se pudo instalar el historial Excel: '+(err&&err.message?err.message:String(err));const status=$('historyStatus');if(status)status.textContent=msg;$('output').textContent=msg;});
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
 $('backtestOutput').innerHTML='<p><b>FLORIDA '+label+'</b></p><p>'+range+' · Resultados disponibles: <b>'+history.length+'</b> · Sorteos evaluados: <b>'+evaluated+'</b></p><div class="stat-cards"><div class="stat-card"><h3>Decenas</h3><div class="big good">'+decenaHits+'</div><div class="muted">Aciertos</div><div class="big bad">'+(evaluated-decenaHits)+'</div><div class="muted">Fallos</div><p><b>'+pct(decenaHits)+'%</b> de acierto</p><p class="muted">Referencia teórica aleatoria: 30%</p></div><div class="stat-card"><h3>Terminales</h3><div class="big good">'+terminalHits+'</div><div class="muted">Aciertos</div><div class="big bad">'+(evaluated-terminalHits)+'</div><div class="muted">Fallos</div><p><b>'+pct(terminalHits)+'%</b> de acierto</p><p class="muted">Referencia teórica aleatoria: 30%</p></div></div><p class="muted">Cada pronóstico se calcula únicamente con los resultados anteriores a ese sorteo. Método: últimos 20 para decenas y todo el historial para terminales. Los primeros cinco resultados sirven como base inicial y no se evalúan. La prueba retrospectiva no garantiza resultados futuros.</p><details><summary>Ver sorteos evaluados</summary><div>'+details.map(x=>'<p>'+x.date+' · '+x.result+' · Decena: '+(x.dh?'acierto':'fallo')+' · Terminal: '+(x.th?'acierto':'fallo')+'</p>').join('')+'</div></details>';
}
$('runBacktest').onclick=runHistoricalTest;



$('compareMethods').addEventListener('click',function(){const out=$('backtestOutput');out.textContent='Calculando la comparación con el historial de Florida…';try{compareDiscardMethods();}catch(error){out.textContent='Error al comparar: '+(error&&error.message?error.message:String(error));console.error('Comparación de métodos:',error);}});
function compareDiscardMethods(){
 const draw=$('backtestDraw').value;
 const history=db.draws.filter(x=>x.draw===draw).slice().sort((a,b)=>a.date.localeCompare(b.date));
 const warmup=100;
 if(history.length<=warmup){$('backtestOutput').innerHTML='Se necesitan más de 100 resultados de este horario para comparar todos los métodos en las mismas condiciones.';return;}
 const methods=[
  {name:'Últimos 5',dWindow:5,tWindow:5},
  {name:'Últimos 10',dWindow:10,tWindow:10},
  {name:'Últimos 20',dWindow:20,tWindow:20},
  {name:'Últimos 30',dWindow:30,tWindow:30},
  {name:'Últimos 50',dWindow:50,tWindow:50},
  {name:'Últimos 100',dWindow:100,tWindow:100},
  {name:'Todo el historial',dWindow:'all',tWindow:'all'},
  {name:'Método actual (20 decenas + todo terminales)',dWindow:20,tWindow:'all'},
  {name:'Nueva combinación (todo decenas + últimos 5 terminales)',dWindow:'all',tWindow:5}
 ];
 // Configuración candidata específica para el horario seleccionado.
 // Tarde: todo el historial de decenas + últimos 5 terminales.
 // Noche: últimos 100 de decenas + todo el historial de terminales.
 const candidate=draw==='tarde'
  ? {name:'Candidata Tarde (todo decenas + últimos 5 terminales)',dWindow:'all',tWindow:5}
  : {name:'Candidata Noche (últimos 100 decenas + todo terminales)',dWindow:100,tWindow:'all'};
 methods.push(candidate);
 const results=methods.map(m=>({...m,dh:0,th:0,n:0}));
 const rank7=(arr,pos)=>{
  const counts=Array(10).fill(0);
  arr.forEach(x=>counts[Number(x.result[pos])]++);
  return Array.from({length:10},(_,i)=>i).sort((x,y)=>counts[x]-counts[y]||x-y).slice(0,7);
 };
 for(let i=warmup;i<history.length;i++){
  const prior=history.slice(0,i),actual=history[i],d=Number(actual.result[1]),t=Number(actual.result[2]);
  for(const m of results){
   const dhist=m.dWindow==='all'?prior:prior.slice(-m.dWindow);
   const thist=m.tWindow==='all'?prior:prior.slice(-m.tWindow);
   if(!rank7(dhist,1).includes(d))m.dh++;
   if(!rank7(thist,2).includes(t))m.th++;
   m.n++;
  }
 }
 const pct=(v,n)=>(100*v/n).toFixed(2);
 const label=draw==='tarde'?'TARDE · 1:30 PM':'NOCHE · 9:45 PM';
 const rows=results.map(m=>'<tr><td>'+m.name+'</td><td><b>'+pct(m.dh,m.n)+'%</b><br><small>'+m.dh+' aciertos / '+(m.n-m.dh)+' fallos</small></td><td><b>'+pct(m.th,m.n)+'%</b><br><small>'+m.th+' aciertos / '+(m.n-m.th)+' fallos</small></td></tr>').join('');
 $('backtestOutput').innerHTML='<p><b>COMPARACIÓN DE MÉTODOS · FLORIDA '+label+'</b></p><p>Prueba común: '+results[0].n.toLocaleString('es-ES')+' sorteos evaluados después de los primeros 100 resultados. Cada método usa solo datos anteriores a cada sorteo.</p><div style="overflow-x:auto"><table><thead><tr><th>Método</th><th>Decenas</th><th>Terminales</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="muted">Referencia aleatoria: aproximadamente 30% de acierto en cada categoría. Los métodos se comparan sobre exactamente los mismos sorteos. La nueva combinación se mantiene en prueba hasta revisar sus resultados; una diferencia pequeña no demuestra ventaja real ni garantiza resultados futuros.</p>';
}

// PRONOSTICO FLORIDA: combina 3 decenas supervivientes x 3 terminales supervivientes.
const PHOTO_LEFT='ddf-photo-left',PHOTO_RIGHT='ddf-photo-right';
let currentForecast=null;
function compressPhoto(file,key){if(!file||!file.type.startsWith('image/'))return;const reader=new FileReader();reader.onload=()=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas'),scale=Math.min(1,700/Math.max(im.width,im.height));c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);c.getContext('2d').drawImage(im,0,0,c.width,c.height);try{localStorage.setItem(key,c.toDataURL('image/jpeg',.78));alert('Fotografía guardada en este teléfono.');}catch(e){alert('La imagen es demasiado grande. Elige una foto más pequeña.');}};im.src=reader.result;};reader.readAsDataURL(file);}
$('leftPhoto').onchange=e=>compressPhoto(e.target.files[0],PHOTO_LEFT);
$('rightPhoto').onchange=e=>compressPhoto(e.target.files[0],PHOTO_RIGHT);
function datePlus(date,days){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+days);return d.toISOString().slice(0,10);}
function makeForecast(){const src=$('forecastSource').value,history=db.draws.filter(x=>x.draw===src);if(history.length<5){$('forecastOutput').textContent='Necesitamos al menos 5 resultados de ese horario. Guarda o importa resultados primero.';return;}const targetDraw=src==='tarde'?'noche':'tarde';const c=calc(history,targetDraw);const nums=c.survivorsD.flatMap(d=>c.survivorsT.map(t=>String(d)+String(t)));const target=src==='tarde'?'NOCHE':'TARDE';const time=src==='tarde'?'9:45 PM':'1:30 PM';const date=src==='tarde'?today():datePlus(today(),1);currentForecast={nums,target,time,date,decenas:c.survivorsD,terminales:c.survivorsT};$('forecastOutput').innerHTML='<p><b>'+target+' · '+time+'</b> · '+date+'</p><p>Decenas que quedan: <span class="gold">'+c.survivorsD.map(rangeLabel).join(' · ')+'</span></p><p>Terminales que quedan: <span class="gold">'+c.survivorsT.join(' · ')+'</span></p><div class="forecast-grid">'+nums.map(n=>'<span>'+n+'</span>').join('')+'</div><p class="muted">Método aplicado: '+c.method+'. Combinación de las 3 decenas restantes con los 3 terminales restantes. Base: '+c.count+' resultados del horario de referencia.</p>';}
$('makeForecast').onclick=makeForecast;
function roundedImage(ctx,img,x,y,size){ctx.save();ctx.beginPath();ctx.arc(x+size/2,y+size/2,size/2,0,Math.PI*2);ctx.clip();const s=Math.max(size/img.width,size/img.height),w=img.width*s,h=img.height*s;ctx.drawImage(img,x+(size-w)/2,y+(size-h)/2,w,h);ctx.restore();ctx.strokeStyle='#d8ad45';ctx.lineWidth=7;ctx.beginPath();ctx.arc(x+size/2,y+size/2,size/2,0,Math.PI*2);ctx.stroke();}
function loadImg(data){return new Promise(resolve=>{if(!data)return resolve(null);const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>resolve(null);im.src=data;});}
async function createPoster(){if(!currentForecast){alert('Primero genera el pronóstico.');return;}const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=1300;const ctx=canvas.getContext('2d');const g=ctx.createLinearGradient(0,0,1000,1300);g.addColorStop(0,'#080808');g.addColorStop(.55,'#17120a');g.addColorStop(1,'#050505');ctx.fillStyle=g;ctx.fillRect(0,0,1000,1300);ctx.strokeStyle='#c99a32';ctx.lineWidth=8;ctx.strokeRect(24,24,952,1252);ctx.strokeStyle='#70521e';ctx.lineWidth=2;ctx.strokeRect(42,42,916,1216);
ctx.textAlign='center';ctx.fillStyle='#f0c75e';ctx.font='bold 66px Georgia';ctx.fillText('PRONÓSTICO FLORIDA',500,125);ctx.fillStyle='#f7e8bd';ctx.font='bold 42px Arial';ctx.fillText(currentForecast.target,500,190);ctx.font='28px Arial';ctx.fillStyle='#d8ad45';ctx.fillText(currentForecast.date+'  ·  '+currentForecast.time,500,235);
// Motivo estilizado de Florida
ctx.save();ctx.translate(500,310);ctx.fillStyle='rgba(216,173,69,.12)';ctx.strokeStyle='rgba(216,173,69,.55)';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-90,-20);ctx.lineTo(70,-20);ctx.lineTo(48,35);ctx.lineTo(80,105);ctx.lineTo(35,190);ctx.lineTo(5,280);ctx.lineTo(-25,240);ctx.lineTo(-10,160);ctx.lineTo(-55,95);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
const left=await loadImg(localStorage.getItem(PHOTO_LEFT)),right=await loadImg(localStorage.getItem(PHOTO_RIGHT));if(left)roundedImage(ctx,left,65,360,205);if(right)roundedImage(ctx,right,730,360,205);
ctx.fillStyle='#d8ad45';ctx.font='bold 24px Arial';ctx.fillText('3 DECENAS',500,365);ctx.fillText('×',500,405);ctx.fillText('3 TERMINALES',500,445);
const xs=[310,500,690],ys=[555,735,915];let k=0;for(let r=0;r<3;r++)for(let col=0;col<3;col++){const x=xs[col],y=ys[r],rad=70;const b=ctx.createRadialGradient(x-22,y-28,8,x,y,rad);b.addColorStop(0,'#fff0b5');b.addColorStop(.3,'#d9a83e');b.addColorStop(1,'#765016');ctx.fillStyle=b;ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#f6d77d';ctx.lineWidth=5;ctx.stroke();ctx.fillStyle='#171008';ctx.font='bold 58px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(currentForecast.nums[k++],x,y+2);}
ctx.textBaseline='alphabetic';ctx.fillStyle='#f0c75e';ctx.font='bold 38px Georgia';ctx.fillText('☬ MENTES MAESTRAS ☬',500,1170);ctx.fillStyle='#a88a4a';ctx.font='20px Arial';ctx.fillText('ANÁLISIS ESTADÍSTICO · SOLO REFERENCIA',500,1215);
const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob){alert('No se pudo crear la imagen.');return;}
 const fileName='pronostico-florida-'+currentForecast.date+'.png';
 const native=window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform();
 const plugins=window.Capacitor&&window.Capacitor.Plugins;
 if(native&&plugins&&plugins.Filesystem){
  try{
   const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
   const saved=await plugins.Filesystem.writeFile({path:'Descarte Dorado/'+fileName,data:base64,directory:'DOCUMENTS',recursive:true});
   if(plugins.Share){
    try{await plugins.Share.share({title:'Pronóstico Florida',text:'Pronóstico Florida · '+currentForecast.target,files:[saved.uri],dialogTitle:'Compartir pronóstico'});alert('Imagen guardada en Documentos/Descarte Dorado y lista para compartir.');}
    catch(e){alert('La imagen quedó guardada en Documentos/Descarte Dorado, pero no se abrió el menú para compartir. Puedes buscarla allí.');}
   }else{alert('Imagen guardada en Documentos/Descarte Dorado.');}
   return;
  }catch(e){console.error('No se pudo guardar con el almacenamiento Android',e);alert('Android no permitió guardar la imagen en Documentos. Se intentará descargarla.');}
 }
 const file=new File([blob],fileName,{type:'image/png'});
 if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
  try{await navigator.share({files:[file],title:'Pronóstico Florida'});return;}catch(e){if(e.name==='AbortError')return;}
 }
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=fileName;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
 alert('Imagen preparada. Si no aparece en Descargas, usa el menú Compartir del teléfono.');
}
$('sharePoster').onclick=createPoster;
