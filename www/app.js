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
function calc(history){
 // Normaliza ambas ventanas a proporciones antes de aplicar 60/40.
 // Así la ventana histórica y la de los últimos 20 sorteos pesan según
 // el porcentaje acordado, no según el tamaño desigual de sus muestras.
 const ds=Array(10).fill(0),ts=Array(10).fill(0);
 history.forEach(x=>{ds[decena(x.result[1])]++;ts[terminal(x.result[2])]++;});
 const recent=history.slice(-20),rd=Array(10).fill(0),rt=Array(10).fill(0);
 recent.forEach(x=>{rd[decena(x.result[1])]++;rt[terminal(x.result[2])]++;});
 const score=(all,recentCount,total,recentTotal)=>0.6*(all/total)+0.4*(recentCount/recentTotal);
 const rank=(all,rec,total,recentTotal)=>Array.from({length:10},(_,i)=>i)
  .sort((a,b)=>score(all[a],rec[a],total,recentTotal)-score(all[b],rec[b],total,recentTotal)||a-b)
  .slice(0,7);
 const rankedD=Array.from({length:10},(_,i)=>({n:i,s:score(ds[i],rd[i],history.length,recent.length)}))
  .sort((a,b)=>b.s-a.s||a.n-b.n);
 const rankedT=Array.from({length:10},(_,i)=>({n:i,s:score(ts[i],rt[i],history.length,recent.length)}))
  .sort((a,b)=>b.s-a.s||a.n-b.n);
 return {
  decenas:rank(ds,rd,history.length,recent.length),
  terminales:rank(ts,rt,history.length,recent.length),
  survivorsD:rankedD.slice(0,3).map(x=>x.n),
  survivorsT:rankedT.slice(0,3).map(x=>x.n),
  count:history.length
 };
}
$('generate').onclick=()=>{const src=$('source').value;const history=db.draws.filter(x=>x.draw===src);if(history.length<5){$('output').textContent='Necesitamos al menos 5 resultados históricos de ese horario para generar un análisis inicial. Guarda o importa resultados.';return;}const c=calc(history);const target=src==='tarde'?'Noche · 9:45 PM':'Tarde · 1:45 PM del día siguiente';const id=Date.now();db.evaluations.push({id,source:src,target,decenas:c.decenas,terminales:c.terminales,historyCount:c.count,status:'pendiente'});saveDB();$('output').innerHTML='<div>Próximo horario: <b>'+target+'</b></div><p>Decenas descartadas</p><div class="numbers">'+c.decenas.map(rangeLabel).join(' · ')+'</div><p>Terminales descartados</p><div class="numbers">'+c.terminales.join(' · ')+'</div><p class="muted">Base analizada: '+c.count+' resultados. Los dígitos se ordenan por menor frecuencia histórica y reciente combinada (60% histórica, 40% últimos 20).</p><label>Al conocer el próximo resultado, introdúcelo para evaluar el descarte</label><input id="evalResult" inputmode="numeric" maxlength="3" placeholder="Resultado Pick 3"><button class="btn primary" style="width:100%;margin-top:8px" id="check">Evaluar descarte</button>'; $('check').onclick=()=>evaluate(id,$('evalResult').value);};
function evaluate(id,r){if(!/^\d{3}$/.test(r)){alert('Escribe las tres cifras del resultado.');return;}const e=db.evaluations.find(x=>x.id===id);if(!e||e.status!=='pendiente'){alert('Esta evaluación ya fue completada.');return;}const d=decena(r[1]),t=terminal(r[2]);e.result=r;e.actualDecena=d;e.actualTerminal=t;e.decenaHit=!e.decenas.includes(d);e.terminalHit=!e.terminales.includes(t);e.status='evaluada';addDraw(today(),e.target.startsWith('Noche')?'noche':'tarde',r);saveDB();$('output').innerHTML='<p>Resultado: <b class="gold">'+r+'</b></p><p>Decena '+d+': '+(e.decenaHit?'<span class="ok">descarte acertado</span>':'<span class="danger">apareció en los descartes</span>')+'</p><p>Terminal '+t+': '+(e.terminalHit?'<span class="ok">descarte acertado</span>':'<span class="danger">apareció en los descartes</span>')+'</p>';renderRecent();renderStats();}
function renderStats(){
 const now=new Date(),monthKey=today().slice(0,7);
 const month=now.toLocaleDateString('es-ES',{month:'long',year:'numeric'});
 const group=(draw,label)=>{
  const monthDraws=db.draws.filter(x=>x.draw===draw&&x.date.slice(0,7)===monthKey).slice().sort((a,b)=>a.date.localeCompare(b.date));
  let evaluated=0,dh=0,th=0,skipped=0;
  for(const actual of monthDraws){
   const prior=db.draws.filter(x=>x.draw===draw&&x.date<actual.date).slice().sort((a,b)=>a.date.localeCompare(b.date));
   if(prior.length<5){skipped++;continue;}
   const prediction=calc(prior),d=decena(actual.result[1]),t=terminal(actual.result[2]);
   if(!prediction.decenas.includes(d))dh++;
   if(!prediction.terminales.includes(t))th++;
   evaluated++;
  }
  if(!evaluated)return '<div class="stat-card"><h3>'+label+'</h3><p class="muted">Aún no hay sorteos suficientes para evaluar este mes.</p>'+(skipped?'<p class="muted">'+skipped+' sorteos iniciales se usan como base.</p>':'')+'</div>';
  return '<div class="stat-card"><h3>'+label+'</h3><p class="muted">'+evaluated+' sorteos evaluados este mes</p><b>Decenas</b><div class="big good">'+dh+'</div><div class="muted">Aciertos · '+(evaluated-dh)+' fallos</div><p><b>'+(100*dh/evaluated).toFixed(1)+'%</b> de acierto</p><b>Terminales</b><div class="big good">'+th+'</div><div class="muted">Aciertos · '+(evaluated-th)+' fallos</div><p><b>'+(100*th/evaluated).toFixed(1)+'%</b> de acierto</p>'+(skipped?'<p class="muted">'+skipped+' sorteos iniciales se usaron como base.</p>':'')+'</div>';
 };
 $('statistics').innerHTML='<p><b>Estadísticas de '+month+'</b></p><div class="stat-cards">'+group('tarde','FLORIDA TARDE · 1:45 PM')+group('noche','FLORIDA NOCHE · 9:45 PM')+'</div><p class="muted">Aciertos y fallos calculados automáticamente con el método de descarte. Cada sorteo se compara con un pronóstico construido solo con resultados anteriores del mismo horario. Los primeros cinco resultados sirven como base y no se evalúan.</p>';
}
renderRecent();
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}


