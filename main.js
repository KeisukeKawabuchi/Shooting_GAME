import { pollPad, navigate } from './controller.js'
import './style.css'
import { fresh } from './data.js'
import { menu, photograph, capture, depthAvailable } from './graphics.js'
const icons = {
  bolt: 'M14 2L4 14H11L10 22L20 9H13Z',
  play: 'M6 3L21 12 6 21Z',
  resume: 'M3 12a9 9 0 1 0 3-7L3 8m0-6v6h6m3-2v6l4 2',
  book: 'M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21',
  gear: 'M10 2h4l1 3 3 1 3-1 2 4-3 2v3l2 2-2 4-3-1-3 1-1 2h-3l-1-3-3-1-3 1-2-4 3-2v-3L2 8l2-4 3 1 2-1Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  audio: 'M3 9H7L12 4V20L7 15H3ZM16 8Q20 12 16 16M19 4Q27 12 19 20',
  full: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
}
const icon = (k) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="' +
  icons[k] +
  '"/></svg>'
const brand =
  '<div class="mark"><svg viewBox="0 0 76 48" fill="currentColor"><path d="M0 7L28 16 38 0 48 16 76 7 60 20 47 23 38 10 29 23 16 20ZM16 24L32 28 38 17 44 28 60 24 38 46Z"/></svg><div>CELESTIA<br><small>UNION FORCE</small></div></div>'
const ui = document.querySelector('main')
function title() {
  ui.innerHTML =
    '<div class="top">' +
    brand +
    '<div class="tools"><button id="sound" aria-label="音声">' +
    icon('audio') +
    '</button><button id="full" aria-label="全画面">' +
    icon('full') +
    '</button></div></div><div class="home"><h1><span>ASTRAL</span><b>VANGUARD</b></h1><div class="tag">星々が沈黙するとき、最後の翼が飛び立つ。</div><div class="nav">' +
    ['ニューゲーム', 'コンティニュー', 'スクランブル', 'データベース', '設定']
      .map(
        (v, i) =>
          '<button data-n="' +
          i +
          '" class="' +
          (i === 0 ? 'primary' : '') +
          '" ' +
          (i === 1 && !s.started ? 'disabled' : '') +
          '>' +
          icon(['play', 'resume', 'bolt', 'book', 'gear'][i]) +
          v +
          '</button>',
      )
      .join('') +
    '</div></div><div class="bottom"><div><i></i>SYSTEM ONLINE</div><div>AV – 01　 /　 VER. 2.2.0</div></div>'
}
import {
  chapters,
  crew,
  enemyNames,
  tactics,
  stats,
  add,
  gear,
  performanceOf,
  load,
  difficulties,
  actions,
  equipment,
} from './data.js'
import { read, save, decode } from './save.js'
import { Flight, result, duration } from './combat.js'
import { background, battle, ray, effect, ctx } from './graphics.js'
import { drawHUD } from './hud.js'
import { init, sound, score, volume, cues, audition } from './sound.js'

let sceneDeadline = 0
let s,
  page = '',
  c = 0,
  mode = '',
  f = null,
  angle = [-0.73, 0.38],
  modelAngle,
  modelIndex,
  modelZoom,
  mouse = null,
  held = {},
  drag,
  bind = -1,
  back,
  callbacks = [],
  toastTimer,
  endTime = 0,
  tab = 0,
  group = 0
const pad = (n) => String(n).padStart(2, '0')
const code = (k) => k.replace('Key', '').replace('Left', ' L').replace('Right', ' R')
function toast(msg) {
  const el = document.querySelector('#toast')
  el.textContent = msg
  el.style.display = 'block'
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (el.style.display = 'none'), 2800)
}
try {
  s = read()
} catch {
  s = fresh()
  toast('セーブを読み込めませんでした')
}
function persist() {
  try {
    save(s)
  } catch {
    toast('保存できません。設定からデータを書き出してください')
  }
}
function show(id) {
  page = id
  document.body.dataset.page = id
  callbacks = []
  ui.innerHTML = ''
  held = {}
  bind = -1
  ctx.clearRect(0, 0, innerWidth, innerHeight)
  back = null
  if (id !== 'battle' && !['pause', 'photo', 'lost', 'clear'].includes(id)) background(id === 'title' ? 0 : c)
}
function btn(label, fn, cls = '', disabled = false) {
  const i = callbacks.push(fn) - 1
  return (
    '<button data-act="' +
    i +
    '" class="' +
    cls +
    '" ' +
    (disabled ? 'disabled' : '') +
    '>' +
    label +
    '</button>'
  )
}
const primary = (label, fn) => btn(label + '　›', fn, 'primary')
const line = (a, b) => '<div class="line"><span>' + a + '</span><span>' + b + '</span></div>'
const head = (name, label = 'ASTRAL  /  VANGUARD') =>
  '<header><h2>' + name + '</h2><span class="label">' + label + '</span></header>'
