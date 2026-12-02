
const KEY='flight-note-records-v1';
const DEBRIEF_KEY='flight-note-debriefs-v1';
const AIRCRAFT=[{id:'1138',area:'아산'},{id:'1155',area:'천안'},{id:'1182',area:'안성'}];
const aircraftRegistration=id=>AIRCRAFT.some(aircraft=>aircraft.id===String(id))?'HL'+id:String(id??'');
const TYPES=[{id:'LCL',label:'Local Flight',desc:'공역 내 비행 훈련'},{id:'TG',label:'Touch & Go',desc:'이착륙 반복 훈련'},{id:'CCX',label:'Cross Country',desc:'항법 비행'},{id:'기타',label:'Other',desc:'그 밖의 비행 유형'}];
const MANEUVERS=['4 Basic','Power-on Stall','Power-off Stall','Steep Turn','Slow Flight','Takeoff & Landing','기타'];
const TRAINING=[
  ['4 Basic','기본 자세와 조종 감각을 익히는 훈련','basic','주간 비행 중인 Cessna 172의 조종석'],
  ['Power-on Stall','출력 사용 상황에서의 실속 특성 학습','power-on','기수가 올라간 Cessna 172의 측면'],
  ['Power-off Stall','저출력 상태에서의 실속 특성 학습','power-off','착륙 접근 중인 Cessna 172의 측면'],
  ['Steep Turn','경사각이 큰 선회와 고도 유지','steep-turn','맑은 하늘에서 날개가 기울어진 Cessna 172'],
  ['Slow Flight','저속 비행 시 조종 특성 이해','slow-flight','비행장 위를 낮게 나는 Cessna 172'],
  ['Takeoff & Landing','이륙과 착륙 절차 복습','takeoff-landing','활주로 가까이 있는 Cessna 172']
];
const $=s=>document.querySelector(s);
const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const localDate=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const fmt=d=>new Date(`${d}T12:00:00`).toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'short'});
let records=load(),page='home',month=new Date().getMonth(),year=new Date().getFullYear(),selectedDate=localDate(),selectedId=null,step=0,editId=null,form=blank();
let trainingSelection=0;
function load(){try{const x=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(x)?x:[]}catch{return []}}
function save(nextRecords){
  try {
    localStorage.setItem(KEY,JSON.stringify(nextRecords));
  } catch {
    alert('브라우저 저장에 실패했습니다. 저장 공간 또는 브라우저 설정을 확인하세요.');
    return false;
  }
  records=nextRecords;
  return true;
}
function blank(){return {date:localDate(),time:'',type:'LCL',aircraft:'1138',area:'아산',instructor:'',duration:'',maneuvers:[],feedback:'',study:'',reflection:'',mood:'설렘'}}
function setMenu(open){
  $('.sidebar').classList.toggle('open',open);
  $('#menuToggle').setAttribute('aria-expanded',String(open));
}
function nav(p){
  page=p;
  document.querySelectorAll('.nav[data-page]').forEach(button=>{
    const active=button.dataset.page===(p==='training-detail'?'training':p);
    button.classList.toggle('active',active);
    if(active)button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  setMenu(false);
  render();
  $('#view').focus({preventScroll:true});
  window.scrollTo(0,0);
}
function recent(){return [...records].sort((a,b)=>b.date.localeCompare(a.date))}
function row(r,showManeuvers=false){
  const maneuvers=showManeuvers&&Array.isArray(r.maneuvers)?r.maneuvers:[];
  const summary=maneuvers.slice(0,2).map(m=>`<span>${escapeHTML(m)}</span>`).join('');
  return `<button class="record-row ${selectedId===r.id&&!showManeuvers?'selected':''}" data-open="${escapeHTML(r.id)}">
    <span class="record-icon" aria-hidden="true">✈</span>
    <span class="record-copy"><strong>${fmt(r.date)}</strong>
      <small>${showManeuvers?'':escapeHTML(r.type)+' · '}${escapeHTML(aircraftRegistration(r.aircraft))} · ${escapeHTML(TrainingAreas.flightArea(r)||'미등록')}공역</small>
      ${summary?`<small class="record-maneuvers">${summary}${maneuvers.length>2?`<span>외 ${maneuvers.length-2}개</span>`:''}</small>`:''}
    </span>
    <span class="arrow" aria-hidden="true">›</span>
  </button>`;
}
function renderHome(){
  const latest=recent();
  const review=latest.find(r=>typeof r.study==='string'&&r.study.trim());
  const reviewItems=review?.study.trim().split(/\r?\n/).filter(line=>line.trim())??[];
  const hours=records.reduce((sum,r)=>sum+(Number(r.duration)||0),0);
  const maneuvers=new Set(records.flatMap(r=>r.maneuvers||[])).size;
  const stats=[
    ['✈','총 비행',records.length+'회'],
    ['◷','누적 비행시간',hours.toFixed(1)+' h'],
    ['◇','훈련한 기동',maneuvers+'개'],
    ['▦','최근 비행',latest[0]?latest[0].date.slice(5).replace('-',' / '):'—']
  ];
  return `<div class="dashboard">
  <div class="dashboard-masthead" aria-hidden="true"><span>Flight Note</span><small>CESSNA 172 TRAINING LOG</small></div>
  <section class="hero">
    <div class="hero-copy">
      <span class="eyebrow">MY FLIGHT JOURNEY</span>
      <h1>오늘도, 하늘에 <span>한 걸음 더.</span></h1>
      <p>오늘의 비행과 배운 점을 기록해 보세요.</p>
      <button class="btn" data-action="new">새 비행 기록 <span aria-hidden="true">→</span></button>
    </div>
    <figure class="dashboard-polaroid">
      ${aviationPhoto('hero','구름 위를 비행하는 Cessna 172','hero-photo','eager')}
      <figcaption>Cessna 172</figcaption>
    </figure>
    <span class="dashboard-stamp" aria-hidden="true"><small>FLIGHT NOTE</small><b>✈</b><small>CESSNA 172</small></span>
  </section>
  <div class="stats-grid">${stats.map(([icon,label,value])=>`<article class="card stat dashboard-stat">
    <span><i aria-hidden="true">${icon}</i>${label}</span><strong>${value}</strong>
  </article>`).join('')}</div>
  <div class="two-col dashboard-panels">
    <section class="card panel journey-panel">
      <div class="section-title"><h2><span aria-hidden="true">Recent Flights</span> 최근 비행 기록</h2><button class="text-button" data-action="calendar">달력에서 보기 →</button></div>
      ${latest.length?`<ol class="journey-timeline">${latest.slice(0,4).map(r=>`<li>${row(r,true)}</li>`).join('')}</ol>`:`<div class="dashboard-empty">
        <span class="empty-icon" aria-hidden="true">✈</span>
        <strong>아직 비행 기록이 없어요.</strong>
        <p>첫 비행을 기록하면 여기에 표시됩니다.</p>
        <button class="text-button" data-action="new">첫 비행 기록하기 →</button>
      </div>`}
    </section>
    <section class="card panel briefing-preview">
      <div class="section-title"><h2><span aria-hidden="true">Next Training</span> 다음 비행 준비</h2></div>
      ${review?`<div class="review-preview">
        <h3>다음 비행 전 복습</h3>
        <time datetime="${escapeHTML(review.date)}">${fmt(review.date)}</time>
        <ul>${reviewItems.map(item=>`<li>${escapeHTML(item)}</li>`).join('')}</ul>
        <button class="text-button" data-open="${escapeHTML(review.id)}">복습 기록 열기 →</button>
      </div>`:`<p class="panel-copy">${latest.length?'저장된 복습 항목이 없어요. 비행 전에는 청주공항의 공식 날씨 자료를 확인하세요.':'비행 전에는 청주공항의 공식 날씨 자료를 확인하세요.'}</p>`}
      <a class="btn secondary aviation-weather-shortcut" href="${escapeHTML($('#aviation-weather-link').href)}" target="_blank" rel="noopener noreferrer" aria-label="항공 날씨 (새 탭)">항공 날씨 <span aria-hidden="true">↗</span></a>
    </section>
  </div>
</div>`;
}
function dateStr(y,m,d){return `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`}
function renderCalendar(){
  const intentionDates=TrainingIntentions.byDate();
  const first=new Date(year,month,1).getDay();
  const days=new Date(year,month+1,0).getDate();
  const monthPrefix=dateStr(year,month,1).slice(0,7)+'-';
  const byDate=new Map();
  for(const record of records){
    if(!record.date?.startsWith(monthPrefix))continue;
    if(!byDate.has(record.date))byDate.set(record.date,[]);
    byDate.get(record.date).push(record);
  }
  const todayDate=localDate();
  let cells='';
  const cellCount=Math.ceil((first+days)/7)*7;
  for(let i=0;i<cellCount;i++){
    const day=i-first+1;
    if(day<1||day>days){
      cells+='<span class="day other" aria-hidden="true"></span>';
      continue;
    }
    const date=dateStr(year,month,day);
    const count=byDate.get(date)?.length??0;
    const intentionCount=intentionDates.get(date)?.length??0;
    const today=date===todayDate;
    const chosen=date===selectedDate;
    cells+=`<button class="day ${today?'today':''} ${chosen?'chosen':''} ${count?'has-flight':''}"
      data-date="${date}" aria-pressed="${chosen}" ${today?'aria-current="date"':''}
      aria-label="${fmt(date)}${count?' · 비행 '+count+'건':''}${intentionCount?' · 훈련의향서 '+intentionCount+'건':''}">
      <span>${day}</span>${count||intentionCount?`<span class="flight-mark" aria-hidden="true">${count?'✈':''}${intentionCount?TrainingIntentions.documentIcon:''}</span>`:''}
    </button>`;
  }
  const dayRecords=byDate.get(selectedDate)??[];
  const selected=dayRecords.find(r=>r.id===selectedId)||dayRecords[0];
  selectedId=selected?.id??null;
  return `<header class="calendar-title">
      <span class="calendar-title-icon" aria-hidden="true"><span class="nav-icon icon-calendar"></span></span>
      <div><h1>비행 달력</h1><p>날짜를 선택해 비행일지와 훈련의향서를 펼쳐보세요.</p></div>
      <button type="button" class="btn secondary" data-action="new">+ 새 비행 기록</button>
    </header>
    <div class="calendar-layout">
      <section class="calendar-sidebar" aria-labelledby="calendar-month">
        <div class="calendar-sheet">
          <div class="cal-head">
            <button type="button" class="circle-btn" data-month="-1" aria-label="이전 달">‹</button>
            <h2 id="calendar-month" aria-live="polite">${year}년 ${month+1}월</h2>
            <button type="button" class="circle-btn" data-month="1" aria-label="다음 달">›</button>
          </div>
          <div class="calendar-grid">${['일','월','화','수','목','금','토'].map(day=>`<div class="weekday">${day}</div>`).join('')}${cells}</div>
          <p class="calendar-legend"><span><i aria-hidden="true">✈</i> 비행일지</span><span>${TrainingIntentions.documentIcon} 훈련의향서</span></p>
        </div>
        <section class="calendar-flights">
          <div class="calendar-flights-heading">
            <h3><time datetime="${selectedDate}">${Number(selectedDate.slice(5,7))}월 ${Number(selectedDate.slice(8))}일</time>의 비행 <span>(${dayRecords.length}건)</span></h3>
          </div>
          ${dayRecords.length?`<ol class="calendar-flight-list">${dayRecords.map((r,index)=>`<li>
            <button type="button" class="calendar-flight-row" data-open="${escapeHTML(r.id)}" data-calendar-flight
              aria-pressed="${r.id===selectedId}" aria-controls="calendar-logbook">
              <span class="calendar-flight-index" aria-hidden="true">✈</span><span class="calendar-sr-only">${index+1}번째 비행, </span>
              <span class="calendar-flight-summary"><strong>${escapeHTML([r.type,aircraftRegistration(r.aircraft)].filter(Boolean).join(' · '))}</strong>
                <small>${escapeHTML([TrainingAreas.flightArea(r) ? TrainingAreas.flightArea(r)+'공역' : '',r.duration?r.duration+' h':''].filter(Boolean).join(' · '))}</small></span>
              <span class="arrow" aria-hidden="true">›</span>
            </button>
          </li>`).join('')}</ol>`:`<p class="panel-copy">이 날짜에는 비행 기록이 없어요.</p><button class="btn secondary" data-action="new-date">이 날짜에 기록하기 +</button>`}
        </section>
      </section>
      <section class="logbook" id="calendar-logbook" tabindex="-1" aria-label="선택한 날짜 상세">
        ${TrainingIntentions.calendarDetail(intentionDates.get(selectedDate)??[],selected?renderDetail(selected):`<header class="log-header log-empty"><h2 class="log-date">${fmt(selectedDate)}</h2><p>이 날짜에 기록한 비행이 없어요.</p></header>`)}
      </section>
    </div>`;
}
function renderDetail(r){
  const details=[
    ['✈','항공기',aircraftRegistration(r.aircraft)],
    ['◷','비행시간',r.duration?r.duration+' h':'미입력'],
    ['⌖','훈련 공역',TrainingAreas.flightArea(r) ? TrainingAreas.flightArea(r)+'공역' : '미입력'],
    ['♙','담당 교관',r.instructor||'미입력'],
    ['◇','비행 유형',r.type||'미입력']
  ];
  for(const [field,label] of [['participation','참여 구분'],['courseStage','교육 과정 및 훈련 단계'],['lesson','Lesson Number'],['landings','착륙 횟수']]){
    if(r[field]!=null&&r[field]!=='')details.push(['',label,r[field]]);
  }
  const reviewItems=String(r.study??'').split(/\r?\n/).filter(line=>line.trim());
  const flightDay=new Date(`${r.date}T12:00:00`);
  const weekday=flightDay.toLocaleDateString('ko-KR',{weekday:'short'});
  const journalNumber=String(records.indexOf(r)+1).padStart(3,'0');
  const dateTitle=`${flightDay.getFullYear()}. ${flightDay.getMonth()+1}. ${flightDay.getDate()} (${weekday})`;
  return `<header class="log-header">
    <div class="log-title"><span class="eyebrow">FLIGHT JOURNAL · ${journalNumber}</span><h2 class="log-date"><time datetime="${escapeHTML(r.date+(r.time?'T'+r.time:''))}">${dateTitle}${r.time?' · '+escapeHTML(r.time):''}</time></h2></div>
    <div class="detail-actions">
      <button type="button" class="btn secondary" data-edit="${escapeHTML(r.id)}"><span aria-hidden="true">✎</span> 수정</button>
      <button type="button" class="btn secondary log-delete" data-delete="${escapeHTML(r.id)}"><span class="log-trash" aria-hidden="true"></span> 삭제</button>
    </div>
  </header>
  <dl class="info-grid">${details.map(([icon,label,value])=>`<div><dt><span aria-hidden="true">${icon}</span> ${label}</dt><dd>${escapeHTML(value)}</dd></div>`).join('')}</dl>
  <div class="log-entry">
    <section class="log-section log-feedback"><h3>교관 피드백</h3><p>${escapeHTML(r.feedback||'기록 없음')}</p></section>
    <section class="log-section log-review"><h3>다음 비행 전 복습</h3>
      ${reviewItems.length?`<ul class="log-review-list">${reviewItems.map(item=>`<li><span>${escapeHTML(item)}</span></li>`).join('')}</ul>`:'<p>기록 없음</p>'}
    </section>
    ${r.reflection?`<section class="log-section log-reflection"><h3>오늘의 한 줄</h3><blockquote>${escapeHTML(r.reflection)}</blockquote></section>`:''}
    ${[['trainingContent','실시한 훈련'],['selfAssessment','부족했던점/배운점']].filter(([field])=>r[field]).map(([field,label])=>`<section class="log-section"><h3>${label}</h3><p>${escapeHTML(r[field])}</p></section>`).join('')}
    ${(r.maneuvers||[]).length||r.mood?`<details class="log-context"><summary>훈련 기동과 기분</summary>
      ${r.mood?`<p>${escapeHTML(r.mood)}</p>`:''}
      <div class="pills">${(r.maneuvers||[]).map(m=>`<span class="pill">${escapeHTML(m)}</span>`).join('')}</div>
    </details>`:''}
  </div>`;
}
function options(items,value,key){const icons={LCL:"✈",TG:"⇆",CCX:"⌖",기타:"⋯"};return `<div class="options">${items.map(x=>`<button type="button" class="option ${value===x.id?'active':''}" aria-pressed="${value===x.id}" data-choice="${key}" data-value="${escapeHTML(x.id)}"><span class="wizard-option-icon" aria-hidden="true">${key==="aircraft"?"✈":icons[x.id]}</span><b>${escapeHTML(key==='aircraft'?aircraftRegistration(x.id):x.id)}</b><span class="option-indicator" aria-hidden="true">${value===x.id?'✓':''}</span><small>${escapeHTML(x.label||x.desc||'')}</small></button>`).join('')}</div>`}
function renderWizard(){let titles=['오늘은 어떤 비행을 했나요?','오늘의 비행 파트너는?','어느 하늘을 날았나요?','하늘에서 무엇을 했나요?','오늘은 무엇을 배웠나요?','오늘의 비행을 마무리해요.'],subs=['오늘의 비행 유형을 골라주세요.','함께 날았던 Cessna 172를 선택해 주세요.','비행 날짜와 훈련 공역을 확인해 주세요.','연습한 기동을 모두 선택해 주세요.','교관님의 피드백과 복습할 내용을 남겨주세요.','그날의 기분과 기억을 한 줄로 남겨보세요.'];let content='';
if(step===0)content=options(TYPES,form.type,'type');
if(step===1)content=options(AIRCRAFT.map(a=>({id:a.id,label:`Cessna 172 · 기본 공역 ${a.area}`})),form.aircraft,'aircraft');
if(step===2)content=`<div class="form-grid"><div class="field"><label for="flight-date">비행 날짜 *</label><input id="flight-date" type="date" value="${escapeHTML(form.date)}" required></div><div class="field"><label for="flight-time">비행 시각 (선택)</label><input id="flight-time" type="time" value="${escapeHTML(form.time)}"></div><div class="field"><label for="flight-area">훈련 공역 *</label><select id="flight-area">${[...new Set(['아산','천안','안성','기타',form.area].filter(Boolean))].map(a=>`<option ${a===form.area?'selected':''}>${escapeHTML(a)}</option>`).join('')}</select></div><div class="field"><label for="flight-instructor">담당 교관 (선택)</label><input id="flight-instructor" value="${escapeHTML(form.instructor)}" placeholder="교관 성함"></div><div class="field"><label for="flight-duration">비행시간 (시간 단위, 선택)</label><input id="flight-duration" type="number" min="0" max="24" step=".1" value="${escapeHTML(form.duration)}" placeholder="예: 1.3"></div></div>`;
if(step===3)content=`<p id="wizard-maneuver-count" class="wizard-maneuver-count" role="status">${form.maneuvers.length}개 선택</p><div class="check-grid">${MANEUVERS.map(m=>`<label class="check-item maneuver-choice"><input type="checkbox" data-maneuver="${escapeHTML(m)}" ${form.maneuvers.includes(m)?'checked':''}>${escapeHTML(m)}</label>`).join('')}</div>`;
if(step===4)content=`<div class="field wizard-notes"><label for="feedback">교관님의 피드백</label><textarea id="feedback" placeholder="잘했던 점, 지적받은 점, 개선할 점">
${escapeHTML(form.feedback)}</textarea></div><div class="field wizard-notes"><label for="study">다음 비행 전 복습할 내용</label><textarea id="study" placeholder="다음 비행 전에 꼭 기억할 것은?">
${escapeHTML(form.study)}</textarea></div>`;
if(step===2)content+=TrainingIntentions.flightFields(form);
if(step===4)content+=TrainingIntentions.flightNotes(form);
if(step===5)content=`<div class="field"><span class="field-label" id="mood-label">오늘의 비행 기분</span><div class="mood-row" role="group" aria-labelledby="mood-label">${['설렘','뿌듯함','아쉬움','도전','차분함'].map(m=>`<button class="mood ${form.mood===m?'active':''}" aria-pressed="${form.mood===m}" data-choice="mood" data-value="${m}">${m}</button>`).join('')}</div></div><div class="field wizard-reflection"><label for="reflection">오늘의 한 줄</label><textarea id="reflection" placeholder="오늘의 하늘은 어떤 기억으로 남았나요?">
${escapeHTML(form.reflection)}</textarea></div><section class="note wizard-summary" aria-labelledby="wizard-summary-heading">
  <h3 id="wizard-summary-heading"><span aria-hidden="true">✈</span> 저장 전 비행 요약</h3>
  <dl>${[
    ['날짜',form.time?form.date+' '+form.time:form.date],['비행 유형',form.type],['항공기',aircraftRegistration(form.aircraft)],
    ['훈련 공역',form.area],['담당 교관',form.instructor||'미입력'],
    ['비행시간',form.duration?form.duration+' h':'미입력'],['훈련 기동',form.maneuvers.length+'개']
  ].map(([label,value])=>`<div><dt>${label}</dt><dd>${escapeHTML(value)}</dd></div>`).join('')}</dl>
</section>`;
const steps=['비행 유형','항공기','비행 정보','훈련 기동','피드백','마무리'];
return `<div class="wizard">
  <header class="wizard-top">
    <h1>${editId?'비행 기록 수정':'새 비행 기록'}</h1>
    <span class="eyebrow">CESSNA 172 FLIGHT JOURNAL</span>
  </header>
  <ol class="wizard-steps" aria-label="작성 단계">${steps.map((label,index)=>`<li ${index===step?'aria-current="step"':''} class="${index<step?'done':''}"><span class="step-point" aria-hidden="true">${index<step?'✓':String(index+1).padStart(2,'0')}</span><span>${label}</span></li>`).join('')}</ol>
  <section class="card wizard-card" aria-labelledby="stepHeading">
    <div class="wizard-page-heading">
      <p class="wizard-page-step">${String(step+1).padStart(2,"0")} / 06 · ${steps[step]}</p>
      <h2 id="stepHeading" tabindex="-1"><span>${titles[step]}</span></h2><p>${subs[step]}</p>
      ${step===0||step===1?'<span class="wizard-stamp" aria-hidden="true"><b>✈</b> FLIGHT NOTE <small>C172</small></span>':''}
    </div>
    <div class="wizard-page-body">${content}</div>
    <div class="wizard-actions">
      <button type="button" class="btn secondary" data-action="back">${step===0?'취소':'← 이전'}</button>
      <button type="button" class="btn" data-action="${step===5?'save':'next'}">${step===5?'비행 기록 저장':'다음 단계 →'}</button>
    </div>
  </section>
</div>`;
}
function aviationPhoto(file,alt,variant='',loading='lazy'){
  return `<div class="aviation-photo ${variant}">
    <img src="assets/aviation/${file}.jpg" alt="${escapeHTML(alt)}" loading="${loading}" decoding="async">
    <span class="photo-fallback" aria-hidden="true">CESSNA 172</span>
  </div>`;
}
function journalHeading(title,label,description){
  return `<header class="journal-heading">
    <span class="journal-heading-script" aria-hidden="true">${label}</span>
    <h1>${title}</h1><p>${description}</p>
    <span class="journal-heading-stamp" aria-hidden="true">✈</span>
  </header>`;
}
function renderTraining(){
  const summaries=FlightDebrief.summaries();
  const icons=["✈","↗","↘","⤺","◷","⇆"];
  const cards=TRAINING.map(([name],index)=>{
    const {count,latest}=summaries[index];
    const number=String(index+1).padStart(2,'0');
    return `<article class="card maneuver-card">
      <div class="maneuver-index"><span class="journal-maneuver-icon" aria-hidden="true">${icons[index]}</span><span>${number}</span></div>
      <h2><button type="button" class="maneuver-link" data-training="${index}">${escapeHTML(name)} <span aria-hidden="true">↗</span></button></h2>
      <dl class="maneuver-meta">
        <div><dt>연습 횟수</dt><dd class="maneuver-count${count?'':' is-empty'}"><span class="maneuver-count-number">${count}</span><span class="maneuver-count-unit">회</span></dd></div>
        <div><dt>최근 연습</dt><dd class="maneuver-date">${latest?`<time datetime="${escapeHTML(latest.date)}">${fmt(latest.date)}</time>`:'—'}</dd></div>
      </dl>
    </article>`;
  });
  return `<div class="journal-view journal-training">
    ${journalHeading('비행 훈련','Training Notes','기동을 선택해 훈련 이력과 복습 노트를 살펴보세요.')}
    <div class="training-grid maneuver-grid">${cards.join('')}</div>
  </div>`;
}
function readDebriefs(){
  const notes=JSON.parse(localStorage.getItem(DEBRIEF_KEY)??'{}');
  if(!notes||typeof notes!=='object'||Array.isArray(notes))throw new Error('Invalid debrief data');
  return notes;
}
function debriefId(flightId,maneuverId){
  return JSON.stringify([flightId,maneuverId]);
}
function render(){TrainingAreas.unmount();let pages={home:renderHome,calendar:renderCalendar,new:renderWizard,training:renderTraining,'training-detail':FlightDebrief.render,airspace:TrainingAreas.render,stats:FlightProgress.render,intention:TrainingIntentions.render};$('#view').innerHTML=(pages[page]||renderHome)();if(page==='airspace')TrainingAreas.mount();}
function collect(){
  const get=id=>$('#'+id)?.value??'';
  if(step===2){
    form.date=get('flight-date');form.time=get('flight-time');form.area=get('flight-area');
    form.instructor=get('flight-instructor');form.duration=get('flight-duration');
    for(const field of ['participation','courseStage','lesson'])form[field]=get('int-flight-'+field);
    const landings=get('int-flight-landings');
    form.landings=landings&&!/^\d+$/.test(landings)&&Number.isInteger(Number(landings))
      ? String(BigInt(Number(landings))) : landings;
  }
  if(step===4){
    form.feedback=get('feedback');form.study=get('study');
    for(const field of ['trainingContent','selfAssessment'])form[field]=get('int-flight-'+field);
  }
  if(step===5)form.reflection=get('reflection');
}
function validateFlightDetails(){
  const date=$('#flight-date');
  const area=$('#flight-area');
  const duration=$('#flight-duration');
  if(!date.reportValidity()||!area.reportValidity())return false;
  if(duration.validity.valid)return $('#int-flight-landings').reportValidity();
  alert('비행시간은 비워 두거나 0~24시간 사이에서 0.1시간 단위로 입력해 주세요.');
  duration.focus();
  return false;
}
function startNew(date=localDate()){form=blank();form.date=date;step=0;editId=null;nav('new')}
document.addEventListener('click',e=>{let n=e.target.closest('.nav[data-page]');if(n){if(n.dataset.page==='new')startNew();else nav(n.dataset.page);return}if(e.target.closest('#menuToggle')){const open=!$('.sidebar').classList.contains('open');setMenu(open);if(open)$('.nav.active')?.focus();return}let a=e.target.closest('[data-action]');if(a){let action=a.dataset.action;if(action==='new')startNew();else if(action==='new-date')startNew(selectedDate);else if(action==='calendar')nav(action);else if(action==='back'){collect();if(step===0)nav('calendar');else{step--;render();$('#stepHeading').focus()}}else if(action==='next'){
  if(step===2&&!validateFlightDetails())return;
  collect();
  step++;
  render();
  $('#stepHeading').focus();
}else if(action==='save'){
  if(page!=='new'||step!==5||a.disabled)return;
  a.disabled=true;
  collect();
  const r={...form,id:editId||('flight-'+Date.now()+'-'+Math.random().toString(36).slice(2,7))};
  const nextRecords=editId?records.map(x=>x.id===editId?r:x):[...records,r];
  if(!save(nextRecords)){
    a.disabled=false;
    a.focus();
    return;
  }
  selectedDate=r.date;
  selectedId=r.id;
  TrainingIntentions.selectFlights();
  year=Number(r.date.slice(0,4));
  month=Number(r.date.slice(5,7))-1;
  editId=null;
  nav('calendar');
}return}
const trainingCard=e.target.closest('[data-training]');
if(trainingCard){
  trainingSelection=Number(trainingCard.dataset.training);
  FlightDebrief.reset();
  nav('training-detail');
  return;
}
if(e.target.closest('[data-training-back]')){
  nav('training');
  $(`[data-training="${trainingSelection}"]`)?.focus();
  return;
}
const choice=e.target.closest('[data-choice]');
if(choice){
  const {choice:key,value}=choice.dataset;
  collect();
  if(key==='aircraft'&&value!==form.aircraft){
    form.area=AIRCRAFT.find(x=>x.id===value)?.area||form.area;
  }
  form[key]=value;
  render();
  $('[data-choice][aria-pressed="true"]')?.focus({preventScroll:true});
  return;
}
let date=e.target.closest('[data-date]');if(date){selectedDate=date.dataset.date;selectedId=null;TrainingIntentions.selectDay();render();$('.day.chosen')?.focus({preventScroll:true});return}
const monthButton=e.target.closest('[data-month]');
if(monthButton){
  const targetMonth=new Date(year,month+Number(monthButton.dataset.month),1);
  year=targetMonth.getFullYear();
  month=targetMonth.getMonth();
  const lastDay=new Date(year,month+1,0).getDate();
  const day=Math.min(Number(selectedDate.slice(8)),lastDay);
  selectedDate=dateStr(year,month,day);
  selectedId=null;
  TrainingIntentions.selectDay();
  render();
  $(`[data-month="${monthButton.dataset.month}"]`)?.focus({preventScroll:true});
  return;
}
let op=e.target.closest('[data-open]');if(op){let r=records.find(x=>x.id===op.dataset.open);if(r){selectedId=r.id;selectedDate=r.date;year=Number(r.date.slice(0,4));month=Number(r.date.slice(5,7))-1;TrainingIntentions.selectFlights();
  if(op.hasAttribute?.('data-calendar-flight')&&page==='calendar'){
    const listScroll=$('.calendar-flight-list')?.scrollTop??0;
    render();
    const list=$('.calendar-flight-list');
    if(list)list.scrollTop=listScroll;
    if(window.matchMedia?.('(max-width: 1020px)').matches)$('#calendar-logbook')?.focus();
    else $('.calendar-flight-row[aria-pressed="true"]')?.focus({preventScroll:true});
  }else{
    const fromTrainingArea=page==='airspace';
    nav('calendar');
    if(fromTrainingArea)$('#calendar-logbook')?.focus();
  }
}return}
let ed=e.target.closest('[data-edit]');if(ed){let r=records.find(x=>x.id===ed.dataset.edit);if(r){form={...blank(),...JSON.parse(JSON.stringify(r)),area:TrainingAreas.flightArea(r)||'기타'};editId=r.id;step=0;nav('new')}return}
let del=e.target.closest('[data-delete]');if(del){if(confirm('이 비행 기록을 삭제할까요? 이 작업은 되돌릴 수 없습니다.')){if(save(records.filter(x=>x.id!==del.dataset.delete))){selectedId=null;render()}}}});
document.addEventListener('error',e=>{
  if(e.target.matches?.('.aviation-photo img')){
    e.target.parentElement.classList.add('photo-missing');
  }
},true);
document.addEventListener('change',e=>{
  const maneuver=e.target.closest('[data-maneuver]');
  if(!maneuver)return;
  const value=maneuver.dataset.maneuver;
  form.maneuvers=maneuver.checked?[...new Set([...form.maneuvers,value])]:form.maneuvers.filter(x=>x!==value);
  $('#wizard-maneuver-count').textContent=form.maneuvers.length+'개 선택';
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('.sidebar').classList.contains('open')){
    setMenu(false);
    $('#menuToggle').focus();
  }
});
$('#todayLabel').dateTime=localDate();
$('#todayLabel').textContent=new Date().toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric'});
render();
