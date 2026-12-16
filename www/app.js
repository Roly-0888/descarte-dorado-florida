const KEY='ddf-data-v1';
const $=id=>document.getElementById(id);
let db=JSON.parse(localStorage.getItem(KEY)||'{"draws":[],"evaluations":[]}');
const saveDB=()=>localStorage.setItem(KEY,JSON.stringify(db));
const today=()=>new Date().toLocaleDateString('en-CA');
$('date').value=today();
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x===b));['results','discard','stats','backtest'].forEach(id=>$(id).classList.toggle('hidden',id!==b.dataset.tab));if(b.dataset.tab==='stats')renderStats();if(b.dataset.tab==='backtest')$('backtestOutput').textContent='Selecciona el horario y ejecuta la prueba.';}));
function addDraw(date,draw,result){result=String(result).trim();if(!/^\d{3}$/.test(result))return false;if(db.draws.some(x=>x.date===date&&x.draw===draw&&x.result===result))return false;db.draws.push({date,draw,result,created:Date.now()});db.draws.sort((a,b)=>(a.date+a.draw).localeCompare(b.date+b.draw));saveDB();return true;}
$('save').onclick=()=>{const ok=addDraw($('date').value,$('draw').value,$('result').value);$('result').value='';renderRecent();alert(ok?'Resultado guardado.':'Revisa la fecha y las tres cifras; puede estar repetido.');};
$('import').onclick=()=>{let count=0;for(const line of $('bulk').value.split(/\n+/)){const p=line.trim().split(/[,;\s]+/);if(p.length>=3&&addDraw(p[0],p[1].toLowerCase().startsWith('n')?'noche':'tarde',p[2]))count++;}renderRecent();alert('Se importaron '+count+' resultados válidos.');};
function renderRecent(){const a=[...db.draws].reverse().slice(0,12);$('recent').innerHTML=a.length?a.map(x=>'<div>'+x.date+' · '+(x.draw==='tarde'?'Tarde':'Noche')+' · <b class="gold">'+x.result+'</b></div>').join(''):'Todavía no hay resultados.';}
function decena(n){return Number(n);}function terminal(n){return Number(n)%10;}
function calc(history){let ds=Array(10).fill(0),ts=Array(10).fill(0);history.forEach(x=>{ds[decena(x.result[1])]++;ts[terminal(x.result[2])]++;});let recent=history.slice(-20);let rd=Array(10).fill(0),rt=Array(10).fill(0);recent.forEach(x=>{rd[decena(x.result[1])]++;rt[terminal(x.result[2])]++;});const rank=(all,rec)=>Array.from({length:10},(_,i)=>i).sort((a,b)=>(all[a]*0.6+rec[a]*0.4)-(all[b]*0.6+rec[b]*0.4)||a-b).slice(0,7);return {decenas:rank(ds,rd),terminales:rank(ts,rt),count:history.length};}
$('generate').onclick=()=>{const src=$('source').value;const history=db.draws.filter(x=>x.draw===src);if(history.length<5){$('output').textContent='Necesitamos al menos 5 resultados históricos de ese horario para generar un análisis inicial. Guarda o importa resultados.';return;}const c=calc(history);const target=src==='tarde'?'Noche · 9:45 PM':'Tarde · 1:30 PM del día siguiente';const id=Date.now();db.evaluations.push({id,source:src,target,decenas:c.decenas,terminales:c.terminales,historyCount:c.count,status:'pendiente'});saveDB();$('output').innerHTML='<div>Próximo horario: <b>'+target+'</b></div><p>Decenas descartadas</p><div class="numbers">'+c.decenas.map(n=>String(n).padStart(2,'0')).join(' · ')+'</div><p>Terminales descartados</p><div class="numbers">'+c.terminales.join(' · ')+'</div><p class="muted">Base analizada: '+c.count+' resultados. Los dígitos se ordenan por menor frecuencia histórica y reciente combinada (60% histórica, 40% últimos 20).</p><label>Al conocer el próximo resultado, introdúcelo para evaluar el descarte</label><input id="evalResult" inputmode="numeric" maxlength="3" placeholder="Resultado Pick 3"><button class="btn primary" style="width:100%;margin-top:8px" id="check">Evaluar descarte</button>'; $('check').onclick=()=>evaluate(id,$('evalResult').value);};
function evaluate(id,r){if(!/^\d{3}$/.test(r)){alert('Escribe las tres cifras del resultado.');return;}const e=db.evaluations.find(x=>x.id===id);if(!e||e.status!=='pendiente'){alert('Esta evaluación ya fue completada.');return;}const d=decena(r[1]),t=terminal(r[2]);e.result=r;e.actualDecena=d;e.actualTerminal=t;e.decenaHit=!e.decenas.includes(d);e.terminalHit=!e.terminales.includes(t);e.status='evaluada';addDraw(today(),e.target.startsWith('Noche')?'noche':'tarde',r);saveDB();$('output').innerHTML='<p>Resultado: <b class="gold">'+r+'</b></p><p>Decena '+d+': '+(e.decenaHit?'<span class="ok">descarte acertado</span>':'<span class="danger">apareció en los descartes</span>')+'</p><p>Terminal '+t+': '+(e.terminalHit?'<span class="ok">descarte acertado</span>':'<span class="danger">apareció en los descartes</span>')+'</p>';renderRecent();renderStats();}
function renderStats(){const now=new Date();const a=db.evaluations.filter(x=>x.status==='evaluada'&&(()=>{const d=new Date(x.id);return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth();})());const month=now.toLocaleDateString('es-ES',{month:'long',year:'numeric'});if(!a.length){$('statistics').innerHTML='<p><b>Estadísticas de '+month+'</b></p><p>Aún no hay evaluaciones completadas este mes.</p><p class="muted">Al comenzar cada mes, este resumen empieza automáticamente desde cero. Los meses anteriores y los resultados históricos se conservan.</p>';return;}const dh=a.filter(x=>x.decenaHit).length,th=a.filter(x=>x.terminalHit).length;$('statistics').innerHTML='<p><b>Estadísticas de '+month+'</b></p><p>Evaluaciones completadas: <b>'+a.length+'</b></p><p>Decenas: '+dh+' aciertos de descarte / '+(a.length-dh)+' fallos · '+(100*dh/a.length).toFixed(1)+'%</p><p>Terminales: '+th+' aciertos de descarte / '+(a.length-th)+' fallos · '+(100*th/a.length).toFixed(1)+'%</p><p class="muted">Un acierto significa que el dígito observado no estaba en los siete descartes de esa categoría. No significa que el sorteo haya sido predicho. El resumen se reinicia automáticamente al comenzar un nuevo mes; el historial no se borra.</p>';}
renderRecent();
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}


