/**
 * Site-wide looping background music (Orange & Lemons — Pinoy Ako instrumental).
 * Keeps playing across in-app tab switches and browser tab/visibility changes.
 * Uses a local audio file when present; otherwise YouTube IFrame API for the source video.
 */
(function () {
  var STORAGE_KEY = 'pilix_bg_music_muted'
  var VIDEO_ID = '8RTDs-4tkMc'
  var LOCAL_SRC = '/audio/pinoy-ako-instrumental.mp3'
  var VOLUME = 0.35

  var btn = document.getElementById('bg-music-toggle')
  if (!btn) return

  var icon = btn.querySelector('i')
  var muted = readMuted()
  var audio = null
  var ytPlayer = null
  var ytReady = false
  var wantsPlay = !muted
  var mode = null // 'local' | 'youtube'
  var unlockBound = false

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

  function setUi(isMuted) {
    muted = isMuted
    btn.setAttribute('aria-pressed', isMuted ? 'true' : 'false')
    btn.setAttribute(
      'aria-label',
      isMuted ? 'Unmute background music' : 'Mute background music'
    )
    btn.title = isMuted ? 'Unmute music' : 'Mute music'
    btn.classList.toggle('is-muted', isMuted)
    if (icon) {
      icon.className = isMuted ? 'fas fa-volume-xmark' : 'fas fa-volume-high'
    }
  }

  function applyMuteState() {
    setUi(muted)
    if (mode === 'local' && audio) {
      audio.muted = muted
      if (!muted) ensureLocalPlaying()
      else audio.pause()
      return
    }
    if (mode === 'youtube' && ytReady && ytPlayer) {
      try {
        if (muted) ytPlayer.mute()
        else {
          ytPlayer.unMute()
          ytPlayer.setVolume(Math.round(VOLUME * 100))
          ensureYtPlaying()
        }
      } catch (e) {}
    }
  }

  function ensureLocalPlaying() {
    if (!audio || muted) return
    var p = audio.play()
    if (p && typeof p.catch === 'function') {
      p.catch(function () {
        bindUnlockOnce()
      })
    }
  }

  function ensureYtPlaying() {
    if (!ytReady || !ytPlayer || muted) return
    try {
      var state = ytPlayer.getPlayerState && ytPlayer.getPlayerState()
      // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
      if (state !== 1 && state !== 3) ytPlayer.playVideo()
    } catch (e) {
      bindUnlockOnce()
    }
  }

  function bindUnlockOnce() {
    if (unlockBound) return
    unlockBound = true
    var unlock = function () {
      document.removeEventListener('pointerdown', unlock, true)
      document.removeEventListener('keydown', unlock, true)
      unlockBound = false
      if (muted) return
      if (mode === 'local') ensureLocalPlaying()
      else if (mode === 'youtube') {
        try {
          ytPlayer.unMute()
          ytPlayer.setVolume(Math.round(VOLUME * 100))
          ytPlayer.playVideo()
        } catch (e) {}
      }
    }
    document.addEventListener('pointerdown', unlock, true)
    document.addEventListener('keydown', unlock, true)
  }

  // Never pause when the user switches browser tabs / minimizes.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || muted) return
    if (mode === 'local') ensureLocalPlaying()
    else ensureYtPlaying()
  })

  window.addEventListener('pageshow', function () {
    if (muted) return
    if (mode === 'local') ensureLocalPlaying()
    else ensureYtPlaying()
  })

  // Keep local audio looping even if the loop attribute is ignored.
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
    audio.addEventListener('error', function () {
      // SPA hosts can 200 HTML for missing files — fall back to YouTube.
      if (mode !== 'local') return
      try {
        audio.pause()
      } catch (e) {}
      audio = null
      startYouTube()
    })
    applyMuteState()
    if (!muted) {
      ensureLocalPlaying()
      bindUnlockOnce()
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

    loadYtApi(function () {
      ytPlayer = new YT.Player('bg-music-yt', {
        width: 1,
        height: 1,
        videoId: VIDEO_ID,
        playerVars: {
          autoplay: wantsPlay ? 1 : 0,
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
            applyMuteState()
            if (!muted) {
              try {
                ev.target.playVideo()
              } catch (e) {}
              bindUnlockOnce()
            }
          },
          onStateChange: function (ev) {
            // Restart when ended (loop/playlist can fail in some embeds).
            if (ev.data === 0 && !muted) {
              try {
                ev.target.seekTo(0, true)
                ev.target.playVideo()
              } catch (e) {}
            }
          },
          onError: function () {
            // Keep UI usable; user can toggle again after unlock.
            bindUnlockOnce()
          },
        },
      })
    })
  }

  btn.addEventListener('click', function () {
    muted = !muted
    writeMuted(muted)
    wantsPlay = !muted
    applyMuteState()
    if (!muted) {
      if (mode === 'local') ensureLocalPlaying()
      else if (mode === 'youtube') {
        try {
          if (ytReady && ytPlayer) {
            ytPlayer.unMute()
            ytPlayer.setVolume(Math.round(VOLUME * 100))
            ytPlayer.playVideo()
          }
        } catch (e) {
          bindUnlockOnce()
        }
      }
    }
  })

  setUi(muted)

  // Prefer a committed local file; fall back to the YouTube source video.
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
      // Vite/SPA fallbacks often 200 HTML for missing assets — require an audio type.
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