function panel(content, cls = '') {
  ui.innerHTML = '<section class="panel ' + cls + '">' + content + '</section>'
}
function foot(fn, html = '') {
  back = fn
  return '<footer>' + btn('‹　戻る', fn) + html + '</footer>'
}
function home() {
  show('title')
  f = null
  mode = ''
  c = 0
  title()
  const audio = document.querySelector('#sound')
  audio.style.opacity = s.settings.mute ? 0.42 : 1
  audio.onclick = () => {
    s.settings.mute = !s.settings.mute
    volume(s.settings)
    persist()
    audio.style.opacity = s.settings.mute ? 0.42 : 1
    toast(s.settings.mute ? '消音' : 'サウンド ON')
  }
  document.querySelector('#full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      toast('全画面表示はこのブラウザでは制限されています')
    }
  }
  ui.querySelectorAll('[data-n]').forEach(
    (b, i) =>
      (b.onclick = [
        () => difficulty(false),
        () => {
          c = Math.min(11, s.level)
          map()
        },
        scrambleBrief,
        () => archive(home),
        () => settings(home),
      ][i]),
  )
}
function scrambleBrief() {
  show('scramble')
  panel(
    head('スクランブル', '90 SEC') +
      '<h3>緊急迎撃　 /　衛星軌道</h3><p>90秒間で精鋭6機が順次接近。撃破と救助で自己ベストを狙え。固定装備で飛行し、物語の進行や所持 AC は変化しません。</p>' +
      line('自己ベスト', (s.arcadeBest || 0) + ' PTS') +
      line('移動　 /　自動射撃', '矢印　 /　' + code(s.settings.keys[10])) +
      line('追尾弾　 /　ロール', [11, 6, 7].map((i) => code(s.settings.keys[i])).join('　')) +
      '<p>敵弾を引きつけてロールすると精密回避。緑の救命艇に近づくとシールドが全回復します。</p>' +
      foot(
        home,
        primary('緊急出撃', () => {
          mode = 'scramble'
          c = 0
          start()
        }),
      ),
    'small',
  )
}
function scrambleEnd() {
  show('scrambleResult')
  const r = f.r,
    won = f.end === 'won',
    total = r.score + (won ? 3000 : 0),
    best = total > (s.arcadeBest || 0)
  if (best) {
    s.arcadeBest = total
    persist()
  }
  if (won) sound('clear')
  panel(
    head(won ? '迎撃完了' : '機体喪失', best ? 'NEW RECORD' : 'SCRAMBLE') +
      '<strong>' +
      total +
      ' PTS</strong>' +
      line('生存時間', r.time.toFixed(1) + ' s') +
      line('撃墜数', r.kills) +
      line('精鋭撃破', r.elites + ' / 6') +
      line('救助', r.rescues) +
      line('精密回避', r.perfect) +
      line('生還ボーナス', won ? 3000 : 0) +
      foot(
        home,
        primary('再挑戦', () => start()),
      ),
    'small',
  )
}
function ask(msg, yes, no) {
  show('confirm')
  panel(head('確認') + '<p>' + msg + '</p>' + foot(no, primary('決定', yes)), 'small')
}
function difficulty(plus) {
  show('difficulty')
  const choose = (i) => {
    function begin() {
      const settings = s.settings
      const arcadeBest = s.arcadeBest || 0
      s = plus ? { ...s, level: 0, ng: s.ng + 1, scores: [] } : { ...fresh(), settings }
      s.arcadeBest = arcadeBest
      s.diff = i
      s.started = true
      persist()
      c = 0
      mode = ''
      opening()
    }
    if (s.started)
      ask(
        plus
          ? '装備と強化を引き継ぎ、戦績と章の進行を初期化します。'
          : '現在のセーブを上書きします。必要なら設定から先に書き出してください。',
        begin,
        () => difficulty(plus),
      )
    else begin()
  }
  panel(
    head('難易度選択', plus ? 'NEW GAME +' : 'NEW GAME') +
      '<div class="list">' +
      difficulties
        .map((n, i) =>
          btn(
            n + '　 /　' + ['物語を楽しむ', '標準の戦闘体験', '強化された敵編隊', '最高難度の弾幕'][i],
            () => choose(i),
            i === 1 ? 'chosen' : '',
          ),
        )
        .join('') +
      '</div>' +
      foot(plus ? extras : home),
    'small',
  )
}
function cinema(h, p, next, skip, label = '次へ') {
  show('cinema')
  back = skip
  ui.innerHTML =
    '<div class="cinema"><em>ASTRAL VANGUARD　 /　 ' +
    pad(c + 1) +
    '</em><h2>' +
    h +
    '</h2><p>' +
    p +
    '</p><footer>' +
    btn('スキップ', skip) +
    primary(label, next) +
    '</footer></div>'
}
function opening() {
  cinema(
    '西暦 3187 年',
    '銀河の果てから、星々が沈黙し始めた。光を奪う「虚無侵食」。沈んだ星からは、かつて人類を支えた機械たちが、黒い翼となって帰ってきた。',
    () => story(),
    brief,
  )
}
function map() {
  mode = ''
  f = null
  show('map')
  const a = chapters[c],
    r = s.scores[c]
  panel(
    head('銀河マップ', difficulties[s.diff] + '　 /　 ' + s.ac + ' AC') +
      '<div class="flex">' +
      btn('格納庫', () => hangar(0)) +
      btn('データベース', () => archive(map)) +
      btn('設定', () => settings(map)) +
      (s.level === 12 ? btn('クリア後任務', extras) : '') +
      '</div><br><div class="route">' +
      chapters
        .map((ch, i) =>
          btn(
            '<span class="node">' +
              pad(i + 1) +
              '</span>' +
              ch[0] +
              '<br>' +
              (i < s.level ? '✓ CLEAR' : i === s.level ? '◆ OPEN' : 'LOCKED'),
            () => {
              c = i
              map()
            },
            (i <= s.level ? 'open ' : '') + (i < s.level ? 'done ' : '') + (c === i ? 'chosen' : ''),
            i > s.level,
          ),
        )
        .join('') +
      '</div><br><h3>第' +
      (c + 1) +
      '章　' +
      a[0] +
      '　<em>' +
      a[2] +
      '</em></h3><p>' +
      a[3] +
      '</p>' +
      (r ? '<em>BEST　' + r.grade + '　 /　 ' + r.score + '</em>' : '') +
      foot(
        home,
        primary('ミッションへ', () => story()),
      ),
  )
}
function story(i = 0) {
  const a = chapters[c]
  cinema(a[4 + i * 2], a[5 + i * 2], i ? brief : () => story(1), brief)
}
function brief() {
  show('brief')
  const a = chapters[c]
  panel(
    head('第' + (c + 1) + '章　' + a[0], 'BRIEFING') +
      '<h3>' +
      a[2] +
      '</h3><p>' +
      a[3] +
      '</p><p class="danger">大型反応　 /　' +
      a[1] +
      '</p><p>' +
      a[9] +
      '</p>' +
      line(
        '移動　 /　自動照準射撃',
        s.settings.keys.slice(0, 4).map(code).join(' ') + '　 /　' + code(s.settings.keys[10]),
      ) +
      line('照準　 /　射撃　 /　ミサイル', 'マウス　 /　左　 /　右') +
      line(
        'ロール　 /　チャージ長押し　 /　ドライブ',
        [6, 7, 12, 13].map((i) => code(s.settings.keys[i])).join('　'),
      ) +
      '<p><small>照準を敵に寄せると捕捉。キーボード射撃で自動照準に戻ります。敵弾を引きつけてロールすると1.8秒間、周囲が減速し火力が上昇。緑の救命艇でシールド全回復。ボス戦は加減速で前後移動。</small></p>' +
      foot(
        map,
        primary('出撃', () => start()),
      ),
    'small',
  )
}
function start(checkpoint) {
  show('battle')
  mouse = null
  const loadout =
    mode === 'scramble'
      ? { ...fresh(), settings: s.settings, up: [2, 1, 2, 2, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1] }
      : s
  f = new Flight(loadout, c, mode, checkpoint, (type, p, weapon) => {
    sound(type, p, weapon)
    effect(type, p)
  })
  battle(f, 0)
}
function resume() {
  show('battle')
}
let pose,
  dirty = false,
  capturing = false
