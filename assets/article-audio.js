(function () {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    return;
  }

  var articleWrap = document.querySelector('.article-wrap');
  var metaEl = articleWrap ? articleWrap.querySelector('.article-meta') : null;
  var bodyEl = articleWrap ? articleWrap.querySelector('.article-body') : null;
  if (!articleWrap || !metaEl || !bodyEl || document.getElementById('article-audio-bar')) {
    return;
  }

  var synth = window.speechSynthesis;
  var BASE_WPM = 165;
  var MAX_CHUNK_LEN = 240;
  var SPEEDS = [1, 1.25, 1.5, 1.75, 0.85];

  function cleanText(raw) {
    return (raw || '')
      .replace(/[\u2014\u2013]+/g, ', ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function countWords(text) {
    var trimmed = (text || '').trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }

  function splitSentences(text) {
    if (text.length <= MAX_CHUNK_LEN) return [text];
    var parts = text.match(/[^.!?]+[.!?]+["”’']*(?:\s+|$)|[^.!?]+$/g) || [text];
    var chunks = [];
    var buf = '';
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i].trim();
      if (!seg) continue;
      if (!buf) {
        buf = seg;
      } else if (buf.length + 1 + seg.length <= MAX_CHUNK_LEN) {
        buf += ' ' + seg;
      } else {
        chunks.push(buf);
        buf = seg;
      }
    }
    if (buf) chunks.push(buf);
    return chunks.length ? chunks : [text];
  }

  function buildChunks() {
    var chunks = [];
    var paraStarts = [];
    var cumulativeWords = [];
    var totalWords = 0;

    var h1 = articleWrap.querySelector('h1');
    var subhed = articleWrap.querySelector('.story-subhed');
    var introParts = [];
    if (h1) introParts.push(cleanText(h1.textContent));
    if (subhed) introParts.push(cleanText(subhed.textContent));
    var introText = introParts.filter(Boolean).join('. ');
    if (introText) {
      var introWords = countWords(introText);
      paraStarts.push(0);
      chunks.push({ text: introText, el: null, wordCount: introWords, paraIdx: 0 });
      cumulativeWords.push(totalWords);
      totalWords += introWords;
    }

    var paragraphs = bodyEl.querySelectorAll('p');
    for (var i = 0; i < paragraphs.length; i++) {
      var p = paragraphs[i];
      if (p.classList.contains('story-tagline') || p.classList.contains('travel-more-photos-link')) continue;
      if (p.closest('figcaption') || p.closest('figure')) continue;
      var text = cleanText(p.textContent);
      if (!text) continue;

      var paraIdx = paraStarts.length;
      paraStarts.push(chunks.length);
      var pieces = splitSentences(text);
      for (var j = 0; j < pieces.length; j++) {
        var wc = countWords(pieces[j]);
        chunks.push({ text: pieces[j], el: p, wordCount: wc, paraIdx: paraIdx });
        cumulativeWords.push(totalWords);
        totalWords += wc;
      }
    }

    return {
      chunks: chunks,
      paraStarts: paraStarts,
      cumulativeWords: cumulativeWords,
      totalWords: totalWords
    };
  }

  var doc = buildChunks();
  if (!doc.chunks.length || !doc.totalWords) return;

  function formatTime(seconds) {
    var s = Math.max(0, Math.round(seconds));
    var m = Math.floor(s / 60);
    var rem = s % 60;
    return m + ':' + (rem < 10 ? '0' : '') + rem;
  }

  function formatMinutes(words, rate) {
    return Math.max(1, Math.round(words / (BASE_WPM * rate))) + ' min';
  }

  function scoreVoice(v) {
    var name = v.name || '';
    var lang = v.lang || '';
    var score = 0;
    if (/^en/i.test(lang)) score += 20;
    if (/^en[-_]US$/i.test(lang)) score += 8;
    if (/natural|neural/i.test(name)) score += 50;
    if (/premium|enhanced/i.test(name)) score += 40;
    if (/online/i.test(name)) score += 30;
    if (/google us english/i.test(name)) score += 28;
    if (/(samantha|ava|allison|daniel|karen|moira|alex|aria|guy)/i.test(name)) score += 20;
    if (/compact|espeak|festival|eloquence/i.test(name)) score -= 15;
    return score;
  }

  var ICON_PLAY = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><polygon points="6,4 20,12 6,20"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4.5" height="16" rx="1"/><rect x="13.5" y="4" width="4.5" height="16" rx="1"/></svg>';
  var ICON_PREV = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="2.2" height="14" rx="1"/><polygon points="19,5 9,12 19,19"/></svg>';
  var ICON_NEXT = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><polygon points="5,5 15,12 5,19"/><rect x="16.8" y="5" width="2.2" height="14" rx="1"/></svg>';
  var ICON_CLOSE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>';

  var bar = document.createElement('div');
  bar.id = 'article-audio-bar';
  bar.className = 'article-audio-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Listen to this article');
  bar.innerHTML =
    '<div class="article-audio-compact">' +
      '<button type="button" class="article-audio-play-btn" aria-label="Listen to this article">' + ICON_PLAY + '</button>' +
      '<div class="article-audio-label-wrap">' +
        '<span class="article-audio-title">Listen to this article</span>' +
        '<span class="article-audio-sep" aria-hidden="true">&middot;</span>' +
        '<span class="article-audio-duration">' + formatMinutes(doc.totalWords, 1) + '</span>' +
      '</div>' +
    '</div>' +
    '<div class="article-audio-expanded">' +
      '<div class="article-audio-row">' +
        '<button type="button" class="article-audio-play-btn" data-role="toggle" aria-label="Pause">' + ICON_PAUSE + '</button>' +
        '<button type="button" class="article-audio-icon-btn" data-role="prev" aria-label="Previous paragraph" title="Previous paragraph">' + ICON_PREV + '</button>' +
        '<button type="button" class="article-audio-icon-btn" data-role="next" aria-label="Next paragraph" title="Next paragraph">' + ICON_NEXT + '</button>' +
        '<div class="article-audio-progress-wrap">' +
          '<div class="article-audio-progress-track" data-role="track" role="slider" aria-label="Article progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0">' +
            '<div class="article-audio-progress-fill" data-role="fill"></div>' +
          '</div>' +
          '<div class="article-audio-time"><span data-role="elapsed">0:00</span><span>/</span><span data-role="total"></span></div>' +
        '</div>' +
        '<button type="button" class="article-audio-speed-btn" data-role="speed" aria-label="Playback speed">1x</button>' +
        '<button type="button" class="article-audio-icon-btn article-audio-close-btn" data-role="close" aria-label="Stop and close player" title="Close">' + ICON_CLOSE + '</button>' +
      '</div>' +
      '<div class="article-audio-subrow" data-role="voice-row" hidden>' +
        '<label class="article-audio-voice-label" for="article-audio-voice-select">Voice:</label>' +
        '<select id="article-audio-voice-select" class="article-audio-voice" aria-label="Narrator voice"></select>' +
        '<span class="article-audio-note">Device voice preview</span>' +
      '</div>' +
    '</div>';

  metaEl.insertAdjacentElement('afterend', bar);

  var compactPlayBtn = bar.querySelector('.article-audio-compact .article-audio-play-btn');
  var toggleBtn = bar.querySelector('[data-role="toggle"]');
  var prevBtn = bar.querySelector('[data-role="prev"]');
  var nextBtn = bar.querySelector('[data-role="next"]');
  var trackEl = bar.querySelector('[data-role="track"]');
  var fillEl = bar.querySelector('[data-role="fill"]');
  var elapsedEl = bar.querySelector('[data-role="elapsed"]');
  var totalEl = bar.querySelector('[data-role="total"]');
  var durationEl = bar.querySelector('.article-audio-duration');
  var speedBtn = bar.querySelector('[data-role="speed"]');
  var closeBtn = bar.querySelector('[data-role="close"]');
  var voiceRow = bar.querySelector('[data-role="voice-row"]');
  var voiceSelect = bar.querySelector('#article-audio-voice-select');

  var voices = [];
  var selectedVoiceURI = '';
  var speedIdx = 0;
  var currentIdx = 0;
  var isPlaying = false;
  var isExpanded = false;
  var playToken = 0;
  var activeEl = null;

  function currentRate() {
    return SPEEDS[speedIdx];
  }

  function populateVoices() {
    var all = [];
    try { all = synth.getVoices() || []; } catch (_) { all = []; }
    var en = all.filter(function (v) { return /^en/i.test(v.lang || ''); });
    var list = en.length ? en.slice() : all.slice();
    list.sort(function (a, b) {
      var diff = scoreVoice(b) - scoreVoice(a);
      if (diff !== 0) return diff;
      return (a.name || '').localeCompare(b.name || '');
    });
    voices = list;

    if (!voices.length) {
      voiceRow.hidden = true;
      return;
    }

    var stillExists = voices.some(function (v) { return v.voiceURI === selectedVoiceURI; });
    if (!stillExists) {
      selectedVoiceURI = voices[0].voiceURI;
    }

    voiceSelect.innerHTML = '';
    for (var i = 0; i < voices.length; i++) {
      var v = voices[i];
      var opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = v.name + (v.lang ? ' (' + v.lang + ')' : '');
      if (v.voiceURI === selectedVoiceURI) opt.selected = true;
      voiceSelect.appendChild(opt);
    }
    voiceRow.hidden = false;
  }

  function getSelectedVoice() {
    for (var i = 0; i < voices.length; i++) {
      if (voices[i].voiceURI === selectedVoiceURI) return voices[i];
    }
    return null;
  }

  function setHighlight(el) {
    if (activeEl && activeEl !== el) {
      activeEl.classList.remove('article-audio-reading');
    }
    activeEl = el || null;
    if (activeEl) {
      activeEl.classList.add('article-audio-reading');
    }
  }

  function clearHighlight() {
    if (activeEl) {
      activeEl.classList.remove('article-audio-reading');
      activeEl = null;
    }
  }

  function updateUI() {
    var rate = currentRate();
    var totalSecs = (doc.totalWords / (BASE_WPM * rate)) * 60;
    var doneWords = currentIdx >= doc.chunks.length ? doc.totalWords : doc.cumulativeWords[currentIdx];
    var pct = doc.totalWords ? Math.min(100, Math.round((doneWords / doc.totalWords) * 100)) : 0;
    var elapsedSecs = (doneWords / (BASE_WPM * rate)) * 60;

    bar.classList.toggle('is-expanded', isExpanded);
    bar.classList.toggle('is-playing', isPlaying);
    toggleBtn.innerHTML = isPlaying ? ICON_PAUSE : ICON_PLAY;
    toggleBtn.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
    speedBtn.textContent = rate + 'x';
    durationEl.textContent = formatMinutes(doc.totalWords, rate);
    totalEl.textContent = formatTime(totalSecs);
    elapsedEl.textContent = formatTime(elapsedSecs);
    fillEl.style.width = pct + '%';
    trackEl.setAttribute('aria-valuenow', String(pct));
  }

  function cancelSpeech() {
    playToken += 1;
    try { synth.cancel(); } catch (_) {}
  }

  function speakFrom(idx) {
    if (idx < 0) idx = 0;
    if (idx >= doc.chunks.length) {
      isPlaying = false;
      currentIdx = 0;
      clearHighlight();
      updateUI();
      return;
    }

    currentIdx = idx;
    var token = playToken;
    var chunk = doc.chunks[idx];
    setHighlight(chunk.el);
    updateUI();

    var utter = new SpeechSynthesisUtterance(chunk.text);
    var voice = getSelectedVoice();
    if (voice) utter.voice = voice;
    utter.lang = voice && voice.lang ? voice.lang : 'en-US';
    utter.rate = currentRate();

    utter.onend = function () {
      if (token !== playToken || !isPlaying) return;
      if (idx + 1 < doc.chunks.length) {
        speakFrom(idx + 1);
      } else {
        isPlaying = false;
        currentIdx = 0;
        clearHighlight();
        updateUI();
      }
    };
    utter.onerror = function (e) {
      if (token !== playToken) return;
      var err = e && e.error ? e.error : '';
      if (err === 'canceled' || err === 'interrupted') return;
      isPlaying = false;
      clearHighlight();
      updateUI();
    };

    try {
      synth.speak(utter);
    } catch (_) {
      isPlaying = false;
      clearHighlight();
      updateUI();
    }
  }

  function startPlaying(idx) {
    cancelSpeech();
    isExpanded = true;
    isPlaying = true;
    speakFrom(typeof idx === 'number' ? idx : currentIdx);
  }

  function pausePlaying() {
    cancelSpeech();
    isPlaying = false;
    updateUI();
  }

  function stopAndClose() {
    cancelSpeech();
    isPlaying = false;
    isExpanded = false;
    currentIdx = 0;
    clearHighlight();
    updateUI();
  }

  function jumpParagraph(delta) {
    if (!doc.chunks.length) return;
    var curPara = doc.chunks[Math.min(currentIdx, doc.chunks.length - 1)].paraIdx;
    var targetPara;
    if (delta > 0) {
      targetPara = Math.min(doc.paraStarts.length - 1, curPara + 1);
    } else {
      var curStart = doc.paraStarts[curPara];
      targetPara = currentIdx > curStart ? curPara : Math.max(0, curPara - 1);
    }
    var targetIdx = doc.paraStarts[targetPara];
    if (isPlaying) {
      startPlaying(targetIdx);
    } else {
      currentIdx = targetIdx;
      setHighlight(doc.chunks[targetIdx].el);
      updateUI();
    }
  }

  compactPlayBtn.addEventListener('click', function () {
    startPlaying(currentIdx);
  });

  bar.querySelector('.article-audio-compact .article-audio-label-wrap').addEventListener('click', function () {
    startPlaying(currentIdx);
  });

  toggleBtn.addEventListener('click', function () {
    if (isPlaying) pausePlaying();
    else startPlaying(currentIdx);
  });

  prevBtn.addEventListener('click', function () { jumpParagraph(-1); });
  nextBtn.addEventListener('click', function () { jumpParagraph(1); });

  speedBtn.addEventListener('click', function () {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    if (isPlaying) startPlaying(currentIdx);
    else updateUI();
  });

  closeBtn.addEventListener('click', stopAndClose);

  voiceSelect.addEventListener('change', function () {
    selectedVoiceURI = voiceSelect.value;
    if (isPlaying) startPlaying(currentIdx);
  });

  trackEl.addEventListener('click', function (e) {
    var rect = trackEl.getBoundingClientRect();
    if (!rect.width) return;
    var ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    var targetWord = ratio * doc.totalWords;
    var targetIdx = 0;
    for (var i = 0; i < doc.chunks.length; i++) {
      if (doc.cumulativeWords[i] <= targetWord) targetIdx = i;
      else break;
    }
    if (isPlaying) {
      startPlaying(targetIdx);
    } else {
      currentIdx = targetIdx;
      setHighlight(doc.chunks[targetIdx].el);
      updateUI();
    }
  });

  populateVoices();
  if ('onvoiceschanged' in synth) {
    synth.onvoiceschanged = populateVoices;
  }
  updateUI();

  window.addEventListener('pagehide', cancelSpeech);
  window.addEventListener('beforeunload', cancelSpeech);
})();
