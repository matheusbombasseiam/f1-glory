/* Historical statistics: read-only, no simulation or random calls. */
function careerStatsData(seasons) {
  const drivers=new Map(), teams=new Map(), years=[];
  const make=(key,name)=>({key,name,titles:0,starts:0,wins:0,podiums:0,recordedWins:0,recordedPodiums:0,points:0,dnf:0,dns:0,finished:0,posSum:0,poles:0,gridCount:0,gained:0,gainedCount:0,wetStarts:0,wetWins:0,wetKnown:0,streak:0,bestStreak:0,years:[],teams:new Set(),raceCount:0});
  const get=(map,key,name)=>{if(!map.has(key))map.set(key,make(key,name));return map.get(key);};
  (seasons||[]).forEach((season,index)=>{
    if(!season.f1Standings && !season.f1Races?.length)return;
    const yd=new Map(),yt=new Map(), races=season.f1Races||[], standings=season.f1Standings||{};
    const championship=(kind,map,local)=>{
      (standings[kind]||[]).forEach(r=>{
        const key=kind==='drivers'?(r.key||r.name):r.name, a=get(map,key,r.name),b=get(local,key,r.name);
        a.flag=r.flag||a.flag; b.flag=r.flag;
        if(r.pos===1&&!r.disqualified){a.titles++;b.titles++;}
        b.points=r.disqualified?0:(r.points||0);b.champPos=r.pos;b.disqualified=!!r.disqualified;
        b.official=true;
      });
    };
    championship('drivers',drivers,yd);championship('constructors',teams,yt);
    drivers.forEach((a,key)=>{if(!yd.has(key))a.streak=0;});teams.forEach((a,key)=>{if(!yt.has(key))a.streak=0;});
    races.forEach(gp=>{
      const teamRound=new Map();
      (gp.classification||[]).forEach(r=>{
        const key=r.me?'__ME__':r.name,a=get(drivers,key,r.name),b=get(yd,key,r.name);
        a.flag=r.flag||a.flag;a.teams.add(r.team);b.teams.add(r.team);
        const t=get(teams,r.team,r.team),u=get(yt,r.team,r.team);
        if(!teamRound.has(r.team))teamRound.set(r.team,{win:false});
        const finished=r.status==='finished'||(!r.status&&r.pos!=null),start=r.status!=='dns'&&r.status!=='absent';
        [a,b,t,u].forEach(s=>{
          s.raceCount++;
          if(r.status==='dns')s.dns++;
          if(!start)return;
          s.starts++;if(r.status==='dnf')s.dnf++;
          if(finished){s.finished++;s.posSum+=r.pos;if(r.pos===1){s.wins++;s.recordedWins++;}if(r.pos<=3){s.podiums++;s.recordedPodiums++;}}
          if(Number.isFinite(r.grid)&&r.grid>0){s.gridCount++;if(r.grid===1)s.poles++;if(finished){s.gained+=r.grid-r.pos;s.gainedCount++;}}
          if(typeof gp.wet==='boolean'){s.wetKnown++;if(gp.wet){s.wetStarts++;if(finished&&r.pos===1)s.wetWins++;}}
        });
        if(!b.official)b.points+=r.points||0;
        if(!u.official)u.points+=r.points||0;
        if(finished&&r.pos===1)teamRound.get(r.team).win=true;
      });
      // A missing round breaks a streak, including substitutions and absences.
      yd.forEach((b,key)=>{const a=drivers.get(key),won=(gp.classification||[]).some(r=>(r.me?'__ME__':r.name)===key&&r.pos===1&&(r.status==='finished'||!r.status));a.streak=won?a.streak+1:0;a.bestStreak=Math.max(a.bestStreak,a.streak);b.streak=won?b.streak+1:0;b.bestStreak=Math.max(b.bestStreak,b.streak);});
      yt.forEach((b,key)=>{const a=teams.get(key),won=teamRound.get(key)?.win;a.streak=won?a.streak+1:0;a.bestStreak=Math.max(a.bestStreak,a.streak);b.streak=won?b.streak+1:0;b.bestStreak=Math.max(b.bestStreak,b.streak);});
    });
    const finalize=(local,all,official)=>local.forEach((b,key)=>{
      const a=all.get(key),record=(official||[]).find(r=>(r.key||r.name)===key);
      if(!races.length&&record){b.wins=record.wins||0;b.podiums=record.podiums||0;a.wins+=b.wins;a.podiums+=b.podiums;}
      a.points+=b.points;
      const annual={year:season.year,index,points:b.points,wins:b.wins,podiums:b.podiums,pos:b.champPos,disqualified:b.disqualified};
      a.years.push(annual);b.years.push({...annual});
    });
    finalize(yd,drivers,standings.drivers);finalize(yt,teams,standings.constructors);
    years.push({year:season.year,index,drivers:[...yd.values()],teams:[...yt.values()],races:races.length,managed:season.tpTeam||(season.cat==='TP'?(typeof season.team==='string'?season.team:season.team?.name):null)});
  });
  const clean=s=>({...s,starts:s.raceCount?s.starts:null,dnf:s.raceCount?s.dnf:null,dns:s.raceCount?s.dns:null,teams:[...s.teams].filter(Boolean),winRate:s.starts?s.recordedWins/s.starts*100:null,podiumRate:s.starts?s.recordedPodiums/s.starts*100:null,reliability:s.starts?s.finished/s.starts*100:null,avgPos:s.finished?s.posSum/s.finished:null});
  return {drivers:[...drivers.values()].map(clean),teams:[...teams.values()].map(clean),years:years.map(y=>({...y,drivers:y.drivers.map(clean),teams:y.teams.map(clean)}))};
}

