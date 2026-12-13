/**
 * Site-wide looping background music (Orange & Lemons — Pinoy Ako instrumental).
 * Keeps playing across in-app tab switches and browser tab/visibility changes.
 * Prefers local /audio/pinoy-ako-instrumental.mp3; YouTube is a fallback only.
 */
(function () {
  var STORAGE_KEY = 'pilix_bg_music_muted'
  var VIDEO_ID = '8RTDs-4tkMc'
  var LOCAL_SRC = '/audio/pinoy-ako-instrumental.mp3'
  var VOLUME = 0.45

  var btn = document.getElementById('bg-music-toggle')
  if (!btn) return

  var icon = btn.querySelector('i')
  var muted = readMuted()
  var audio = null
  var ytPlayer = null
  var ytReady = false
  var mode = null // 'local' | 'youtube'
  var unlockBound = false
  var hasStarted = false

  function readMuted() {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1'
    } catch (e) {
      return false
    }
  }

  function writeMuted(value) {
    try {
      localStorage.setItem(STORAGE_KEY, value ? '1' : '0')
    } catch (e) {}
  }

  function setUi() {
    var showMuted = muted || !hasStarted
    btn.setAttribute('aria-pressed', muted ? 'true' : 'false')
    btn.classList.toggle('is-muted', showMuted)
    btn.classList.toggle('is-pending', !hasStarted && !muted)
    if (!hasStarted && !muted) {
      btn.setAttribute('aria-label', 'Play background music')
      btn.title = 'Play music'
      if (icon) icon.className = 'fas fa-music'
    } else if (muted) {
      btn.setAttribute('aria-label', 'Unmute background music')
      btn.title = 'Unmute music'
      if (icon) icon.className = 'fas fa-volume-xmark'
    } else {
      btn.setAttribute('aria-label', 'Mute background music')
      btn.title = 'Mute music'
      if (icon) icon.className = 'fas fa-volume-high'
    }
  }

  function markStarted() {
    if (hasStarted) return
    hasStarted = true
    setUi()
  }

  function isLocalPlaying() {
    return !!(audio && !audio.paused && !audio.ended)
  }

  function ensureLocalPlaying() {
    if (!audio || muted) return
    audio.muted = false
    audio.volume = VOLUME
    var p = audio.play()
    if (p && typeof p.then === 'function') {
      p.then(function () {
        markStarted()
      }).catch(function () {
        bindUnlock()
        setUi()
      })
    } else {
      markStarted()
    }
  }

  function ensureYtPlaying() {
    if (!ytReady || !ytPlayer || muted) return
    try {
      ytPlayer.unMute()
      ytPlayer.setVolume(Math.round(VOLUME * 100))
      ytPlayer.playVideo()
      markStarted()
    } catch (e) {
      bindUnlock()
    }
  }

  function ensurePlaying() {
    if (muted) return
    if (mode === 'local') ensureLocalPlaying()
    else if (mode === 'youtube') ensureYtPlaying()
  }

  function pausePlayback() {
    if (mode === 'local' && audio) {
      try {
        audio.pause()
      } catch (e) {}
    }
    if (mode === 'youtube' && ytReady && ytPlayer) {
      try {
        ytPlayer.mute()
        ytPlayer.pauseVideo()
      } catch (e) {}
    }
  }

  function bindUnlock() {
    if (unlockBound || muted) return
    unlockBound = true
    var unlock = function (ev) {
      if (muted) return
      // Let the music button own its click — otherwise pointerdown starts
      // playback and the following click thinks music is on and mutes it.
      if (ev && ev.target && btn.contains(ev.target)) return
      ensurePlaying()
      if (hasStarted || isLocalPlaying()) {
        document.removeEventListener('pointerdown', unlock, true)
        document.removeEventListener('keydown', unlock, true)
        document.removeEventListener('touchend', unlock, true)
        unlockBound = false
      }
    }
    document.addEventListener('pointerdown', unlock, true)
    document.addEventListener('keydown', unlock, true)
    document.addEventListener('touchend', unlock, true)
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || muted) return
    ensurePlaying()
  })

  window.addEventListener('pageshow', function () {
    if (muted) return
    ensurePlaying()
  })

  function onLocalEnded() {
    if (!audio || muted) return
    audio.currentTime = 0
    ensureLocalPlaying()
  }

  function startLocal(url) {
    mode = 'local'
    audio = new Audio(url)
    audio.loop = true
    audio.preload = 'auto'
    audio.volume = VOLUME
    audio.setAttribute('playsinline', '')
    audio.addEventListener('ended', onLocalEnded)
    audio.addEventListener('playing', markStarted)
    audio.addEventListener('error', function () {
      if (mode !== 'local') return
      try {
        audio.pause()
      } catch (e) {}
      audio = null
      startYouTube()
    })
    setUi()
    if (!muted) {
      ensureLocalPlaying()
      bindUnlock()
    }
  }

  function loadYtApi(cb) {
    if (window.YT && window.YT.Player) {
      cb()
      return
    }
    var prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = function () {
      if (typeof prev === 'function') prev()
      cb()
    }
    if (!document.querySelector('script[data-pilix-yt-api]')) {
      var s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      s.async = true
      s.setAttribute('data-pilix-yt-api', '1')
      document.head.appendChild(s)
    }
  }

  function startYouTube() {
    mode = 'youtube'
    var host = document.getElementById('bg-music-yt')
    if (!host) {
      host = document.createElement('div')
      host.id = 'bg-music-yt'
      host.className = 'bg-music-yt'
      host.setAttribute('aria-hidden', 'true')
      document.body.appendChild(host)
    }
    // YouTube rejects embeds when the page uses referrer=no-referrer.
    host.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin')

    loadYtApi(function () {
      ytPlayer = new YT.Player('bg-music-yt', {
        width: 1,
        height: 1,
        videoId: VIDEO_ID,
        host: 'https://www.youtube-nocookie.com',
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          loop: 1,
          playlist: VIDEO_ID,
          origin: window.location.origin,
        },
        events: {
          onReady: function (ev) {
            ytReady = true
            try {
              ev.target.setVolume(Math.round(VOLUME * 100))
            } catch (e) {}
            setUi()
            if (!muted) {
              ensureYtPlaying()
              bindUnlock()
            }
          },
          onStateChange: function (ev) {
            if (ev.data === 1) markStarted()
            if (ev.data === 0 && !muted) {
              try {
                ev.target.seekTo(0, true)
                ev.target.playVideo()
              } catch (e) {}
            }
          },
          onError: function () {
            bindUnlock()
          },
        },
      })
      // Apply referrer policy on the generated iframe when available.
      try {
        var iframe = host.tagName === 'IFRAME' ? host : host.querySelector('iframe')
        if (iframe) iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
      } catch (e) {}
    })
  }

  // Click: start music if needed; otherwise mute/unmute.
  btn.addEventListener('click', function (e) {
    e.preventDefault()
    if (muted) {
      muted = false
      writeMuted(false)
      setUi()
      ensurePlaying()
      bindUnlock()
      return
    }
    // First successful play gesture — never treat this click as mute.
    if (!hasStarted) {
      ensurePlaying()
      bindUnlock()
      setUi()
      return
    }
    muted = true
    writeMuted(true)
    pausePlayback()
    setUi()
  })

  setUi()

  var settled = false
  function settleLocal() {
    if (settled) return
    settled = true
    startLocal(LOCAL_SRC)
  }
  function settleYt() {
    if (settled) return
    settled = true
    startYouTube()
  }

  fetch(LOCAL_SRC, {
    method: 'HEAD',
    cache: 'no-store',
    headers: { Accept: 'audio/*,*/*;q=0.1' },
  })
    .then(function (res) {
      var ct = (res.headers.get('content-type') || '').toLowerCase()
      var looksAudio =
        res.ok &&
        (ct.indexOf('audio/') === 0 ||
          ct.indexOf('application/ogg') === 0 ||
          ct.indexOf('application/octet-stream') === 0)
      if (looksAudio) settleLocal()
      else settleYt()
    })
    .catch(function () {
      settleYt()
    })
})()
