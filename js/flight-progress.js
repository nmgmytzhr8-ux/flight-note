const FlightProgress = (() => {
  const palette = ['#19364f','#326c9b','#527fa5','#749cba','#9dbbd1','#42617e','#688498'];
  let metric = 'hours';
  let selectedYear;
  let selectedMonth;
  const h = value => escapeHTML(value);

  function actualFlights() {
    const unique = new Map(records.map(flight => [flight.id == null ? flight : String(flight.id),flight]));
    return [...unique.values()].filter(flight => FlightTotals.isActual(flight) && /^\d{4}-\d{2}-\d{2}$/.test(flight.date))
      .sort((a,b) => (b.date+(b.time||'')).localeCompare(a.date+(a.time||'')));
  }

  function trainingActivity(flights) {
    const summaries = FlightDebrief.summaries(flights);
    const activity = TRAINING.map(([name],index) => ({name,index,...summaries[index]}));
    const known = new Set(activity.map(item => item.name));
    const extras = new Map();
    for (const flight of flights) {
      for (const name of new Set(flight.maneuvers || [])) {
        if (!name || known.has(name)) continue;
        if (!extras.has(name)) extras.set(name,{name,count:0,latest:flight});
        extras.get(name).count++;
      }
    }
    return activity.concat([...extras.values()]).map((item,index) => ({...item,color:palette[index%palette.length]}));
  }

  function metricTile(label,value,unit,icon) {
    return `<div class="progress-metric">
      <dt>${label}</dt><dd><strong>${value===''?'—':h(value)}</strong>${value===''?'':`<span>${unit}</span>`}</dd>
      <span class="nav-icon ${icon}" aria-hidden="true"></span>
    </div>`;
  }

  function monthlyData(flights) {
    const today = new Date();
    const thisYear = today.getFullYear();
    const thisMonth = today.getMonth()+1;
    const years = [...new Set([thisYear,...flights.map(flight => Number(flight.date.slice(0,4)))])].sort((a,b)=>b-a);
    if (!years.includes(selectedYear)) {
      selectedYear = flights.some(flight => flight.date.startsWith(String(thisYear))) ? thisYear :
        Number(flights[0]?.date.slice(0,4)) || thisYear;
      selectedMonth = undefined;
    }
    const groups = Array.from({length:12},()=>[]);
    for (const flight of flights) {
      if (Number(flight.date.slice(0,4))!==selectedYear) continue;
      groups[Number(flight.date.slice(5,7))-1]?.push(flight);
    }
    if (!selectedMonth) selectedMonth = selectedYear===thisYear ? thisMonth :
      Math.max(1,groups.findLastIndex(group => group.length)+1);
    return {years,months:groups.map(group=>({hours:FlightTotals.hours(group),count:group.length})),
      currentMonth:selectedYear===thisYear?thisMonth:0};
  }

  function axisStep(max) {
    if (!max) return metric==='hours' ? 0.25 : 1;
    const rough = max/4;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const step = [1,2,2.5,5,10].map(n=>n*magnitude).find(n=>n>=rough);
    return metric==='count' ? Math.max(1,Math.ceil(step)) : Math.max(.01,step);
  }

  function renderMonthly(flights) {
    const {years,months,currentMonth} = monthlyData(flights);
    const active = months[selectedMonth-1];
    const unit = metric==='hours' ? 'h' : '회';
    const values = months.map(month=>Number(month[metric]));
    const step = axisStep(Math.max(...values));
    const ceiling = step*4;
    const axes = [4,3,2,1,0].map(n=>`<span>${Number((n*step).toPrecision(4))}</span>`).join('');
    const bars = months.map((month,index) => {
      const number = index+1;
      const selected = selectedMonth===number;
      const value = metric==='count' && !month.count ? '' : month[metric];
      const marker = number===currentMonth ? ' is-current' : '';
      const tooltip = value==='' ? '기록 없음' : value + ' ' + unit;
      return `<button type="button" class="progress-month${marker}${selected?' is-selected':''}" data-progress-month="${number}"
        aria-label="${number}월, ${tooltip}" aria-pressed="${selected}" ${number===currentMonth?'aria-current="date"':''}>
        <span class="progress-bar-slot">
          ${value!=='' ? `<span class="progress-bar${values[index]===0?' is-zero':''}" style="--bar-height:${100*values[index]/ceiling}%"></span>` : ''}
        </span>
        <span class="progress-x-label" aria-hidden="true">${number}월</span>
        <span class="progress-tooltip" aria-hidden="true">${tooltip}</span>
      </button>`;
    }).join('');
    return `<section class="progress-panel progress-monthly" id="progress-monthly" aria-labelledby="progress-monthly-title">
      <div class="progress-panel-head">
        <h2 id="progress-monthly-title">월별 비행 활동</h2>
        <div class="progress-controls">
          <div class="progress-switch" role="group" aria-label="그래프 집계 기준">
            <button type="button" data-progress-metric="hours" aria-pressed="${metric==='hours'}">비행시간</button>
            <button type="button" data-progress-metric="count" aria-pressed="${metric==='count'}">비행 횟수</button>
          </div>
          <select data-progress-year aria-label="집계 연도">${years.map(year => `<option value="${year}"${year===selectedYear?' selected':''}>${year}년</option>`).join('')}</select>
        </div>
      </div>
      <div class="progress-month-summary" role="status">
        <strong>${selectedYear}년 ${selectedMonth}월</strong>
        <span>비행시간 <b>${active.hours===''?'기록 없음':active.hours+' h'}</b></span>
        <span>비행 횟수 <b>${active.count?active.count+'회':'기록 없음'}</b></span>
      </div>
      <div class="progress-chart" aria-label="${selectedYear}년 월별 ${metric==='hours'?'비행시간':'비행 횟수'}">
        <span class="progress-y-unit" aria-hidden="true">${unit}</span>
        <div class="progress-y-labels" aria-hidden="true">${axes}</div>
        <div class="progress-plot">
          <div class="progress-grid-lines" aria-hidden="true">${'<i></i>'.repeat(5)}</div>
          <div class="progress-months">${bars}</div>
        </div>
      </div>
    </section>`;
  }

  function renderTraining(activity) {
    const total = activity.reduce((sum,item)=>sum+item.count,0);
    let offset = 0;
    const segments = activity.filter(item=>item.count).map(item=>{
      const from = offset;
      offset += item.count;
      return `${item.color} ${100*from/total}% ${100*offset/total}%`;
    });
    const ring = segments.length ? ` style="--ring:conic-gradient(${segments.join(',')})"` : '';
    const rows = activity.map(({name,index,count,color}) => {
      const label = index==null ? `<span>${h(name)}</span>` :
        `<button type="button" class="progress-maneuver-link" data-training="${index}">${h(name)}</button>`;
      return `<li${count?'':' class="is-empty"'}><i style="--legend-color:${color}" aria-hidden="true"></i>${label}<strong>${count}<small>회</small></strong></li>`;
    }).join('');
    return `<section class="progress-panel">
      <div class="progress-panel-head"><h2>기동별 훈련 현황</h2></div>
      <div class="progress-training-content">
        <div class="progress-donut"${ring} role="img" aria-label="총 기동 연습 ${total}회">
          <div aria-hidden="true"><strong>${total}<small>회</small></strong><span>총 기동 연습</span></div>
        </div>
        <ul class="progress-legend">${rows}</ul>
      </div>
    </section>`;
  }

  function renderAnalysis(activity,flights) {
    const max = Math.max(0,...activity.map(item=>item.count));
    const latestDay = activity.map(item=>item.latest?.date).filter(Boolean).sort().at(-1);
    const most = max ? activity.filter(item=>item.count===max).map(item=>item.name).join(' · ') : '';
    const untrained = max ? activity.filter(item=>item.index!=null&&!item.count).map(item=>item.name).join(' · ') || '없음' : '';
    const recent = latestDay ? activity.filter(item=>item.latest?.date===latestDay).map(item=>item.name).join(' · ') : '';
    return `<section class="progress-panel">
      <div class="progress-panel-head"><h2>훈련 분석</h2></div>
      <dl class="progress-analysis">
        ${[['가장 많이 연습한 기동',most],['아직 연습하지 않은 기동',untrained],['최근 훈련한 기동',recent],
          ['최근 비행 날짜',flights[0]?fmt(flights[0].date):'']].map(([label,value]) =>
            `<div><dt>${label}</dt><dd>${h(value || '기록 없음')}</dd></div>`).join('')}
      </dl>
    </section>`;
  }

  function flightKinds(flight) {
    const type = String(flight.flightKind || flight.type || '').toUpperCase();
    return [
      [/\bLCL\b/,'LCL'],[/\bTG\b/,'TG'],[/\b(?:CCX|X[\s-]?C)\b/,'X-C']
    ].filter(([pattern])=>pattern.test(type)).map(([,label])=>label);
  }

  function renderBreakdowns(flights) {
    const kinds = flights.flatMap(flightKinds);
    const crews = ['Dual','Solo'].map(label=>[label,FlightTotals.hours(flights.filter(flight=>
      String(flight.crew || '').toLowerCase()===label.toLowerCase()))]).filter(([,value])=>value!=='');
    const aircraft = AIRCRAFT.map(({id})=>[aircraftRegistration(id),FlightTotals.hours(flights.filter(flight=>String(flight.aircraft)===id))])
      .filter(([,value])=>value!=='');
    const landings = FlightTotals.landings(flights);
    const groups = [
      ['Dual / Solo 비행시간','h',crews],
      ['비행 유형별 횟수','회',['LCL','TG','X-C'].map(type=>[type,kinds.filter(kind=>kind===type).length]).filter(([,value])=>value)],
      ['항공기별 비행시간','h',aircraft],
      ['누적 착륙 횟수','회',landings!==''?[['기록된 착륙',landings]]:[]]
    ].filter(([, ,rows])=>rows.length);
    if (!groups.length) return '';
    return `<section class="progress-panel">
      <div class="progress-panel-head"><h2>비행 유형 및 항공기</h2></div>
      <div class="progress-breakdown">${groups.map(([title,unit,rows])=>`<div>
        <h3>${title}</h3><dl>${rows.map(([label,value])=>`<div><dt>${label}</dt><dd>${h(value)} <small>${unit}</small></dd></div>`).join('')}</dl>
      </div>`).join('')}</div>
    </section>`;
  }

  function renderPage() {
    const flights = actualFlights();
    const activity = trainingActivity(flights);
    const tiles = [
      ['누적 비행시간',FlightTotals.hours(flights),'h','progress-icon-clock'],
      ['총 비행 횟수',flights.length,'회','icon-stats'],
      ['비행 일수',new Set(flights.map(flight=>flight.date)).size,'일','icon-calendar'],
      ['훈련한 기동 종류',activity.filter(item=>item.count).length,'개','icon-training']
    ];
    return `<div class="progress-page">
      <header class="progress-cover">
        <div class="progress-cover-copy"><span class="journal-heading-script" aria-hidden="true">Flight Progress</span><h1>비행 통계</h1></div>
        <img src="assets/aviation/flight-progress.jpg" alt="푸른 하늘과 구름 사이로 비행하는 Reims-Cessna F172G">
      </header>
      <dl class="progress-metrics">${tiles.map(tile=>metricTile(...tile)).join('')}</dl>
      ${renderMonthly(flights)}
      <div class="progress-detail-grid">${renderTraining(activity)}${renderAnalysis(activity,flights)}</div>
      ${renderBreakdowns(flights)}
    </div>`;
  }

  function updateMonthly(selector) {
    $('#progress-monthly').outerHTML = renderMonthly(actualFlights());
    $(selector)?.focus({preventScroll:true});
  }

  document.addEventListener('click',event=>{
    if (page!=='stats') return;
    const button = event.target.closest('[data-progress-metric],[data-progress-month]');
    if (!button) return;
    if (button.dataset.progressMetric) {
      metric = button.dataset.progressMetric;
      updateMonthly(`[data-progress-metric="${metric}"]`);
    } else {
      selectedMonth = Number(button.dataset.progressMonth);
      updateMonthly(`[data-progress-month="${selectedMonth}"]`);
    }
  });

  document.addEventListener('change',event=>{
    if (page!=='stats' || !event.target.matches('[data-progress-year]')) return;
    selectedYear = Number(event.target.value);
    selectedMonth = undefined;
    updateMonthly('[data-progress-year]');
  });

  return {render:renderPage};
})();