const CAREER_STATS_VIEW={tab:'summary',year:'all',detailed:false,search:'',sort:'titles',selected:[],metric:'wins'};
const CAREER_STATS_ENDED=new WeakSet();
let careerStatsReturnFocus=null,careerStatsSource=null,careerStatsBodyOverflow='';
const csText=(pt,en,es=en)=>L(es,en,{pt});
function syncCareerStatsButton(){const b=document.getElementById('careerStatsButton');if(b){b.hidden=typeof S==='undefined'||!S||!Array.isArray(S.seasons);b.textContent='📊 '+csText('Estatísticas','Statistics','Estadísticas');}}
function openCareerStats(ended=false){
  if(typeof S==='undefined'||!S)return;
  if(ended){if(CAREER_STATS_ENDED.has(S))return;CAREER_STATS_ENDED.add(S);}
  if(careerStatsSource!==S){Object.assign(CAREER_STATS_VIEW,{tab:'summary',year:'all',detailed:false,search:'',sort:'titles',selected:[],metric:'wins'});careerStatsSource=S;}
  careerStatsReturnFocus=document.activeElement;
  if(document.getElementById('careerStatsModal').hidden){careerStatsBodyOverflow=document.body.style.overflow;document.body.style.overflow='hidden';}
  document.getElementById('careerStatsModal').hidden=false;renderCareerStats();document.getElementById('careerStatsClose').focus();
}
function closeCareerStats(){document.getElementById('careerStatsModal').hidden=true;document.body.style.overflow=careerStatsBodyOverflow;careerStatsReturnFocus?.focus();}
function setCareerStats(key,value){const focusId=document.activeElement?.id;CAREER_STATS_VIEW[key]=value;if(key==='tab'||key==='year')CAREER_STATS_VIEW.selected=[];renderCareerStats();if(focusId)document.getElementById(focusId)?.focus();}
function selectCareerStats(key){const focusId=document.activeElement?.id,v=CAREER_STATS_VIEW,i=v.selected.indexOf(key);if(i>=0)v.selected.splice(i,1);else if(v.selected.length<2)v.selected.push(key);renderCareerStats();if(focusId)document.getElementById(focusId)?.focus();}
function renderCareerStats(){
  const v=CAREER_STATS_VIEW,data=careerStatsData(S.seasons),slice=data.years.find(y=>String(y.index)===v.year),current=slice||data,e=escapeHTML;
  const t=csText,n=x=>x==null?'—':Number.isInteger(x)?String(x):x.toFixed(1),pct=x=>x==null?'—':n(x)+'%';
  document.getElementById('careerStatsTitle').textContent=S.retired?t('O legado da sua simulação','Your simulation legacy','El legado de tu simulación'):t('Sua simulação em números','Your simulation in numbers','Tu simulación en números');
  document.getElementById('careerStatsClose').textContent=t('Voltar','Back','Volver');
  document.getElementById('careerStatsButton').textContent='📊 '+t('Estatísticas','Statistics','Estadísticas');
  document.getElementById('careerStatsSubtitle').textContent=data.years.length?t('Dados até a temporada de ','Data through season ','Datos hasta la temporada de ')+Math.max(...data.years.map(y=>y.year)):t('As estatísticas aparecem após a primeira temporada concluída.','Statistics appear after your first completed season.','Las estadísticas aparecen tras la primera temporada completada.');
  const tabs=[['summary',t('Resumo','Summary','Resumen')],['drivers',t('Pilotos','Drivers','Pilotos')],['teams',t('Equipes','Teams','Equipos')],['seasons',t('Temporadas','Seasons','Temporadas')]];
  document.getElementById('careerStatsTabs').innerHTML=tabs.map(([key,label])=>`<button id="careerStatsTab-${key}" class="btn sm ${v.tab===key?'':'line'}" aria-pressed="${v.tab===key}" onclick="setCareerStats('tab','${key}')">${label}</button>`).join('');
  const controls=document.getElementById('careerStatsControls');
  controls.innerHTML=`<label>${t('Período','Period','Período')} <select id="careerStatsPeriod" onchange="setCareerStats('year',this.value)"><option value="all">${t('Toda a partida','Entire simulation','Toda la partida')}</option>${data.years.map(y=>`<option value="${y.index}" ${v.year===String(y.index)?'selected':''}>${y.year}</option>`).join('')}</select></label>`;
  const content=document.getElementById('careerStatsContent');
  const card=(label,value,detail='')=>`<article class="cs-card"><span>${label}</span><strong>${e(value)}</strong><small>${e(detail)}</small></article>`;
  if(v.tab==='summary'){
    const leader=rows=>[...rows].sort((a,b)=>b.titles-a.titles||b.wins-a.wins||b.points-a.points)[0];
    const d=leader(current.drivers),team=leader(current.teams),player=current.drivers.find(x=>x.key==='__ME__');
    const years=slice?[slice]:data.years,best=years.flatMap(y=>y.drivers.map(d=>({...d,year:y.year}))).sort((a,b)=>b.wins-a.wins||b.points-a.points)[0];
    const streak=[...current.drivers].sort((a,b)=>b.bestStreak-a.bestStreak)[0];
    content.innerHTML=`<h3>${t('🏆 Destaques da partida','🏆 Simulation highlights','🏆 Momentos destacados')}</h3><div class="cs-cards">${card(t('Temporadas de F1','F1 seasons','Temporadas de F1'),years.length)}${card(t('Maior campeão','Top champion','Mayor campeón'),d?.name||'—',d?`${d.titles} 🏆 · ${d.wins} ${t('vitórias','wins','victorias')}`:'')}${card(t('Equipe dominante','Leading team','Equipo dominante'),team?.name||'—',team?`${team.titles} 🏆 · ${team.wins} ${t('vitórias','wins','victorias')}`:'')}${card(t('Temporada mais vitoriosa','Most winning season','Temporada con más victorias'),best?best.name+' · '+best.year:'—',best?`${best.wins} ${t('vitórias','wins','victorias')}`:'')}${card(t('Sequência de vitórias','Winning streak','Racha de victorias'),streak?.bestStreak?streak.name:'—',streak?.bestStreak?String(streak.bestStreak)+' '+t('GPs consecutivos','consecutive GPs','GPs consecutivos'):'')}</div>`;
    const boss=S.cat==='TP';
    const owned=years.flatMap(y=>y.teams.filter(x=>x.name===y.managed));
    const personal=slice?(boss?{wins:owned.reduce((s,x)=>s+x.wins,0),podiums:owned.reduce((s,x)=>s+x.podiums,0),titles:owned.reduce((s,x)=>s+x.titles,0)}:player):{wins:S.wins||0,podiums:S.podiums||0,titles:boss?S.titles?.constr||0:S.titles?.f1||0};
    content.innerHTML+=`<h3>${t('🏁 Sua trajetória','🏁 Your journey','🏁 Tu trayectoria')}</h3><div class="cs-cards">${card(t('Títulos','Titles','Títulos'),personal?.titles??'—')}${card(t('Vitórias','Wins','Victorias'),personal?.wins??'—')}${card(t('Pódios','Podiums','Podios'),personal?.podiums??'—')}${!boss?card(t('Largadas registradas','Recorded starts','Salidas registradas'),player?.starts??'—'):card(t('Temporadas no comando','Seasons in charge','Temporadas al mando'),years.filter(y=>y.managed).length)}</div>`;
    if(!slice){const juniors=Object.entries(S.titles||{}).filter(([k,value])=>!['f1','constr'].includes(k)&&value>0);if(juniors.length)content.innerHTML+=`<p>${t('Títulos de base','Junior titles','Títulos de categorías inferiores')}: ${juniors.map(([k,value])=>e(k.toUpperCase())+' × '+value).join(' · ')}</p>`;if(S.adventures?.length)content.innerHTML+=`<p>${t('Aventuras fora da F1','Adventures outside F1','Aventuras fuera de F1')}: ${S.adventures.length} · ${t('Títulos','Titles','Títulos')}: ${S.advTitles||0}</p>`;}
  }else if(v.tab==='seasons'){
    content.innerHTML=(slice?[slice]:data.years).slice().reverse().map(y=>{
      const d=y.drivers.find(x=>x.titles),team=y.teams.find(x=>x.titles),me=y.drivers.find(x=>x.key==='__ME__'),managed=y.teams.find(x=>x.name===y.managed);
      return `<article class="cs-season"><h3>${y.year}</h3><p>🏆 ${e(d?.name||'—')} · 🏎️ ${e(team?.name||'—')}</p>${me?`<p>${t('Você','You','Tú')}: ${me.champPos?'P'+me.champPos:'—'} · ${me.points} pts · ${me.wins} ${t('vitórias','wins','victorias')}</p>`:''}${managed?`<p>${t('No seu comando','Under your management','Bajo tu mando')}: ${e(managed.name)} · ${managed.disqualified?'DSQ':managed.champPos?'P'+managed.champPos:'—'} · ${managed.points} pts</p>`:''}<button class="btn sm line" onclick="openSeasonStandings(${y.index})">🏆 ${t('Classificação','Standings','Clasificación')}</button> ${y.races?`<button class="btn sm line" onclick="openGPRaces(${y.index})">🏁 GPs</button>`:''}</article>`;
    }).join('');
  }else{
    const rows=current[v.tab],columns=[['titles',t('Títulos','Titles','Títulos')],['wins',t('Vitórias','Wins','Victorias')],['podiums',t('Pódios','Podiums','Podios')],['points',t('Pontos','Points','Puntos')]];
    if(v.detailed)columns.push(['starts',t('Largadas','Starts','Salidas')],['dnf',t('Abandonos','DNF','Abandonos')],['dns','DNS'],['avgPos',t('Chegada média','Average finish','Llegada media')],['winRate',t('% vitórias','Win %','% victorias')],['podiumRate',t('% pódios','Podium %','% podios')],['reliability',t('% concluídas','Finish %','% completadas')],['poles','Poles'],['gained',t('Posições ganhas','Positions gained','Posiciones ganadas')],['wetWins',t('Vitórias na chuva','Wet wins','Victorias en lluvia')]);
    controls.innerHTML+=`<label>${t('Buscar','Search','Buscar')} <input id="careerStatsSearch" value="${e(v.search)}" oninput="setCareerStats('search',this.value)" placeholder="${t('Nome','Name','Nombre')}"></label><label><input id="careerStatsDetailed" type="checkbox" ${v.detailed?'checked':''} onchange="setCareerStats('detailed',this.checked)"> ${t('Detalhado','Detailed','Detallado')}</label>`;
    const sorted=rows.filter(x=>x.name.toLocaleLowerCase().includes(v.search.toLocaleLowerCase())).sort((a,b)=>(v.sort==='avgPos'?(a.avgPos??Infinity)-(b.avgPos??Infinity):(b[v.sort]??-1)-(a[v.sort]??-1))||b.wins-a.wins||a.name.localeCompare(b.name));
    const encoded=key=>encodeURIComponent(key).replace(/'/g,'%27');
    content.innerHTML=`<p>${t('Selecione até dois para comparar. As conquistas abaixo pertencem a esta partida.','Select up to two to compare. These achievements belong to this simulation.','Selecciona hasta dos para comparar. Estos logros pertenecen a esta partida.')}</p><div class="cs-table-scroll"><table class="cs-table"><thead><tr><th>${t('Comparar','Compare','Comparar')}</th><th>${t('Nome','Name','Nombre')}</th>${columns.map(([key,label])=>`<th><button id="cs-sort-${key}" aria-label="${t('Ordenar por ','Sort by ','Ordenar por ')+label}" onclick="setCareerStats('sort','${key}')">${label}${v.sort===key?' ▾':''}</button></th>`).join('')}</tr></thead><tbody>${sorted.map(x=>`<tr class="${x.key==='__ME__'?'cs-player':''}"><td><input id="cs-compare-${e(x.key)}" type="checkbox" aria-label="${e(t('Comparar ','Compare ','Comparar ')+x.name)}" ${v.selected.includes(x.key)?'checked':''} ${v.selected.length===2&&!v.selected.includes(x.key)?'disabled':''} onchange="selectCareerStats(decodeURIComponent('${encoded(x.key)}'))"></td><th>${v.tab==='drivers'?(x.flag?flg(x.flag):''):teamBadge(x.name)} ${e(x.name)}${x.disqualified?' · DSQ':''}</th>${columns.map(([key])=>`<td>${['poles','gained','wetWins'].includes(key)?((key==='poles'?x.gridCount:key==='gained'?x.gainedCount:x.wetKnown)?n(x[key])+' <small>('+n(key==='poles'?x.gridCount:key==='gained'?x.gainedCount:x.wetKnown)+'/'+n(x.starts)+' GPs)</small>':'—'):key.endsWith('Rate')||key==='reliability'?pct(x[key]):n(x[key])}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="cs-note">${t('Largadas excluem DNS; médias de chegada usam corridas concluídas. Poles, posições ganhas e chuva usam somente GPs com dados disponíveis. Pontos seguem a classificação oficial; resultados de pista permanecem em equipes desclassificadas.','Starts exclude DNS; average finish uses completed races. Poles, positions gained and wet wins use only recorded data. Points follow official standings; disqualified teams retain their on-track results.','Las salidas excluyen DNS; la llegada media usa carreras terminadas. Poles, posiciones ganadas y lluvia usan datos disponibles. Los puntos siguen la clasificación oficial; equipos descalificados conservan resultados en pista.')}</p>`;
    const chosen=rows.filter(x=>v.selected.includes(x.key));
    if(chosen.length){content.innerHTML+=`<h3>${t('Comparação','Comparison','Comparación')}</h3><div class="cs-cards">${chosen.map(x=>card(x.name,`${x.titles} 🏆 · ${x.wins} 🏁`,`${x.points} pts · ${pct(x.reliability)} ${t('concluídas','finished','completadas')}`)).join('')}</div><label>${t('Evolução anual','Annual progression','Evolución anual')} <select id="careerStatsMetric" onchange="setCareerStats('metric',this.value)">${[['wins',t('Vitórias','Wins','Victorias')],['points',t('Pontos','Points','Puntos')],['pos',t('Posição no campeonato','Championship position','Posición en el campeonato')]].map(([key,label])=>`<option value="${key}" ${v.metric===key?'selected':''}>${label}</option>`).join('')}</select></label>`+careerStatsChart(chosen,slice?[slice.year]:data.years.map(y=>y.year),v.metric);}
    if(v.search){const input=document.getElementById('careerStatsSearch');input.focus();input.setSelectionRange(input.value.length,input.value.length);}
  }
  if(!data.years.length)content.innerHTML=`<div class="cs-empty">🏁<h3>${t('Sua história está começando','Your story is beginning','Tu historia está comenzando')}</h3><p>${t('Conclua uma temporada para explorar os resultados.','Complete a season to explore its results.','Completa una temporada para explorar sus resultados.')}</p></div>`;
  else if((slice?[slice]:data.years).some(y=>!y.races))content.insertAdjacentHTML('afterbegin',`<p class="cs-note">${t('Histórico parcial: algumas temporadas possuem apenas classificação final. Largadas, médias, sequências e percentuais usam somente as corridas registradas.','Partial history: some seasons have final standings only. Starts, averages, streaks and percentages use recorded races only.','Historial parcial: algunas temporadas solo tienen clasificación final. Salidas, medias, rachas y porcentajes usan carreras registradas.')}</p>`);
}
function careerStatsChart(rows,years,metric){
  const width=Math.max(640,years.length*55),height=250,pad=45,max=Math.max(1,...rows.flatMap(r=>r.years.map(y=>y[metric]||0))),color=['#e44c35','#3989dc'];
  const px=i=>pad+i*(width-pad*2)/Math.max(1,years.length-1),py=value=>metric==='pos'?pad+(value-1)/max*(height-pad*2):height-pad-value/max*(height-pad*2);
  let svg=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${csText('Evolução anual; valores disponíveis na tabela abaixo','Annual progression; values in the table below','Evolución anual; valores en la tabla inferior')}" style="min-width:${width}px"><path d="M${pad},${pad}V${height-pad}H${width-pad}" fill="none" stroke="currentColor" opacity=".3"/>`;
  years.forEach((year,i)=>svg+=`<text x="${px(i)}" y="${height-15}" text-anchor="middle" fill="currentColor" font-size="12">${year}</text>`);
  rows.forEach((row,j)=>{let previous=null;years.forEach((year,i)=>{const record=row.years.find(y=>y.year===year),value=record?.[metric];if(value==null){previous=null;return;}const x=px(i),y=py(value);if(previous)svg+=`<path d="M${previous.x},${previous.y}L${x},${y}" stroke="${color[j]}" stroke-width="3"/>`;svg+=`<circle cx="${x}" cy="${y}" r="4" fill="${color[j]}"><title>${escapeHTML(row.name)} · ${year}: ${value}</title></circle><text x="${x}" y="${y-9-j*12}" text-anchor="middle" fill="${color[j]}" font-size="12">${value}</text>`;previous={x,y};});});
  return `<div class="cs-table-scroll cs-chart">${svg}</svg></div><p>${rows.map((r,i)=>`<span style="color:${color[i]}">● ${escapeHTML(r.name)}</span>`).join(' · ')}</p><div class="cs-table-scroll"><table class="cs-table"><thead><tr><th>${csText('Ano','Year','Año')}</th>${rows.map(r=>`<th>${escapeHTML(r.name)}</th>`).join('')}</tr></thead><tbody>${years.map(year=>`<tr><td>${year}</td>${rows.map(r=>`<td>${r.years.find(y=>y.year===year)?.[metric]??'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
document.addEventListener('keydown',event=>{const modal=document.getElementById('careerStatsModal');if(modal.hidden)return;if(event.key==='Escape'){if(document.getElementById('standingsModal').style.display==='flex'||document.getElementById('gpModal').style.display==='flex')return;event.preventDefault();closeCareerStats();}if(event.key==='Tab'){if(document.getElementById('standingsModal').style.display==='flex'||document.getElementById('gpModal').style.display==='flex')return;const nodes=[...modal.querySelectorAll('button,input,select,[tabindex="0"]')].filter(x=>!x.disabled&&x.getClientRects().length);const first=nodes[0],last=nodes.at(-1);if(!modal.contains(document.activeElement)){event.preventDefault();first.focus();return;}if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}});
