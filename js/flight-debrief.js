const FlightDebrief = (() => {
  const fields = [
    ['instructorPoints','교관 지적 사항'],['mistake','나의 실수'],
    ['cause','실수 원인'],['goal','다음 비행 개선 목표']
  ];
  const areas = ['아산','천안','안성'];
  const pageSize = 5;
  const drafts = new Map();
  const filters = {search:'', aircraft:'', area:'', status:'', sort:'newest'};
  let limit = pageSize;
  let expanded = '';
  const h = value => escapeHTML(value);
  const current = () => drafts.get(trainingSelection);
  const action = (name,label,id='',className='btn secondary') =>
    `<button type="button" class="${className}" data-review-action="${name}" data-review-id="${h(id)}">${label}</button>`;

  function available() {
    try { return {notes:readDebriefs(),error:false}; }
    catch { return {notes:{},error:true}; }
  }

  function matchingFlights(index, flights = records) {
    const name = TRAINING[index][0];
    return [...new Map(flights.filter(flight => flight.maneuvers?.includes(name))
      .map(flight => [String(flight.id),flight])).values()];
  }

  function entries(index, notes, flights = records) {
    const maneuver = TRAINING[index][2];
    const linked = matchingFlights(index,flights).map(flight => {
      const id = String(flight.id);
      return {...flight,id,flightId:id,area:TrainingAreas.flightArea(flight),
        kind:flight.participation && flight.participation!=='본인 실제 비행' ? 'review' : 'practice',
        note:notes[debriefId(id,maneuver)]};
    });
    const ids = new Set(linked.map(entry => entry.id));
    for (const [key,note] of Object.entries(notes)) {
      let pair;
      try { pair = JSON.parse(key); } catch { continue; }
      if (!Array.isArray(pair) || pair[1]!==maneuver || ids.has(pair[0]) || !note?.date) continue;
      linked.push({...note,id:pair[0],flightId:'',kind:note.flightId?'review':note.kind,note});
    }
    return linked.sort((a,b) => (b.date+(b.time||'')).localeCompare(a.date+(a.time||'')) ||
      String(b.note?.createdAt ?? '').localeCompare(String(a.note?.createdAt ?? '')));
  }

  function summarize(list) {
    const practices = list.filter(entry => entry.kind!=='review');
    return {count:practices.length,latest:practices[0]};
  }

  function summaries(flights = records) {
    const {notes} = available();
    return TRAINING.map((_,index) => summarize(entries(index,notes,flights)));
  }

  function goalLines(value = '') {
    return String(value).split(/\r?\n/).map(line => line.trim().replace(/^(?:[-•*]|\d+[.)])\s+/, '')).filter(Boolean);
  }

  function references(notes, cutoff, flights) {
    return TRAINING.flatMap(([name],index) => {
      const latest = entries(index,notes,flights).find(entry => entry.date<=cutoff && goalLines(entry.note?.goal).length);
      return latest ? goalLines(latest.note.goal).map(goal => name + ' · ' + goal) : [];
    });
  }

  function filtered(list) {
    const words = filters.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = list.filter(entry => {
      if ((filters.aircraft && entry.aircraft!==filters.aircraft) || (filters.area && entry.area!==filters.area)) return false;
      if (filters.status==='written' && !entry.note || filters.status==='unwritten' && entry.note ||
          filters.status==='complete' && !entry.note?.completed || filters.status==='pending' && entry.note?.completed) return false;
      const content = [entry.date,fmt(entry.date),entry.instructor,entry.feedback,entry.study,
        ...fields.map(([field]) => entry.note?.[field])].join(' ').toLowerCase();
      return words.every(word => content.includes(word));
    });
    return filters.sort==='oldest' ? matches.reverse() : matches;
  }

  function options(items, value) {
    return items.map(([key,label]) => `<option value="${h(key)}"${key===value?' selected':''}>${h(label)}</option>`).join('');
  }

  function renderFilters(list) {
    const filter = (name,label,items) => `<label>${label}<select data-review-filter="${name}">${options(items,filters[name])}</select></label>`;
    const availableAreas = [...new Set(list.map(entry => entry.area).filter(Boolean))].sort((a,b) => a.localeCompare(b,'ko'));
    return `<div class="debrief-filters">
      <label class="review-search">검색<input type="search" data-review-search value="${h(filters.search)}" placeholder="날짜, 교관, 복습 내용"></label>
      ${filter('aircraft','항공기',[['','전체 항공기'],...AIRCRAFT.map(({id})=>[id,aircraftRegistration(id)])])}
      ${filter('area','훈련공역',[['','전체 공역'],...availableAreas.map(area=>[area,area])])}
      ${filter('status','복습 상태',[['','전체 상태'],['written','작성 완료'],['unwritten','미작성'],['complete','복습 완료'],['pending','복습 미완료']])}
      ${filter('sort','정렬',[['newest','최신순'],['oldest','오래된순']])}
    </div>`;
  }

  function editorHTML(draft) {
    const values = draft.values;
    const flights = matchingFlights(trainingSelection).sort((a,b) => b.date.localeCompare(a.date));
    const linked = flights.find(flight => String(flight.id)===values.flightId);
    const base = linked ? {...linked,area:TrainingAreas.flightArea(linked)} : values;
    const input = (name,label,type='text',value=values[name],locked=false) => `<label class="field">${label}
      <input name="${name}" type="${type}" value="${h(value)}"${type==='number'?' step="any"':''}${locked?' disabled':''}${name==='date'&&!locked?' required':''}></label>`;
    const select = (name,label,items,value,locked=false) => `<label class="field">${label}<select name="${name}"${locked?' disabled':''}>${options(items,value)}</select></label>`;
    const catalog = [['','선택'],...AIRCRAFT.map(({id})=>[id,aircraftRegistration(id)])];
    if (base.aircraft && !catalog.some(([id])=>id===base.aircraft)) catalog.push([base.aircraft,aircraftRegistration(base.aircraft)]);
    const areaOptions = [...new Set([...areas,base.area].filter(Boolean))];
    return `<form id="review-editor" class="card review-editor">
      <h3>${draft.id?'훈련 기록 수정':'훈련 기록 작성'}</h3>
      <div class="review-fields">
        ${flights.length?select('flightId','비행일지 연결',[['','독립 기록'],...flights.map(flight=>[String(flight.id),[fmt(flight.date),flight.time,aircraftRegistration(flight.aircraft)].filter(Boolean).join(' · ')])],values.flightId,Boolean(draft.linked)):''}
        ${!linked?select('kind','기록 구분',[['practice','실제 훈련'],['review','개인 복습']],values.kind):''}
        ${input('date','훈련 날짜'+(linked?'':' *'),'date',base.date,Boolean(linked))}
        ${select('aircraft','항공기',catalog,base.aircraft,Boolean(linked))}
        ${input('instructor','담당 교관','text',base.instructor,Boolean(linked))}
        ${select('area','훈련공역',[['','선택'],...areaOptions.map(area=>[area,area])],base.area,Boolean(linked))}
      </div>
      <div class="review-fields review-notes">
        ${fields.map(([name,label]) => `<label class="field">${label}<textarea name="${name}" rows="3">\n${h(values[name])}</textarea></label>`).join('')}
        ${input('altitudeDeviation','고도 편차 (ft)','number')}
        ${input('headingDeviation','헤딩 편차 (°)','number')}
      </div>
      <label class="review-check"><input type="checkbox" name="completed"${values.completed?' checked':''}> 복습 완료</label>
      <div class="review-actions"><button type="submit" class="btn">저장</button>${action('cancel','취소')}</div>
      <p id="review-editor-message" role="status"></p>
    </form>`;
  }

  function noteValues(entry) {
    const note = entry?.note || {};
    return {
      flightId:entry?.flightId || '',kind:entry?.kind || 'practice',date:entry?.date || localDate(),
      aircraft:entry?.aircraft || '',area:entry?.area || '',instructor:entry?.instructor || '',
      ...Object.fromEntries(fields.map(([name]) => [name,String(note[name] ?? '').replace(/\r\n?/g,'\n')])),
      altitudeDeviation:note.altitudeDeviation ?? '',headingDeviation:note.headingDeviation ?? '',completed:note.completed===true
    };
  }

  function renderEntry(entry,index) {
    const open = expanded===entry.id;
    const note = entry.note || {};
    const meta = [aircraftRegistration(entry.aircraft),entry.instructor,entry.area && entry.area+'공역'].filter(Boolean).join(' · ');
    const feedback = note.instructorPoints || entry.feedback;
    const goals = goalLines(note.goal);
    const detail = [
      ['나의 실수',note.mistake],['실수 원인',note.cause],
      ['고도 편차',note.altitudeDeviation!=='' && note.altitudeDeviation!=null ? note.altitudeDeviation+' ft':''],
      ['헤딩 편차',note.headingDeviation!=='' && note.headingDeviation!=null ? note.headingDeviation+'°':''],
      ['비행일지 복습 내용',entry.study],
      ['비행일지 종합 피드백',note.instructorPoints && entry.feedback]
    ].filter(([,value]) => value);
    return `<li class="review-entry">
      <button type="button" class="review-heading" id="review-row-${index}" data-review-action="toggle" data-review-id="${h(entry.id)}"
        aria-expanded="${open}" aria-controls="review-body-${index}">
        <span><time datetime="${h(entry.date)}">${fmt(entry.date)}</time><small>${h(meta)}</small></span>
        <span class="review-status">${entry.kind==='review'?'개인 복습':'실제 훈련'} <span aria-hidden="true">·</span> ${note.completed?'복습 완료':'복습 미완료'}</span>
        <span class="review-toggle" aria-hidden="true">${open?'−':'+'}</span>
      </button>
      ${feedback||goals.length?`<dl class="review-summary">${feedback?`<div><dt>교관 지적 사항</dt><dd>${h(feedback)}</dd></div>`:''}${goals.length?`<div><dt>다음 비행 개선 목표</dt><dd>${h(goals.join('\n'))}</dd></div>`:''}</dl>`:''}
      <div id="review-body-${index}" class="review-body"${open?'':' hidden'}>
        ${detail.length?`<dl class="review-detail">${detail.map(([label,value])=>`<div><dt>${label}</dt><dd>${h(value)}</dd></div>`).join('')}</dl>`:''}
        <div class="review-actions">
          ${entry.flightId?`<button type="button" class="text-button" data-open="${h(entry.flightId)}">비행일지 열기 →</button>`:''}
          ${action('edit',entry.note?'수정':'복습 노트 작성',entry.id)}
          ${entry.note?action('delete','삭제',entry.id):''}
        </div>
      </div>
    </li>`;
  }

  function results(list) {
    if (!list.length) return `<div class="review-empty"><span aria-hidden="true">▤</span><p>아직 훈련 기록이 없습니다.</p>
      ${action('new','첫 훈련 기록 작성','','btn')}</div>`;
    const matches = filtered(list);
    if (!matches.length) return '<p class="review-no-matches">검색 조건에 맞는 훈련 기록이 없습니다.</p>';
    return `<p class="debrief-count" role="status">${matches.length}건 중 ${Math.min(limit,matches.length)}건 표시</p>
      <ol class="review-list">${matches.slice(0,limit).map(renderEntry).join('')}</ol>
      ${matches.length>limit?`<div class="review-more">${action('more','더 보기')}</div>`:''}`;
  }

  function coverPhoto(maneuver, alt) {
    return `<div class="review-photo" data-photo="${maneuver}">
      <img src="assets/debrief/${maneuver}.jpg" alt="${h(alt)}" data-review-photo>
      <span class="review-photo-fallback" aria-hidden="true">✈</span>
    </div>`;
  }

  function renderPage() {
    const [name,,maneuver,alt] = TRAINING[trainingSelection];
    const {notes,error} = available();
    const list = entries(trainingSelection,notes);
    const {count,latest} = summarize(list);
    const goal = list.find(entry => goalLines(entry.note?.goal).length);
    return `<div class="review-page journal-view">
      <button type="button" class="text-button training-back" data-training-back>← 비행 훈련 목록</button>
      <header class="review-cover">
        <div class="review-cover-copy">
          <span class="journal-heading-script" aria-hidden="true">Flight Debrief</span>
          <h1>${h(name)}</h1>
          <dl class="review-cover-meta"><div><dt>총 연습</dt><dd><strong>${count}</strong> 회</dd></div>
          <div><dt>최근 연습</dt><dd>${latest?`<time datetime="${h(latest.date)}">${fmt(latest.date)}</time>`:'—'}</dd></div></dl>
        </div>
        ${coverPhoto(maneuver,alt)}
      </header>
      <section class="review-goal">
        <h2>다음 비행 개선 목표</h2>
        ${goal?`<ul>${goalLines(goal.note.goal).map(item=>`<li>${h(item)}</li>`).join('')}</ul>`:'<p>등록된 개선 목표 없음</p>'}
      </section>
      <section class="review-records">
        <div class="review-section-head"><h2>날짜별 훈련 기록</h2>${action('new','+ 기록 작성','','btn')}</div>
        <p id="review-message" role="status">${error?'저장된 복습 노트를 읽지 못했습니다.':''}</p>
        ${current()?editorHTML(current()):''}
        ${list.length?renderFilters(list):''}
        <div id="review-results">${results(list)}</div>
      </section>
      <a class="review-source" href="assets/debrief/credits.html" target="_blank" rel="noopener">사진 출처</a>
    </div>`;
  }

  function status(text, editor=false) {
    const node = $(editor?'#review-editor-message':'#review-message');
    if (node) node.textContent = text;
  }

  function openEditor(entry) {
    if (current()?.dirty && !confirm('저장하지 않은 변경 사항을 버릴까요?')) return;
    const values = noteValues(entry);
    drafts.set(trainingSelection,{id:entry?.id,linked:entry?.flightId,values,dirty:false});
    render();
    $('#review-editor input:not([disabled]), #review-editor select:not([disabled])')?.focus();
  }

  function changeFilter(name,value) {
    if (filters[name]===value) return;
    filters[name] = value;
    limit = pageSize;
    const list = entries(trainingSelection,available().notes);
    $('#review-results').innerHTML = results(list);
  }

  function saveDraft(draft) {
    const maneuver = TRAINING[trainingSelection][2];
    const values = draft.values;
    const linked = values.flightId && matchingFlights(trainingSelection,load()).find(flight => String(flight.id)===values.flightId);
    if (values.flightId && !linked) return status('연결할 비행일지를 찾을 수 없습니다.',true);
    const id = values.flightId || draft.id || ('review-' + (crypto.randomUUID?.() ?? Date.now()+'-'+Math.random().toString(36).slice(2)));
    const key = debriefId(id,maneuver);
    const priorKey = draft.id ? debriefId(draft.id,maneuver) : null;
    try {
      const notes = readDebriefs();
      if (notes[key] && key!==priorKey) return status('이미 이 비행의 복습 노트가 있습니다. 기록을 열어 수정해 주세요.',true);
      const previous = (priorKey && notes[priorKey]) || {};
      const meta = linked ? {date:linked.date,aircraft:linked.aircraft,area:TrainingAreas.flightArea(linked),instructor:linked.instructor,
        kind:linked.participation && linked.participation!=='본인 실제 비행'?'review':'practice'} : {};
      notes[key] = {...previous,...values,...meta,createdAt:previous.createdAt || new Date().toISOString(),updatedAt:new Date().toISOString()};
      if (priorKey && priorKey!==key) delete notes[priorKey];
      localStorage.setItem(DEBRIEF_KEY,JSON.stringify(notes));
    } catch {
      return status('저장에 실패했습니다. 입력 내용은 유지됩니다.',true);
    }
    drafts.delete(trainingSelection);
    reset();
    expanded = id;
    const position = entries(trainingSelection,available().notes).findIndex(entry => entry.id===id);
    limit = Math.max(pageSize,Math.ceil((position+1)/pageSize)*pageSize);
    render();
    status('훈련 기록을 저장했습니다.');
    $(`#review-row-${position}`)?.focus({preventScroll:true});
  }

  function reset() {
    Object.assign(filters,{search:'',aircraft:'',area:'',status:'',sort:'newest'});
    limit = pageSize;
    expanded = '';
  }

  document.addEventListener('click',event => {
    if (page!=='training-detail') return;
    const control = event.target.closest('[data-review-action]');
    if (!control) return;
    const {reviewAction:name,reviewId:id} = control.dataset;
    const {notes} = available();
    const list = entries(trainingSelection,notes);
    switch (name) {
      case 'new': openEditor(); break;
      case 'edit': {
        const entry = list.find(item => item.id===id);
        if (entry) openEditor(entry);
        break;
      }
      case 'cancel':
        if (current()?.dirty && !confirm('저장하지 않은 변경 사항을 버릴까요?')) return;
        drafts.delete(trainingSelection);
        render();
        $('[data-review-action="new"]')?.focus();
        break;
      case 'toggle':
        expanded = expanded===id?'':id;
        $('#review-results').innerHTML = results(list);
        document.getElementById(control.id)?.focus({preventScroll:true});
        break;
      case 'more': {
        const next = limit;
        limit += pageSize;
        $('#review-results').innerHTML = results(list);
        $(`#review-row-${next}`)?.focus();
        break;
      }
      case 'delete':
        if (!confirm('이 기동의 훈련 노트를 삭제할까요?')) return;
        try {
          const saved = readDebriefs();
          delete saved[debriefId(id,TRAINING[trainingSelection][2])];
          localStorage.setItem(DEBRIEF_KEY,JSON.stringify(saved));
        } catch { return status('삭제에 실패했습니다. 다시 시도해 주세요.'); }
        if (current()?.id===id) drafts.delete(trainingSelection);
        expanded = '';
        render();
        status('훈련 노트를 삭제했습니다.');
        $('[data-review-action="new"]')?.focus({preventScroll:true});
        break;
    }
  });

  document.addEventListener('input',event => {
    if (page!=='training-detail') return;
    const input = event.target;
    if (input.matches('[data-review-search]') && !event.isComposing) changeFilter('search',input.value);
    if (!input.closest('#review-editor') || !current()) return;
    current().values[input.name] = input.type==='checkbox'?input.checked:input.value;
    current().dirty = true;
  });
  document.addEventListener('compositionend',event => {
    if (page==='training-detail' && event.target.matches('[data-review-search]')) changeFilter('search',event.target.value);
  });
  document.addEventListener('change',event => {
    if (page!=='training-detail') return;
    const input = event.target;
    if (input.dataset.reviewFilter) changeFilter(input.dataset.reviewFilter,input.value);
    if (input.matches('#review-editor select[name="flightId"]') && current()) {
      current().values.flightId = input.value;
      current().dirty = true;
      $('#review-editor').outerHTML = editorHTML(current());
      $('#review-editor select[name="flightId"]')?.focus();
    }
  });
  document.addEventListener('submit',event => {
    if (page!=='training-detail' || event.target.id!=='review-editor') return;
    event.preventDefault();
    if (current()) saveDraft(current());
  });
  document.addEventListener('error',event => {
    const img = event.target;
    if (!img.matches?.('[data-review-photo]')) return;
    if (!img.dataset.fallback) {
      img.dataset.fallback = 'true';
      img.alt = 'Cessna 172 비행 사진';
      img.src = img.closest('[data-photo]').dataset.photo==='basic'
        ? 'assets/debrief/power-on.jpg' : 'assets/debrief/basic.jpg';
    } else {
      img.hidden = true;
      img.parentElement.classList.add('is-missing');
    }
  },true);

  return {render:renderPage, reset, summaries, references};
})();
