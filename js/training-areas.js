const TrainingAreas = (() => {
  const areas = [
    { name: '아산', title: 'ASAN', aircraft: '1138', color: '#4685b7', vertices: [[36.809, 126.897], [36.826, 127.003], [36.771, 127.061], [36.710, 127.015], [36.728, 126.925]] },
    { name: '천안', title: 'CHEONAN', aircraft: '1155', color: '#397e77', vertices: [[36.935, 127.123], [36.919, 127.223], [36.854, 127.249], [36.817, 127.167], [36.862, 127.102]] },
    { name: '안성', title: 'ANSEONG', aircraft: '1182', color: '#766394', vertices: [[37.070, 127.228], [37.088, 127.315], [37.039, 127.380], [36.980, 127.349], [36.970, 127.259]] }
  ];
  const airport = [36.716389, 127.499167];
  const categories = { 산: '▲', 저수지: '≈', 도로: '═', 철도: '╫', 건축물: '▥', 기타: '●' };
  const details = { aircraft: '배정 항공기', departure: '출발 공항', boundary: '확인된 공역 경계', points: '진입 및 이탈 지점', altitude: '훈련 고도', caution: '주의사항' };
  const checklist = [
    '최신 공역 정보 및 제한사항 확인', 'METAR / TAF 확인', 'NOTAM 확인', '진입 및 이탈 절차 복습',
    '주요 지형지물 확인', '이전 교관 피드백 복습', '예정된 훈련 기동 복습'
  ];
  const key = 'flight-note-training-areas-v1';
  const photoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
  const osm = '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  const streetStyle = 'https://tiles.openfreemap.org/styles/positron';
  const streetAttribution = '<a href="https://openfreemap.org/">OpenFreeMap</a> © <a href="https://openmaptiles.org/">OpenMapTiles</a> Data from ' + osm +
    ' · <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> / SRTM';
  const imagery = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const imageryAttribution = '<a href="https://goto.arcgisonline.com/maps/World_Imagery">Esri</a>, Vantor, Earthstar Geographics, GIS User Community · <a href="https://www.esri.com/en-us/legal/terms/web-site-service">이용 조건</a>';
  let area = areas[0];
  let root, map, base, pins, overlay, placePin, mapTimer, library, database, tileMode = 'street';
  let vectorLibrary, layerRevision = 0;
  let boundaries, boundaryEdit, handles;
  let landmarks = [], showLandmarks = true, picking = false, overview = true;
  const photoUrls = new Set();
  const e = value => escapeHTML(value);
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function read() {
    const value = JSON.parse(localStorage.getItem(key) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }

  function state(item = area) {
    try { return read()[item.name] || {}; }
    catch { return {}; }
  }

  function store(field, update) {
    const all = read();
    const previous = all[area.name] || {};
    all[area.name] = { ...previous, [field]: update(previous[field]) };
    localStorage.setItem(key, JSON.stringify(all));
  }

  function flightArea(flight) {
    const name = String(flight.area ?? '').trim().replace(/\s*공역$/, '');
    return name || (flight.type === 'LCL' ? AIRCRAFT.find(a => a.id === String(flight.aircraft))?.area : '');
  }

  const areaFlights = name => records.filter(flight => flightArea(flight) === name);

  function render() {
    const counts = areas.map(item => areaFlights(item.name).length);
    return `<div class="ta">
      <header class="ta-intro">
        <span class="ta-kicker">THE PLACES I FLY</span>
        <h1>Training Areas.</h1>
        <p>비행할수록 익숙해지는 나만의 하늘.</p>
        <dl class="ta-stats">
          <div><dt>등록 공역</dt><dd>${areas.length}</dd></div>
          <div><dt>방문 공역</dt><dd>${counts.filter(Boolean).length}</dd></div>
          <div><dt>누적 공역 비행</dt><dd>${counts.reduce((sum, count) => sum + count, 0)}</dd></div>
        </dl>
      </header>
      <figure class="ta-figure">
        <div class="ta-map-frame">
          <div class="ta-toolbar">
            <label>지도 <select data-ta-style aria-label="지도 스타일"><option value="street">일반</option><option value="satellite">위성</option><option value="terrain">지형</option></select></label>
            <button type="button" data-ta="reset">초기 위치</button>
            <button type="button" data-ta="fullscreen" aria-pressed="false">전체 화면</button>
            <label class="ta-layer"><input type="checkbox" data-ta-layer checked> 지형지물</label>
            <button type="button" data-ta="edit-boundary" aria-expanded="false" aria-controls="ta-boundary-editor">경계 편집</button>
            <button type="button" data-ta="pick" aria-pressed="false">+ 지도에 기록</button>
          </div>
          <div class="ta-map" aria-label="훈련 지역과 개인 지형지물 지도">
            <span class="ta-north" aria-label="북쪽은 지도 위쪽">N <span aria-hidden="true">▲</span></span>
          </div>
          <div class="ta-map-message" hidden><span role="status"></span> <button type="button" data-ta="retry">다시 시도</button></div>
          <p class="ta-pick-message" hidden role="status">지도에서 위치를 선택하세요. 키보드로는 방향키로 이동한 뒤 Enter를 눌러 지도 중심을 선택할 수 있습니다.</p>
        </div>
        <figcaption>가상 공역은 디자인 확인용입니다. 이 지도는 실제 항법 및 비행 판단에 사용할 수 없습니다.</figcaption>
      </figure>
      <section id="ta-boundary-editor" class="ta-boundary-editor" aria-label="공역 경계 편집" hidden></section>
      <div class="ta-tabs" role="group" aria-label="훈련공역 선택">
        ${areas.map((item, index) => `<button type="button" data-ta-area="${item.name}" style="--ta-area-color:${item.color}" aria-pressed="${item === area}">
          <small>AREA 0${index + 1}</small><span>${item.title}</span><span>${item.name}공역 · ${aircraftRegistration(item.aircraft)}</span>
        </button>`).join('')}
      </div>
      <div class="ta-content"></div>
      <dialog class="ta-dialog" aria-labelledby="ta-dialog-title"></dialog>
      <p class="ta-page-status" role="status"></p>
    </div>`;
  }

  function facts(entries) {
    return `<dl class="ta-facts">${entries.map(([label, value, id]) => `<div><dt>${label}</dt><dd${id ? ` data-ta-fact="${id}"` : ''}>${e(value || '미등록')}</dd></div>`).join('')}</dl>`;
  }

  function flightMemory(flight) {
    const maneuvers = flight.maneuvers?.join(' · ');
    return `<li>
      <button type="button" class="ta-flight-link" data-open="${e(flight.id)}">
        <time datetime="${e(flight.date + (flight.time ? 'T' + flight.time : ''))}">${e(fmt(flight.date))}</time>
        <span class="ta-flight-time">${e(flight.time || '시각 미등록')}</span>
        <span class="ta-flight-arrow" aria-hidden="true">↗</span><span class="ta-sr-only">비행일지 상세 열기</span>
      </button>
      <p class="ta-flight-crew"><strong>${e(aircraftRegistration(flight.aircraft))}</strong><span>${flight.instructor ? '교관 ' + e(flight.instructor) : '교관 미등록'}</span></p>
      <dl class="ta-flight-reading">
        <div><dt>훈련 기동</dt><dd>${e(maneuvers || '미등록')}</dd></div>
        <div><dt>교관 피드백</dt><dd>${e(flight.feedback || '미등록')}</dd></div>
        <div><dt>복습할 내용</dt><dd>${e(flight.study || '미등록')}</dd></div>
      </dl>
    </li>`;
  }

  function noteEditor(note) {
    return `<article class="ta-note" data-ta-note="${e(note.id)}">
      <div><input type="date" aria-label="메모 날짜" name="date" value="${e(note.date)}"><span role="status"></span></div>
      <input name="title" aria-label="메모 제목" value="${e(note.title)}" placeholder="제목을 적어보세요">
      <textarea name="body" aria-label="메모 본문" rows="4" placeholder="오늘 하늘에서 기억하고 싶은 순간은…">${'\n' + e(note.body)}</textarea>
      <button type="button" data-ta="delete-note">메모 삭제</button>
    </article>`;
  }

  function placeList(places) {
    return places.length ? places.map(place => `<article>
        <button type="button" data-ta="locate" data-id="${e(place.id)}"><span aria-hidden="true">${categories[place.category]}</span> ${e(place.name)}</button>
        <small>${e(place.category)} · ${e(place.date || '관찰 날짜 미등록')}</small>
        <button type="button" data-ta="edit-place" data-id="${e(place.id)}">수정</button>
        <button type="button" data-ta="delete-place" data-id="${e(place.id)}">삭제</button>
      </article>`).join('') : '<p class="ta-empty">하늘에서 눈에 들어온 첫 지점을 지도에 남겨보세요.</p>';
  }

  function renderContent(animate = false) {
    const data = state();
    const flights = areaFlights(area.name).sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
    const places = landmarks.filter(place => place.area === area.name);
    const official = data.details || {};
    const notes = [...(data.notes || [])].sort((a, b) => b.date.localeCompare(a.date));
    const completed = data.checklist || [];
    const content = root.querySelector('.ta-content');
    content.style.setProperty('--ta-area-color', area.color);
    content.innerHTML = `<section class="ta-section ta-area-summary">
      <div class="ta-section-head"><div><span class="ta-kicker">${area.name}공역</span><h2>${area.title}</h2></div></div>
      ${facts([
        [details.aircraft, official.aircraft
          ? official.aircraft.replace(/\b(1138|1155|1182)\b(?:\s*호기)?/g,(_,id) => aircraftRegistration(id))
          : 'Cessna 172 / ' + aircraftRegistration(area.aircraft)],
        ['누적 비행', flights.length + '회'], ['최근 비행', flights[0] && fmt(flights[0].date)], ['등록 지형지물', places.length + '곳', 'landmark-count']
      ])}
    </section>
    <section class="ta-section ta-area-detail">
      <div class="ta-section-head"><div><h2>Area Briefing</h2><p>공역 상세 정보 및 확인 자료</p></div><button type="button" data-ta="details">공역 정보 편집</button></div>
      ${facts(Object.entries(details).slice(1).map(([field, label]) => [label, official[field]]).concat([
        ['확인 출처', official.source], ['지도 경계 확인 자료', data.boundary?.confirmed?.source]
      ]))}
    </section>
    <div class="ta-section-pair">
      <section class="ta-section ta-flight-section">
        <div class="ta-section-head"><div><h2>Flight Memories</h2><p>공역에서 보낸 비행들</p></div></div>
        ${flights.length ? `<ol class="ta-memories">${flights.map(flightMemory).join('')}</ol>` : '<p class="ta-empty">아직 이 하늘의 비행 기록이 없어요.</p>'}
      </section>
      <section class="ta-section ta-landmark-section">
        <div class="ta-section-head"><div><h2>My Landmarks</h2><p>나만의 지형지물 지도</p></div><button type="button" data-ta="pick" aria-pressed="${picking}">+ 위치 선택</button></div>
        <div class="ta-place-list">${placeList(places)}</div>
      </section>
    </div>
    <section class="ta-section ta-diary-section">
      <div class="ta-section-head"><div><h2>My Area Notes</h2><p>공역별 개인 다이어리</p></div><button type="button" data-ta="add-note">+ 메모</button></div>
      <div class="ta-notes">${notes.map(noteEditor).join('') || '<p class="ta-empty">이곳의 하늘이 떠오를 때, 한 줄부터 남겨보세요.</p>'}</div>
    </section>
    <section class="ta-section">
      <div class="ta-section-head"><div><h2>Before Your Next Flight</h2><p>다음 비행을 위한 개인 학습용 목록입니다. 공식 비행 전 점검표를 대체하지 않습니다.</p></div><button type="button" data-ta="reset-check">초기화</button></div>
      <div class="ta-progress"><progress aria-label="학습 체크리스트 완료율" max="${checklist.length}" value="${completed.length}"></progress><output>${Math.round(completed.length / checklist.length * 100)}%</output></div>
      <ul class="ta-checks">${checklist.map((label, index) => `<li><label><input type="checkbox" data-ta-check="${index}" ${completed.includes(index) ? 'checked' : ''}> ${label}</label></li>`).join('')}</ul>
    </section>`;
    if (animate && !reducedMotion()) content.animate([{ opacity: 0.55, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 190 });
  }

  function loadAssets(assets) {
    const nodes = assets.map(([tag, url, integrity]) => {
      const element = document.createElement(tag);
      if (integrity) {
        element.integrity = integrity;
        element.crossOrigin = 'anonymous';
      }
      if (tag === 'link') { element.rel = 'stylesheet'; element.href = url; }
      else element.src = url;
      return element;
    });
    let timeout;
    return Promise.race([
      Promise.all(nodes.map(node => new Promise((resolve, reject) => {
        node.onload = resolve;
        node.onerror = reject;
        document.head.append(node);
      }))),
      new Promise((_, reject) => { timeout = setTimeout(reject, 12000); })
    ]).catch(error => {
      nodes.forEach(node => node.remove());
      throw error;
    }).finally(() => clearTimeout(timeout));
  }

  function loadLeaflet() {
    const cdn = 'https://unpkg.com/leaflet@1.9.4/dist/';
    library ??= loadAssets([
      ['link', cdn + 'leaflet.css', 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='],
      ['script', cdn + 'leaflet.js', 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=']
    ]).catch(error => { library = null; throw error; });
    return library;
  }

  function loadVectorLibrary() {
    const cdn = 'https://cdn.jsdelivr.net/npm/';
    const gl = cdn + 'maplibre-gl@4.7.1/dist/maplibre-gl.';
    vectorLibrary ??= loadAssets([['link', gl + 'css'], ['script', gl + 'js']])
      .then(() => loadAssets([['script', cdn + '@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js']]))
      .catch(error => { vectorLibrary = null; throw error; });
    return vectorLibrary;
  }

  function mapMessage(message, retry = false) {
    if (!navigator.onLine) {
      message = '오프라인에서는 외부 지도를 불러올 수 없습니다. 공역 메모와 비행 기록은 계속 이용할 수 있습니다.';
      retry = false;
    }
    const banner = root.querySelector('.ta-map-message');
    banner.hidden = !message;
    banner.firstElementChild.textContent = message;
    banner.querySelector('button').hidden = !retry;
  }

  function rasterTiles(url, options) {
    const requests = new WeakMap();
    const layer = L.tileLayer(url, options);
    // Check HTTP status before decoding. An access-blocked response can itself be an image.
    layer.createTile = (coords, done) => {
      const tile = document.createElement('img');
      tile.alt = '';
      const request = new AbortController();
      requests.set(tile, request);
      fetch(layer.getTileUrl(coords), { signal: request.signal })
        .then(response => {
          if (!response.ok) throw new Error('HTTP ' + response.status);
          return response.blob();
        })
        .then(async blob => {
          if (request.signal.aborted) return;
          const src = URL.createObjectURL(blob);
          try {
            tile.src = src;
            await tile.decode();
            if (!request.signal.aborted) done(null, tile);
          } finally {
            URL.revokeObjectURL(src);
          }
        })
        .catch(error => {
          if (!request.signal.aborted) done(error, tile);
        })
        .finally(() => requests.delete(tile));
      return tile;
    };
    layer.on('tileunload tileabort', ({ tile }) => requests.get(tile)?.abort());
    return layer;
  }

  async function quietStyle(mode) {
    const response = await fetch(streetStyle, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const style = await response.json();
    style.layers = style.layers.filter(layer => layer.type !== 'symbol');
    style.sources['ta-elevation'] = {
      type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 13,
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png']
    };
    const water = style.layers.findIndex(layer => layer.type === 'fill' && layer['source-layer'] === 'water');
    style.layers.splice(water < 0 ? 1 : water, 0, {
      id: 'ta-relief', type: 'hillshade', source: 'ta-elevation',
      paint: {
        'hillshade-exaggeration': mode === 'terrain' ? .55 : .24,
        'hillshade-shadow-color': '#697a7f',
        'hillshade-highlight-color': '#ffffff',
        'hillshade-accent-color': '#788984'
      }
    });
    return style;
  }

  async function setTiles() {
    const revision = ++layerRevision;
    base?.remove();
    base = null;
    map.attributionControl.removeAttribution(streetAttribution);
    clearTimeout(mapTimer);
    mapMessage('지도를 불러오는 중…');
    if (!navigator.onLine) return;
    if (tileMode !== 'satellite') {
      try {
        const [, style] = await Promise.all([loadVectorLibrary(), quietStyle(tileMode)]);
        if (revision !== layerRevision) return;
        mapTimer = setTimeout(() => mapMessage('지도 응답이 지연되고 있습니다.', true), 12000);
        const layer = L.maplibreGL({
          style, attributionControl: false
        });
        base = layer;
        layer.addTo(map);
        map.attributionControl.addAttribution(streetAttribution);
        const gl = layer.getMaplibreMap();
        let failed = false;
        gl.once('idle', () => {
          if (revision !== layerRevision) return;
          clearTimeout(mapTimer);
          if (!failed) mapMessage('');
        });
        gl.on('error', () => {
          if (revision !== layerRevision) return;
          failed = true;
          clearTimeout(mapTimer);
          mapMessage('지도 일부를 불러오지 못했습니다.', true);
        });
      } catch {
        if (revision !== layerRevision) return;
        clearTimeout(mapTimer);
        mapMessage('지도를 열 수 없습니다. 연결 상태와 WebGL 지원을 확인해 주세요.', true);
      }
      return;
    }
    const layer = rasterTiles(imagery, { maxNativeZoom: 19, maxZoom: 19, attribution: imageryAttribution });
    base = layer;
    let failed = false;
    const timeout = () => {
      clearTimeout(mapTimer);
      failed = false;
      mapMessage('지도를 불러오는 중…');
      mapTimer = setTimeout(() => mapMessage('지도 응답이 지연되고 있습니다.', true), 10000);
    };
    layer.on('loading', timeout);
    layer.on('tileerror', ({ tile }) => {
      failed = true;
      tile.style.visibility = 'hidden';
    });
    layer.on('load', () => {
      clearTimeout(mapTimer);
      mapMessage(failed ? '지도 타일을 불러오지 못했습니다.' : '', failed);
    });
    layer.addTo(map);
  }

  function goHome() {
    overview = true;
    map?.fitBounds([...areas.flatMap(item => item === area && boundaryEdit ? boundaryEdit.vertices : boundaryFor(item).vertices), airport], { padding: [22, 22], maxZoom: 10, animate: false });
  }

  function boundaryFor(item) {
    const saved = state(item).boundary;
    const kind = saved?.active === 'confirmed' && saved.confirmed?.source ? 'confirmed' : 'preview';
    return { kind, ...(saved?.[kind] || { vertices: item.vertices }) };
  }

  function updateBoundaries() {
    boundaries?.forEach((shape, item) => {
      const current = item === area;
      const data = current && boundaryEdit ? boundaryEdit : boundaryFor(item);
      shape.setLatLngs(data.vertices);
      shape.setStyle({
        color: item.color, fillColor: item.color, fillOpacity: current ? .21 : .12,
        opacity: current ? .95 : .68, weight: current ? 2 : 1.25, dashArray: '5 5'
      });
      if (current) shape.bringToFront();
      const label = pins.get(item);
      label.setLatLng(shape.getCenter()).setZIndexOffset(current ? 120 : 80);
      label.setIcon(L.divIcon({
        className: 'ta-zone-label' + (current ? ' ta-selected-pin' : ''),
        html: `<strong>${item.title}</strong><span>${aircraftRegistration(item.aircraft)}</span>
          <small>${data.kind === 'confirmed' ? '사용자 확인 공역' : '가상 공역'}</small>`,
        iconSize: [86, 43]
      }));
      label.getElement()?.setAttribute('aria-label', `${item.name}공역 · ${aircraftRegistration(item.aircraft)} · ${data.kind === 'confirmed' ? '사용자 확인 공역' : '가상 공역'}`);
      label.getElement()?.setAttribute('aria-pressed', String(current));
    });
  }

  function boundaryStatus(message) {
    root.querySelector('.ta-boundary-status').textContent = message;
  }

  function syncBoundaryCoordinates() {
    root.querySelector('[data-ta-coordinates]').value = boundaryEdit.vertices
      .map(pair => pair.map(value => value.toFixed(6)).join(', ')).join('\n');
    updateBoundaries();
    drawHandles();
  }

  function drawHandles() {
    handles.clearLayers();
    const { vertices } = boundaryEdit;
    const handle = (point, type, title, draggable = false) => L.marker(point, {
      icon: L.divIcon({ className: 'ta-boundary-handle ta-handle-' + type, html: { vertex: '', add: '+', move: '↔' }[type], iconSize: [24, 24] }),
      title, alt: title, draggable, zIndexOffset: 800
    }).addTo(handles);
    vertices.forEach(([lat, lng], index) => {
      const point = handle([lat, lng], 'vertex', `꼭짓점 ${index + 1}`, true);
      point.on('drag', () => {
        const { lat, lng } = point.getLatLng();
        vertices[index] = [lat, lng];
        updateBoundaries();
      });
      point.on('dragend', syncBoundaryCoordinates);
      point.on('click', () => {
        if (!root.querySelector('[data-ta-remove-vertex]').checked) return;
        if (vertices.length <= 3) { boundaryStatus('꼭짓점은 세 개 이상 필요합니다.'); return; }
        vertices.splice(index, 1);
        boundaryStatus('');
        syncBoundaryCoordinates();
      });
      const [nextLat, nextLng] = vertices[(index + 1) % vertices.length];
      const middle = [(lat + nextLat) / 2, (lng + nextLng) / 2];
      handle(middle, 'add', `꼭짓점 ${index + 1} 뒤에 추가`).on('click', () => {
        if (vertices.length >= 100) { boundaryStatus('꼭짓점은 100개까지 추가할 수 있습니다.'); return; }
        vertices.splice(index + 1, 0, middle);
        boundaryStatus('');
        syncBoundaryCoordinates();
      });
    });
    const center = L.latLngBounds(vertices).getCenter();
    const move = handle(center, 'move', '공역 전체 이동', true);
    move.setZIndexOffset(950);
    let before;
    move.on('dragstart', () => { before = vertices.map(pair => [...pair]); });
    move.on('drag', () => {
      const point = move.getLatLng();
      before.forEach(([lat, lng], index) => { vertices[index] = [lat + point.lat - center.lat, lng + point.lng - center.lng]; });
      updateBoundaries();
    });
    move.on('dragend', syncBoundaryCoordinates);
  }

  function editBoundary() {
    if (!map || boundaryEdit) return;
    setPicking(false);
    const current = boundaryFor(area);
    boundaryEdit = { ...current, vertices: current.vertices.map(pair => [...pair]) };
    root.querySelector('.ta-map').classList.add('ta-editing-boundary');
    root.querySelector('[data-ta="edit-boundary"]').setAttribute('aria-expanded', 'true');
    root.querySelectorAll('[data-ta-area], [data-ta="pick"]').forEach(button => { button.disabled = true; });
    const editor = root.querySelector('#ta-boundary-editor');
    editor.hidden = false;
    editor.innerHTML = `<form data-ta-form="boundary">
      <h2>${area.name}공역 경계 편집</h2>
      <p>점을 끌어 꼭짓점을 옮기고, 변의 +를 눌러 점을 추가하세요. ↔를 끌면 공역 전체를 이동합니다.</p>
      <div class="ta-boundary-options">
        <label>자료 구분 <select name="kind" data-ta-boundary-kind>
          <option value="preview">가상 공역</option><option value="confirmed">사용자 확인 공역</option>
        </select></label>
        <label><input type="checkbox" data-ta-remove-vertex> 클릭한 꼭짓점 삭제</label>
      </div>
      <label>확인 출처<input name="source" value="${e(current.source)}" maxlength="500"></label>
      <label>경계 좌표 (한 줄에 위도, 경도)<textarea data-ta-coordinates rows="4" spellcheck="false"></textarea></label>
      <p class="ta-boundary-status" role="status"></p>
      <div class="ta-form-buttons">
        <button type="button" data-ta="preview-boundary">좌표 적용</button>
        <button type="button" data-ta="reset-boundary">기본 가상 경계 불러오기</button>
        <button type="button" data-ta="cancel-boundary">취소</button><button type="submit">저장</button>
      </div>
    </form>`;
    editor.querySelector('[name="kind"]').value = current.kind;
    editor.querySelector('[name="source"]').disabled = current.kind !== 'confirmed';
    syncBoundaryCoordinates();
    const shape = boundaries.get(area);
    if (map.getSize().x <= 680 || !map.getBounds().contains(shape.getBounds())) {
      overview = false;
      map.fitBounds(shape.getBounds(), { padding: [40, 35], maxZoom: 11, animate: false });
    }
  }

  function parseBoundaryCoordinates() {
    const rows = root.querySelector('[data-ta-coordinates]').value.trim().split(/\r?\n/);
    const vertices = rows.map(row => {
      const match = row.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
      return match ? [Number(match[1]), Number(match[2])] : [];
    });
    const valid = vertices.every(([lat, lng]) => Math.abs(lat) < 85 && Math.abs(lng) <= 180);
    const twiceArea = vertices.reduce((sum, [lat, lng], index) => {
      const [nextLat, nextLng] = vertices[(index + 1) % vertices.length];
      return sum + lat * nextLng - nextLat * lng;
    }, 0);
    if (!valid || vertices.length < 3 || vertices.length > 100 ||
        new Set(vertices.map(pair => pair.join(','))).size !== vertices.length || Math.abs(twiceArea) < 1e-10) {
      throw new Error('서로 다른 꼭짓점 3~100개를 위도, 경도 순서로 입력하고 유효한 면적을 구성해 주세요.');
    }
    return vertices;
  }

  function finishBoundary() {
    boundaryEdit = null;
    handles.clearLayers();
    root.querySelector('#ta-boundary-editor').hidden = true;
    root.querySelector('.ta-map').classList.remove('ta-editing-boundary');
    const toggle = root.querySelector('[data-ta="edit-boundary"]');
    toggle.setAttribute('aria-expanded', 'false');
    root.querySelectorAll('[data-ta-area], [data-ta="pick"]').forEach(button => { button.disabled = false; });
    updateBoundaries();
    toggle.focus({ preventScroll: true });
  }

  function saveBoundary(form) {
    const kind = form.elements.kind.value;
    const source = form.elements.source.value.trim();
    if (kind === 'confirmed' && !source) {
      boundaryStatus('사용자 확인 공역을 저장하려면 자료의 출처를 입력해 주세요.');
      form.elements.source.focus();
      return;
    }
    let vertices;
    try { vertices = parseBoundaryCoordinates(); }
    catch (error) { boundaryStatus(error.message); return; }
    try {
      store('boundary', saved => ({
        ...saved, active: kind, [kind]: { vertices, ...(kind === 'confirmed' ? { source } : {}) }
      }));
    } catch { boundaryStatus('공역 경계를 저장하지 못했습니다.'); return; }
    finishBoundary();
    renderContent();
    goHome();
    status('공역 경계를 저장했습니다.');
  }

  function pinIcon(text, type) {
    return L.divIcon({
      className: 'ta-map-pin ' + type,
      html: type === 'ta-airport-pin' ? '<span aria-hidden="true">✈</span> ' + e(text) : e(text),
      iconSize: type === 'ta-landmark-pin' ? [26, 26] : [type === 'ta-airport-pin' ? 62 : 52, 26]
    });
  }

  function select(item) {
    if (boundaryEdit || picking) return;
    const changed = item !== area;
    area = item;
    root.querySelectorAll('[data-ta-area]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.taArea === area.name)));
    updateBoundaries();
    if (changed) renderContent(true);
    if (map) {
      map.closePopup();
      map.stop();
      const shape = boundaries.get(item);
      if (!map.getBounds().contains(shape.getBounds())) {
        overview = false;
        map.panTo(shape.getCenter(), { duration: 0.4, animate: !reducedMotion() });
      }
    }
  }

  async function startMap() {
    const target = root;
    mapMessage('지도를 불러오는 중…');
    if (!navigator.onLine) return;
    try { await loadLeaflet(); }
    catch {
      if (root === target) mapMessage('지도 모듈을 불러오지 못했습니다.', true);
      return;
    }
    if (root !== target || map) return;
    map = L.map(root.querySelector('.ta-map'), { scrollWheelZoom: false, minZoom: 2, maxZoom: 19, zoomControl: false });
    L.control.zoom({ position: 'topleft', zoomInTitle: '확대', zoomOutTitle: '축소' }).addTo(map);
    if (overview) goHome();
    else map.setView(L.latLngBounds(boundaryFor(area).vertices).getCenter(), 10);
    setTiles();
    map.on('resize', () => { if (overview) goHome(); });
    map.on('dragstart', () => { overview = false; });
    map.getContainer().querySelector('.leaflet-control-zoom').addEventListener('click', () => { overview = false; }, true);
    boundaries = new Map();
    pins = new Map();
    handles = L.layerGroup().addTo(map);
    for (const item of areas) {
      const shape = L.polygon(boundaryFor(item).vertices).addTo(map).on('click', () => select(item));
      const label = L.marker(shape.getCenter(), { alt: item.name + '공역' }).addTo(map).on('click', () => select(item));
      boundaries.set(item, shape);
      pins.set(item, label);
    }
    updateBoundaries();
    L.marker(airport, { icon: pinIcon('RKTU', 'ta-airport-pin'), title: '청주국제공항', alt: '청주국제공항 RKTU' })
      .addTo(map).bindPopup('청주국제공항 · RKTU');
    overlay = L.layerGroup();
    refreshOverlay();
    map.on('click', ({ latlng }) => {
      if (picking) pickPlace(latlng);
    });
  }

  function pickPlace(latlng) {
    setPicking(false);
    const { lat, lng } = latlng.wrap();
    openPlace({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), area: area.name });
  }

  function openDatabase() {
    database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open('flight-note-landmarks', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('places', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => reject(request.error);
    }).catch(error => { database = null; throw error; });
    return database;
  }

  async function placeRequest(method, value) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('places', method === 'getAll' ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('places');
      const request = method === 'getAll' ? store.getAll() : store[method](value);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  function refreshPlaceList() {
    const places = landmarks.filter(place => place.area === area.name);
    root.querySelector('.ta-place-list').innerHTML = placeList(places);
    root.querySelector('[data-ta-fact="landmark-count"]').textContent = places.length + '곳';
  }

  function refreshOverlay() {
    if (!overlay) return;
    overlay.clearLayers();
    photoUrls.forEach(url => URL.revokeObjectURL(url));
    photoUrls.clear();
    placePin = new Map();
    for (const place of landmarks) {
      const marker = L.marker([place.lat, place.lng], {
        icon: pinIcon(categories[place.category], 'ta-landmark-pin'), title: place.name, alt: place.name, zIndexOffset: 300
      }).addTo(overlay);
      marker.bindPopup(() => {
        const popup = document.createElement('div');
        popup.className = 'ta-popup';
        popup.innerHTML = `<strong>${e(place.name)}</strong><small>${e(place.category)} · ${e(place.area)}공역 · ${e(place.date || '날짜 미등록')}</small>
          <small>${place.lat.toFixed(6)}, ${place.lng.toFixed(6)}</small>
          ${place.observation ? `<p>${e(place.observation)}</p>` : ''}
          ${place.memo ? `<p><small>개인 메모</small>${e(place.memo)}</p>` : ''}`;
        if (place.photo) {
          const image = document.createElement('img');
          image.alt = place.name + ' 관찰 사진';
          const url = URL.createObjectURL(place.photo);
          photoUrls.add(url);
          image.src = url;
          popup.append(image);
          marker.once('popupclose', () => { URL.revokeObjectURL(url); photoUrls.delete(url); });
        }
        return popup;
      });
      placePin.set(place.id, marker);
    }
    if (showLandmarks) overlay.addTo(map);
  }

  function status(message) {
    root.querySelector('.ta-page-status').textContent = message;
  }

  function setPicking(enabled) {
    picking = enabled;
    root.querySelector('.ta-map').classList.toggle('ta-picking', enabled);
    root.querySelector('.ta-pick-message').hidden = !enabled;
    root.querySelectorAll('[data-ta="pick"]').forEach(button => button.setAttribute('aria-pressed', String(enabled)));
  }

  function showDialog(type, title, content) {
    const dialog = root.querySelector('dialog');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    root.querySelector('.ta-map-frame').classList.remove('ta-expanded');
    syncFullscreen();
    dialog.innerHTML = `<form data-ta-form="${type}"><h2 id="ta-dialog-title">${title}</h2>${content}
      <p class="ta-form-status" role="status"></p><div class="ta-form-buttons"><button type="button" data-ta="close">취소</button><button type="submit">저장</button></div></form>`;
    dialog.showModal();
    return dialog;
  }

  function field(name, label, value, type = 'text', attrs = '') {
    return `<label>${label}<input name="${name}" type="${type}" value="${e(value)}" ${attrs}></label>`;
  }

  function textField(name, label, value) {
    return `<label>${label}<textarea name="${name}" rows="2">${'\n' + e(value)}</textarea></label>`;
  }

  function openPlace(place) {
    const dialog = showDialog('place', place.id ? '지형지물 수정' : '지형지물 기록', `
      ${field('name', '이름', place.name, 'text', 'required maxlength="100"')}
      <div class="ta-form-grid">
        ${field('lat', '위도', place.lat, 'number', 'required step="any" min="-85" max="85"')}
        ${field('lng', '경도', place.lng, 'number', 'required step="any" min="-180" max="180"')}
        <label>분류<select name="category">${Object.keys(categories).map(name => `<option ${name === place.category ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
        <label>관련 훈련공역<select name="area">${areas.map(item => `<option ${item.name === place.area ? 'selected' : ''}>${item.name}</option>`).join('')}</select></label>
      </div>
      ${field('date', '관찰 날짜', place.date ?? localDate(), 'date')}
      ${textField('observation', '관찰 내용', place.observation)}
      <label>사진 (최대 15 MB)<input name="photo" type="file" accept="${photoTypes.join(',')}"></label>
      ${place.photo ? '<label class="ta-inline"><input type="checkbox" name="removePhoto"> 기존 사진 삭제</label>' : ''}
      ${textField('memo', '개인 메모', place.memo)}
    `);
    dialog.querySelector('form').dataset.id = place.id || '';
  }

  function openDetails() {
    const values = state().details || {};
    showDialog('details', area.name + '공역 정보', `
      ${field('aircraft', details.aircraft, values.aircraft, 'text', 'placeholder="Cessna 172 / ' + aircraftRegistration(area.aircraft) + '"')}
      <h3>확인 자료</h3><p>확인한 자료의 내용과 출처를 함께 기록하세요. 개인 관찰과 복습은 다이어리에 기록할 수 있습니다.</p>
      ${field('source', '출처 (문서명, 링크 또는 확인 날짜)', values.source)}
      ${Object.entries(details).slice(1).map(([name, label]) => textField(name, label, values[name])).join('')}`);
  }

  async function handleSubmit(event) {
    const form = event.target;
    event.preventDefault();
    if (form.dataset.taForm === 'boundary') {
      saveBoundary(form);
      return;
    }
    const target = root;
    const values = Object.fromEntries(new FormData(form));
    const dialog = form.closest('dialog');
    const submit = form.querySelector('[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      if (form.dataset.taForm === 'details') {
        for (const name of Object.keys(values)) values[name] = values[name].trim();
        if (Object.keys(details).slice(1).some(name => values[name]) && !values.source) {
          throw new Error('확인 자료의 출처를 입력해 주세요.');
        }
        store('details', () => values);
      } else {
        const { photo, removePhoto, ...data } = values;
        data.name = data.name.trim();
        if (!data.name) throw new Error('지형지물 이름을 입력해 주세요.');
        const id = form.dataset.id || newId();
        const previous = landmarks.find(place => place.id === id);
        if (photo.size && (!photoTypes.includes(photo.type) || photo.size > 15 * 1024 * 1024)) throw new Error('15 MB 이하의 JPEG, PNG, WebP, GIF, AVIF 사진을 선택하세요.');
        const place = { ...data, id, lat: Number(data.lat), lng: Number(data.lng), photo: photo.size ? photo : (removePhoto ? null : previous?.photo) };
        await placeRequest('put', place);
        if (root !== target) return;
        landmarks = [...landmarks.filter(item => item.id !== id), place];
        refreshOverlay();
      }
      dialog.close();
      if (form.dataset.taForm === 'details') renderContent();
      else refreshPlaceList();
      status('저장했습니다.');
    } catch (error) {
      form.querySelector('.ta-form-status').textContent = error?.name === 'Error' ? error.message : '저장하지 못했습니다. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.';
    } finally {
      submit.disabled = false;
    }
  }

  function newId() {
    return globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
  }

  function syncFullscreen() {
    if (!root) return;
    const frame = root.querySelector('.ta-map-frame');
    const active = document.fullscreenElement === frame || frame.classList.contains('ta-expanded');
    const button = frame.querySelector('[data-ta="fullscreen"]');
    button.setAttribute('aria-pressed', String(active));
    button.textContent = active ? '전체 화면 닫기' : '전체 화면';
    requestAnimationFrame(() => map?.invalidateSize());
  }

  async function fullscreen() {
    const frame = root.querySelector('.ta-map-frame');
    if (document.fullscreenElement === frame) await document.exitFullscreen();
    else if (frame.classList.contains('ta-expanded')) frame.classList.remove('ta-expanded');
    else {
      try { await frame.requestFullscreen(); }
      catch { frame.classList.add('ta-expanded'); }
    }
    syncFullscreen();
  }

  async function handleClick(event) {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.taArea) {
      select(areas.find(item => item.name === button.dataset.taArea));
      return;
    }
    const place = landmarks.find(item => item.id === button.dataset.id);
    const target = root;
    try {
      switch (button.dataset.ta) {
        case 'retry': if (map) setTiles(); else await startMap(); break;
        case 'reset': map?.stop(); goHome(); break;
        case 'edit-boundary':
          editBoundary();
          break;
        case 'cancel-boundary':
          finishBoundary();
          goHome();
          break;
        case 'preview-boundary':
          try {
            boundaryEdit.vertices = parseBoundaryCoordinates();
            boundaryEdit.kind = root.querySelector('[data-ta-boundary-kind]').value;
            boundaryStatus('');
            syncBoundaryCoordinates();
            if (!map.getBounds().contains(boundaries.get(area).getBounds())) goHome();
          } catch (error) { boundaryStatus(error.message); }
          break;
        case 'reset-boundary':
          boundaryEdit = { kind: 'preview', vertices: area.vertices.map(pair => [...pair]) };
          root.querySelector('[data-ta-boundary-kind]').value = 'preview';
          root.querySelector('#ta-boundary-editor [name="source"]').value = '';
          root.querySelector('#ta-boundary-editor [name="source"]').disabled = true;
          boundaryStatus('기본 가상 경계를 불러왔습니다. 저장하면 적용됩니다.');
          syncBoundaryCoordinates();
          goHome();
          break;
        case 'fullscreen': await fullscreen(); break;
        case 'pick':
          if (!map) {
            root.querySelector('.ta-map-frame').scrollIntoView({ block: 'start' });
            break;
          }
          setPicking(!picking);
          if (picking && !button.closest('.ta-toolbar')) {
            root.querySelector('.ta-map-frame').scrollIntoView({ behavior: reducedMotion() ? 'instant' : 'smooth', block: 'start' });
          }
          if (picking) map.getContainer().focus({ preventScroll: true });
          break;
        case 'close': button.closest('dialog').close(); break;
        case 'details': openDetails(); break;
        case 'edit-place': if (place) openPlace(place); break;
        case 'delete-place':
          if (!place || !confirm('이 지형지물과 사진을 삭제할까요?')) break;
          await placeRequest('delete', place.id);
          if (target !== root) break;
          landmarks = landmarks.filter(item => item.id !== place.id);
          refreshOverlay();
          refreshPlaceList();
          status('지형지물을 삭제했습니다.');
          break;
        case 'locate':
          if (!place || !map) break;
          showLandmarks = true;
          root.querySelector('[data-ta-layer]').checked = true;
          overlay.addTo(map);
          root.querySelector('.ta-map-frame').scrollIntoView({ block: 'start' });
          overview = false;
          map.setView([place.lat, place.lng], Math.max(map.getZoom(), 12));
          placePin.get(place.id)?.openPopup();
          break;
        case 'add-note': {
          const note = { id: newId(), date: localDate(), title: '', body: '' };
          store('notes', (notes = []) => [...notes, note]);
          root.querySelector('.ta-notes').querySelector('.ta-empty')?.remove();
          root.querySelector('.ta-notes').insertAdjacentHTML('afterbegin', noteEditor(note));
          root.querySelector('.ta-note [name="title"]').focus();
          break;
        }
        case 'delete-note':
          if (!confirm('이 개인 메모를 삭제할까요?')) break;
          store('notes', (notes = []) => notes.filter(note => note.id !== button.closest('.ta-note').dataset.taNote));
          button.closest('.ta-note').remove();
          if (!root.querySelector('.ta-note')) root.querySelector('.ta-notes').innerHTML = '<p class="ta-empty">이곳의 하늘이 떠오를 때, 한 줄부터 남겨보세요.</p>';
          break;
        case 'reset-check':
          store('checklist', () => []);
          updateChecklist([]);
          break;
      }
    } catch {
      if (root === target) status('변경 사항을 저장하거나 적용하지 못했습니다.');
    }
  }

  function updateChecklist(completed) {
    root.querySelectorAll('[data-ta-check]').forEach(input => { input.checked = completed.includes(Number(input.dataset.taCheck)); });
    root.querySelector('progress').value = completed.length;
    root.querySelector('output').textContent = Math.round(completed.length / checklist.length * 100) + '%';
  }

  function handleChange({ target }) {
    if (target.matches('[data-ta-boundary-kind]')) {
      const kind = target.value;
      const saved = state().boundary?.[kind];
      const source = target.form.elements.source;
      source.disabled = kind !== 'confirmed';
      source.value = saved?.source || '';
      boundaryEdit = { kind, vertices: (saved?.vertices || area.vertices).map(pair => [...pair]) };
      syncBoundaryCoordinates();
      if (kind === 'confirmed' && !saved) {
        root.querySelector('[data-ta-coordinates]').value = '';
        boundaryEdit.kind = 'preview';
        updateBoundaries();
      }
      boundaryStatus('');
    } else if (target.matches('[data-ta-style]')) {
      tileMode = target.value;
      if (map) setTiles();
    } else if (target.matches('[data-ta-layer]')) {
      showLandmarks = target.checked;
      if (overlay) {
        if (showLandmarks) overlay.addTo(map);
        else overlay.remove();
      }
    } else if (target.matches('[data-ta-check]')) {
      const completed = [...root.querySelectorAll('[data-ta-check]:checked')].map(input => Number(input.dataset.taCheck));
      try {
        store('checklist', () => completed);
        updateChecklist(completed);
      } catch {
        target.checked = !target.checked;
        status('체크 상태를 저장하지 못했습니다.');
      }
    }
  }

  function saveNote({ target }) {
    const editor = target.closest('.ta-note');
    if (!editor) return;
    const note = { id: editor.dataset.taNote };
    editor.querySelectorAll('[name]').forEach(field => { note[field.name] = field.value; });
    try {
      store('notes', (notes = []) => notes.map(item => item.id === note.id ? note : item));
      editor.querySelector('[role="status"]').textContent = '저장됨';
    } catch {
      editor.querySelector('[role="status"]').textContent = '저장 실패';
    }
  }

  function handleKey(event) {
    if (event.key === 'Enter' && picking && event.target === map?.getContainer()) {
      event.preventDefault();
      pickPlace(map.getCenter());
      return;
    }
    if (event.key !== 'Escape') return;
    if (picking && event.target === map?.getContainer()) {
      root.querySelector('.ta-toolbar [data-ta="pick"]').focus({ preventScroll: true });
    }
    setPicking(false);
    root.querySelector('.ta-map-frame').classList.remove('ta-expanded');
    syncFullscreen();
  }

  function mount() {
    const target = root = document.querySelector('.ta');
    root.querySelector('[data-ta-style]').value = tileMode;
    root.querySelector('[data-ta-layer]').checked = showLandmarks;
    renderContent();
    root.addEventListener('click', handleClick);
    root.addEventListener('change', handleChange);
    root.addEventListener('input', saveNote);
    root.addEventListener('submit', handleSubmit);
    root.addEventListener('keydown', handleKey);
    document.addEventListener('fullscreenchange', syncFullscreen);
    window.addEventListener('offline', showOfflineMap);
    window.addEventListener('online', reconnectMap);
    startMap();
    placeRequest('getAll').then(places => {
      if (root !== target) return;
      landmarks = places;
      refreshOverlay();
      refreshPlaceList();
    }).catch(() => {
      if (root === target) status('저장된 지형지물을 불러오지 못했습니다.');
    });
  }

  function unmount() {
    if (!root) return;
    layerRevision++;
    document.removeEventListener('fullscreenchange', syncFullscreen);
    window.removeEventListener('offline', showOfflineMap);
    window.removeEventListener('online', reconnectMap);
    clearTimeout(mapTimer);
    map?.remove();
    photoUrls.forEach(url => URL.revokeObjectURL(url));
    photoUrls.clear();
    root = map = base = pins = overlay = placePin = boundaries = handles = boundaryEdit = null;
    picking = false;
    overview = true;
  }

  function showOfflineMap() {
    mapMessage('');
  }

  function reconnectMap() {
    if (map) setTiles();
    else startMap();
  }

  return { render, mount, unmount, flightArea };
})();