// PRUEBA HISTORICA: usa solo resultados previos a cada sorteo evaluado.
function runHistoricalTest(){
 const draw=$('backtestDraw').value;
 const history=db.draws.filter(x=>x.draw===draw).slice().sort((a,b)=>a.date.localeCompare(b.date));
 const warmup=5;
 if(history.length<=warmup){
  $('backtestOutput').innerHTML='Hay '+history.length+' resultados de este horario. Se necesitan al menos '+(warmup+1)+' para realizar una primera evaluación retrospectiva.';
  return;
 }
 let evaluated=0,decenaHits=0,terminalHits=0,details=[];
 for(let i=warmup;i<history.length;i++){
  const prior=history.slice(0,i);
  const prediction=calc(prior);
  const actual=history[i];
  const d=decena(actual.result[1]),t=terminal(actual.result[2]);
  const dh=!prediction.decenas.includes(d),th=!prediction.terminales.includes(t);
  evaluated++;if(dh)decenaHits++;if(th)terminalHits++;
  details.push({date:actual.date,result:actual.result,dh,th});
 }
 const pct=n=>(100*n/evaluated).toFixed(1);
 const baseline=30;
 const decPct=Number(pct(decenaHits)),termPct=Number(pct(terminalHits));
 const label=draw==='tarde'?'Día · 1:30 PM':'Noche · 9:45 PM';
 $('backtestOutput').innerHTML=
  '<p><b>'+label+'</b></p>'+
  '<p>Resultados históricos disponibles: <b>'+history.length+'</b></p>'+
  '<p>Sorteos evaluados: <b>'+evaluated+'</b> (se usaron los primeros '+warmup+' como base inicial).</p>'+
  '<table><thead><tr><th>Modalidad</th><th>Aciertos</th><th>Fallos</th><th>% acierto</th><th>Referencia aleatoria</th></tr></thead><tbody>'+
  '<tr><td>Decenas</td><td>'+decenaHits+'</td><td>'+(evaluated-decenaHits)+'</td><td>'+pct(decenaHits)+'%</td><td>30%</td></tr>'+
  '<tr><td>Terminales</td><td>'+terminalHits+'</td><td>'+(evaluated-terminalHits)+'</td><td>'+pct(terminalHits)+'%</td><td>30%</td></tr>'+
  '</tbody></table>'+
  '<p class="muted">Un acierto significa que la decena o terminal real quedó fuera de los siete descartes. Con siete descartes de diez, la referencia teórica es 30%. La comparación no demuestra capacidad predictiva ni garantiza resultados.</p>'+
  '<details><summary>Ver sorteos evaluados</summary><div>'+details.map(x=>'<p>'+x.date+' · '+x.result+' · Decena: '+(x.dh?'acierto':'fallo')+' · Terminal: '+(x.th?'acierto':'fallo')+'</p>').join('')+'</div></details>';
}
$('runBacktest').onclick=runHistoricalTest;