// PRUEBA HISTORICA: usa solo resultados previos a cada sorteo evaluado.
function runHistoricalTest(){
 const draw=$('backtestDraw').value,mode=$('backtestRange').value;
 const history=db.draws.filter(x=>x.draw===draw).slice().sort((a,b)=>a.date.localeCompare(b.date));
 const warmup=5;
 if(history.length<=warmup){$('backtestOutput').innerHTML='Hay '+history.length+' resultados de este horario. Se necesitan al menos '+(warmup+1)+' para realizar una primera evaluación retrospectiva.';return;}
 const start=mode==='100'?Math.max(warmup,history.length-100):warmup;
 let evaluated=0,decenaHits=0,terminalHits=0,details=[];
 for(let i=start;i<history.length;i++){const prediction=calc(history.slice(0,i));const actual=history[i];const d=decena(actual.result[1]),t=terminal(actual.result[2]);const dh=!prediction.decenas.includes(d),th=!prediction.terminales.includes(t);evaluated++;if(dh)decenaHits++;if(th)terminalHits++;details.push({date:actual.date,result:actual.result,dh,th});}
 const pct=n=>(100*n/evaluated).toFixed(1),label=draw==='tarde'?'TARDE · 1:45 PM':'NOCHE · 9:45 PM',range=mode==='100'?'Últimos 100 sorteos disponibles':'Todo el historial disponible';
 $('backtestOutput').innerHTML='<p><b>FLORIDA '+label+'</b></p><p>'+range+' · Resultados disponibles: <b>'+history.length+'</b> · Sorteos evaluados: <b>'+evaluated+'</b></p><div class="stat-cards"><div class="stat-card"><h3>Decenas</h3><div class="big good">'+decenaHits+'</div><div class="muted">Aciertos</div><div class="big bad">'+(evaluated-decenaHits)+'</div><div class="muted">Fallos</div><p><b>'+pct(decenaHits)+'%</b> de acierto</p><p class="muted">Referencia teórica aleatoria: 30%</p></div><div class="stat-card"><h3>Terminales</h3><div class="big good">'+terminalHits+'</div><div class="muted">Aciertos</div><div class="big bad">'+(evaluated-terminalHits)+'</div><div class="muted">Fallos</div><p><b>'+pct(terminalHits)+'%</b> de acierto</p><p class="muted">Referencia teórica aleatoria: 30%</p></div></div><p class="muted">Cada pronóstico se calcula únicamente con los resultados anteriores a ese sorteo. Los primeros cinco resultados sirven como base inicial y no se evalúan. La prueba retrospectiva no garantiza resultados futuros.</p><details><summary>Ver sorteos evaluados</summary><div>'+details.map(x=>'<p>'+x.date+' · '+x.result+' · Decena: '+(x.dh?'acierto':'fallo')+' · Terminal: '+(x.th?'acierto':'fallo')+'</p>').join('')+'</div></details>';
}
$('runBacktest').onclick=runHistoricalTest;


