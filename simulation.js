/* Shared F1 simulation. Ratings are game parameters, not historical measurements. */
const SIM_DRIVER_KEYS = ['qualifying','race','tyres','wet','start','consistency','feedback'];
const SIM_CAR_KEYS = ['aero','motor','fiab'];
const SIM_FACTORY_KEYS = ['facilities','tools','leadership','stability'];
const simClamp = (v,lo=0,hi=100) => Math.max(lo,Math.min(hi,v));
const simText = (es,en,pt) => L(es,en,{pt});
function simHash(s){ let h=2166136261; for(const c of String(s)) h=Math.imul(h^c.charCodeAt(0),16777619); return h>>>0; }
function simLabel(k){
  const labels={qualifying:['Clasificación','Qualifying','Classificação'],race:['Ritmo','Race pace','Ritmo'],tyres:['Neumáticos','Tyres','Pneus'],wet:['Lluvia','Wet weather','Chuva'],start:['Salida','Start','Largada'],consistency:['Consistencia','Consistency','Consistência'],feedback:['Desarrollo','Feedback','Feedback técnico'],facilities:['Instalaciones','Facilities','Instalações'],tools:['Herramientas','Tools','Ferramentas'],leadership:['Dirección técnica','Technical leadership','Liderança técnica'],stability:['Estabilidad','Stability','Estabilidade'],aero:['Aerodinámica','Aerodynamics','Aerodinâmica'],motor:['Motor','Engine','Motor'],traction:['Tracción','Traction','Tração'],efficiency:['Eficiencia en rectas','Straight-line efficiency','Eficiência nas retas'],fiab:['Fiabilidad','Reliability','Confiabilidade'],current:['Coche actual','Current car','Carro atual'],structure:['Estructura','Structure','Estrutura'],regulation:['Próximo reglamento','Next regulations','Próximo regulamento']};
  return simText(...(labels[k]||[k,k,k]));
}
function simDriver(d,player=false,persist=true){
  const owner=player?S:d;
  let traits=owner.simTraits;
  if(!traits){
    const name=player?'PLAYER:'+((typeof sel!=='undefined'&&sel.name)||''):d.name;
    const values=SIM_DRIVER_KEYS.map(k=>(simHash(name+':'+k)%1701)/100-8.5);
    const mean=values.reduce((a,b)=>a+b,0)/values.length;
    traits=Object.fromEntries(SIM_DRIVER_KEYS.map((k,i)=>[k,values[i]-mean]));
  }
  if(persist) owner.simTraits=traits;
  const base=player?(S.ovr??75):(d.skill??75);
  const style=player&&typeof sel!=='undefined'?({agresivo:{qualifying:2,start:2,consistency:-4},tecnico:{feedback:3,wet:3,start:-3,race:-3},consistente:{consistency:4,tyres:2,qualifying:-3,start:-3}}[sel.style]||{}):{};
  return Object.fromEntries(SIM_DRIVER_KEYS.map(k=>[k,simClamp(base+(traits[k]||0)+(style[k]||0)+(player&&k==='wet'?(S.wetMaster||0)*6:0))]));
}
// UI references live outside the save. Inspecting a driver never initializes traits or consumes RNG.
let simViewState, simViewIds=new WeakMap(), simViews=new Map(), simViewNext=0;
function simOverall(d,player=false){ return Math.round(simClamp(player?(S.ovr??75):(d.skill??75))); }
function simDriverHTML(d,player=false){
  const owner=player?S:d;
  if(simViewState!==S){ simViewState=S;simViewIds=new WeakMap();simViews.clear(); }
  const label=player?'':'<strong>OVR '+simOverall(d,player)+'</strong>';
  if(!player&&!d.name) return label;
  let id=simViewIds.get(owner);
  if(!id){ id=String(++simViewNext);simViewIds.set(owner,id);simViews.set(id,{d,player}); }
  return '<span class="sim-overall" data-sim-driver="'+id+'">'+label+'</span>';
}
function simDetails(id,origin){
  const ref=simViews.get(id); if(!ref||simViewState!==S) return;
  const {d,player}=ref, a=simDriver(d,player,false);
  const name=player?sel.name:d.name;
  const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let dialog=document.getElementById('simDriverDialog');
  if(!dialog){ dialog=document.createElement('dialog');dialog.id='simDriverDialog';document.body.appendChild(dialog); }
  dialog.setAttribute('aria-labelledby','simDriverTitle');
  const potential=!player&&d.age<=27&&Number.isFinite(d.ceil)?'<p>'+simText('Potencial','Potential','Potencial')+' · '+ '★'.repeat(Math.max(tpStarsN(d.skill,false),tpStarsN(d.ceil,true)))+'</p>':'';
  dialog.innerHTML='<button type="button" class="sim-close" aria-label="'+simText('Cerrar','Close','Fechar')+'">×</button><h2 id="simDriverTitle">'+escape(name)+'</h2><p class="sim-detail-ovr">OVR '+simOverall(d,player)+'</p><dl>'+SIM_DRIVER_KEYS.map(k=>'<div><dt>'+simLabel(k)+'</dt><dd>'+Math.round(a[k])+'</dd></div>').join('')+'</dl>'+potential+'<p class="sim-detail-note">'+simText('Las especialidades varían respecto al nivel general del piloto.','Specialties vary relative to the driver’s overall rating.','As especialidades variam em relação ao nível geral do piloto.')+'</p>';
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>{ if(origin?.isConnected) origin.focus(); };
  dialog.showModal();
}
function simHydrateRatings(){
  document.querySelectorAll('[data-sim-driver]:not([data-sim-ready])').forEach(marker=>{
    marker.dataset.simReady='1';
    const ref=simViews.get(marker.dataset.simDriver); if(!ref) return;
    const button=document.createElement('button');button.type='button';button.className='sim-details';
    button.textContent=simText('Detalles','Details','Detalhes');
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-label',button.textContent+' · '+(ref.player?sel.name:ref.d.name));
    button.onclick=event=>{event.stopPropagation();simDetails(marker.dataset.simDriver,button);};
    const offer=marker.closest('button');
    if(offer){
      // A separate sibling action preserves the offer's existing hiring behavior.
      let row=offer.parentElement;
      if(!row.classList.contains('sim-offer-row')){
        row=document.createElement('div');row.className='sim-offer-row';offer.before(row);row.appendChild(offer);
      }
      row.appendChild(button);
    }else marker.append(marker.textContent?' · ':'',button);
  });
}
if(typeof MutationObserver!=='undefined') document.addEventListener('DOMContentLoaded',()=>{
  new MutationObserver(simHydrateRatings).observe(document.body,{childList:true,subtree:true});
  simHydrateRatings();
});
function simEnsure(){
  S.simVersion=2; S.simTeams=S.simTeams||{}; S.f1prof=S.f1prof||{};
  // The driver-mode APXGP cameo has seats but is not in F1_TEAMS. The winter
  // market still recruits for it, so every seated team needs technical data.
  const teams=new Map(F1_TEAMS.map(t=>[t.name,t]));
  for(const tn of Object.keys(S.seats||{})) if(!teams.has(tn)) teams.set(tn,{name:tn});
  for(const t of teams.values()){
    const tn=t.name, base=S.f1perf[tn]??t.perf??75;
    if(!S.simTeams[tn]){
      const strength=.6*base+.4*(S.cache?.[tn]??base);
      const factory=Object.fromEntries(SIM_FACTORY_KEYS.map(k=>[k,simClamp(strength+(simHash(tn+k)%9)-4,35,95)]));
      S.simTeams[tn]={factory,preparation:0,plan:null,lastPlanYear:null,lastEvolution:null,resources:0,targetBaseline:base,legacyProject:0};
    }
    if(!S.f1prof[tn]){
      const keys=SIM_CAR_KEYS, shift=simHash(tn)%keys.length;
      S.f1prof[tn]=Object.fromEntries(keys.map((k,i)=>[k,i===shift?1:i===(shift+2)%keys.length?-1:0]));
    }
    const p=S.f1prof[tn];
    simMigrateProfile(p);
    for(const k of SIM_CAR_KEYS) if(!Number.isFinite(p[k])) p[k]=0;
  }
  if(Number.isFinite(S.regReg) && (!S.simRegulation || S.simRegulation.year!==S.regReg)){
    S.simRegulation={year:S.regReg,type:['aero','motor','tyres'][simHash('reg'+S.regReg)%3]};
  }
}
function simMigrateProfile(p){
  if(!['traction','efficiency','tyres'].some(k=>Object.prototype.hasOwnProperty.call(p,k))) return;
  const value=k=>Number.isFinite(p[k])?p[k]:0;
  p.aero=(value('aero')+value('traction')+value('tyres'))/3;
  p.motor=(value('motor')+value('efficiency'))/2;
  p.fiab=value('fiab');
  delete p.traction; delete p.efficiency; delete p.tyres;
  simNormalizeProfile(p);
}
function simRegAxis(type){ return type==='tyres'?'aero':type; }
function simFactory(team){ const f=S.simTeams[team].factory; return SIM_FACTORY_KEYS.reduce((n,k)=>n+f[k],0)/4; }
function simNormalizeProfile(p){
  const mean=SIM_CAR_KEYS.reduce((v,k)=>v+(p[k]||0),0)/SIM_CAR_KEYS.length;
  const scale=Math.max(1,...SIM_CAR_KEYS.map(k=>Math.abs((p[k]||0)-mean)/2));
  for(const k of SIM_CAR_KEYS) p[k]=((p[k]||0)-mean)/scale;
}
function simBudget(team){
  const f=simFactory(team), perf=S.f1perf[team]??75;
  let budget=simClamp(2+(f-60)/18+(perf-65)/25,1,5);
  if(team===S.tpTeam && S.tpOwner?.k==='cut') budget*=.8;
  if(team===S.tpTeam && S.tpOwner?.k==='brand') budget*=1.15;
  return budget;
}
function simAutoPlan(team){
  const f=simFactory(team), perf=S.f1perf[team]??75, left=(S.regReg??9999)-yearNow();
  if(left<=2 && (perf<86 || S.simTeams[team].preparation<2)) return 'regulation';
  return f<perf-3 || (perf<78 && f<82) ? 'structure':'current';
}
// Existing dilemmas still write f1target. Capture only external changes; new-model
// forecasts and the already scheduled harvest are not additional investments.
function simProjectEffect(team){
  const s=S.simTeams[team],target=S.f1target[team]??S.f1perf[team];
  s.legacyProject=simClamp((s.legacyProject||0)+target-(s.targetBaseline??target),-15,15);
  s.targetBaseline=target;
  if(s.projectYear===yearNow()) return;
  const applied=simClamp(s.legacyProject*.28,-3,3);
  S.f1perf[team]=simClamp(S.f1perf[team]+applied,60,96);
  s.legacyProject-=applied;s.projectYear=yearNow();
}
function simForecast(team,value){ S.f1target[team]=value;S.simTeams[team].targetBaseline=value; }
function simInvest(team,plan){
  simEnsure(); const s=S.simTeams[team], year=yearNow();
  if(s.lastPlanYear===year) return false;
  simProjectEffect(team);
  s.plan=plan; s.lastPlanYear=year; s.resources=simBudget(team);
  const drivers=(S.seats?.[team]||[]).filter(Boolean).map(d=>d==='PLAYER'?simDriver(null,true):simDriver(d));
  const feedback=drivers.length?drivers.reduce((n,d)=>n+d.feedback,0)/drivers.length:70;
  const quality=(simFactory(team)-70)/22+(feedback-75)/35;
  const split=plan==='structure'?[.15,.75,.10]:plan==='regulation'?[.10,.10,.80]:[.80,.15,.05];
  const before=S.f1perf[team]??75;
  const gain=s.resources*split[0]*(.7+quality*.2)+simClamp(gauss(),-2,2)*.35;
  S.f1perf[team]=simClamp(before+gain,60,96);
  for(const k of SIM_FACTORY_KEYS) s.factory[k]=simClamp(s.factory[k]+s.resources*split[1]*(100-s.factory[k])/35,35,98);
  s.preparation=simClamp(s.preparation+s.resources*split[2],0,10);
  s.lastGain=S.f1perf[team]-before;
  simForecast(team,simClamp(S.f1perf[team]+(simFactory(team)-S.f1perf[team])*.15,60,96));
  s.reason=plan;
  return true;
}
function simPrepareYear(){
  simEnsure();
  if(Number.isFinite(S.regReg)&&yearNow()>=S.regReg){
    simRegReset();
    if(S.cat!=='F1') S.regUnknown=false;
  }
  for(const t of F1_TEAMS) if(S.simTeams[t.name].lastPlanYear!==yearNow()) simInvest(t.name,simAutoPlan(t.name));
  if(typeof tpCapFilial==='function') tpCapFilial();
}
function simEvolve(row){
  simEnsure();
  for(const t of F1_TEAMS){
    const n=t.name, s=S.simTeams[n]; if(s.lastEvolution===yearNow()) continue;
    simProjectEffect(n);
    s.lastEvolution=yearNow();
    const before=S.f1perf[n]??75;
    S.f1perf[n]=simClamp(before+(simFactory(n)-before)*.12-.65+simClamp(gauss(),-2,2)*.45,60,96);
    s.factory.stability=simClamp(s.factory.stability+((s.previousPlan===s.plan)?.35:-.4),35,98);
    s.previousPlan=s.plan; s.preparation*=.9;
    S.cache[n]=simClamp((S.cache[n]??before)+(before-(S.cache[n]??before))*.08,30,96);
    simForecast(n,simClamp(S.f1perf[n]+(simFactory(n)-S.f1perf[n])*.15,60,96));
    if(n!==S.tpTeam){
      const p=S.f1prof[n], keys=SIM_CAR_KEYS;
      const focus=(S.simRegulation?.year-yearNow()<=2)?simRegAxis(S.simRegulation.type):keys[simHash(n+yearNow())%keys.length];
      const donor=keys.filter(k=>k!==focus).sort((a,b)=>p[b]-p[a])[0];
      if(p[focus]<2&&p[donor]>-2){ const step=Math.min(.25,2-p[focus],p[donor]+2); p[focus]+=step; p[donor]-=step; }
    }
  }
  if(typeof tpCapFilial==='function') tpCapFilial();
  if(row){
    row.simTeams=JSON.parse(JSON.stringify(S.simTeams));
    const tn=S.tpTeam||S.team?.name;
    if(tn&&S.simTeams[tn]) row.events.push(simText('🏭 Dirección técnica: ','🏭 Technical direction: ','🏭 Direção técnica: ')+simLabel(S.simTeams[tn].plan||'current')+' · '+simText('estructura ','structure ','estrutura ')+Math.round(simFactory(tn))+'/100.');
    if(S.simRegulation?.year-yearNow()===2) row.events.push(simRegulationText());
  }
}
function simRegulationText(){
  const r=S.simRegulation; if(!r || r.year-yearNow()>2) return '';
  return simText('📐 Reglamento anunciado: ','📐 Announced regulations: ','📐 Regulamento anunciado: ')+simLabel(r.type)+' · '+r.year;
}
function simRegReset(){
  simEnsure(); const type=S.simRegulation?.type||'aero', before={...S.f1perf};
  S.simRules={type,since:yearNow()};
  const prepared=[...F1_TEAMS].sort((a,b)=>S.simTeams[b.name].preparation-S.simTeams[a.name].preparation);
  const rumor=prepared[0];
  for(const t of F1_TEAMS){
    const n=t.name,s=S.simTeams[n],p=S.f1prof[n], f=simFactory(n);
    const preparation=Math.min(10,s.preparation+(n===S.regPrepared?2:0)+(n===S.regBet?1:0));
    const retained=.42*before[n]+.58*f;
    const execution=simClamp(gauss(),-2.5,2.5)*(4.8-(s.factory.tools+s.factory.leadership)/100);
    S.f1perf[n]=simClamp(retained-5+preparation*.9+execution-p[simRegAxis(type)]*1.2,60,96);
    simForecast(n,S.f1perf[n]);s.legacyProject=0;
    const affected=[simRegAxis(type)];
    for(const k of affected) p[k]*=.35;
    simNormalizeProfile(p);
    s.preparation=0;
  }
  if(typeof tpCapFilial==='function') tpCapFilial();
  const order=[...F1_TEAMS].sort((a,b)=>S.f1perf[b.name]-S.f1perf[a.name]),brawn=order[0];
  S.regDone=true; S.regUnknown=true; S.regYear=yearNow();
  const bi=order.findIndex(t=>t.name===S.regBet);
  S.regBetGrade=bi===0?'pleno':bi>=0&&bi<4?'medias':'fallo';
  S.regReveal={brawn:brawn.name,rumor:rumor.name,rumorTrue:rumor.name===brawn.name,year:yearNow(),bet:S.regBet||null,grade:S.regBetGrade,refused:S.regBetRefused||null,technical:true,type,before};
  S.regPrepared=null;
  S.regReg=yearNow()+ (S.cat==='TP'?irnd(REG_CADA_TP[0],REG_CADA_TP[1]):irnd(REG_CADA[0],REG_CADA[1]));
  simEnsure();
  if(typeof beastKeepTop==='function') beastKeepTop(null);
  return {brawn,rumor,rumorTrue:rumor.name===brawn.name};
}
function simFactorsText(f){
  const names={car:simText('Circuito','Circuit','Circuito'),pace:simLabel('race'),tyres:simLabel('tyres'),wet:simLabel('wet'),grid:'Grid',start:simLabel('start'),bonus:simText('Decisión','Decision','Decisão'),lift:simText('Reducir el ritmo','Lifting off','Reduzir o ritmo')};
  return Object.entries(f).filter(([,v])=>Math.abs(v)>=.05).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,3).map(([k,v])=>names[k]+' '+(v>0?'+':'')+v.toFixed(1)).join(' · ');
}
function simAwardCount(){ return (S.dilWin||0)+(S.dilPod||0)+(S.tpDilWin||0)+(S.tpDilPod||0); }
function simDilemmaOutcome(text,before,liftBefore=!!S._tunelBajar){
  if(!liftBefore && S._tunelBajar) return simText(
    'La orden reduce el ritmo en el último GP. La posición final dependerá de los puntos; los demás efectos de la elección se aplican.',
    'The order reduces pace in the final GP. Final standings depend on points; other effects of the choice still apply.',
    'A ordem reduz o ritmo no último GP. A posição final dependerá dos pontos; os demais efeitos da escolha são aplicados.');
  if(simAwardCount()<=before) return text;
  return simText('La decisión mejora el ritmo en un GP; el resultado se decidirá en pista. Los demás efectos de la elección se aplican.',
    'The decision improves pace in one GP; the result will be decided on track. Other effects of the choice still apply.',
    'A decisão melhora o ritmo em um GP; o resultado será decidido na pista. Os demais efeitos da escolha são aplicados.');
}
/* Calendar IDs are the original array positions, assigned before era filtering/localization. */
function simCircuit(c){
  const id=({28:22,29:10,30:20,33:14,35:15})[c.id]??c.id;
  const fast=[3,8,18,19,24,26], corner=[1,2,4,6,7,15,16,21,22,23,32], street=[0,12,19,24,25,26,27,31,36,37,38];
  let w={aero:.22,motor:.20,traction:.20,efficiency:.18,tyres:.20};
  if(fast.includes(id)) w={aero:.10,motor:.30,traction:.15,efficiency:.35,tyres:.10};
  if(corner.includes(id)) w={aero:.40,motor:.10,traction:.10,efficiency:.10,tyres:.30};
  if(street.includes(id)&&!fast.includes(id)) w={aero:.20,motor:.10,traction:.40,efficiency:.10,tyres:.20};
  return {...c,weights:{aero:w.aero+w.traction+w.tyres,motor:w.motor+w.efficiency},tyreDemand:w.tyres,gridWeight:id===0?.22:street.includes(id)?.12:.045,wetChance:[1,2,4,5,6,8,9,21,23].includes(id)?.30:[13,24,26].includes(id)?.02:.10};
}
function simContext(round,year,total){
  const calendar=gpList(year).map(simCircuit).sort((a,b)=>a.mes-b.mes||a.id-b.id);
  const index=Math.min(calendar.length-1,Math.floor(round*calendar.length/total));
  const circuit=calendar[index]||simCircuit({id:-1,n:'GP',mes:1});
  return {circuit,wet:ch(circuit.wetChance),chaos:false,noiseMul:1};
}
function simCarEffect(team,ctx){
  const p=S.f1prof[team]||{};
  const affected=S.simRules?.type?[simRegAxis(S.simRules.type)]:[];
  const weights=Object.entries(ctx.circuit.weights).map(([k,w])=>[k,w*(affected.includes(k)?1.25:1)]);
  const sum=weights.reduce((v,[,w])=>v+w,0);
  return weights.reduce((v,[k,w])=>v+(p[k]||0)*3*w/sum,0);
}
function simEntryDriver(e){ return e.me?simDriver(null,true):simDriver(e.driver||{name:e.name,skill:75}); }
function simRaceValues(e,ctx,gridPosition,count,bonus=0){
  const a=simEntryDriver(e), baseSkill=e.me?(S.ovr??75):(e.driver?.skill??75), w=drvW();
  const car=simCarEffect(e.team,ctx)*(1-w);
  const pace=(a.race-baseSkill)*w*.65;
  const tyres=(a.tyres-baseSkill)*ctx.circuit.tyreDemand*.35;
  const wet=ctx.wet?(a.wet-baseSkill)*.35:0;
  const grid=(count/2-gridPosition)*ctx.circuit.gridWeight;
  const start=(a.start-baseSkill)*.035;
  const sigma=simClamp(4.6-a.consistency*.035,1,4.6);
  const risk=simClamp((e.dnfRate??dnfRate(yearNow()))-(S.f1prof[e.team]?.fiab||0)*.012+(100-a.consistency)*.00035,0.005,.45);
  const factors={car,pace,tyres,wet,grid,start,bonus};
  return {pace:e.base+Object.values(factors).reduce((v,x)=>v+x,0)+gauss()*sigma,risk,factors};
}
function simMarketScore(d,team){
  simEnsure(); const a=simDriver(d),plan=simAutoPlan(team), budget=simBudget(team);
  const cost=Math.max(0,(d.skill??75)-78)*.3+(d.titles||0)*.6;
  if(plan==='structure'||plan==='regulation') return (d.skill??75)*.65+(d.ceil??d.skill??75)*.20+a.feedback*.15-cost/Math.max(1,budget);
  return a.race*.65+a.qualifying*.25+a.consistency*.10-cost/Math.max(1,budget*2);
}
function simTeamHTML(team){
  simEnsure(); const s=S.simTeams[team]; if(!s) return '';
  return '<div class="sim-summary">'+SIM_FACTORY_KEYS.map(k=>simLabel(k)+' <b>'+Math.round(s.factory[k])+'</b>').join(' · ')+'<br>'+simText('Capacidad anual de inversión: ','Annual investment capacity: ','Capacidade anual de investimento: ')+simBudget(team).toFixed(1)+' · '+simText('Preparación: ','Preparation: ','Preparação: ')+s.preparation.toFixed(1)+'/10<br>'+simRegulationText()+'</div>';
}
function simPriorities(box,team,warning=''){
  simEnsure();
  for(const [plan,desc] of [
    ['current',['Dedicar recursos al rendimiento inmediato.','Allocate resources to immediate performance.','Dedicar recursos ao desempenho imediato.']],
    ['structure',['Mejorar la fábrica y el desarrollo futuro; menos mejoras ahora.','Improve the factory and future development; fewer upgrades now.','Melhorar a fábrica e o desenvolvimento futuro; menos melhorias agora.']],
    ['regulation',['Preparar el próximo coche; el éxito no está garantizado.','Prepare for new rules; success is not guaranteed.','Preparar o próximo carro; o sucesso não é garantido.']]
  ]){
    const b=document.createElement('button'); b.className='offer dilemma';
    b.innerHTML='<span class="info"><span class="name">'+simLabel(plan)+'</span><span class="sub" style="display:block">'+simText(...desc)+(plan!=='current'?warning:'')+'</span></span>';
    b.onclick=()=>{ const invested=simInvest(team,plan); if(invested&&plan!=='current'){ if(S._penProyecto) TPRE(-S._penProyecto); if(S._proyectoEnPaz) S.tpGrace=true; } tpCapFilial(); tpRepartoScreen(); };
    box.appendChild(b);
  }
}
