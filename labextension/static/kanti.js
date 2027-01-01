/* Kanti Tiny for JupyterLab. Apache-2.0. Written by hand: this file is the source, there is no build step.
   JupyterLab loads it, calls init with the packages it shares, then get('./extension') for the plugin below. */
(() => {
  const here = document.currentScript.src
  let shared = {}

  const take = async (name) => {
    const versions = shared[name], v = Object.keys(versions || {})[0]
    if (!v) throw new Error('JupyterLab did not share ' + name)
    return (await versions[v].get())()
  }

  // The voice: 24 kHz, made in this page. The kernel, and any server, are not asked.
  // Two files of the same voice: the faster one needs vector instructions, and this asks the browser for them.
  const file = WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,7,1,96,2,123,123,1,123,3,2,1,0,10,11,1,9,0,32,0,32,1,253,186,1,11])) ? 'kanti-simd.wasm' : 'kanti.wasm'
  let engine, audio, playing = [], turn = 0, sound = []
  const load = () => engine ||= WebAssembly.instantiateStreaming(fetch(new URL(file, here)), {
    env: { on_pcm(at, n) { sound.push(new Int16Array(engine.x.memory.buffer, at, n).slice()); return 0 } },
  }).then(({ instance }) => { engine.x = instance.exports; engine.x.kanti_init(); return engine.x })

  async function say(text) {
    const x = await load()
    sound = []
    const utf8 = new TextEncoder().encode(text)
    new Uint8Array(x.memory.buffer, x.kanti_text_buf(), utf8.length).set(utf8)
    x.kanti_say(utf8.length, 0x5EED1234)
    const pcm = new Int16Array(sound.reduce((n, p) => n + p.length, 0))
    sound.reduce((at, p) => { pcm.set(p, at); return at + p.length }, 0)
    return pcm
  }

  // Whole sentences, so a long text starts at once.
  function pieces(text) {
    const out = []
    for (const line of text.split(/\n+/)) for (let s of line.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])(?<!\b(?:Mr|Mrs|Ms|Dr|Prof|St|Mt|Rev|[A-Z])\.) (?=["'“‘(]?[A-Z0-9])/)) {
      while (s.length > 300) { const cut = s.lastIndexOf(' ', 300); out.push(s.slice(0, cut > 0 ? cut : 300)); s = s.slice(cut > 0 ? cut : 300) }
      out.push(s)
    }
    return out.filter(s => /[\p{L}\p{N}]/u.test(s))
  }

  function stop() {
    turn++
    for (const p of playing) p.stop()
    playing = []
  }

  async function speak(text) {
    stop()
    const mine = turn, todo = pieces(text)
    audio ||= new AudioContext()
    if (audio.state === 'suspended') await Promise.race([audio.resume(), new Promise(r => setTimeout(r, 300))])
    let at = audio.currentTime + 0.05
    for (const s of todo) {
      const pcm = await say(s)
      if (mine !== turn) return
      const b = audio.createBuffer(1, pcm.length, 24000), ch = b.getChannelData(0)
      for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768
      const p = audio.createBufferSource()
      p.buffer = b; p.connect(audio.destination)
      at = Math.max(at, audio.currentTime + 0.02)
      p.start(at); at += b.duration
      playing.push(p)
      p.onended = () => { playing = playing.filter(q => q !== p) }
      while (at - audio.currentTime > 6 && mine === turn) await new Promise(r => setTimeout(r, 200))
    }
  }

  // What a person would want to hear of a cell: the selected words, the written text, or what the code printed.
  function words(cell) {
    const marked = String(getSelection()).trim()
    if (marked && cell.node.contains(getSelection().anchorNode)) return marked
    const e = cell.editor, r = e && e.getSelection()
    if (r && (r.start.line !== r.end.line || r.start.column !== r.end.column)) {
      return e.model.sharedModel.getSource().slice(e.getOffsetAt(r.start), e.getOffsetAt(r.end))
    }
    if (cell.model.type !== 'code') {
      const shown = cell.node.querySelector('.jp-RenderedMarkdown')
      return shown && cell.rendered ? [...shown.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,td,th')].map(n => {
        const c = n.cloneNode(true)
        c.querySelectorAll('.jp-InternalAnchorLink,ul,ol,p').forEach(a => a.remove())
        return c.textContent
      }).join('\n') : cell.model.sharedModel.getSource().replace(/[#*_`>]/g, '')
    }
    const out = []
    for (const o of cell.model.sharedModel.getOutputs()) {
      if (o.output_type === 'stream') out.push([].concat(o.text).join(''))
      else if (o.output_type === 'error') out.push(`${o.ename}. ${o.evalue}`)
      else if (o.data && o.data['text/plain'] && !Object.keys(o.data).some(k => k.startsWith('image/'))) out.push([].concat(o.data['text/plain']).join(''))
    }
    return out.join('\n').trim() || 'This cell has no text to read.'
  }

  function time(seconds) {
    const m = Math.floor(seconds / 60), s = Math.round(seconds % 60), n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`
    return m ? n(m, 'minute') + (m < 10 && s ? ` and ${n(s, 'second')}` : '') : n(s, 'second')
  }

  async function extension() {
    const [{ INotebookTracker, NotebookActions }, { ISettingRegistry }, { ICommandPalette }, { LabIcon }] = await Promise.all(
      ['@jupyterlab/notebook', '@jupyterlab/settingregistry', '@jupyterlab/apputils', '@jupyterlab/ui-components'].map(take))
    const icon = new LabIcon({ name: 'kanti:voice', svgstr: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16"><g class="jp-icon3" fill="#616161"><rect x="4" y="9" width="3" height="6" rx="1.5"/><rect x="10.5" y="4" width="3" height="16" rx="1.5"/><rect x="17" y="7" width="3" height="10" rx="1.5"/></g></svg>' })
    const plugin = {
      id: 'kanti-tts-jupyterlab:plugin',
      description: 'Reads cells aloud and says when a long cell is done.',
      autoStart: true,
      requires: [INotebookTracker],
      optional: [ISettingRegistry, ICommandPalette],
      activate(app, notebooks, registry, palette) {
        let settings = null
        const setting = (name, otherwise) => settings ? settings.composite[name] : otherwise
        if (registry) registry.load(plugin.id).then(s => { settings = s }, e => console.error('Kanti voice settings:', e))
        const fail = e => console.error('Kanti voice:', e)
        app.commands.addCommand('kanti:read', {
          label: 'Read this cell aloud', caption: 'Read this cell aloud, or stop (Alt K)', icon,
          isEnabled: () => !!notebooks.activeCell,
          execute: () => playing.length ? stop() : speak(words(notebooks.activeCell)).catch(fail),
        })
        app.commands.addCommand('kanti:announce', {
          label: 'Say when a long cell is done', isToggled: () => setting('announce', true),
          execute: () => settings && settings.set('announce', !setting('announce', true)),
        })
        if (palette) for (const command of ['kanti:read', 'kanti:announce']) palette.addItem({ command, category: 'Kanti voice' })
        const began = new WeakMap()
        NotebookActions.executionScheduled.connect((_, { cell }) => began.set(cell.model, Date.now()))
        NotebookActions.executed.connect((_, { cell, success, error }) => {
          const seconds = (Date.now() - began.get(cell.model)) / 1000
          if (!setting('announce', true) || !(seconds >= setting('seconds', 20))) return
          speak(success ? `Your cell is done after ${time(seconds)}.` : `Your cell stopped after ${time(seconds)}. ${(error && error.errorName) || ''}`).catch(fail)
        })
        window.kantiVoice = { say, pieces, speak, stop, busy: () => playing.length > 0 }
      },
    }
    return () => ({ __esModule: true, default: plugin })
  }

  window._JUPYTERLAB = window._JUPYTERLAB || {}
  window._JUPYTERLAB['kanti-tts-jupyterlab'] = {
    init(scope) { shared = scope },
    get(name) { return name === './extension' ? extension() : Promise.reject(new Error('unknown module ' + name)) },
  }
})()
