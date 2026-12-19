'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const text = (id, value) => { $(id).textContent = value ?? '—'; };
  const element = (tag, content, className) => {
    const node = document.createElement(tag);
    if (content !== undefined) node.textContent = content;
    if (className) node.className = className;
    return node;
  };
  const allChapters = [...document.querySelectorAll('.chapter')];
  let chapters = allChapters.filter(chapter => chapter.id !== 'participation');
  const chapterNames = {intro:'Select player', club:'Club summary', trend:'Club attendance', participation:'Your participation', league:'March league', awards:'Ballon d’Or', film:'Recordings', personal:'Your results', attendance:'Your attendance', 'best-session':'Your best session', 'active-month':'Most active month', people:'Your connections', keepsake:'Save summary', plans:'Plans for 2027', outro:'Seoul Nomads'};
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  let data = null;
  let selected = null;
  let currentChapter = 0;
  let toastTimeout;
  let cardBlob = null;
  let searchOpen = false;
  text('chapter-total', chapters.length);
  const dateLabel = (date, short = false) => date ? new Intl.DateTimeFormat('en-GB', {day:'numeric', month:short ? 'short' : 'long', timeZone:'Asia/Seoul'}).format(new Date(date + 'T12:00:00+09:00')) : '—';
  const percent = value => value === null || value === undefined ? '—' : value + '%';
  const peopleNames = (metric, short = false) => {
    const people = metric?.people || [];
    if (!people.length) return 'Not yet';
    if (short && people.length > 2) return people[0].name + ' +' + (people.length - 1);
    return people.map(p => p.name).join(' & ');
  };
  const peakLabel = player => player.peak_months.length > 2 ? `${player.peak_months[0]} +${player.peak_months.length - 1} months` : player.peak_months.join(' & ');
  const sessionCount = count => `${count} session${count === 1 ? '' : 's'}`;
  const attendanceRun = player => player.attendance_streak === 1 ? '1 session played' : `${player.attendance_streak} consecutive sessions`;
  function toast(message) {
    text('toast', message); $('toast').hidden = false;
    clearTimeout(toastTimeout); toastTimeout = setTimeout(() => { $('toast').hidden = true; }, 3500);
  }
  const music = $('wrapped-music');
  let musicWanted = true;
  let resumeMusicWhenVisible = false;
  // The audio asset is attenuated by 1/3 as iOS ignores element.volume.
  music.volume = 0.28;
  function updateMusicControl() {
    const playing = !music.paused && !music.ended && !music.error;
    const label = playing ? 'Pause background music' : 'Play background music';
    $('music-toggle').classList.toggle('sound-on', playing);
    $('music-toggle').setAttribute('aria-pressed', String(playing));
    $('music-toggle').setAttribute('aria-label', label);
    $('music-toggle').title = label;
  }
  async function playMusic() {
    musicWanted = true;
    if (music.error) music.load();
    try { await music.play(); } catch { /* Keep the story usable if playback is blocked. */ }
    updateMusicControl();
  }
  $('music-toggle').addEventListener('click', () => {
    if (music.paused) { void playMusic(); }
    else { musicWanted = false; resumeMusicWhenVisible = false; music.pause(); }
  });
  ['play', 'playing', 'pause', 'ended', 'error'].forEach(event => music.addEventListener(event, updateMusicControl));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resumeMusicWhenVisible = musicWanted && !music.paused;
      music.pause();
    } else if (resumeMusicWhenVisible) {
      resumeMusicWhenVisible = false;
      if (musicWanted) void playMusic();
    }
  });
  window.addEventListener('pagehide', () => music.pause());
  updateMusicControl();
  let segments = [];
  function rebuildNavigation() {
    const currentId = chapters[currentChapter]?.id;
    chapters = allChapters.filter(chapter => chapter.id !== 'participation' || selected?.participation?.show_story);
    $('story-progress').replaceChildren();
    segments = chapters.map((chapter, index) => {
      const button = element('button', undefined, 'story-segment');
      button.type = 'button';
      button.setAttribute('aria-label', `${index + 1} of ${chapters.length}: ${chapterNames[chapter.id]}`);
      button.appendChild(element('span'));
      button.addEventListener('click', () => go(index));
      $('story-progress').appendChild(button);
      return button;
    });
    text('chapter-total', chapters.length);
    $('story-progress').style.setProperty('--story-count', chapters.length);
    const index = chapters.findIndex(chapter => chapter.id === currentId);
    go(index >= 0 ? index : 0, {updateURL:false, focus:false});
  }
  function go(index, { updateURL = true, focus = true } = {}) {
    currentChapter = Math.max(0, Math.min(chapters.length - 1, index));
    allChapters.forEach(chapter => {
      chapter.hidden = chapter !== chapters[currentChapter];
      chapter.setAttribute('tabindex', '-1');
    });
    const chapter = chapters[currentChapter];
    chapter.scrollTop = 0;
    if (updateURL) {
      const url = new URL(location.href);
      url.hash = chapter.id;
      history.replaceState(null, '', url);
    }
    updateChapter();
    if (focus) chapter.focus({preventScroll:true});
  }
  function updateChapter() {
    text('chapter-current', String(currentChapter + 1).padStart(2, '0'));
    $('previous').disabled = currentChapter === 0;
    $('next').hidden = currentChapter === chapters.length - 1;
    $('next').textContent = 'Next';
    segments.forEach((segment, i) => {
      segment.classList.toggle('is-complete', i < currentChapter);
      segment.classList.toggle('is-current', i === currentChapter);
      if (i === currentChapter) segment.setAttribute('aria-current', 'step');
      else segment.removeAttribute('aria-current');
    });
  }
  $('previous').addEventListener('click', () => go(currentChapter - 1));
  $('next').addEventListener('click', () => { if (currentChapter < chapters.length - 1) go(currentChapter + 1); });
  function renderSearch() {
    const query = $('player-search').value.trim().toLocaleLowerCase();
    const matches = query ? (data?.players || []).filter(p => p.name.toLocaleLowerCase().includes(query)) : [];
    const visible = searchOpen && query.length > 0;
    $('player-results').replaceChildren();
    $('player-results').hidden = !visible || matches.length === 0;
    $('search-status').hidden = !visible || matches.length > 0;
    text('search-status', visible && !matches.length ? 'No matching player.' : '');
    if (!visible) return;
    matches.slice(0, 10).forEach(player => {
      const button = element('button', player.name, 'player-option');
      button.type = 'button';
      button.addEventListener('click', () => selectPlayer(player.id));
      $('player-results').appendChild(button);
    });
  }
  function selectPlayer(id) {
    selected = data?.players.find(p => p.id === id) || null;
    $('begin').disabled = !selected;
    $('begin').textContent = 'View my summary';
    $('player-search').value = selected?.name || '';
    searchOpen = false;
    renderSearch(); renderPersonal();
    if (selected) {
      const url = new URL(location.href); url.searchParams.set('player', selected.id);
      history.replaceState(null, '', url);
    }
    cardBlob = null;
  }
  $('player-search').addEventListener('input', () => {
    searchOpen = true;
    if (selected && $('player-search').value !== selected.name) {
      selected = null;
      cardBlob = null;
      $('begin').disabled = true;
      renderPersonal();
      const url = new URL(location.href); url.searchParams.delete('player'); history.replaceState(null, '', url);
    }
    renderSearch();
  });
  $('player-search').addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !searchOpen) return;
    const query = $('player-search').value.trim().toLocaleLowerCase();
    const matches = query ? (data?.players || []).filter(p => p.name.toLocaleLowerCase().includes(query)) : [];
    if (matches.length === 1) { event.preventDefault(); selectPlayer(matches[0].id); }
  });
  $('begin').addEventListener('click', () => { if (selected) { go(1); if (musicWanted) void playMusic(); } });
  document.querySelectorAll('.change-player').forEach(button => button.addEventListener('click', () => {
    go(0); $('player-search').focus({preventScroll:true});
  }));
  $('replay').addEventListener('click', () => go(0));

  function renderClub() {
    document.querySelectorAll('[data-stat]').forEach(node => { node.textContent = data.club[node.dataset.stat].toLocaleString(); });
    const summer = data.club.summer;
    text('summer-copy', `Summer attendance averaged ${summer.average} players per session, compared with ${summer.other_average} during the rest of the year${summer.increase > 0 ? ` (${summer.increase}% higher)` : ''}. ${summer.four_team_sessions} summer dates had four teams.`);
    const max = Math.max(...data.club.months.map(m => m.average || 0));
    $('monthly-chart').replaceChildren();
    data.club.months.forEach(month => {
      const row = element(month.average === null ? 'div' : 'button', undefined, 'month-row');
      row.setAttribute('aria-label', `${month.label}: ${month.average === null ? 'no recorded session' : `${month.average} players per session, ${month.sessions} sessions`}`);
      row.appendChild(element('span', month.label.slice(0,3), 'month-label'));
      const track = element('span', undefined, 'month-track');
      const bar = element('span', undefined, 'month-bar' + (month.month >= 6 && month.month <= 8 ? ' summer' : ''));
      bar.style.width = (month.average === null ? 0 : month.average / max * 100) + '%';
      track.appendChild(bar);
      row.append(track, element('span', month.average === null ? '—' : month.average, 'month-value'));
      if (month.average !== null) row.addEventListener('click', () => text('month-detail', `${month.label}: ${month.sessions} sessions, ${month.players} players in total${month.four_team_sessions ? `, ${month.four_team_sessions} dates with four teams` : ''}.`));
      $('monthly-chart').appendChild(row);
    });
    renderAttendance();
  }
  function calendarCells(player) {
    const played = new Map((data?.sessions || []).map((session,index) => [session.date, Boolean(player?.attendance[index])]));
    return Array.from({length:52}, (_,index) => {
      const date = new Date(Date.UTC(2026,0,3 + index * 7,12)).toISOString().slice(0,10);
      const month = Number(date.slice(5,7)) - 1;
      return {date, month: Number(date.slice(8,10)) <= 7 ? months[month].slice(0,3) : '', state: played.get(date) ? 'on' : played.has(date) ? 'club-day' : ''};
    });
  }

  function renderAttendance() {
    $('attendance-grid').replaceChildren();
    for (let month = 0; month < 12; month++) {
      const block = element('div', undefined, 'attendance-month');
      block.appendChild(element('h3', months[month].slice(0,3).toUpperCase()));
      const dots = element('div', undefined, 'month-dots');
      const sessions = (data?.sessions || []).map((session,index) => ({...session,index})).filter(s => Number(s.date.slice(5,7)) === month + 1);
      sessions.forEach(session => {
        const present = selected?.attendance[session.index];
        const button = element('button', undefined, 'session-dot' + (present ? ' on' : ''));
        const label = `${dateLabel(session.date)}: ${session.players} players, ${session.matches} usable match results, ${session.teams} teams. ${selected ? present ? selected.name + ' is on the team sheet.' : selected.name + ' is not on the saved team sheet.' : 'Select a player to see attendance.'}`;
        button.setAttribute('aria-label', label);
        button.addEventListener('click', () => text('attendance-detail', label)); dots.appendChild(button);
      });
      if (!sessions.length) { const empty = element('span','—'); empty.setAttribute('aria-label','No recorded sessions'); dots.appendChild(empty); }
      block.appendChild(dots); $('attendance-grid').appendChild(block);
    }
    $('card-dots').replaceChildren();
    calendarCells(selected).forEach(cell => {
      const dot = element('i', undefined, cell.state);
      dot.dataset.month = cell.month;
      dot.title = dateLabel(cell.date);
      $('card-dots').appendChild(dot);
    });
    $('card-dots').setAttribute('aria-label', `Saturday attendance in 2026: ${selected?.sessions || 0} day${selected?.sessions === 1 ? '' : 's'} played out of ${data?.club.sessions || 0} club days.`);
  }
  function renderPersonal() {
    const p = selected;
    document.querySelectorAll('.player-name').forEach(node => { node.textContent = p?.name || (node.closest('.recap-card') ? 'Your name' : 'Player'); });
    text('personal-sessions', p?.sessions); text('personal-matches', p?.matches);
    text('personal-win-rate', p ? percent(p.win_rate) : '—');
    text('personal-wins', p?.wins); text('personal-draws', p?.draws); text('personal-losses', p?.losses);
    text('first-appearance', p ? dateLabel(p.first, true) : '—');
    text('peak-month', p?.peak_months.join(' & '));
    text('attendance-streak', p ? `${p.attendance_streak} session${p.attendance_streak === 1 ? '' : 's'}` : '—');
    text('best-friend', p ? peopleNames(p.friend,true) : 'Select a player');
    text('friend-detail', p ? p.friend.count ? `${p.friend.count} matches on the same team.${p.friend.people.length > 1 ? ' Tied: ' + p.friend.people.map(person => person.name).join(', ') + '.' : ''}` : 'No same-team matches recorded.' : 'The teammate you played alongside most often.');
    text('lucky-mate', p ? peopleNames(p.lucky,true) : 'Select a player');
    text('lucky-detail', p ? p.lucky.count ? `${p.lucky.count} wins together.${p.lucky.people.length > 1 ? ' Tied for most shared wins.' : ''}` : 'No shared wins recorded.' : 'The teammate you won with most often.');
    text('card-sessions', p?.sessions); text('card-matches', p?.matches); text('card-win-rate', p ? percent(p.win_rate) : '—');
    text('card-teammates', p?.teammates);
    text('card-attendance-rate', p && data?.club.sessions ? percent(Math.round(100 * p.sessions / data.club.sessions)) : '—');
    text('card-best-wins', p?.best_session?.wins);
    text('card-wins', p?.wins); text('card-draws', p?.draws); text('card-losses', p?.losses);
    ['wins','draws','losses'].forEach(result => { $('card-' + result + '-bar').style.width = (p?.matches ? p[result] / p.matches * 100 : 0) + '%'; });
    text('card-peak', p ? peakLabel(p) : '—');
    text('card-peak-detail', p ? `${sessionCount(p.peak_month_sessions)}${p.peak_months.length > 1 ? ' each' : ''} · ${p.peak_month_matches} matches` : '');
    text('card-best-date', p?.best_session ? dateLabel(p.best_session.date,true) : '—');
    text('card-best-detail', p?.best_session ? `${p.best_session.wins} wins from ${p.best_session.matches} matches` : '');
    text('card-percent', p?.participation?.show_story ? `Top ${Math.round(p.participation.top_percent)}%` : '');
    $('card-standing').hidden = !p?.participation?.show_story;
    text('card-streak', p ? attendanceRun(p) : '');
    text('participation-percent', p?.participation ? percent(Math.round(p.participation.top_percent)) : '—');
    text('participation-matches', p?.matches);
    text('participation-cohort', p?.participation?.active_players);
    text('teammate-variety', p?.teammates);
    text('twin-name', p ? peopleNames(p.twin,true) : 'Select a player');
    const best = p?.best_session;
    text('best-session-date', best ? dateLabel(best.date) : '—');
    text('best-session-wins', best?.wins);
    text('best-session-matches', best?.matches);
    text('best-session-draws', best?.draws);
    text('best-session-losses', best?.losses);
    text('best-session-copy', best ? `Your most wins in one session · ${percent(best.win_rate)} win rate` : 'No match results recorded.');
    text('active-month-name', p?.peak_months.join(' & '));
    text('active-month-sessions', p?.peak_month_sessions);
    text('active-month-unit', `${p?.peak_month_sessions === 1 ? 'session' : 'sessions'}${p?.peak_months.length > 1 ? ' each' : ''}`);
    text('active-month-copy', p ? `${p.peak_month_matches} matches ${p.peak_months.length > 1 ? 'across these months' : 'that month'}.` : 'Select a player to see your most active month.');
    $('personal-months').replaceChildren();
    (p?.months || []).forEach(month => {
      const column = element('div', undefined, 'personal-month-column');
      column.setAttribute('aria-label', `${month.label}: ${month.sessions} sessions`);
      const bar = element('span', undefined, 'personal-month-bar' + (month.sessions === p.peak_month_sessions ? ' peak' : ''));
      bar.style.height = `${Math.max(2, month.sessions / p.peak_month_sessions * 100)}%`;
      bar.appendChild(element('span', month.sessions || ''));
      const track = element('div', undefined, 'personal-month-track'); track.appendChild(bar);
      column.append(track, element('span', month.label[0], 'personal-month-label'));
      $('personal-months').appendChild(column);
    });
    rebuildNavigation();
    renderAttendance();
  }
  async function renderFilm() {
    try {
      const response = await fetch('/wrapped-2026/youtube.json'); if (!response.ok) throw new Error('Unavailable');
      const archive = await response.json();
      const videos = archive.videos || [];
      const seconds = videos.reduce((sum,v) => sum + v.seconds,0);
      const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60);
      $('footage-time').replaceChildren(document.createTextNode(hours),element('span','H'),document.createTextNode(String(minutes).padStart(2,'0')),element('span','M'));
      text('footage-note', `${Math.floor(seconds / 60).toLocaleString()} minutes of uploaded footage. `);
      const footballDate = value => { const date = new Date(value + 'T12:00:00Z'); if (date.getUTCDay() === 0) date.setUTCDate(date.getUTCDate() - 1); return date.toISOString().slice(0,10); };
      const stats = [[new Set(videos.map(v => footballDate(v.date))).size, 'sessions recorded']];
      $('film-stats').replaceChildren();
      stats.forEach(([value,label]) => { const node = element('div'); node.append(element('strong',Number.isInteger(value) ? value : Math.floor(value)),element('span',label)); $('film-stats').appendChild(node); });
      const sorted = [...videos].sort((a,b) => (b.views || 0) - (a.views || 0));
      $('film-grid').replaceChildren();
      sorted.slice(0,3).forEach(video => {
        const a = element('a'); a.href = 'https://www.youtube.com/watch?v=' + encodeURIComponent(video.id); a.target = '_blank'; a.rel = 'noopener noreferrer';
        const image = element('img'); image.src = `https://i.ytimg.com/vi/${encodeURIComponent(video.id)}/hqdefault.jpg`; image.alt = 'Watch ' + video.title; image.loading = 'lazy'; image.width=480; image.height=360;
        a.append(image,element('h3',video.title),element('p',video.duration)); $('film-grid').appendChild(a);
      });

    } catch {
      text('footage-note','The footage total is not available yet. You can still revisit the channel.');

    }
  }
  function requirePlayer() {
    if (selected) return true;
    toast('Select a player to save a summary.'); go(0);
    setTimeout(() => $('player-search').focus({preventScroll:true}),500); return false;
  }
  async function makeCard() {
    if (cardBlob) return cardBlob;
    const p = selected;
    if (!p) return null;
    await Promise.race([document.fonts.ready,new Promise(resolve => setTimeout(resolve,1500))]);
    const canvas = document.createElement('canvas'); canvas.width=1080; canvas.height=1920;
    const ctx=canvas.getContext('2d');
    ctx.beginPath();ctx.roundRect(0,0,1080,1920,32);ctx.clip();
    ctx.fillStyle='#131412';ctx.fillRect(0,0,1080,1920);
    const texture = new Image();
    const textureLoaded = await new Promise(resolve => {
      const timeout = setTimeout(() => resolve(false), 3000);
      texture.onload = () => { clearTimeout(timeout); resolve(true); };
      texture.onerror = () => { clearTimeout(timeout); resolve(false); };
      texture.src = '/wrapped-2026/assets/fold-dark.svg';
    });
    if (textureLoaded) {
      const scale = Math.max(canvas.width / texture.naturalWidth, canvas.height / texture.naturalHeight);
      const width = texture.naturalWidth * scale, height = texture.naturalHeight * scale;
      ctx.drawImage(texture, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    }
    const veil = ctx.createLinearGradient(0,0,1080,0);veil.addColorStop(0,'rgba(19,20,18,.65)');veil.addColorStop(1,'rgba(19,20,18,.15)');ctx.fillStyle=veil;ctx.fillRect(0,0,1080,1920);
    const football = new Image();
    const footballLoaded = await new Promise(resolve => {
      const timeout = setTimeout(() => resolve(false), 3000);
      football.onload = () => { clearTimeout(timeout); resolve(true); };
      football.onerror = () => { clearTimeout(timeout); resolve(false); };
      football.src = '/wrapped-2026/assets/cover-football-halftone.png';
    });
    if (footballLoaded) ctx.drawImage(football,670,80,340,255);
    const fill=(label,x,y,font='28px "DM Sans",Arial',color='#f1efe8')=>{ctx.fillStyle=color;ctx.font=font;ctx.fillText(String(label),x,y);};
    const fitted=(label,x,y,maxWidth,size,color='#f1efe8')=>{while(size>18){ctx.font=`500 ${size}px "DM Sans",Arial`;if(ctx.measureText(label).width<=maxWidth)break;size-=2;}fill(label,x,y,`500 ${size}px "DM Sans",Arial`,color);};
    fill('Seoul Nomads',70,125,'500 76px "DM Sans",Arial');
    fill('Wrapped 2026',70,218,'500 82px "DM Sans",Arial');
    fitted(p.name,70,345,940,74);
    const attendanceRate=data.club.sessions ? Math.round(100*p.sessions/data.club.sessions) : 0;
    [[p.sessions,'Sessions'],[p.matches,'Matches'],[percent(p.win_rate),'Win rate'],[p.teammates,'Teammates'],[percent(attendanceRate),'Club days attended'],[p.best_session?.wins ?? '—','Most wins in a day']].forEach(([value,label],index)=>{
      const x=70+index%2*310,y=535+Math.floor(index/2)*175;
      fill(value,x,y,'500 88px "DM Sans",Arial');fill(label,x,y+45,'25px "DM Sans",Arial','#b9bcae');
    });
    [[p.wins,'W'],[p.draws,'D'],[p.losses,'L']].forEach(([value,label],index)=>{fill(value,70+index*195,1040,'500 45px "DM Sans",Arial');fill(label,165+index*195,1038,'26px "DM Sans",Arial','#b9bcae');});
    let barX=70;
    [[p.wins,'#f1efe8'],[p.draws,'#8d9382'],[p.losses,'#42483d']].forEach(([value,color])=>{const width=p.matches ? 580*value/p.matches : 0;ctx.fillStyle=color;ctx.fillRect(barX,1080,width,13);barX+=width;});
    fill('MOST ACTIVE MONTH',70,1170,'23px "DM Sans",Arial','#b9bcae');
    fitted(peakLabel(p),70,1235,580,52);
    fill(`${sessionCount(p.peak_month_sessions)}${p.peak_months.length>1?' each':''} · ${p.peak_month_matches} matches`,70,1280,'26px "DM Sans",Arial','#b9bcae');
    fill('BEST SESSION',70,1380,'23px "DM Sans",Arial','#b9bcae');
    fill(p.best_session ? dateLabel(p.best_session.date) : '—',70,1445,'500 52px "DM Sans",Arial');
    fill(p.best_session ? `${p.best_session.wins} wins from ${p.best_session.matches} matches` : '',70,1490,'26px "DM Sans",Arial','#b9bcae');
    fill('ATTENDANCE STREAK',70,1590,'23px "DM Sans",Arial','#b9bcae');
    fitted(attendanceRun(p),70,1650,580,40);
    if(p.participation?.show_story){
      fill(`Top ${Math.round(p.participation.top_percent)}%`,70,1780,'500 64px "DM Sans",Arial');
      fill('Among club members',70,1825,'26px "DM Sans",Arial','#b9bcae');
      fill('by participation',70,1862,'26px "DM Sans",Arial','#b9bcae');
    }
    ctx.fillStyle='#484b42';ctx.fillRect(705,440,2,1365);
    fill('SATURDAYS',750,470,'23px "DM Sans",Arial','#b9bcae');
    calendarCells(p).forEach((cell,index)=>{
      if(cell.state==='empty')return;
      const x=925,y=543+index*23;
      if(cell.month)fill(cell.month,750,y+7,'22px "DM Sans",Arial','#929986');
      ctx.beginPath();ctx.arc(x,y,cell.state==='on'?7:5,0,Math.PI*2);
      if(cell.state==='club-day'){ctx.strokeStyle='#9a9f90';ctx.lineWidth=2;ctx.stroke();}
      else{ctx.fillStyle=cell.state==='on'?'#f1efe8':'#353b30';ctx.fill();}
    });
    ctx.beginPath();ctx.arc(758,1815,6,0,Math.PI*2);ctx.fillStyle='#f1efe8';ctx.fill();fill('Played',778,1822,'22px "DM Sans",Arial','#b9bcae');
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if (selected?.id === p.id) cardBlob=blob;
    return blob;
  }
  async function downloadCard() {
    if (!requirePlayer()) return;
    try {
      const blob=await makeCard(); if (!blob) throw new Error('Could not create card');
      const url=URL.createObjectURL(blob), a=element('a');a.href=url;a.download=`seoul-nomads-${selected.name.replace(/[^\p{L}\p{N}]+/gu,'-')}-2026.png`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      text('share-status','Summary saved as a 1080 × 1920 image.');
    } catch {text('share-status','The card could not be saved. Please try again.');}
  }
  $('save-card').addEventListener('click',downloadCard);
  async function init() {
    try{
      const response=await fetch('/wrapped-2026/data.json');if(!response.ok)throw new Error('No snapshot');data=await response.json();
      if(!data.ready)throw new Error('Data not ready');
      renderClub();renderSearch();
      renderPersonal();
    }catch(error){text('data-status','The club records couldn’t load. Refresh to try again.');$('data-status').hidden = false;console.error('Wrapped data unavailable',error);renderAttendance();}
    await renderFilm();updateChapter();
    window.nomadsWrapped={get data(){return data;},get selected(){return selected;},selectPlayer,makeCard};
  }
  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor) return;
    const index = chapters.findIndex(chapter => '#' + chapter.id === anchor.getAttribute('href'));
    if (index < 0) return;
    event.preventDefault();
    go(index);
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('.photo-open');
    if (!button) return;
    const img = button.querySelector('img');
    $('viewer-image').src = img.src; $('viewer-image').alt = img.alt;
    $('photo-viewer').showModal();
  });
  $('close-photo').addEventListener('click', () => $('photo-viewer').close());
  $('photo-viewer').addEventListener('click', event => { if (event.target === $('photo-viewer')) $('photo-viewer').close(); });
  document.addEventListener('keydown', event => {
    if ($('photo-viewer').open || event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key === 'ArrowRight' && currentChapter < chapters.length - 1) { event.preventDefault(); go(currentChapter + 1); }
    if (event.key === 'ArrowLeft' && currentChapter > 0) { event.preventDefault(); go(currentChapter - 1); }
  });
  let swipeStart = null;
  document.querySelector('main').addEventListener('pointerdown', event => {
    swipeStart = event.pointerType === 'touch' && !event.target.closest('input, button, a, textarea, select') ? {x:event.clientX, y:event.clientY} : null;
  }, {passive:true});
  document.querySelector('main').addEventListener('pointerup', event => {
    if (!swipeStart) return;
    const dx = event.clientX - swipeStart.x, dy = event.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && currentChapter < chapters.length - 1) go(currentChapter + 1);
    if (dx > 0 && currentChapter > 0) go(currentChapter - 1);
  }, {passive:true});
  document.querySelector('main').addEventListener('pointercancel', () => { swipeStart = null; }, {passive:true});
  rebuildNavigation();
  function resetEntry() {
    selected = null;
    cardBlob = null;
    searchOpen = false;
    $('player-search').value = '';
    $('begin').disabled = true;
    try { localStorage.removeItem('nomads-wrapped-2026'); } catch {}
    const url = new URL(location.href);
    url.searchParams.delete('player');
    url.hash = 'intro';
    history.replaceState(null, '', url);
    renderSearch();
    if (data) renderPersonal();
    go(0, {updateURL:false, focus:false});
  }
  resetEntry();
  // Also clear browser-restored form state when returning from the back/forward cache.
  window.addEventListener('pageshow', event => { if (event.persisted) resetEntry(); });
  init();
})();