// PRONOSTICO FLORIDA: combina 3 decenas supervivientes x 3 terminales supervivientes.
const PHOTO_LEFT='ddf-photo-left',PHOTO_RIGHT='ddf-photo-right';
let currentForecast=null;
function compressPhoto(file,key){if(!file||!file.type.startsWith('image/'))return;const reader=new FileReader();reader.onload=()=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas'),scale=Math.min(1,700/Math.max(im.width,im.height));c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);c.getContext('2d').drawImage(im,0,0,c.width,c.height);try{localStorage.setItem(key,c.toDataURL('image/jpeg',.78));alert('Fotografía guardada en este teléfono.');}catch(e){alert('La imagen es demasiado grande. Elige una foto más pequeña.');}};im.src=reader.result;};reader.readAsDataURL(file);}
$('leftPhoto').onchange=e=>compressPhoto(e.target.files[0],PHOTO_LEFT);
$('rightPhoto').onchange=e=>compressPhoto(e.target.files[0],PHOTO_RIGHT);
function datePlus(date,days){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+days);return d.toISOString().slice(0,10);}
function makeForecast(){const src=$('forecastSource').value,history=db.draws.filter(x=>x.draw===src);if(history.length<5){$('forecastOutput').textContent='Necesitamos al menos 5 resultados de ese horario. Guarda o importa resultados primero.';return;}const c=calc(history);const nums=c.survivorsD.flatMap(d=>c.survivorsT.map(t=>String(d)+String(t)));const target=src==='tarde'?'NOCHE':'TARDE';const time=src==='tarde'?'9:45 PM':'1:45 PM';const date=src==='tarde'?today():datePlus(today(),1);currentForecast={nums,target,time,date,decenas:c.survivorsD,terminales:c.survivorsT};$('forecastOutput').innerHTML='<p><b>'+target+' · '+time+'</b> · '+date+'</p><p>Decenas que quedan: <span class="gold">'+c.survivorsD.map(rangeLabel).join(' · ')+'</span></p><p>Terminales que quedan: <span class="gold">'+c.survivorsT.join(' · ')+'</span></p><div class="forecast-grid">'+nums.map(n=>'<span>'+n+'</span>').join('')+'</div><p class="muted">Combinación de las 3 decenas restantes con los 3 terminales restantes. Base: '+c.count+' resultados del horario de referencia.</p>';}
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