function resetLens(boss = false) {
  pose = {
    boss,
    yaw: boss ? 0.23 : -0.63,
    elevation: boss ? 0.13 : 0.32,
    zoom: 1,
    focus: page === 'photo' && pose ? pose.focus : true,
  }
  dirty = true
}
function photoMode() {
  battle(f, 0)
  show('photo')
  pose = null
  resetLens()
  back = () => {
    if (!capturing) {
      drag = null
      battle(f, 0)
      pause()
    }
  }
  ui.innerHTML =
    '<section class="photo-tools"><div><strong>PHOTO MODE</strong>　ドラッグで回転　/　ホイールでズーム　/　H で表示切替</div><div class="flex">' +
    btn('戻る', back) +
    btn('視点リセット', () => resetLens(pose.boss)) +
    (f.core
      ? btn(
          'ボスを見る',
          (e) => {
            resetLens(!pose.boss)
            e.target.textContent = pose.boss ? '自機を見る' : 'ボスを見る'
          },
          'subject',
        )
      : '') +
    (f.s.settings.quality >= 2 && depthAvailable
      ? btn(
          '背景ぼかし ON',
          (e) => {
            pose.focus = !pose.focus
            dirty = true
            e.target.textContent = '背景ぼかし ' + (pose.focus ? 'ON' : 'OFF')
          },
          'focus',
        )
      : '') +
    primary('PNG 保存', async () => {
      if (capturing) return
      capturing = true
      toast('撮影中…')
      try {
        const size = await capture(f, pose)
        toast(size + '　PNG を書き出しました')
      } catch {
        toast('画像を保存できませんでした')
      } finally {
        capturing = false
      }
    }) +
    '</div></section>'
}
addEventListener('resize', () => {
  dirty = true
})
function pause() {
  show('pause')
  panel(
    head('一時停止', 'PAUSED') +
      '<div class="list">' +
      primary('戦闘再開', resume) +
      btn('フォトモード', photoMode) +
      btn('設定・操作方法', () => settings(pause)) +
      btn(mode === 'scramble' ? '最初から' : 'チェックポイントから再開', () => start(f.checkpoint)) +
      (mode === 'scramble'
        ? btn('タイトルへ撤退', home)
        : btn('銀河マップへ撤退', () => {
            persist()
            map()
          })) +
      '</div>',
    'small',
  )
  back = resume
}
function lost() {
  show('lost')
  persist()
  panel(
    head(mode === 'endless' ? '生存記録' : 'ミッション失敗', 'SIGNAL LOST') +
      '<p>' +
      (f.r.escort <= 0 ? '輸送船を失いました。' : '機体の反応が消失しました。') +
      '</p>' +
      line('生存時間', Math.floor(f.r.time) + ' s') +
      line('スコア', f.r.score) +
      line('撃墜数', f.r.kills) +
      '<footer>' +
      btn('銀河マップ', map) +
      primary(mode ? '再挑戦' : 'チェックポイントから再開', () => start(mode ? null : f.checkpoint)) +
      '</footer>',
    'small',
  )
}
function victory() {
  sound('clear')
  show('clear')
  endTime = performance.now() + 2400
  const r = f.r,
    a = result(r, c),
    old = s.scores[c]
  if (!mode) {
    const ranks = ['D', 'C', 'B', 'A', 'S', 'S+']
    s.scores[c] = {
      score: Math.max(a.score, old?.score ?? 0),
      grade: old && ranks.indexOf(old.grade) > ranks.indexOf(a.grade) ? old.grade : a.grade,
    }
    s.level = Math.max(s.level, c + 1)
  }
  s.ac += r.ac + a.bonus
  if (r.hidden) s.rare = true
  persist()
  ui.innerHTML =
    '<div class="cinema"><strong>MISSION CLEAR</strong><p>' +
    chapters[c][8] +
    '</p>' +
    primary('戦績を確認', results) +
    '</div>'
}
function results() {
  show('results')
  const r = f.r,
    a = result(r, c)
  const next = () => {
    if (mode === 'rush' && c < 11) {
      c++
      start()
    } else if (mode) extras()
    else if (c === 11) ending(0)
    else hangar(0)
  }
  panel(
    head('戦闘結果', chapters[c][0]) +
      '<div class="line"><strong>' +
      a.grade +
      '</strong><h2>' +
      a.score +
      ' PTS</h2></div><div class="grid">' +
      [
        '撃墜数',
        '命中率',
        '最大コンボ',
        '被ダメージ',
        '回収資源',
        'クリア時間',
        '任務達成率',
        '隠し航路',
        '回避数',
        '追加報酬',
        '救助',
        '精鋭撃破',
        '精密回避',
      ]
        .map((k, i) =>
          line(
            k,
            [
              r.kills,
              a.accuracy + '%',
              r.max,
              Math.round(r.damage),
              r.ac + ' AC',
              Math.floor(r.time / 60) + ':' + pad(Math.floor(r.time % 60)),
              a.mission + '%',
              r.hidden,
              r.dodge,
              a.bonus + ' AC',
              r.rescues,
              r.elites,
              r.perfect,
            ][i],
          ),
        )
        .join('') +
      '</div><p>' +
      chapters[c][8] +
      '</p><footer>' +
      primary(mode ? '次へ' : c === 11 ? '終幕へ' : '格納庫へ', next) +
      '</footer>',
    'small',
  )
}
function ending(i) {
  const text = [
    '航行網が消える。生まれて初めて、誰の声もしない夜が銀河を包んだ。',
    '夜明けの直前、窓の外を二つの青い光が横切る。翼を二度振ってみせた。今度は、返事があった。',
    '「こちらノイ。帰還を申請します」　死者たちは星へ還り、ひとつの小さな意思が、私たちと生きることを選んだ。',
    '七年後。自分たちの力で飛ぶ最初の連絡船に、タオの名が刻まれた。もう一度、会いに行こう。',
  ]
  cinema(
    i === 3 ? 'ASTRAL VANGUARD' : '星々の夜明け',
    text[i],
    () => (i < 3 ? ending(i + 1) : extras()),
    extras,
    i === 3 ? 'クリア後任務' : '次へ',
  )
  page = 'ending'
  sceneDeadline = performance.now() + 7600
  background(11 - i * 3)
}
function extras() {
  mode = ''
  show('extras')
  panel(
    head('星の彼方へ', 'EXTRA') +
      '<div class="list">' +
      btn('ボスラッシュ　 /　全12連戦', () => {
        mode = 'rush'
        c = 0
        start()
      }) +
      btn('エンドレスサバイバル', () => {
        mode = 'endless'
        c = 11
        start()
      }) +
      btn('ACE で再攻略', () => {
        s.diff = 3
        persist()
        map()
      }) +
      btn('ニューゲーム ＋', () => difficulty(true)) +
      btn('隠し機体・カラー変更', () => hangar(3)) +
      btn('エンディング', () => {
        c = 11
        ending(0)
      }) +
      '</div><p>全章 S+ チャレンジ　' +
      s.scores.filter((r) => r?.grade === 'S+').length +
      ' / 12</p>' +
      foot(map),
    'small',
  )
}
function archive(returnTo) {
  show('archive')
  audition(null)
  panel(
    head('データベース', 'ARCHIVE') +
      primary('3D機体ビューア', () => viewer(returnTo, 0)) +
      '<h3>サウンドトラック</h3><div class="jukebox">' +
      Object.entries(cues)
        .map(([id, [name, bpm]]) =>
          btn('▷　' + name + '　<small>' + bpm + ' BPM</small>', (e) => {
            audition(id)
            ui.querySelectorAll('.jukebox button').forEach((b) =>
              b.classList.toggle('chosen', b === e.target.closest('button')),
            )
          }),
        )
        .join('') +
      '</div><br>' +
      '<div class="grid">' +
      Object.entries(crew)
        .map(([k, v]) => '<div><em>' + k + '</em><p>' + v + '</p></div>')
        .join('') +
      '</div><h3>群体記録　 /　大型反応</h3>' +
      enemyNames
        .map((n, i) =>
          line(
            s.seen.includes(i) ? n + '　弱点 ' + gear[0][i % 3][0] : '未遭遇',
            i >= 12
              ? s.seen.includes(i)
                ? '<small>' + tactics[i - 12] + '</small>'
                : '未解析'
              : i < s.level
                ? chapters[i][1]
                : '未解析',
          ),
        )
        .join('') +
      foot(returnTo),
  )
}
function viewer(returnTo, index) {
  show('viewer')
  modelIndex = (index + 34) % 34
  modelZoom = 1
  modelAngle = modelIndex ? [0.59, 0.21] : [-0.73, 0.47]
  const boss = modelIndex > 18,
    id = boss ? Math.min(11, modelIndex - 19) : modelIndex - 1
  const label = !modelIndex
    ? s.ship
      ? 'AV–02　帰還翼'
      : 'AV–01　先導翼'
    : boss
      ? (s.level > id ? chapters[id][1] : '大型反応　' + pad(id + 1)) +
        (id === 11 ? '　/　形態 0' + (modelIndex - 29) : '')
      : s.seen.includes(id)
        ? enemyNames[id]
        : '未遭遇機　' + pad(id + 1)
  const open = (i) => viewer(returnTo, i)
  panel(
    head('3D機体ビューア', pad(modelIndex + 1) + '　/　34') +
      '<div class="tabs">' +
      ['自機', '敵機', '大型機']
        .map((name, j) =>
          btn(name, () => open([0, 1, 19][j]), j === (!modelIndex ? 0 : boss ? 2 : 1) ? 'chosen' : ''),
        )
        .join('') +
      '</div>' +
      '<h3>' +
      label +
      '</h3><p>ドラッグで回転　 /　ホイールで拡大・縮小</p>' +
      '<div class="tabs">' +
      btn('‹　前の機体', () => open(modelIndex - 1)) +
      btn('次の機体　›', () => open(modelIndex + 1)) +
      '</div>' +
      foot(
        () => archive(returnTo),
        btn('視点を戻す', () => open(modelIndex)),
      ),
    'side viewer',
  )
}
addEventListener('wheel', (e) => {
  if (page === 'photo' && !capturing) {
    pose.zoom = Math.max(0.53, Math.min(1.92, pose.zoom * Math.exp(-e.deltaY * 0.001)))
    dirty = true
  }
  if (page === 'viewer' && !e.target.closest('section'))
    modelZoom = Math.max(0.55, Math.min(2, modelZoom * Math.exp(-e.deltaY * 0.001)))
})
function refresh(fn) {
  const y = ui.firstChild.scrollTop
  fn()
  ui.firstChild.scrollTop = y
}
function hangar(i = tab) {
  tab = i
  show('hangar')
  const st = performanceOf(s),
    eq = equipment(s),
    w = load(s),
    unlock = s.ng ? 12 : s.level
  const change = (fn) => () => {
    fn()
    persist()
    refresh(() => hangar())
  }
  let html =
    head('格納庫', s.ac + ' AC') +
    '<div class="tabs">' +
    ['機体強化', '武器装備', 'ビルド', '外装']
      .map((name, j) => btn(name, () => hangar(j), i === j ? 'chosen' : ''))
      .join('') +
    '</div>'
  html += '<small>重量 ' + w[0] + ' / 13　電力 ' + w[1] + ' / 13　スロット 3 / 3</small>'
  if (i === 0) {
    html +=
      '<p><small>装備補正　機動力 ' +
      (st[7] - 14 - s.up[7] * 2) +
      '　EN ' +
      (st[9] - 100 - s.up[9] * 15) +
      (s.rare ? '　磁束コイル +2' : '') +
      '</small></p>'
    html += stats
      .map((name, j) => {
        let lv = s.up[j],
          cost = 160 + lv * 145
        return line(
          name + ' <small>' + lv + '/5</small>',
          st[j] +
            (lv === 5
              ? '　MAX'
              : ' → ' +
                (st[j] + add[j]) +
                ' (+' +
                add[j] +
                ')　' +
                btn(
                  cost + ' AC',
                  change(() => {
                    s.up[j]++
                    s.ac -= cost
                  }),
                  '',
                  s.ac < cost,
                )),
        )
      })
      .join('')
  } else if (i === 1) {
    html +=
      '<div class="tabs">' +
      ['主兵装', '副兵装', '特殊兵装']
        .map((n, j) =>
          btn(
            n,
            () => {
              group = j
              hangar()
            },
            j === group ? 'chosen' : '',
          ),
        )
        .join('') +
      '</div>'
    html +=
      '<p><small>威力 ／ 射程 ／ 再使用秒 ／ 消費 EN ／ 重量 ／ 電力</small></p><div class="list">' +
      gear[group]
        .map((g, j) => {
          const over = w.some((v, k) => v - eq[group][5 + k] + g[5 + k] > 13)
          return btn(
            g[0] +
              (g[7] > unlock ? '　第' + g[7] + '章クリア' : over ? '　容量超過' : '') +
              '<br><small>' +
              g.slice(1, 7).join('　 /　 ') +
              '</small>',
            change(() => (s.eq[group] = j)),
            s.eq[group] === j ? 'chosen' : '',
            g[7] > unlock || over,
          )
        })
        .join('') +
      '</div>'
  } else if (i === 2) {
    html += '<p>' + eq.map((g) => g[0]).join(' ／ ') + '</p>'
    for (let j = 0; j < 3; j++) {
      html += line(
        'SLOT 0' + (j + 1),
        btn(
          '保存',
          change(() => (s.builds[j] = [...s.eq])),
        ) +
          btn(
            '適用',
            change(() => (s.eq = [...s.builds[j]])),
            '',
            !s.builds[j],
          ),
      )
      if (s.builds[j]) html += '<small>' + s.builds[j].map((n, k) => gear[k][n][0]).join(' / ') + '</small>'
    }
  } else {
    html +=
      '<p>第12章クリアで解放　 /　夜明けの翼</p>' +
      btn(
        s.ship ? 'AV–02　帰還翼' : 'AV–01　先導翼',
        change(() => (s.ship = 1 - s.ship)),
        '',
        unlock < 12,
      ) +
      btn(
        '発光色　0' + (s.color + 1),
        change(() => (s.color = (s.color + 1) % 7)),
        '',
        unlock < 12,
      )
  }
  panel(
    html +
      foot(
        map,
        primary('次の任務', () => {
          c = Math.min(11, s.level)
          map()
        }),
      ),
    'side',
  )
  ui.insertAdjacentHTML('beforeend', '<div class="hint">⟷　ドラッグで機体を回転</div>')
}
function settings(returnTo) {
  show('settings')
  const cfg = s.settings,
    again = () => refresh(() => settings(returnTo))
  let content =
    head('設定', 'SYSTEM') +
    '<p><small>ゲームパッド　左スティックで移動、右で照準　R2 射撃 ／ L2 追尾弾 ／ L1・R1 回避 ／ × 加速 ／ ○ 減速 ／ □ 防御 ／ △ 特殊 ／ ↑ ドライブ ／ ↓ チャージ</small></p>' +
    '<div class="grid">' +
    ['全体音量', '音楽', '効果音', '演出強度', 'マウス感度']
      .map((v, i) => {
        const key = ['vol', 'music', 'sfx', 'fx', 'sens'][i]
        return line(
          v,
          '<input type="range" data-key="' +
            key +
            '" min="' +
            (i === 4 ? 25 : 0) +
            '" max="' +
            (i === 4 ? 200 : 100) +
            '" value="' +
            cfg[key] +
            '"><output>' +
            cfg[key] +
            '</output>',
        )
      })
      .join('') +
    line(
      '画質',
      '<select>' +
        ['LOW', 'MEDIUM', 'HIGH', 'ULTRA']
          .map((n, i) => '<option ' + (cfg.quality === i ? 'selected' : '') + '>' + n + '</option>')
          .join('') +
        '</select>',
    ) +
    line(
      '上下反転',
      btn(cfg.invert ? 'ON' : 'OFF', () => {
        cfg.invert = !cfg.invert
        persist()
        again()
      }),
    ) +
    '</div><h3>キー割り当て</h3><div class="grid">' +
    actions
      .map((a, i) =>
        line(
          a,
          btn(code(cfg.keys[i]), (e) => {
            again()
            bind = i
            ui.querySelectorAll('.grid')[1].querySelectorAll('button')[i].textContent = '入力待ち'
          }),
        ),
      )
      .join('') +
    '</div>'
  if (returnTo !== pause)
    content +=
      '<br><div class="flex">' +
      btn('書き出し', () => {
        const a = document.createElement('a')
        a.download = 'astral-save.json'
        a.href = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }))
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1500)
      }) +
      btn('読み込み', () => {
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = '.json'
        input.onchange = async () => {
          if (!input.files.length) return
          try {
            const data = decode(await input.files[0].text())
            ask(
              '現在の記録を読み込んだデータで置き換えますか？',
              () => {
                s = data
                persist()
                volume(s.settings)
                home()
              },
              () => settings(returnTo),
            )
          } catch {
            toast('無効なセーブデータです')
          }
        }
        input.click()
      }) +
      btn(
        '記録リセット',
        () =>
          ask(
            'すべての記録と設定を消去しますか？',
            () => {
              s = fresh()
              persist()
              volume(s.settings)
              home()
            },
            () => settings(returnTo),
          ),
        'danger',
      ) +
      '</div>'
  panel(
    content +
      foot(
        returnTo,
        btn('キー初期化', () => {
          cfg.keys = fresh().settings.keys
          persist()
          again()
        }),
      ),
  )
  ui.querySelectorAll('input').forEach(
    (el) =>
      (el.oninput = () => {
        cfg[el.dataset.key] = +el.value
        el.nextElementSibling.textContent = el.value
        volume(cfg)
        persist()
      }),
  )
  ui.querySelector('select').onchange = (e) => {
    cfg.quality = e.target.selectedIndex
    persist()
  }
}
ui.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]')
  if (b && !b.disabled && !capturing) callbacks[+b.dataset.act](e)
})
addEventListener('pointerdown', (e) => {
  init(s.settings)
  if (e.target.closest('button')) sound('click')
  if (['hangar', 'viewer', 'photo'].includes(page) && !e.target.closest('section'))
    drag = [e.clientX, e.clientY]
  if (page === 'battle') {
    point(e)
    held[e.button === 2 ? 'right' : 'left'] = true
  }
})
function point(e) {
  const sens = s.settings.sens / 100
  mouse = { x: ((e.clientX / innerWidth) * 2 - 1) * sens, y: (1 - (e.clientY / innerHeight) * 2) * sens }
}
addEventListener('pointermove', (e) => {
  if (page === 'battle') point(e)
  if (drag && page === 'photo' && !capturing) {
    pose.yaw -= (e.clientX - drag[0]) * 0.007
    pose.elevation = Math.max(-1.48, Math.min(1.48, pose.elevation + (e.clientY - drag[1]) * 0.007))
    drag = [e.clientX, e.clientY]
    dirty = true
  }
  if (drag && ['hangar', 'viewer'].includes(page)) {
    const pose = page === 'viewer' ? modelAngle : angle
    pose[0] += (e.clientX - drag[0]) * 0.012
    pose[1] += (e.clientY - drag[1]) * 0.012
    drag = [e.clientX, e.clientY]
  }
})
addEventListener('pointerup', (e) => {
  drag = null
  held[e.button === 2 ? 'right' : 'left'] = false
})
addEventListener('contextmenu', (e) => e.preventDefault())
addEventListener('keydown', (e) => {
  if (e.repeat) return
  init(s.settings)
  const k = e.code,
    keys = s.settings.keys
  if (bind !== -1) {
    e.preventDefault()
    const j = keys.indexOf(k)
    if (j !== -1) keys[j] = keys[bind]
    keys[bind] = k
    persist()
    const y = ui.querySelector('section').scrollTop
    settings(back)
    ui.querySelector('section').scrollTop = y
    return
  }
  if (page === 'photo' && k === 'KeyH' && !e.repeat) {
    const panel = ui.querySelector('.photo-tools')
    panel.hidden = !panel.hidden
    return
  }
  if (k === keys[14] && page === 'battle') {
    e.preventDefault()
    pause()
    return
  }
  if ((k === 'Escape' || (page === 'pause' && k === keys[14])) && back) {
    back()
    return
  }
  if (page === 'battle') {
    if (k === keys[10]) mouse = null
    held[k] = true
    e.preventDefault()
  } else if (k === 'Enter' && !e.target.closest('button,select,input')) ui.querySelector('.primary')?.click()
})
addEventListener('keyup', (e) => (held[e.code] = false))
addEventListener('blur', () => {
  held = {}
  drag = null
  if (page === 'battle') pause()
})
let prev = performance.now(),
  lastLock
