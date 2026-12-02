const TrainingIntentions = (() => {
  const key = 'flight-note-intentions-v1';
  const statuses = {draft:'작성 중', ready:'작성 완료', sent:'전달 완료', cancelled:'비행 취소'};
  const participation = ['본인 실제 비행','백싯','참관 비행','기상 캔슬','X-Plane 연습'];
  const documentIcon = '<span class="intention-document-icon" aria-hidden="true"></span>';
  const courses = {PPL:'자가용',IR:'계기비행',CPL:'사업용'};
  const stages = ['1','2','3'];
  const crewOptions = [['dual','Dual'],['solo','Solo']];
  const crossCountryKinds = ['X-C','VFR X-C','IFR X-C'];
  const flightKinds = ['LCL','TG','LCL + TG',...crossCountryKinds];
  const linked = [
    ['name','NAME'],['course','COURSE/STAGE'],['hours','T TIME'],['landings','T L/D'],
    ['lastInstructor','LAST LSN DATE/INSTR’'],['lastLessonNumber','LAST LSN NO/COMMENT'],
    ['training','실시한 훈련','textarea'],['assessment','부족했던점/배운점','textarea']
  ];
  const plan = [
    ['date','비행 예정 날짜','date'],['instructor','담당 교관'],
    ['aircraft','항공기','select'],['callsign','A/C 호출부호'],['departure','출발 공항'],['destination','목적 공항']
  ];
  const nextFlightDetails = [['departureTime','출발 시각 (KST)','time'],['route','훈련 지역 또는 비행 경로']];
  const weather = [['taf1','TAF 1 (UTC)','textarea'],['taf2','TAF 2 (UTC)','textarea']];
  const progress = ['progress','훈련 진도','textarea'];
  const other = ['other','기타 전달 사항','textarea'];
  const requiredFields = [linked[0],...plan.filter(([name]) => name!=='callsign'),weather[0]];
  const itemLabels = {comments:'교관 지적 사항',goals:'세부 훈련 목표'};
  let editor;
  let selectedDocument;
  let calendarMode;
  let references = [];
  let pendingWork = false;
  let pendingCourse;

  function read() {
    const state = JSON.parse(localStorage.getItem(key) ?? '{"documents":{},"work":{}}');
    if (![state?.documents,state?.work].every(value => value && typeof value === 'object' && !Array.isArray(value))) {
      throw new Error('Invalid intention storage');
    }
    return state;
  }

  function available() {
    try { return read(); } catch { return {documents:{}, work:{}, error:true}; }
  }

  function write(update) {
    try {
      const state = read();
      update(state);
      localStorage.setItem(key,JSON.stringify(state));
      return true;
    } catch {
      message('저장하지 못했습니다. 현재 입력은 화면에 유지됩니다. 저장 공간 또는 브라우저 설정을 확인해 주세요.');
      return false;
    }
  }

  function makeEditor(fields = {}, overrides = {}, rescheduledFrom = '') {
    const defaults = rescheduledFrom ? {} : {
      courseCode:normalizeCourse(available().training?.course),stage:'',lessonNumber:'',subLesson:'',crew:'dual',flightKind:''
    };
    return {
      id:'intention-' + (globalThis.crypto?.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2)),
      createdAt:localDate(), status:'draft', overrides, rescheduledFrom,
      fields:{departure:'RKTU',destination:'RKTU', ...defaults, ...fields}
    };
  }

  function slash(...items) {
    const values = items.map(item => item ?? '');
    while (values.length && !values.at(-1)) values.pop();
    return values.join(' / ');
  }

  function reviewLines(flight) {
    return String(flight?.study ?? '').split(/\r?\n/).map(line => line.trim())
      .filter(line => line && !/^(?:[-*]\s*)?\[x\]\s*/i.test(line))
      .map(line => line.replace(/^(?:[-*]\s*)?\[ \]\s*/, ''));
  }

  function sync(document) {
    const cutoff = [document.fields.date || localDate(),localDate()].sort()[0];
    const eligible = load().reverse().filter(record => record.date && record.date <= cutoff)
      .sort((a,b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
    const actual = eligible.filter(FlightTotals.isActual);
    const latest = actual[0];
    const hours = FlightTotals.hours(actual);
    let comments = [];
    let goals = [];
    try {
      const notes = readDebriefs();
      comments = TRAINING.map(([, , maneuver]) => notes[debriefId(latest?.id,maneuver)]?.instructorPoints).filter(Boolean);
      goals = FlightDebrief.references(notes,cutoff,eligible);
    } catch {}
    const feedback = latest?.feedback || comments.join('\n');
    const values = {
      name:'최호윤',
      hours:hours ? hours + ' h' : '',
      landings:FlightTotals.landings(actual),
      lastInstructor:slash(latest?.date,latest?.instructor),
      lastLessonNumber:latest?.lesson || '',
      comments:commentItems(feedback),
      training:latest?.trainingContent || latest?.maneuvers?.join(', ') || '',
      assessment:latest?.selfAssessment || latest?.reflection || ''
    };
    for (const [field,value] of Object.entries(values)) {
      const oldLessonOverride = ['lastLessonNumber','comments'].includes(field) && document.overrides.lastLesson;
      if (!document.overrides[field] && !oldLessonOverride) document.fields[field] = value;
    }
    return [...new Set([latest?.feedback,...comments,...actual.flatMap(reviewLines),...goals].filter(value => value?.trim()))];
  }

  function legacyLesson(fields) {
    const value = String(fields.lastLesson ?? '');
    const separator = value.indexOf(' / ');
    return separator < 0 ? [value,''] : [value.slice(0,separator),value.slice(separator+3)];
  }

  function commentItems(text) {
    return String(text ?? '').split(/\r?\n/).map(line => line.trim()
      .replace(/^(?:\d+[.)]|[-*])(?:\s+|$)/,'')).filter(Boolean);
  }

  function items(fields, name) {
    if (Array.isArray(fields[name])) return fields[name];
    if (name==='comments') return commentItems(legacyLesson(fields)[1]);
    return fields.intention ? [fields.intention] : [''];
  }

  function linkedValue(fields, field) {
    if (field==='course') return courseStage(fields);
    return fields[field] ?? (field==='lastLessonNumber' ? legacyLesson(fields)[0] : '');
  }

  function normalizeCourse(value) {
    const text = String(value ?? '');
    return Object.keys(courses).find(code => new RegExp('\\b' + code + '\\b','i').test(text) ||
      text.includes(courses[code])) || 'PPL';
  }

  function selectedCourse(fields) {
    return normalizeCourse(fields.courseCode ?? (fields.nextCourse || fields.course));
  }

  function trainingNumber(fields) {
    const legacy = String(fields.lesson ?? '').trim();
    const match = /^([123])-(\d+)(?:-(\d+))?$/.exec(legacy);
    return {
      stage:fields.stage ?? match?.[1] ?? '',
      lesson:fields.lessonNumber ?? match?.[2] ?? (/^\d+$/.test(legacy) ? legacy : ''),
      sub:fields.subLesson ?? match?.[3] ?? ''
    };
  }

  function lessonCode(fields) {
    const {stage,lesson,sub} = trainingNumber(fields);
    if (stage && lesson) return [stage,lesson,sub].filter(Boolean).join('-');
    return fields.stage == null && fields.lessonNumber == null ? fields.lesson || '' : '';
  }

  function courseStage(fields) {
    if (typeof fields.courseStageOverride==='string') return fields.courseStageOverride;
    return slash(courses[selectedCourse(fields)],lessonCode(fields));
  }

  function syllabusText(fields) {
    if (typeof fields.syllabusOverride==='string') return fields.syllabusOverride;
    if (fields.syllabusOverride===null) return lessonCode(fields);
    const {stage,lesson} = trainingNumber(fields);
    if (stage && lesson) return lessonCode(fields);
    return fields.stage != null || fields.lessonNumber != null ? '' : fields.syllabus || '';
  }

  function flightKind(fields) {
    if (fields.flightKind != null) return fields.flightKind;
    const type = (fields.type || '').trim().toUpperCase().replace(/^(?:DUAL|SOLO)\s+/,'');
    if (flightKinds.includes(type)) return type;
    const compact = type.replace(/[\s_‐‑–—-]+/g,'');
    if (/^(?:VFR|IFR)(?:XC|CCX|CROSSCOUNTRY)$/.test(compact)) return compact.slice(0,3) + ' X-C';
    if (/^(?:LCL[+/]?TG|TG[+/]?LCL)$/.test(compact)) return 'LCL + TG';
    return /^(?:XC|CCX|CROSSCOUNTRY|항법|항법비행)$/.test(compact) ? 'X-C' : '';
  }

  function crew(fields) {
    return fields.crew || (/^solo\b/i.test(fields.type || '') ? 'solo' : 'dual');
  }

  function classText(fields) {
    if (fields.flightKind == null && fields.crew == null) return fields.type || '';
    return flightKind(fields) ? crew(fields) + ' ' + flightKind(fields) : '';
  }

  function shortDate(value = '') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return match ? match[1].slice(-2) + '.' + Number(match[2]) + '.' + Number(match[3]) + '.' : value;
  }

  function instructorName(value = '') {
    const name = value.trim();
    if (!name) return '';
    return name.endsWith('교관님') ? name : name.replace(/\s*교관$/,'') + ' 교관님';
  }

  function lastInstructorLine(value = '') {
    const [date, ...names] = value.split('/');
    const first = date.trim();
    if (names.length) return slash(shortDate(first),instructorName(names.join('/')));
    return /^(?:\d{4}-\d{2}-\d{2}|\d{2}\.\d{1,2}\.\d{1,2}\.)$/.test(first)
      ? shortDate(first) : instructorName(first);
  }

  function departureUTC(date, time) {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time ?? '')) return null;
    const kst = new Date((date || '2000-01-01') + 'T' + time + ':00+09:00');
    if (!Number.isFinite(kst.getTime())) return null;
    const utc = kst.toISOString();
    return {time:time.replace(':','') + '(' + utc.slice(11,16).replace(':','') + 'UTC)',
      date:date ? shortDate(utc.slice(0,10)) : ''};
  }

  function withUnit(value, unit, existingUnit) {
    const text = String(value ?? '').trim().replace(existingUnit,'').trim();
    return text ? text + unit : '';
  }

  function callsign(fields) {
    return fields.callsign?.trim() || aircraftRegistration(fields.aircraft);
  }

  function original(fields) {
    const line = (label,value) => label + ' :' + (value ? ' ' + value : '');
    const comments = items(fields,'comments').filter(value => value.trim());
    const numbered = Array.from({length:Math.max(2,comments.length)},(_,index) =>
      (index+1) + '.' + (comments[index] ? ' ' + comments[index].replace(/\n/g,'\n   ') : ''));
    const goals = items(fields,'goals').filter(value => value.trim()).map(value => '- ' + value.replace(/\n/g,'\n  '));
    const route = fields.route?.trim() || [...new Set([fields.departure,fields.destination].filter(Boolean))].join(' → ');
    const departure = departureUTC(fields.date,fields.departureTime);
    const taf = [fields.taf1,fields.taf2].filter(value => value?.trim()).join('\n\n');
    return [
      'TRAINNING INTENTION','',
      line('NAME',fields.name),line('COURSE/STAGE',courseStage(fields)),
      line('T TIME',withUnit(fields.hours,'시간',/\s*(?:h(?:ours?)?|시간)$/i)),
      line('T L/D',withUnit(fields.landings,'회',/\s*회$/)),'',
      line('LAST LSN DATE/INSTR’',lastInstructorLine(fields.lastInstructor)),
      line('LAST LSN NO/COMMENT',linkedValue(fields,'lastLessonNumber')),...numbered,
      line('실시한 훈련',fields.training),line('부족했던점/배운점',fields.assessment),'',
      line('DATE/LSN NO/CLASS’/INSTR’',slash(shortDate(fields.date),lessonCode(fields),
        classText(fields),instructorName(fields.instructor))),'',
      line('A/C/DEP/DESTI’',slash(callsign(fields),departure?.time,route)),'',
      'TAF(UTC)','',...(taf ? [taf,''] : []),
      'INTENTION :','',line('1. 실라버스 진도',syllabusText(fields)),line('2. 진도',fields.progress),'',
      ...(goals.length ? goals : ['-']),'','3.' + (fields.other ? ' ' + fields.other : ''),'','END'
    ].join('\n');
  }

  function due(document) {
    if (document.status !== 'draft') return statuses[document.status];
    if (!document.fields.date) return '작성 중 · 예정 날짜 미입력';
    const deadline = new Date(document.fields.date + 'T12:00:00');
    deadline.setDate(deadline.getDate()-1);
    const date = localDate(deadline);
    return '작성 중 · ' + (date < localDate() ? '작성 기한 지남' : '작성 필요') + ' (' + date + '까지)';
  }

  function locked(document) {
    return document.status === 'sent' || document.status === 'cancelled';
  }

  function documentText(document) {
    return locked(document) && document.original != null ? document.original : original(document.fields);
  }

  const button = (action,label,primary = false,id = '') =>
    `<button type="button" class="btn${primary?'':' secondary'}" data-int-action="${action}" data-int-id="${escapeHTML(id)}">${label}</button>`;

  function optionHTML(options, value) {
    return options.map(([option,text]) =>
      `<option value="${escapeHTML(option)}"${option===value?' selected':''}>${escapeHTML(text)}</option>`).join('');
  }

  function fieldHTML([name,label,kind],value,{prefix='int',readonly=false,required=false,options}={}) {
    const id = prefix + '-' + name;
    const control = `id="${id}" name="${name}"${readonly?' disabled':''}${required?' aria-required="true"':''}`;
    const content = kind === 'textarea'
      ? `<textarea ${control} rows="3">\n${escapeHTML(value)}</textarea>`
      : kind === 'select'
      ? `<select ${control}>${optionHTML(options,value)}</select>`
      : `<input ${control} type="${kind==='digits'?'text':kind || 'text'}" ${kind==='number'?'min="0" step="1"':
        kind==='digits'?'inputmode="numeric" pattern="[0-9]+"':''} value="${escapeHTML(value)}">`;
    return `<div class="field ${kind==='textarea'?'intention-wide':''}"><label for="${id}">${label}${required?' *':''}</label>${content}</div>`;
  }

  function selectionFields(fields, readonly) {
    const number = trainingNumber(fields);
    const select = (name,label,value,options,required = false) =>
      fieldHTML([name,label,'select'],value,{readonly,required,options});
    const courseOptions = Object.entries(courses).map(([code,label]) => [code,label + ' (' + code + ')']);
    return `
      ${select('courseCode','교육 과정',selectedCourse(fields),courseOptions,true)}
      <div class="intention-selection-row">
        ${select('stage','훈련 단계',number.stage,[['','선택'],...stages.map(stage => [stage,'Stage '+stage])],true)}
        ${fieldHTML(['lessonNumber','Lesson 번호','digits'],number.lesson,{readonly,required:true})}
        ${fieldHTML(['subLesson','세부 번호','digits'],number.sub,{readonly})}
      </div>
      <div class="intention-grid">
        ${select('crew','훈련 형태',crew(fields),crewOptions,true)}
        ${select('flightKind','비행 구분',flightKind(fields),[['','선택'],...flightKinds.map(kind => [kind,kind])],true)}
      </div>`;
  }

  function itemEditor(fields, name, readonly) {
    const label = itemLabels[name];
    return `<div class="intention-items">${items(fields,name).map((value,index) => `<div class="intention-item">
      ${fieldHTML([name+'-'+index,label+' '+(index+1),'textarea'],value,{readonly})}
      ${readonly?'':button('item-remove','삭제',false,name+'-'+index)}
    </div>`).join('')}
    ${readonly?'':button('item-add','+ '+label+' 추가',false,name)}</div>`;
  }

  function extraTAF(fields, readonly) {
    if (fields.taf2Open || fields.taf2) {
      return fieldHTML(weather[1],fields.taf2,{readonly}) + (readonly?'':button('taf-remove','추가 TAF 제거'));
    }
    if (readonly) return '';
    return button('taf-add','+ TAF 추가') + (crossCountryKinds.includes(flightKind(fields))
      ? '<span class="intention-hint">목적지 공항 TAF를 추가할 수 있어요.</span>' : '');
  }

  function utcHint(fields) {
    const utc = departureUTC(fields.date,fields.departureTime);
    return utc?.date ? 'UTC 출발일 ' + utc.date : '';
  }

  function renderPage() {
    const state = available();
    if (!editor) editor = state.work[state.active] || state.documents[state.active] || makeEditor();
    const readonly = locked(editor);
    const saved = state.documents[editor.id];
    references = editor.status === 'draft' ? sync(editor) : [];
    const fields = editor.fields;
    return `<div class="intention-page">
      <header class="intention-header">
        <h1>훈련의향서</h1>
        ${button('new','새 훈련의향서')}
      </header>
      <p id="intention-state" class="intention-state">${escapeHTML(due(editor))}</p>
      <p id="intention-message" role="status">${state.error?'저장 데이터를 읽지 못했습니다.':''}</p>
      <div class="intention-layout">
        <form id="intention-form" class="card intention-editor">
          <section><h2>비행일지 연동</h2>
            <div class="intention-grid intention-linked">${linked.slice(0,6).map(def => {
              const field = fieldHTML(def,linkedValue(fields,def[0]),{readonly,required:def[0]==='name'});
              return def[0]==='course' && !readonly
                ? `<div class="intention-course">${field}${button('course-sync','자동 연동')}</div>` : field;
            }).join('')}
              <div id="intention-comments" class="intention-wide">${itemEditor(fields,'comments',readonly)}</div>
              ${linked.slice(6).map(def => fieldHTML(def,linkedValue(fields,def[0]),{readonly})).join('')}
            </div>
            ${readonly?'':button('refresh','최근 비행 기록 불러오기')}
          </section>
          <section><h2>다음 비행 정보</h2>
            <div class="intention-training">${selectionFields(fields,readonly)}</div>
            <div class="intention-grid">${plan.map(def =>
            fieldHTML(def,def[0]==='callsign'?callsign(fields):fields[def[0]],{
              readonly:readonly || (def[0]==='date' && Boolean(saved?.fields.date)),
              required:def[0]!=='callsign',options:[['','선택'],...AIRCRAFT.map(({id}) => [id,aircraftRegistration(id)])]
            })).join('')}
            ${nextFlightDetails.map(def => fieldHTML(def,fields[def[0]],{readonly})).join('')}
            <p id="intention-utc-date" class="intention-hint intention-wide" role="status">${escapeHTML(utcHint(fields))}</p>
            </div>
            ${saved?.fields.date && !readonly?'<p class="panel-copy">예정일이 바뀌면 아래에서 새 날짜로 복제할 수 있어요.</p>':''}
          </section>
          <section><div class="intention-heading"><h2>TAF (UTC)</h2>
            <a href="${escapeHTML($('#aviation-weather-link').href)}" target="_blank" rel="noopener noreferrer">항공 날씨 ↗</a></div>
            ${fieldHTML(weather[0],fields.taf1,{readonly,required:true})}
            <div id="intention-extra-taf">${extraTAF(fields,readonly)}</div>
          </section>
          <section><h2>훈련 목표</h2>
            <div id="intention-reference-list">${referenceMarkup()}</div>
            <div class="intention-syllabus">
              ${fieldHTML(['syllabus','실라버스 진도'],syllabusText(fields),{readonly})}
              ${readonly?'':button('syllabus-sync','훈련 번호와 동기화')}
            </div>
            ${fieldHTML(progress,fields.progress,{readonly})}
            <div id="intention-goals">${itemEditor(fields,'goals',readonly)}</div>
            ${fieldHTML(other,fields.other,{readonly})}
          </section>
          <div class="intention-actions">
            ${readonly?'':button('draft','임시 저장')+button('save','저장',true)}
            ${button('copy','전체 복사')}
            ${readonly?'':button('send','전달 완료 처리')}
            ${saved && editor.status!=='cancelled'?button('cancel','비행 취소'):''}
          </div>
          ${saved?rescheduleForm(saved):''}
        </form>
        <section class="card intention-preview" aria-labelledby="intention-preview-title">
          <h2 id="intention-preview-title">문서 미리보기</h2>
          <pre id="intention-original" class="intention-original">${escapeHTML(documentText(editor))}</pre>
        </section>
      </div>
      ${renderList(state)}
    </div>`;
  }

  function referenceMarkup() {
    if (!references.length) return '';
    return `<details class="intention-references"><summary>직전 비행 지적 사항 및 미완료 복습</summary>
      <ul>${references.map((value,index) => `<li><span>${escapeHTML(value)}</span>${button('reference','목표에 추가',false,index)}</li>`).join('')}</ul>
    </details>`;
  }

  function renderList(state) {
    const pending = {...state.documents,...state.work};
    delete pending[editor.id];
    const list = Object.values(pending).sort((a,b) => (b.fields.date || '').localeCompare(a.fields.date || ''));
    if (!list.length) return '';
    return `<section class="card intention-list"><h2>훈련의향서 기록</h2><ul>${list.map(doc =>
      `<li><span>${escapeHTML([doc.fields.date || '날짜 미입력',lessonCode(doc.fields),aircraftRegistration(doc.fields.aircraft),due(doc)].filter(Boolean).join(' · '))}</span>${button('open','열기',false,doc.id)}</li>`).join('')}</ul></section>`;
  }

  function rescheduleForm(document) {
    return `<div class="intention-reschedule"><label for="int-reschedule">변경된 비행 예정 날짜</label>
      <input id="int-reschedule" type="date">${button('duplicate','이 날짜로 복제',false,document.id)}</div>`;
  }

  function byDate() {
    const dates = new Map();
    for (const doc of Object.values(available().documents)) {
      if (!doc.fields.date) continue;
      if (!dates.has(doc.fields.date)) dates.set(doc.fields.date,[]);
      dates.get(doc.fields.date).push(doc);
    }
    return dates;
  }

  function calendarDetail(documents, flightDetail) {
    const mode = calendarMode ?? (documents.length ? 'intentions' : 'flights');
    const tabs = `<nav class="intention-tabs" aria-label="달력 상세 보기">
      <button type="button" class="btn secondary" data-int-tab="intentions" aria-pressed="${mode==='intentions'}">훈련의향서 (${documents.length})</button>
      <button type="button" class="btn secondary" data-int-tab="flights" aria-pressed="${mode==='flights'}">비행일지</button>
    </nav>`;
    if (mode === 'flights') return tabs + flightDetail;
    if (!documents.length) return tabs + `<p class="panel-copy">이 날짜에 저장한 훈련의향서가 없어요.</p>${button('calendar-new','이 날짜에 작성')}`;
    const doc = documents.find(item => item.id === selectedDocument) || documents[0];
    const data = [
      ['비행 예정 날짜',doc.fields.date],['작성 날짜',doc.createdAt],['담당 교관',doc.fields.instructor],
      ['항공기',aircraftRegistration(doc.fields.aircraft)],['훈련 번호',lessonCode(doc.fields)],
      ['전달 상태',due(doc)]
    ];
    const flags = doc.sentAt ? `<p class="panel-copy">전달 처리일 ${escapeHTML(doc.sentAt)}</p>` : '';
    return tabs + `<div class="intention-calendar">
      <div class="intention-actions">${documents.length>1?documents.map((item,index) =>
        `<button type="button" class="btn secondary" data-int-doc="${escapeHTML(item.id)}" aria-pressed="${item.id===doc.id}">${escapeHTML((index+1)+' · '+[lessonCode(item.fields),aircraftRegistration(item.fields.aircraft)].filter(Boolean).join(' / '))}</button>`).join(''):''}</div>
      <dl class="info-grid">${data.map(([label,value]) => `<div><dt>${label}</dt><dd>${escapeHTML(value || '미입력')}</dd></div>`).join('')}</dl>
      ${flags}<div class="intention-actions">${button('open',locked(doc)?'열기':'수정',false,doc.id)}${button('copy','복사',false,doc.id)}</div>
      <p id="intention-message" role="status"></p>
      <pre class="intention-original">${escapeHTML(documentText(doc))}</pre>
    </div>`;
  }

  function message(text) {
    const node = $('#intention-message');
    if (node) node.textContent = text;
  }

  function persistWork() {
    pendingWork = !write(state => {
      if (state.documents[editor.id] && locked(state.documents[editor.id])) throw new Error('Archived');
      state.active = editor.id;
      state.work[editor.id] = {...editor,fields:normalizedCourseFields(editor.fields)};
      savePreferredCourse(state);
    });
    if (!pendingWork) pendingCourse = undefined;
    return !pendingWork;
  }

  function normalizedCourseFields(fields) {
    return {...fields,courseCode:selectedCourse(fields)};
  }

  function savePreferredCourse(state) {
    if (pendingCourse || state.training?.course != null) {
      (state.training ??= {}).course = normalizeCourse(pendingCourse ?? state.training.course);
    }
  }

  function updatePreview() {
    $('#intention-original').textContent = original(editor.fields);
    $('#intention-state').textContent = due(editor);
    $('#intention-utc-date').textContent = utcHint(editor.fields);
    const course = $('#int-course');
    const courseValue = courseStage(editor.fields);
    if (course.value!==courseValue) course.value = courseValue;
    const syllabus = $('#int-syllabus');
    const value = syllabusText(editor.fields);
    if (syllabus.value!==value) syllabus.value = value;
  }

  function rerender(messageText) {
    render();
    if (messageText) message(messageText);
  }

  function missing(fields) {
    const absent = requiredFields.filter(([field]) => !String(fields[field] ?? '').trim() ||
      (field==='aircraft' && !AIRCRAFT.some(a => a.id===fields[field])));
    if (fields.stage != null || fields.lessonNumber != null || !fields.lesson) {
      const {stage,lesson,sub} = trainingNumber(fields);
      if (!stages.includes(stage)) absent.push(['stage','훈련 단계']);
      if (!/^\d+$/.test(lesson)) absent.push(['lessonNumber','Lesson 번호']);
      if (sub && !/^\d+$/.test(sub)) absent.push(['subLesson','세부 번호']);
    }
    if ((fields.flightKind != null || !fields.type) && !flightKinds.includes(flightKind(fields))) {
      absent.push(['flightKind','비행 구분']);
    }
    if (![syllabusText(fields),fields.progress,fields.other,...items(fields,'goals')].some(value => value?.trim())) {
      absent.push(['progress','훈련 목표 (항목 1개 이상)']);
    }
    return absent;
  }

  function addToCalendar(status) {
    if (locked(editor) && status !== 'cancelled') return;
    if (status === 'ready' || status === 'sent') {
      const absent = missing(editor.fields);
      if (absent.length) {
        message('필수 항목을 입력해 주세요. ' + absent.map(([,label]) => label).join(', '));
        $('#int-' + absent[0][0])?.focus();
        return;
      }
    }
    const saved = available().documents[editor.id];
    if (locked(saved ?? editor) && status !== 'cancelled') {
      message('이미 보존된 기록입니다. 다시 열거나 새 날짜로 복제해 주세요.');
      return;
    }
    const doc = status === 'cancelled'
      ? {...saved,status,cancelledAt:localDate()}
      : {...editor,status,fields:normalizedCourseFields(editor.fields),original:original(editor.fields),
        ...(status==='sent'?{sentAt:localDate()}: {})};
    if (!write(state => {
      const current = state.documents[doc.id];
      if (current && locked(current) && (status !== 'cancelled' || current.status==='cancelled')) throw new Error('Archived');
      if (current?.fields.date && current.fields.date !== doc.fields.date) throw new Error('Reschedule requires duplication');
      state.documents[doc.id] = doc;
      delete state.work[doc.id];
      state.active = doc.id;
      savePreferredCourse(state);
    })) return;
    editor = doc;
    pendingWork = false;
    pendingCourse = undefined;
    if (doc.fields.date) {
      selectedDate = doc.fields.date;
      year = Number(selectedDate.slice(0,4));
      month = Number(selectedDate.slice(5,7))-1;
      calendarMode = 'intentions';
      selectedDocument = doc.id;
    }
    rerender(status === 'draft' ? '임시 저장했습니다.' : statuses[status] + ' 상태로 저장했습니다.');
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      const previous = document.activeElement;
      area.value = text;
      area.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.append(area);
      area.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch {}
      area.remove();
      previous?.focus();
      if (!copied) return message('자동 복사에 실패했습니다. 미리보기 원문을 선택해 복사해 주세요.');
    }
    message('전체 원문을 복사했습니다.');
  }

  document.addEventListener('input', event => {
    const input = event.target;
    if (!input.closest('#intention-form') || input.disabled || !input.name || locked(editor)) return;
    editor.status = 'draft';
    const item = /^(comments|goals)-(\d+)$/.exec(input.name);
    if (item) {
      const [,name,index] = item;
      const values = [...items(editor.fields,name)];
      values[Number(index)] = input.value;
      editor.fields[name] = values;
      if (name==='comments') editor.overrides.comments = true;
    } else {
      const fields = editor.fields;
      const previousKind = flightKind(fields);
      if (input.inputMode==='numeric') {
        const digits = input.value.replace(/\D/g,'');
        if (digits!==input.value) {
          const caret = input.value.slice(0,input.selectionStart).replace(/\D/g,'').length;
          input.value = digits;
          input.setSelectionRange(caret,caret);
        }
      }
      if (input.name==='aircraft' && fields.aircraft!==input.value) {
        delete fields.callsign;
        $('#int-callsign').value = aircraftRegistration(input.value);
      }
      if (input.name==='course') fields.courseStageOverride = input.value;
      else if (input.name==='syllabus') fields.syllabusOverride = input.value;
      else {
        fields[input.name] = input.value;
        if (linked.some(([field]) => field===input.name)) editor.overrides[input.name] = true;
      }
      if (input.name==='courseCode') pendingCourse = input.value;
      if (input.name==='crew' && fields.flightKind==null && previousKind) fields.flightKind = previousKind;
      if (input.name==='flightKind') $('#intention-extra-taf').innerHTML = extraTAF(fields,false);
    }
    if (input.name === 'date') {
      references = sync(editor);
      for (const [field] of linked) $('#int-' + field).value = linkedValue(editor.fields,field);
      $('#intention-comments').innerHTML = itemEditor(editor.fields,'comments',false);
      $('#intention-reference-list').innerHTML = referenceMarkup();
    }
    updatePreview();
    const retry = pendingWork;
    if (persistWork() && retry) message('현재 입력을 복구했습니다.');
  });

  function changeItems(name, values) {
    editor.status = 'draft';
    editor.fields[name] = values;
    if (name==='comments') editor.overrides.comments = true;
    $('#intention-' + name).innerHTML = itemEditor(editor.fields,name,false);
    updatePreview();
    persistWork();
  }
  document.addEventListener('submit', event => {
    if (event.target.id === 'intention-form') event.preventDefault();
  });

  document.addEventListener('click', event => {
    const tab = event.target.closest('[data-int-tab]');
    const docOption = event.target.closest('[data-int-doc]');
    if (tab || docOption) {
      if (tab) calendarMode = tab.dataset.intTab;
      else selectedDocument = docOption.dataset.intDoc;
      render();
      const buttons = document.querySelectorAll(tab?'[data-int-tab]':'[data-int-doc]');
      [...buttons].find(item => item.getAttribute('aria-pressed')==='true')?.focus();
      return;
    }
    const control = event.target.closest('[data-int-action]');
    if (!control) return;
    const {intAction:action,intId:id} = control.dataset;
    const state = available();
    const saved = state.documents[id];
    switch (action) {
      case 'new':
      case 'calendar-new':
      case 'open': {
        const next = action === 'open' ? (locked(saved ?? {}) ? saved : state.work[id] || saved)
          : makeEditor(action === 'calendar-new' ? {date:selectedDate} : {});
        if (!next) return;
        if (pendingWork && editor.id!==next.id && !persistWork()) return;
        if (editor?.id!==next.id) editor = next;
        nav('intention');
        write(data => { data.active = editor.id; });
        break;
      }
      case 'reference': {
        const value = references[Number(id)];
        if (!value) return;
        const goals = [...items(editor.fields,'goals')];
        const empty = goals.findIndex(goal => !goal.trim());
        const index = empty < 0 ? goals.length : empty;
        goals[index] = value;
        changeItems('goals',goals);
        $('#int-goals-' + index)?.focus();
        break;
      }
      case 'item-add': {
        const values = [...items(editor.fields,id),''];
        changeItems(id,values);
        $('#int-' + id + '-' + (values.length-1))?.focus();
        break;
      }
      case 'item-remove': {
        const [name,index] = id.split('-');
        const values = items(editor.fields,name).filter((_,position) => position!==Number(index));
        changeItems(name,values);
        ($('#int-' + name + '-' + Math.min(Number(index),values.length-1)) ||
          $(`[data-int-action="item-add"][data-int-id="${name}"]`))?.focus();
        break;
      }
      case 'taf-add':
      case 'taf-remove': {
        const adding = action==='taf-add';
        editor.status = 'draft';
        editor.fields.taf2Open = adding;
        if (!adding) delete editor.fields.taf2;
        $('#intention-extra-taf').innerHTML = extraTAF(editor.fields,false);
        updatePreview();
        persistWork();
        $(adding?'#int-taf2':'[data-int-action="taf-add"]')?.focus();
        break;
      }
      case 'course-sync':
        if (locked(editor)) return;
        editor.status = 'draft';
        delete editor.fields.courseStageOverride;
        updatePreview();
        if (persistWork()) message('COURSE/STAGE를 교육 과정과 훈련 번호에 연동했습니다.');
        break;
      case 'syllabus-sync':
        if (locked(editor)) return;
        editor.status = 'draft';
        editor.fields.syllabusOverride = null;
        updatePreview();
        if (persistWork()) message('실라버스 진도를 훈련 번호와 동기화했습니다.');
        break;
      case 'refresh':
        if (locked(editor)) return;
        editor.status = 'draft';
        sync(editor);
        if (persistWork()) rerender('최근 비행 기록을 반영했습니다.');
        break;
      case 'draft': addToCalendar('draft'); break;
      case 'save': addToCalendar('ready'); break;
      case 'send': addToCalendar('sent'); break;
      case 'cancel':
        if (state.documents[editor.id] && confirm('기존 원문을 보존하고 비행 취소로 표시할까요?')) addToCalendar('cancelled');
        break;
      case 'copy':
        if (saved) copy(documentText(saved));
        else if (editor) {
          if (locked(editor)) {
            copy(documentText(editor));
            return;
          }
          const absent = missing(editor.fields);
          if (absent.length) {
            message('필수 항목을 입력해 주세요. ' + absent.map(([,label]) => label).join(', '));
            $('#int-' + absent[0][0])?.focus();
          } else copy(original(editor.fields));
        }
        break;
      case 'duplicate': {
        const date = $('#int-reschedule');
        if (!date.value || date.value === saved?.fields.date) {
          message('기존 날짜와 다른 비행 예정 날짜를 선택해 주세요.');
          date.focus();
          return;
        }
        if (!saved) return;
        if (pendingWork && !persistWork()) return;
        const copied = {...saved.fields,date:date.value};
        const overrides = Object.fromEntries([...linked.map(([field]) => field),'comments'].map(field => [field,true]));
        editor = makeEditor(copied,overrides,saved.id);
        if (persistWork()) rerender('변경된 날짜로 복제했습니다. 새 문서를 확인한 뒤 저장해 주세요.');
        else rerender('복제한 입력은 화면에 유지됩니다. 저장을 다시 시도해 주세요.');
        break;
      }
    }
  });

  function flightFields(form) {
    return `<div class="form-grid intention-flight-fields">
      ${fieldHTML(['participation','참여 구분','select'],form.participation ?? (FlightTotals.isActual(form)?participation[0]:''),{
        prefix:'int-flight',options:[['','미입력'],...participation.map(value => [value,value])]
      })}
      ${fieldHTML(['courseStage','교육 과정 및 훈련 단계'],form.courseStage,{prefix:'int-flight'})}
      ${fieldHTML(['lesson','Lesson Number'],form.lesson,{prefix:'int-flight'})}
      ${fieldHTML(['landings','착륙 횟수','number'],form.landings,{prefix:'int-flight'})}
    </div>`;
  }

  function flightNotes(form) {
    return `<p class="panel-copy">완료한 복습 줄의 시작에 [x]를 붙이면 훈련의향서의 미완료 복습 목록에서 제외됩니다.</p>
      ${fieldHTML(['trainingContent','실시한 훈련','textarea'],form.trainingContent,{prefix:'int-flight'})}
      ${fieldHTML(['selfAssessment','부족했던점/배운점','textarea'],form.selfAssessment,{prefix:'int-flight'})}`;
  }

  return {
    render:renderPage, byDate, calendarDetail, documentIcon, flightFields, flightNotes,
    selectDay() { calendarMode = undefined; selectedDocument = undefined; },
    selectFlights() { calendarMode = 'flights'; }
  };
})();