function loop(now) {
  const dt = Math.max(0, Math.min(0.12, (now - prev) / 1000))
  prev = now
  const pad = pollPad()
  if (pad && !pad.lost && document.hasFocus() && page !== 'battle' && bind < 0) {
    if (pad.accept || pad.step) init(s.settings)
    navigate(pad, ui, back)
  } else if (page === 'battle' && (pad?.pause || pad?.lost)) {
    pause()
  }
  if (page === 'battle') {
    const k = s.settings.keys.map((key) => held[key])
    ;['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].forEach((key, i) => {
      if (!s.settings.keys.includes(key)) k[i] ||= held[key]
    })
    let pointer = mouse
    if (pad && !pad.lost) {
      // Merge analog inputs with remapped digital keys.
      const { x, y } = pad.move
      k[0] ||= Math.max(0, y)
      k[1] ||= Math.max(0, -y)
      k[2] ||= Math.max(0, -x)
      k[3] ||= Math.max(0, x)
      if (pad.aim.x || pad.aim.y) pointer = pad.aim
      else if (pad.actions[10] || pad.actions[11] || pad.actions[12]) pointer = null
      pad.actions.forEach((pressed, i) => {
        if (pressed) k[i] = true
      })
    }
    k[10] ||= held.left
    k[11] ||= held.right
    const n = Math.ceil(dt * 60)
    for (let i = 0; i < n; i++)
      f.tick(dt / n, k, held[s.settings.keys[10]] && !held.left ? null : ray(pointer))
    if (f.lock !== lastLock && f.lock && held.right) sound('lock')
    lastLock = f.lock
    battle(f, dt)
    drawHUD(f, pointer)
    if (f.end && mode === 'scramble') scrambleEnd()
    else if (f.end === 'lost') lost()
    else if (f.end === 'won') victory()
  } else if (page === 'clear') {
    battle(f, dt * 0.28)
    if (now > endTime) results()
  } else if (page === 'viewer') menu(s, now / 1000, true, modelAngle, modelIndex, modelZoom)
  else if (page === 'photo') {
    if (dirty) {
      photograph(f, pose)
      dirty = false
    }
  } else if (!['pause', 'lost'].includes(page)) menu(s, now / 1000, page === 'hangar', angle)
  if (page === 'ending' && now > sceneDeadline) ui.querySelector('.primary')?.click()
  score(page, c, f)
  requestAnimationFrame(loop)
}
addEventListener('score-error', () => toast('楽曲を再生できません。Ogg 対応のブラウザをお使いください'))
home()
requestAnimationFrame(loop)
