/* かめペース 本番アプリ
   UI/挙動: かめペース プロトタイプ.dc.html の Component クラスを1:1移植。
   データ: 旧本番(reference/index.html)互換の entries/tasks を正とし、
   時間帯スロット(朝/午前/午後/夜)は from 時刻のバケツ分けによる「見え方」(CLAUDE.md §G)。 */
import React from 'react';
import Matter from 'matter-js';
import {
  SLOTS, CATS, RENAMED_ACTS, PLANS, SEARCH_DB, KW_PLACEHOLDERS, ACT_EMOJI, EMOJI_ACT, BUFFS, MOODS, MOOD_STRENGTHS,
  CAT_ICON_CHOICES, CAT_COLOR_CHOICES, COMPARE_STEPS,
  guessAct, slotOfEntry, slotForNow, IMPORT_DEFAULT_DELTA, DEFAULT_SLOT_HOURS,
} from './data';
import {
  todayStr, shiftDate, strToDate, dateToStr, formatDateCaps, formatDateShort, pad2, hmToTsOn,
  entryToRecord, entryGlyph, entryMin, planUnitsDue, entryStartTs, entryEndTs, tsToHmOn, nightDayStr, setBedDatesSource, calendarTodayStr,
  serialize, deserialize, freshState, sortEntries, normTitle, getTemplate, baseEntry, weekMonday,
} from './model';
import {
  watchAuth, loginGoogle, loginEmail, signupEmail, logout, loginCode, codeOfEmail, auth,
  cloudSave, cloudSavePassive, hasUnsaved, takeUnsavedBackup, setSaveErrorHandler, setConflictHandler, cloudIsNewer, watchCloud, saveRunDoc, watchRun, loadUserData, fetchGoogleData, disconnectGoogle, fetchScheduleEvents, fetchScheduleTasks, fetchDailyTasks, startOwnGcalLink, fetchOwnGcal, completeScheduleTask, completeDailyTask, jpError,
  loadIkoi, researchJoin, researchPutDays, researchStop, researchDelete, loadResearchConfig,
} from './firebase';
import { summarizeDays, researchDates } from './research';
import { dayParts, calibrate } from './calib';
import { dripRate, sleepSpans, awakeMs } from './drip';
import ResearchAdmin from './screens/ResearchAdmin';
import Install from './Install';
import Run, { MiniRun } from './screens/Run';
import RunPip from './screens/RunPip';
import * as Ikoi from './ikoi';
import { getFlip, setFlip, subscribeFlip, computeFlip, computeTablet, watchFlipEnv } from './flip';
import IkoiEdit from './screens/IkoiEdit';
import { initShakaSound, attachCollisionSound } from './sound';
import { appendGlyph } from './fluent';
import { createDogRoam } from './dogRoam';
import Home from './screens/Home';
import Record from './screens/Record';
import { WakeCheck, WakeReview, WakePlan, BedCheck, BedReview } from './screens/Wake';
import { predictUnits, pastHide, consumedToday } from './predict';
import { daySummary, reviewLine, planLine, homeLine, tapLine } from './wake';
import { buildWeek } from './weekly';
import * as Weather from './weather';
import WeekReport from './screens/WeekReport';
import { TAP_ANNOY_FROM, TAP_ANNOY_WINDOW_SEC } from './serifu';
import Shaka from './screens/Shaka';
import Collect from './screens/Collect';
import MyPage from './screens/MyPage';
import Nav, { CoverRail } from './screens/Nav';
import Trash from './screens/Trash';
import BuffLog from './screens/BuffLog';
import { SlotTimes, CatsManage, Templates, Sensitivity } from './screens/Settings';
import Help from './screens/Help';
import Tutorial from './screens/Tutorial';
import Onboard from './screens/Onboard';
import Cycle from './screens/Cycle';
import Bookshelf from './screens/Bookshelf';
import Desk from './screens/Desk';
import IpadTest from './screens/IpadTest';
import { buildAcademicYear, academicYearOf } from './sample';
import Crane, { CoinIcon } from './screens/Crane';
import GiftPopup from './screens/Gift';
import { earnCoin, coins as coinCount, giftEventToday, subscribeItems, dogBirthday, setDogBirthday } from './items';

// Googleカレンダーの自動取り込みで読む日数（今日から）
const GCAL_DAYS = 7;
// Google の同意画面から戻ってきたとき（/api/gcal-callback が #gcal=… / #gcalErr=… を付けて戻す）。
// ログインとデータの読み込みを待ってから使うので、いったん sessionStorage に置いて URL から消す
if (typeof window !== 'undefined') {
  try {
    const h = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
    const link = h.get('gcal'), err = h.get('gcalErr');
    if (link || err) {
      sessionStorage.setItem('kame_gcal_pending', JSON.stringify(link ? { link } : { err }));
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  } catch (e) { /* ignore */ }
}
// iOSとAndroidで加速度センサーの符号が違うため、傾き（ジャイロ）重力の向き補正に使う
const IS_IOS_DEVICE = typeof navigator !== 'undefined' && (
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
);

// 行動選択・設定・検索から消したカテゴリ（体調・症状は💬つぶやきで記録）
// 操作チュートリアル: いったん誰にも出さない（自動でも、マイページからも始まらない）。戻すときは true に
export const TUTORIAL_ON = false;
const PICK_REMOVED_CATS = ['health'];
const TASK_MINS = [5, 10, 15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300]; // タスクの時間の選択肢（分）
const WEEK_GOAL_MAX = 20; // 今週の目標の文字数（ホームで1行に収まる長さ）
const REMOVED_NAMES = new Set((CATS.find(c => c.id === 'health') || { items: [] }).items.map(t => t.name));

export default class App extends React.Component {
  // 「今日」の区切り（就寝 or 朝5時）に就寝記録を使う
  // 起床の記録も「前の日はおわり」の合図にする（就寝を押し忘れて朝5時前に起きたとき）
  // 昼間（その日の18時より前）に押された就寝は「その日のおわり」にしない（前の日の分をあとから入れたときなどに日付が進まないように）
  _dayCut = setBedDatesSource(() => [
    ...((this.state && this.state.bedLog) || []).filter(b => !b.ts || b.ts >= hmToTsOn(b.date, '18:00')).map(b => b.date),
    ...((this.state && this.state.wakeLog) || []).map(w => shiftDate(w.date, -1)),
  ]);
  state = {
    screen: 'shaka',
    /* ---- 同期されるデータ（旧本番互換） ---- */
    ...freshState(),
    /* ---- UIステート ---- */
    slotId: null,
    catId: null,
    cart: {},
    degreeItem: null,
    degreeIdx: 1,
    wakeDraft: { cond: null, mood: null, fat: null, bed: '23:00', up: '08:00' }, // 起床後記録の入力中の値
    predictOpen: false, predictT: 0, // シャカの予測バー
    tapLine: null, // ホームのおねえさんをタップしたときのセリフ（しばらく出して元に戻る）
    bedFlow: false, // 就寝記録の「つぎへ」待ち
    bedDraft: { cond: null, mood: null, fat: null },
    wakeFlow: false, // 起床後記録の「つぎへ」待ち（シャカで🌙が降っている間）
    dayOffset: 0,
    homeDate: null, // ホームで閲覧中の日付（null＝今日。就寝や朝5時で今日が変わったら自動で追従）
    toast: null,
    catAddOpen: false,
    newCatName: '',
    newCatIcon: 'category',
    newCatGlyph: '⭐',
    /* 行動をつくる（コピー式） */
    actAddOpen: false,
    actSrcId: null,
    actName: '',
    actGlyph: 'std',
    actBodyIdx: 2,
    actMindIdx: 2,
    planDetailId: null,
    planAddOpen: false,
    newPlanName: '',
    newPlanTasks: [],
    planSync: true,
    searchStep: null,
    keywords: [''],
    searchCart: [],
    resolvedIdx: [],
    moreKw: null,
    moreFilter: 0,
    intensityId: null,
    searchTotalMin: 30,
    searchFracs: [],
    confirmOrigin: 'search',
    run: (() => { try { return JSON.parse(localStorage.getItem('kame_run') || 'null'); } catch (e) { return null; } })(), // 実行中のタスク（START）
    pickList: { name: '', items: [], tplKey: null }, pickListTick: 0, // 行動選択のリスト（カードの右）。tick が増えるとリストのカードへ移る
    confirmMode: 'duration',
    startTime: '',
    endTime: '',
    recordDate: null, // 記録する日付（確認画面で指定・null=ホーム表示日）。前日の記録などに使う
    homeMotion: (() => { try { return localStorage.getItem('shaka_home_motion') === '1'; } catch (e) { return false; } })(),
    // カテゴリの色: vivid＝カラフル（標準）／soft＝彩度を下げて明るく・黒字（マイページで「やさしい」を選んだときだけ）
    catPalette: (() => { try { return localStorage.getItem('kame_cat_palette') === 'soft' ? 'soft' : 'vivid'; } catch (e) { return 'vivid'; } })(),
    // シャカの動かし方: false=加速度センサー（振る）／true=ジャイロ（傾き＝逆さで上辺に集まる）
    gyroMode: true, // シャカの動かし方は「傾き」のみ（振るモードはマイページから外した）
    slotMenuOpen: false,
    /* ---- auth ---- */
    /* ---- 記録の編集（確認画面フローで置き換える対象の entries インデックス） ---- */
    editIdxs: null,
    /* ヘルプで表示中のペルソナ */
    helpPersona: 0,
    /* オンボーディング（1..9） */
    obStep: 1,
    obSel: {},
    /* 月経周期 設定フォーム（オンボ・マイページ共用） */
    cycForm: null,
    /* テンプレにまとめる */
    tplOpen: false,
    tplName: '',
    /* きもち・できごと（時間なしの心イベント） */
    moodOpen: false,
    recNote: '', recTitle: '', editGid: null, // 記録に書く文章・タイトル・編集中のまとまり
    moodId: null,
    moodStrength: 'b',
    moodNote: '',
    /* いまの調子（バフ・デバフ）シート */
    buffOpen: false,
    buffCheckOpen: false,
    wakeTarget: null, // 入力中の起床後の記録の日（goSleep で決める）
    symAdjust: null,
    buffCfgId: null,
    buffCfgTitle: '',
    buffCfgKey: 'none',
    /* 検索で見つからない→新しくつくる（コピー式・大カテゴリ選択つき） */
    newActOpen: false,
    newActKwIndex: null,
    newActName: '',
    newActCatId: null,
    newActGlyph: 'std',
    newActSrcId: null,
    newActBodyIdx: 2,
    newActMindIdx: 2,
    /* ホームの記録を長押ししたときのメニュー（編集・ゴミ箱へ） */
    recMenu: null,
    /* 操作チュートリアル（0=オフ、1〜12=ステップ）。実データは退避して終了時に復元 */
    tutorial: 0,
    tutFlags: {},
    /* カレンダー枠に行動を入れているとき、その枠のタイトル（テンプレ保存キー） */
    framePlan: null,
    user: null,
    authOpen: false,
    authEmail: '',
    authPass: '',
    authErr: '',
    authBusy: false,
    booted: false,
    /* サンプル（デモ）データ表示。生理周期はオン/オフ切替 */
    sampleMode: false,
    sampleCycleOn: true,
  };

  /* サンプル生成の状態（保存しない・実行時のみ） */
  _sampleYears = new Set();
  _sampleDiary = {};
  _sampleFav = {};
  _sampleBalance = {}; // 日別「寝る前の山の量（前日からの繰り越し込み）」
  _sampleWake = {}; // 日別の起床後記録（サンプル）

  set(patch) { this.setState(patch); }

  /* 表示中の日付まわりの学年ぶんサンプルを生成して entries に混ぜる（毎年くりかえし）。
     生成ずみの学年はスキップするので何度呼んでも軽い。保存時は _sample を除外。 */
  ensureSample(centerStr) {
    if (!this.state.sampleMode) return;
    const ay = academicYearOf(centerStr || this.homeDateStr());
    const need = [];
    for (let y = ay - 1; y <= ay + 1; y++) if (!this._sampleYears.has(y)) need.push(y);
    if (!need.length) return;
    let add = [], addColl = [];
    need.forEach(y => {
      const { entries, diary, fav, collected, balanceByDay, wakeByDay } = buildAcademicYear(y, { cycleOn: this.state.sampleCycleOn });
      add = add.concat(entries);
      addColl = addColl.concat(collected || []);
      Object.assign(this._sampleDiary, diary);
      Object.assign(this._sampleFav, fav);
      Object.assign(this._sampleBalance, balanceByDay || {});
      Object.assign(this._sampleWake, wakeByDay || {});
      this._sampleYears.add(y);
    });
    // 関数型: 読込時の advancePlans 等のバッチ更新と競合しても最新の entries に足す
    // サンプルを入れる前に作ったシャカの山は少ないので、その形は保存せずにサンプル込みで作り直す
    // （保存すると、振ったあとの形が少ない山の形で上書きされ、リロードのたびに山が変わる）
    this.setState(prev => ({ entries: [...prev.entries, ...add], collected: [...(prev.collected || []), ...addColl] }), () => {
      if (this.engine && this.isShakaView() && this.state.dayOffset === 0) { this._skipPileSave = true; this.rebuildPhysics(); }
    });
  }
  clearSample() {
    this._sampleYears = new Set(); this._sampleDiary = {}; this._sampleFav = {}; this._sampleBalance = {}; this._sampleWake = {}; this._pileLayout = null;
    this.set({ entries: this.state.entries.filter(e => !e._sample), collected: (this.state.collected || []).filter(c => !c._sample) });
  }
  regenSample() { // 生理オン/オフの切替時など、作り直し
    const entries = this.state.entries.filter(e => !e._sample);
    const collected = (this.state.collected || []).filter(c => !c._sample);
    this._sampleYears = new Set(); this._sampleDiary = {}; this._sampleFav = {}; this._sampleBalance = {}; this._sampleWake = {}; this._pileLayout = null;
    this.set({ entries, collected });
    setTimeout(() => this.ensureSample(this.homeDateStr()), 0);
  }
  toggleSample = () => {
    const on = !this.state.sampleMode;
    const prefs = { ...(this.state.prefs || {}), sampleMode: on, sampleCycleOn: this.state.sampleCycleOn };
    if (on) { this.set({ sampleMode: true, prefs }); setTimeout(() => this.ensureSample(this.homeDateStr()), 0); }
    else { this.set({ sampleMode: false, prefs }); setTimeout(() => this.clearSample(), 0); }
    this.save();
  };
  toggleSampleCycle = () => {
    const on = !this.state.sampleCycleOn;
    const prefs = { ...(this.state.prefs || {}), sampleMode: this.state.sampleMode, sampleCycleOn: on };
    this.set({ sampleCycleOn: on, prefs });
    if (this.state.sampleMode) setTimeout(() => this.regenSample(), 0);
    this.save();
  };
  restoreSampleMode(data, defaultOn = false) {
    const p = (data && data.prefs) || {};
    // 未設定なら defaultOn（ゲストは true=最初からペルソナ1年表示）。明示 false は尊重
    const on = p.sampleMode === undefined ? defaultOn : p.sampleMode;
    if (!on) return;
    this.set({ sampleMode: true, sampleCycleOn: p.sampleCycleOn !== false });
    // advancePlans/sweepExpiredBuffs（読込直後の setState）が流れたあとに注入する
    setTimeout(() => this.ensureSample(this.homeDateStr()), 150);
  }

  /* ================= persistence / auth ================= */
  dataState() {
    const s = this.state;
    return {
      entries: s.entries, tasks: s.tasks, collected: s.collected, collectedSeen: s.collectedSeen,
      templates: s.templates, sortMode: s.sortMode, consumed: s.consumed, sampleDay: s.sampleDay,
      customCats: s.customCats, customPlans: s.customPlans, customActions: s.customActions,
      customItems: s.customItems,
      prefs: s.prefs, actGoals: s.actGoals, actReps: s.actReps, actFreq: s.actFreq, research: s.research, actEdits: s.actEdits, slotHours: s.slotHours, hiddenCats: s.hiddenCats, hiddenActs: s.hiddenActs,
      onboardDone: s.onboardDone, profile: s.profile, lastMins: s.lastMins, activeBuffs: s.activeBuffs, buffLog: s.buffLog, cycle: s.cycle, lastBuffCheck: s.lastBuffCheck, wakeLog: s.wakeLog, bedLog: s.bedLog, mainScreen: s.mainScreen, screenTime: s.screenTime,
      bodyFatCoef: s.bodyFatCoef, mindFatCoef: s.mindFatCoef,
      bodyRecCoef: s.bodyRecCoef, mindRecCoef: s.mindRecCoef,
      calibLog: s.calibLog, actCal: s.actCal, calibUndo: s.calibUndo, calibAnchor: s.calibAnchor,
      bookFav: s.bookFav, bookDiary: s.bookDiary, weekGoals: s.weekGoals, weekGoalActs: s.weekGoalActs, weekReports: s.weekReports,
      trashedPlans: s.trashedPlans, purgedPlanIds: s.purgedPlanIds,
      purgedTaskIds: s.purgedTaskIds,
    };
  }
  save() {
    if (this.state.tutorial) return; // チュートリアル中はサンプルデータを保存しない
    // set() 直後に呼ばれるため、反映後の state で保存する
    setTimeout(() => {
      const data = this.dataState();
      if (this.state.user) { cloudSave(data); this.researchSync(); }
      else { try { localStorage.setItem('shaka_guest', JSON.stringify(serialize(data))); } catch (e) { /* ignore */ } }
    }, 0);
  }
  /* ゲスト用サンプル: 大学生の1日。毎日その日の日付で作り直す（いつ開いても同じ1日が見える） */
  guestSamples() {
    const t = todayStr();
    const S = (from, to, title, glyph, min, delta, slot) => ({
      from, to, title, act: guessAct(title), mood: '🙂', delta, exp: false,
      date: t, glyph, min, slot, sample: true,
    });
    return [
      S('07:40', '08:10', '電車', '🚃', 30, 5, 'asa'),
      S('09:00', '10:30', '講義（聞く中心）', '📖', 90, 11, 'am'),
      S('10:40', '11:40', '自習', '📚', 60, 9, 'am'),
      S('13:00', '14:00', 'レポート・課題', '📝', 60, 9, 'pm'),
      S('14:10', '15:10', 'グループワーク', '👥', 60, 10, 'pm'),
      S('17:30', '20:30', 'バイト接客', '🙋', 180, 39, 'yoru'),
      S('21:00', '21:30', '電車', '🚃', 30, 5, 'yoru'),
      S('21:40', '22:40', 'ゲーム', '🎮', 60, -7, 'yoru'),
    ];
  }
  /* 日付が変わっていたらサンプルを今日ぶんに作り直す（当日中の編集は保持＝旧本番と同じ） */
  refreshGuestSamples(data) {
    const t = todayStr();
    // ゲストは標準でペルソナ1年サンプル。明示的に OFF にしたときだけ旧「今日1日」サンプルを出す
    const personaOn = !(data.prefs && data.prefs.sampleMode === false);
    if (personaOn) {
      const kept = (data.entries || []).filter(e => !e.sample);
      return { data: { ...data, entries: kept, sampleDay: t }, changed: (kept.length !== (data.entries || []).length) };
    }
    if (data.sampleDay === t) return { data, changed: false };
    const removed = (data.entries || []).filter(e => e.sample);
    const kept = (data.entries || []).filter(e => !e.sample);
    // 消えるサンプルの正の疲労ぶんは consumed からも引く（翌日のサンプルが埋もれないように）
    const removedPos = removed.reduce((a, e) => a + (e.delta > 0 && !e.exp ? (e.planned ? (e.dropped || 0) : e.delta) : 0), 0);
    return {
      data: {
        ...data,
        entries: sortEntries([...kept, ...this.guestSamples()]),
        consumed: Math.max(0, (data.consumed || 0) - removedPos),
        sampleDay: t,
      },
      changed: true,
    };
  }
  /* 1日の区切りの不具合で、日付がずれて保存された記録を直す（何度実行しても同じ結果）
     - 起床の記録が「今日（カレンダー）」より先の日付 → 今日に戻す（時刻はそのまま）
     - その日の起床より前に押された就寝 → 前の日の就寝（前の日に就寝がなければ）
     - 不具合のあいだに「今日より先の日付」で入った記録（予定ではないもの・起床の調整）→ 今日に戻す */
  repairDayCut(dd) {
    const cal = calendarTodayStr();
    let changed = false;
    const shift = (ts, from, to) => ts + (strToDate(to) - strToDate(from));
    const wakeLog = (dd.wakeLog || []).map(w => {
      if (w.date > cal) { changed = true; return { ...w, date: cal, ts: w.ts ? shift(w.ts, w.date, cal) : w.ts }; }
      return w;
    });
    let bedLog = [...(dd.bedLog || [])];
    let badFrom = null;
    bedLog = bedLog.map(b => {
      const w = wakeLog.find(x => x.date === b.date);
      const prev = shiftDate(b.date, -1);
      if (w && b.ts && w.ts && b.ts < w.ts && !bedLog.some(x => x.date === prev)) {
        changed = true; badFrom = badFrom == null ? b.ts : Math.min(badFrom, b.ts);
        return { ...b, date: prev };
      }
      return b;
    });
    const gidTs = (g) => { const n = g && /^g[0-9a-z]+$/.test(g) ? parseInt(g.slice(1), 36) : NaN; return isNaN(n) ? null : n; };
    // 昼間に押された就寝（前の日の分のつもり）: 前の日に就寝がなければ前の日へ
    bedLog = bedLog.map(b => {
      const prev = shiftDate(b.date, -1);
      if (b.ts && b.ts < hmToTsOn(b.date, '18:00') && dateToStr(new Date(b.ts)) === b.date && !b.late && !bedLog.some(x => x.date === prev)) {
        changed = true; badFrom = badFrom == null ? b.ts : Math.min(badFrom, b.ts);
        return { ...b, date: prev };
      }
      return b;
    });
    // 今日より先の日付なのに予定になっていない記録は、日付がずれて入ったもの（正しくは先の日付は予定になる）→ 今日へ
    const entries = (dd.entries || []).map(e => {
      if (!(e.date > cal) || e.planned || e.exp) return e;
      if (e.wakeAdd || gidTs(e.gid) != null) { changed = true; return { ...e, date: cal }; }
      return e;
    });
    // 終わりがまだ先なのに予定になっていない記録（日付がずれていたときに入れた予定）→ 予定にして時間どおりに降らせる
    const nowTs = Date.now();
    entries.forEach((e, i) => {
      if (e.planned || e.exp || e.wakeAdd || e.needsSetup || !e.delta || !e.from || !e.to || !e.gid) return;
      if (entryEndTs(e) > nowTs && entryStartTs(e) < entryEndTs(e)) { changed = true; entries[i] = { ...e, planned: true, dropped: planUnitsDue(e, nowTs) }; }
    });
    return { data: changed ? { ...dd, wakeLog, bedLog, entries } : dd, changed };
  }
  loadGuest() {
    let g = null;
    try { const s = localStorage.getItem('shaka_guest'); if (s) g = JSON.parse(s); } catch (e) { /* ignore */ }
    const fixed = this.repairDayCut(deserialize(g));
    const { data, changed: ch0 } = this.refreshGuestSamples(fixed.data);
    const changed = ch0 || fixed.changed;
    this.set({ ...data, booted: true, screen: data.mainScreen || 'shaka' });
    if (changed) { this._pileLayout = null; this.save(); }
    // 直前（ログイン中）の物理エンジン・山を捨てて、ゲストのデータで組み直す（振った形はゲストの保存分を使う）
    this.stopPhysics(); this._pileLayout = this.readPileLayout(null);
    this.restoreSampleMode(data, true); // ゲストは標準でペルソナ1年サンプルを表示
    setTimeout(() => this.advancePlans(), 0); // アプリを閉じている間に進んだ予定をキャッチアップ
    setTimeout(() => this.sweepExpiredBuffs(), 0);
    // オンボーディングは「初めてログインした人」だけ（loadCloud）。ゲストには出さない。
    // 記録のないゲストは操作チュートリアルだけ。ログアウトで戻ってきた同一セッションでは出さない（起動時の1回だけ判定）
    if (!this._autoTutChecked) {
      this._autoTutChecked = true;
      // 「自分の記録」がある人にはチュートリアルを出さない。ペルソナ表示中(標準)は“自分の記録”ではないので数えない
      const hasData = (data.entries || []).some(e => !e.sample)
        || (data.collected && data.collected.length > 0);
      if (!hasData) setTimeout(() => { if (!this.state.tutorial && !this.state.user) this.startTutorial(); }, 400);
    }
  }
  // soft: ほかの端末の新しい記録を読み込み直すとき（いまの画面・見ている日はそのまま）
  async loadCloud(soft) {
    try {
      const data = await loadUserData();
      // 実験番号でログインした人は、その番号で研究への協力を自動で始める（まだなら）
      const code = codeOfEmail(auth.currentUser && auth.currentUser.email);
      // （ほかの番号に変えた人は、ログインの番号に戻さない）
      if (code) setTimeout(() => { const r = this.state.research; if ((r && (r.prev || []).includes(code)) || (r && r.code && r.code !== code)) return; if (!r || !r.on || r.code !== code) this.joinResearch(code).then(err => { if (err) this.toast(err); }); }, 1500);
      // ゲストの山の散らばりを持ち込まない
      this._pileLayout = null;
      // オンボ判定は「読み込んだデータ」で行う（this.set は非同期で this.state に即反映されないため）
      let onboardDone, hadData = false;
      // 読み込み直し（soft）のとき、まだクラウドに届いていない記録があれば、置きかえずにまぜる（置きかえると、その記録が消える）
      if (soft && data && hasUnsaved()) { this.mergeRemote(data); return; }
      if (data) {
        const fixed = this.repairDayCut(deserialize(data)), dd = fixed.data;
        if (fixed.changed) setTimeout(() => this.save(), 500);
        this.set(soft ? { ...dd, booted: true } : { ...dd, booted: true, screen: dd.mainScreen || 'shaka', dayOffset: 0 });
        onboardDone = dd.onboardDone;
        hadData = (dd.entries || []).some(e => !e.sample && !e._sample) || (dd.collected || []).length > 0;
        this.restoreSampleMode(dd);
        // 前回、クラウドに届く前にアプリが閉じた記録があれば、まぜて保存しなおす
        const bk = !soft && takeUnsavedBackup();
        if (bk) setTimeout(() => this.mergeRemote(bk), 300); // 控えは届いたら消すので、残っていれば届いていない
      } else {
        // 新規ユーザー（初めての登録）: ゲストのデータ（サンプル含む）は引き継がず、まっさらで開始
        this.set({ ...freshState(), booted: true, screen: 'shaka', dayOffset: 0 });
        this.save();
        onboardDone = false;
      }
      // ログイン前（ゲスト）の物理エンジン・山を必ず捨てて、このユーザーのデータで組み直す。
      // 残したままだと前の山が居座って「ぎっちぎち」になる（再起動で直る症状の原因）。
      // 振った形は、このユーザーの端末に保存した分を使う（毎回捨てると、リロードのたびに山の形が変わる）
      this.stopPhysics(); this._pileLayout = this.readPileLayout(auth.currentUser && auth.currentUser.uid);
      setTimeout(() => this.advancePlans(), 0);
      // カレンダーアプリ(my-schedule-app)の予定を自動取り込み（ログイン時＋以後5分ごと）
      setTimeout(() => this.syncScheduleApp(), 400);
      clearInterval(this._schedT);
      this._schedT = setInterval(() => this.syncScheduleApp(), 5 * 60 * 1000);
      // オンボーディングは初めてログインした人（クラウドにまだデータがない）だけ。
      // → オンボ後に操作チュートリアルも出す（記録がまだ無いユーザーのみ）
      if (!data && !onboardDone) {
        this._tutorialAfterOnboard = !hadData;
        setTimeout(() => this.set({ screen: 'onboard', obStep: 1, obSel: {} }), 200);
      }
    } catch (err) {
      console.warn('[kamepace] load failed', err);
      this.set({ booted: true });
    }
  }

  /* ================= derived: entries → slots ================= */
  homeDateStr() { return this.state.homeDate || todayStr(); }
  _homeDay(day) { return day === todayStr() ? null : day; }
  todayEntries() { const t = this.homeDateStr(); return sortEntries(this.state.entries).filter(e => e.date === t && !e.exp && !e.wakeAdd); }
  slotRecords() {
    const out = { asa: [], am: [], pm: [], yoru: [] };
    const t = this.homeDateStr();
    // 編集用に state.entries 内のインデックスを添えて、from 順で各スロットへ
    const rows = this.state.entries
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => e.date === t && !e.exp && !e.wakeAdd)
      .sort((a, b) => (a.e.from || '').localeCompare(b.e.from || ''));
    rows.forEach(({ e, i }) => {
      const sid = this.slotOf(e);
      const r = entryToRecord(e);
      r._i = i;
      (out[sid] || out.yoru).push(r);
    });
    return out;
  }
  /* 枠のじかん（マイページで変更可・同期） */
  slotHoursArr() {
    const h = this.state.slotHours;
    return (Array.isArray(h) && h.length === 4) ? h : DEFAULT_SLOT_HOURS;
  }
  slotDefs() {
    const h = this.slotHoursArr();
    return SLOTS.map((s, i) => ({
      ...s,
      fromH: h[i],
      toH: i < 3 ? h[i + 1] : h[0] + 24,
      base: pad2(Math.min(h[i] + 1, 23)) + ':00', // 通常記録の配置基準＝枠開始+1h
    }));
  }
  slotDef(id) { const d = this.slotDefs(); return d.find(s => s.id === id) || d[0]; }
  slotOf(e) { return e.slot || slotOfEntry(e, this.slotHoursArr()); }
  slotNow() { const h = Math.floor((Date.now() - hmToTsOn(todayStr(), '00:00')) / 3600000); return h >= 24 ? 'yoru' : slotForNow(this.slotHoursArr()); } // 0時過ぎ（就寝前）は前日の夜
  /* スロット基準時刻＋累積分 → "HH:MM"（通常記録の配置。CLAUDE.md §G） */
  slotHm(slot, offsetMin) {
    const [bh, bm] = slot.base.split(':').map(Number);
    let t = bh * 60 + bm + offsetMin; t = ((t % 1440) + 1440) % 1440;
    return pad2(Math.floor(t / 60)) + ':' + pad2(t % 60);
  }
  slotUsedMin(slotId) {
    return this.todayEntries()
      .filter(e => this.slotOf(e) === slotId && !e.planned)
      .reduce((a, e) => a + entryMin(e), 0);
  }
  /* 日付ナビ */
  homePrevDay = () => { const day = shiftDate(this.homeDateStr(), -1); if (this.state.sampleMode) this._pileLayout = null; this.set({ homeDate: this._homeDay(day) }); this.ensureSample(day); };
  homeNextDay = () => { const day = shiftDate(this.homeDateStr(), 1); if (this.state.sampleMode) this._pileLayout = null; this.set({ homeDate: this._homeDay(day) }); this.ensureSample(day); };
  setHomeDate = (e) => { const v = e.target.value; if (v) { if (this.state.sampleMode) this._pileLayout = null; this.set({ homeDate: v }); this.ensureSample(v); } };
  goToday = () => { if (this.state.sampleMode) this._pileLayout = null; this.set({ homeDate: null }); };
  // 時刻は「今日（1日の区切りは就寝 or 朝5時）」の 00:00 起点。0時を過ぎても就寝前なら 24:30 のように 24 以上
  hmToTs(hm) { return hmToTsOn(todayStr(), hm); }
  tsToHm(ts) { return tsToHmOn(todayStr(), ts); }
  /* 所要時間モードの「全体」: 何時から何時まで（何もしなければ、記録のときに並ぶ時刻をそのまま見せる）。
     durRange を入れたら、その時間の中で配分して開始から順にならべる */
  durDefaultFrom(totalMin) {
    const st = this.state;
    const isEdit = st.confirmOrigin === 'edit' && Array.isArray(st.editIdxs);
    const editSet = isEdit ? new Set(st.editIdxs) : null;
    const baseEntries = editSet ? st.entries.filter((_, i) => !editSet.has(i)) : st.entries;
    const slotId = st.slotId || this.slotNow();
    const slot = this.slotDef(slotId);
    let recDate = st.recordDate || this.homeDateStr();
    if (isEdit && st.editIdxs.length) { const oe = st.entries[st.editIdxs[0]]; if (oe && oe.date) recDate = oe.date; }
    const isToday = recDate === todayStr();
    const nowMin = Math.floor(Date.now() / 60000) * 60000;
    const nowSlot = this.slotNow();
    const anchorSlotOk = st.anchorEnd ? this.slotOf({ from: st.anchorEnd }) === slotId : nowSlot === slotId;
    const anchor = (!isEdit && isToday && !st.anchorEnd && anchorSlotOk) ? st.confirmAnchor : null;
    const endAnchor = (!isEdit && isToday && anchorSlotOk)
      ? (st.anchorEnd ? hmToTsOn(recDate, st.anchorEnd) : (anchor === 'end' || (!anchor && slotId === nowSlot) ? nowMin : null)) : null;
    if (isEdit) {
      const editOrig = st.editIdxs.map(i => st.entries[i]).filter(e => e && e.from).sort((a, b) => a.from.localeCompare(b.from))[0];
      const editSlots = st.editIdxs.map(i => st.entries[i]).filter(Boolean).map(e => this.slotOf(e));
      if (editOrig && editSlots.includes(slotId)) return editOrig.from;
    }
    if (anchor === 'start') return this.tsToHm(nowMin);
    if (endAnchor != null) return this.tsToHm(endAnchor - totalMin * 60000);
    const off = baseEntries.filter(e => e.date === recDate && !e.exp && !e.planned && this.slotOf(e) === slotId).reduce((a, e) => a + entryMin(e), 0);
    return this.slotHm(slot, off);
  }
  durSpan(r) { let d = Math.round((this.hmToTs(r.to) - this.hmToTs(r.from)) / 60000); if (d <= 0) d += 1440; return Math.max(1, d); }
  setDurRange = (k, hm) => {
    if (!hm) return;
    const st = this.state;
    const cur = st.durRange || (() => { const t = st.searchTotalMin || ((st.searchCart || []).length * 30) || 30; const f = this.durDefaultFrom(t); return { from: f, to: this.addHm(f, t) }; })();
    const r = { ...cur, [k]: hm };
    this.set({ durRange: r, searchTotalMin: this.durSpan(r) });
  };
  timeSpanMin() { const s = this.hmToTs(this.state.startTime), t = this.hmToTs(this.state.endTime); const d = Math.round((t - s) / 60000); return d < 1 ? 1 : d; }

  /* ================= categories / plans / search pools ================= */
  allCats() {
    const extra = this.state.customItems || {};
    const ed = this.state.actEdits || {};
    // 行動の編集（名前・体・心・分）を上書き
    const apply = (it) => {
      const e = ed[it.id]; if (!e) return it;
      const recover = !!e.recover, sum = e.body + e.mind, est = Math.max(1, Math.round(sum * e.defMin / 60));
      return { ...it, name: e.name, body: e.body, mind: e.mind, defMin: e.defMin, recover, fh: recover ? -sum : sum, prevNames: e.prevNames || [], edited: true,
        last: '目安 ' + (recover ? '−' : '+') + est + '（' + this.fmtMin(e.defMin) + '）' };
    };
    const cats = [...CATS, ...(this.state.customCats || [])].map(c => {
      // 旧「課題・勉強」(study) は「勉強・学校」(school) にまとめた。そこへ追加した自作行動もこちらに出す
      const ex = c.id === 'school' ? [...(extra.school || []), ...(extra.study || [])] : extra[c.id];
      const items = ex && ex.length ? [...c.items, ...ex] : c.items;
      return { ...c, items: items.map(apply) };
    });
    // 行動の編集でカテゴリを変えたもの（actEdits[id].cat）は、そのカテゴリへ移す（移し先がなくなっていたら元のまま）
    const ids = new Set(cats.map(c => c.id));
    const moved = {};
    const out = cats.map(c => ({ ...c, items: c.items.filter(it => {
      const to = ed[it.id] && ed[it.id].cat;
      if (!to || to === c.id || !ids.has(to)) return true;
      (moved[to] = moved[to] || []).push(it); return false;
    }) }));
    const placed = out.map(c => (moved[c.id] ? { ...c, items: [...c.items, ...moved[c.id]] } : c)).map(c => ({ ...c, items: c.items.map(it => ({ ...it, homeCat: c.id })) }));
    // ほかのカテゴリにも入れた行動（actEdits[id].also）: 同じ行動を、そのカテゴリにも並べる（alsoIn＝コピー。allItems では数えない）
    const extraIn = {};
    placed.forEach(c => c.items.forEach(it => {
      ((ed[it.id] && ed[it.id].also) || []).forEach(to => { if (to !== c.id && ids.has(to)) (extraIn[to] = extraIn[to] || []).push({ ...it, alsoIn: true }); });
    }));
    return placed.map(c => (extraIn[c.id] ? { ...c, items: [...c.items, ...extraIn[c.id].filter(x => !c.items.some(y => y.id === x.id))] } : c));
  }
  /* 行動の編集の初期値: 標準時間ぶんの 体・心（回復はマイナス）と分 */
  actEditVals(it) {
    const min = it.defMin || 30, sg = it.fh < 0 ? -1 : 1;
    const b = typeof it.body === 'number' ? it.body : Math.abs(it.fh) / 2, m = typeof it.mind === 'number' ? it.mind : Math.abs(it.fh) / 2;
    return { name: it.name, body: Math.round(sg * b * min / 60), mind: Math.round(sg * m * min / 60), min };
  }
  /* 行動を編集: 体・心は「min 分あたり」の値（マイナス＝回復）。名前を変えたら、すき/きらい・頻度・目標も新しい名前へ移す */
  editAct = (id, v) => {
    const it = this.allItems().find(t => t.id === id); if (!it) return;
    const name = (v.name || '').trim() || it.name, min = Math.max(1, Math.round(v.min) || 30);
    const recover = (v.body + v.mind) < 0;
    const sgn = recover ? -1 : 1;
    const body = Math.max(0, sgn * v.body) * 60 / min, mind = Math.max(0, sgn * v.mind) * 60 / min;
    const old = it.name, ed = { ...(this.state.actEdits || {}) };
    const prevNames = [...new Set([...(it.prevNames || []), ...(name !== old ? [old] : [])])].filter(n => n !== name);
    const cat = v.cat || (ed[id] && ed[id].cat) || null;
    const also = (v.also || (ed[id] && ed[id].also) || []).filter(c => c && c !== (cat || it.homeCat)); // ほかにも入れるカテゴリ
    ed[id] = { name, body, mind, defMin: min, recover, prevNames, ...(cat ? { cat } : {}), ...(also.length ? { also } : {}) };
    const patch = { actEdits: ed };
    if (name !== old) {
      const mv = (obj) => { const o = { ...(obj || {}) }, a = normTitle(old), b = normTitle(name); if (o[a] != null && o[b] == null) { o[b] = o[a]; } delete o[a]; return o; };
      patch.prefs = mv(this.state.prefs); patch.actFreq = mv(this.state.actFreq); patch.actGoals = mv(this.state.actGoals); patch.actReps = mv(this.state.actReps);
    }
    this.set(patch); this.save();
    this.toast('「' + name + '」を保存しました');
  };
  resetAct = (id) => {
    const ed = { ...(this.state.actEdits || {}) }; delete ed[id];
    this.set({ actEdits: ed }); this.save();
  };
  allItems() {
    const out = [];
    this.allCats().forEach(c => c.items.forEach(it => { if (!it.alsoIn) out.push({ ...it, color: c.color, catId: c.id }); }));
    return out;
  }
  itemById(id) { return this.allItems().find(t => t.id === id); }
  allPlans() {
    const tplPlans = Object.entries(this.state.templates || {})
      .filter(([, t]) => t && Array.isArray(t.tasks) && t.tasks.length)
      .map(([key, t]) => ({ id: 'tpl:' + key, name: key, tasks: t.tasks }));
    // ゴミ箱の予定・完全削除した予定はリストに出さない
    const hidden = new Set([
      ...(this.state.trashedPlans || []).map(t => t.plan.id),
      ...(this.state.purgedPlanIds || []),
    ]);
    return [...PLANS, ...(this.state.customPlans || []), ...tplPlans].filter(p => !hidden.has(p.id));
  }
  planById(id) { return this.allPlans().find(p => p.id === id); }
  planMeta(p) {
    const min = p.tasks.reduce((a, t) => a + (t.min || 0), 0);
    const fat = p.tasks.reduce((a, t) => a + (t.fat || 0), 0);
    return { min, fat, minText: this.fmtMin(min), fatText: (fat >= 0 ? '+' + fat : '' + fat), metaText: p.tasks.length + '件 · ' + this.fmtMin(min) };
  }
  /* 非表示にした行動（名前で管理＝カテゴリ側の item と検索側の entry の両方に効く） */
  // オンボーディングの回答で出さない行動（男性には生理痛を出さない）
  profileExcl() { return new Set(((this.state.profile || {}).gender === '男性' ? ['生理痛'] : []).map(n => normTitle(n))); }
  hiddenActSet() { return new Set([...(this.state.hiddenActs || []).map(n => normTitle(n)), ...this.profileExcl()]); }
  searchPool() {
    const hidden = this.hiddenActSet();
    return SEARCH_DB.concat(this.state.customActions || []).filter(e => !hidden.has(normTitle(e.name)) && !REMOVED_NAMES.has(e.name));
  }
  /* 前回つかった時間（行動名ごとに学習）。あれば標準所要時間より優先 */
  lastMinOf(name) {
    const m = (this.state.lastMins || {})[normTitle(name)];
    return (typeof m === 'number' && m > 0) ? m : null;
  }
  initialMinOf(item) { return this.lastMinOf(item.name) || item.defMin || 30; }
  searchHits(kw) {
    const q = (kw || '').toLowerCase().trim();
    return this.searchPool().filter(e => e.name.toLowerCase().includes(q) || (e.kw || []).some(t => t.toLowerCase().includes(q) || q.includes(t.toLowerCase())));
  }
  searchDB(kw) { const h = this.searchHits(kw); return h.length ? h : [{ name: kw, glyph: '⭐', fh: 6, kw: [kw] }]; }

  /* ================= 強度チップ（あすけん分量入力相当） ================= */
  /* 強度チップは時間と独立な密度・心理系のみ（「長さ」「量」は時間で表す = v3） */
  intensityQuestions(item) {
    const kw = item.kw || []; const nm = item.name || '';
    const has = (t) => kw.includes(t) || nm.includes(t);
    if (has('通勤') || has('移動') || has('電車') || has('バス') || has('運転') || has('自転車')) {
      return [
        { key: 'crowd', label: '混み具合', opts: ['すいてた', 'ふつう', '混雑'], mult: [0.8, 1, 1.3] },
        { key: 'seat', label: '座れた？', opts: ['座れた', '立ち'], mult: [0.85, 1.15] },
      ];
    }
    if (has('仕事') || has('会議') || has('作業') || has('資料')) {
      return [
        { key: 'stress', label: '気疲れ', opts: ['少ない', 'ふつう', '多い'], mult: [0.85, 1, 1.25] },
      ];
    }
    if (has('育児') || has('子供')) return [{ key: 'mood', label: 'きげん', opts: ['ごきげん', 'ふつう', 'ぐずり'], mult: [0.85, 1, 1.3] }];
    if (has('運動')) return [{ key: 'intensity', label: '強度', opts: ['軽め', 'ふつう', 'ハード'], mult: [0.8, 1, 1.4] }];
    if (item.symptom) return [{ key: 'level', label: 'つらさ', opts: ['軽い', 'ふつう', '強い'], mult: [0.7, 1, 1.4] }];
    return [];
  }
  effFh(item) {
    const qs = this.intensityQuestions(item); let m = 1;
    (item.picks || []).forEach((p, idx) => { if (qs[idx] && qs[idx].mult[p] != null) m *= qs[idx].mult[p]; });
    // きつい・らく（行動ごとに永続。データのキーは前の好き嫌いのまま dislike/like）: きつい=疲れやすい×1.3 / らく=軽減×0.7。回復系は逆（らくな休憩ほどよく回復）
    const pref = (this.state.prefs || {})[normTitle(item.name)];
    if (pref) {
      const mult = item.fh >= 0 ? { dislike: 1.3, like: 0.7 } : { dislike: 0.7, like: 1.3 };
      if (mult[pref]) m *= mult[pref];
    }
    // 夜の申告から少しずつ合わせた、行動ごとの補正（calib.js）
    const cal = (this.state.actCal || {})[normTitle(item.name)];
    if (cal) m *= cal;
    // 体・心の2軸: 行動の（体, 心）固有値に軸別の個人係数×バフ・デバフを掛けて合算
    // 例) 接客(体5, 心8)・心の疲れやすさ×1.2 → 5×1.0 + 8×1.2 = 14.6/h
    const st = this.state;
    const recover = item.fh < 0;
    const bm = this.buffMult();
    const bc = recover ? (st.bodyRecCoef || 1) * bm.bodyRec : (st.bodyFatCoef || 1) * bm.bodyFat;
    const mc = recover ? (st.mindRecCoef || 1) * bm.mindRec : (st.mindFatCoef || 1) * bm.mindFat;
    let base;
    if (typeof item.body === 'number' && typeof item.mind === 'number') {
      base = (item.body * bc + item.mind * mc) * (recover ? -1 : 1);
    } else {
      // 2軸を持たない行動（旧データ・検索の新規登録など）は体・心半々とみなす
      base = item.fh * (bc + mc) / 2;
    }
    return base * m;
  }
  /* 行動選択画面に出す疲労の内訳: 標準時間(defMin)あたりの 体・心・合計。
     その人の疲れやすさ（体/心の係数・バフ）と、好き嫌い（pref を渡すと保存済みの値の代わりに使う）を掛けた値。 */
  actFatParts(item, pref) {
    const st = this.state, bm = this.buffMult();
    const recover = item.fh < 0;
    const bc = recover ? (st.bodyRecCoef || 1) * bm.bodyRec : (st.bodyFatCoef || 1) * bm.bodyFat;
    const mc = recover ? (st.mindRecCoef || 1) * bm.mindRec : (st.mindFatCoef || 1) * bm.mindFat;
    const p = pref !== undefined ? pref : (st.prefs || {})[normTitle(item.name)];
    const pm = p ? ({ dislike: recover ? 0.7 : 1.3, like: recover ? 1.3 : 0.7 }[p] || 1) : 1;
    const min = item.defMin || 30;
    const cal = (st.actCal || {})[normTitle(item.name)] || 1; // 行動ごとの補正（calib.js）
    let b, m;
    if (typeof item.body === 'number' && typeof item.mind === 'number') { const sg = recover ? -1 : 1; b = item.body * bc * sg; m = item.mind * mc * sg; }
    else { b = item.fh * bc / 2; m = item.fh * mc / 2; }
    const k = pm * cal * min / 60;
    const tot = (b + m) * k;
    return { body: Math.round(b * k), mind: Math.round(m * k), total: Math.round(tot) || (tot < 0 ? -1 : 1), min, minText: this.fmtMin(min) };
  }
  /* 行動の疲労/回復（分ぶん）。四捨五入で0になっても最低±1にする（記録する行動は必ず±1以上）。 */
  effFat(item, min) {
    const r = Math.round(this.effFh(item) * (min / 60));
    return r || (this.effFh(item) < 0 ? -1 : 1);
  }
  /* ===== 月経周期（cycle: {last, cycleLen, periodLen, preMult:{bodyFat,mindFat}, periodMult:{...}, preDays}） ===== */
  cyclePhase() {
    const c = this.state.cycle;
    if (!c || !c.enabled || !c.last) return null;
    const cycleLen = c.cycleLen || 28;
    const periodLen = c.periodLen || 5;
    const preDays = c.preDays || 4; // 生理前（PMS）とみなす日数
    const start = strToDate(c.last).getTime();
    const now = strToDate(todayStr()).getTime();
    let day = Math.floor((now - start) / 86400000) % cycleLen;
    if (day < 0) day += cycleLen;
    if (day < periodLen) return { phase: 'period', dayInPhase: day + 1 };
    if (day >= cycleLen - preDays) return { phase: 'pre', dayInPhase: day - (cycleLen - preDays) + 1 };
    return { phase: 'normal', dayInPhase: 0 };
  }
  cycleMult() {
    const out = { bodyFat: 1, mindFat: 1, bodyRec: 1, mindRec: 1 };
    const ph = this.cyclePhase();
    if (!ph) return out;
    const c = this.state.cycle;
    const m = ph.phase === 'period' ? (c.periodMult || {}) : ph.phase === 'pre' ? (c.preMult || {}) : {};
    Object.keys(out).forEach(k => { if (m[k]) out[k] *= m[k]; });
    return out;
  }

  /* バフ・デバフ（いまの調子）。要素は {id, title, until(YYYY-MM-DD|null), key}。
     旧形式（idの文字列）も受ける。期限切れは自動で無効 */
  buffEntries() {
    const t = todayStr();
    return (this.state.activeBuffs || [])
      .map(x => (typeof x === 'string' ? { id: x, title: null, until: null, key: 'none' } : x))
      .filter(x => x && x.id && (!x.until || x.until >= t));
  }
  /* 「予定」として数える記録か: 体調（症状・デバフで降ったぶん）・きもちのつぶやき・起床/就寝の調整は予定ではない */
  isPlanLike(e) { return !e.exp && !e.wakeAdd && !!e.title && !e.drip && !e.symptom && !e.autoSym && !e.event; }
  isDebuff(en) { const b = BUFFS.find(x => x.id === en.id); return b ? b.kind === 'debuff' : !!en.symptom; }
  /* 体調のデバフ: 起きているあいだ、そのアイコンを少しずつ降らせる（drip.js）。
     デバフごとに dripAt（ここまで降らせた時刻）を持ち、そこから起きていた時間×1時間あたりの個数ぶん、今日の「体調」の記録を増やす。
     1個に満たないうちは dripAt を進めない（保存を毎回しないため）。アプリを閉じていたぶんも、開いたときに最大24時間ぶん降る */
  dripDebuffs() {
    const st = this.state;
    if (!st.booted) return;
    const now = Date.now(), today = todayStr();
    const raw = (st.activeBuffs || []).map(x => (typeof x === 'string' ? { id: x } : x));
    const live = new Set(this.buffEntries().filter(en => this.isDebuff(en)).map(en => en.iid || en.id));
    if (!live.size) return;
    let spans = null, changed = false;
    let entries = st.entries;
    const drops = [];
    const activeBuffs = raw.map(en => {
      const key = en.iid || en.id;
      if (!live.has(key)) return en;
      // はじめて見るデバフ（時刻のない古いもの）は、いまから数えはじめる
      if (!en.dripAt && !en.since) { changed = true; return { ...en, dripAt: now }; }
      const from = Math.max(en.dripAt || en.since, now - 24 * 3600000);
      spans = spans || sleepSpans(st.wakeLog, st.bedLog, now - 3 * 86400000, now);
      const b = BUFFS.find(x => x.id === en.id) || {};
      const name = en.title || b.name || '体調';
      const rate = dripRate(en, b, st, (st.actCal || {})[normTitle(name)] || 1);
      const n = Math.floor(awakeMs(from, now, spans) / 3600000 * rate);
      if (n < 1) return en;
      const glyph = en.glyph || b.glyph || '🤒';
      const hm = this.tsToHm(now);
      const i = entries.findIndex(e => e.date === today && !e.exp && e.drip === key);
      if (i >= 0) entries = entries.map((e, k) => (k === i ? { ...e, delta: e.delta + n, to: hm, _new: true } : e));
      else entries = sortEntries([...entries, { ...baseEntry(name, n, today), glyph, min: 0, drip: key, ...(en.symId ? { symId: en.symId } : null), from: hm, to: hm, slot: this.slotOf({ from: hm }), _new: true }]);
      for (let k = 0; k < n; k++) drops.push(glyph);
      changed = true;
      return { ...en, dripAt: now };
    });
    if (!changed) return;
    this.set({ activeBuffs, entries });
    // 自動の変更: クラウドにほかの端末の新しい記録があれば、上書きせずに読み込み直す（そのあと改めて降る）
    if (st.user) setTimeout(() => cloudSavePassive(this.dataState(), () => this.loadCloud(true)), 0);
    else this.save();
    if (this.isShakaView(st) && drops.length) this.addFallingBodies(drops);
  }
  /* ホームのバッジに出す1つ: いちばん強いもの（つらさ／強さ 0軽い・1ふつう・2強い）。
     同じなら「いまの調子」で上にあるもの（体調 → デバフ → バフ、それぞれ並び順） */
  topBuffGlyph() {
    const rows = this.buffEntries().map((en, i) => {
      const bi = BUFFS.findIndex(b => b.id === en.id), b = BUFFS[bi] || {};
      const lv = en.level != null ? en.level : en.lv != null ? en.lv : 1;
      const order = en.symptom ? i : 1000 + (b.kind === 'buff' ? 1000 : 0) + bi;
      return { glyph: en.glyph || b.glyph, lv, order };
    }).filter(r => r.glyph);
    rows.sort((a, b) => b.lv - a.lv || a.order - b.order);
    return rows.length ? rows[0].glyph : null;
  }
  buffMult() {
    const out = { bodyFat: 1, mindFat: 1, bodyRec: 1, mindRec: 1 };
    this.buffEntries().forEach(en => {
      if (this.isDebuff(en)) return; // 体調のデバフは倍率ではなく、アイコンが降る（dripDebuffs）
      const m = en.mult || (BUFFS.find(x => x.id === en.id) || {}).mult;
      // 強さ（lv: 0軽い・1ふつう・2強い）で効き目を弱める／強める
      const sc = en.lv == null || en.mult ? 1 : [0.5, 1, 1.6][en.lv] || 1;
      if (m) Object.keys(out).forEach(k => { if (m[k]) out[k] *= 1 + (m[k] - 1) * sc; });
    });
    const cm = this.cycleMult();
    Object.keys(out).forEach(k => { out[k] *= cm[k]; });
    return out;
  }
  BUFF_PERIODS = [
    { key: 'today', label: 'きょうだけ', days: 0 },
    { key: 'd3', label: '3日間', days: 2 },
    { key: 'd7', label: '1週間', days: 6 },
    { key: 'd14', label: '2週間', days: 13 },
    { key: 'none', label: 'ずっと', days: null },
  ];
  toggleBuff = (id) => {
    const cur = this.buffEntries();
    const insts = cur.filter(x => x.id === id);
    if (insts.length) {
      // オフ = そのプリセットのインスタンスを全部まとめて履歴へ
      let log = this.state.buffLog || [];
      insts.forEach(en => { log = this.pushBuffLog(en, todayStr(), log); });
      this.set({ activeBuffs: cur.filter(x => x.id !== id), buffLog: log });
      this.save();
    } else {
      this.openBuffCfg(id); // ONにするときはタイトル・期間を設定
    }
  };
  // 既にオンでも「同じバフ・デバフをもう1つ」追加できる（重複＝効果が重なる）
  addBuffInstance = (id) => this.openBuffCfg(id, null);
  removeBuffInstance = (iid) => {
    const cur = this.buffEntries();
    const en = cur.find(x => x.iid === iid);
    this.set({ activeBuffs: cur.filter(x => x.iid !== iid), buffLog: en ? this.pushBuffLog(en, todayStr()) : this.state.buffLog });
    this.save();
  };
  /* 履歴へ確定。同じ iid（無ければ id+from）の既存ログは更新（重複防止）。base を渡せば連続適用できる */
  pushBuffLog(en, end, base) {
    const key = en.iid || (en.id + '|' + (en.from || ''));
    const log = (base || this.state.buffLog || []).filter(l => (l.iid || (l.id + '|' + (l.from || ''))) !== key);
    return [...log, { id: en.id, iid: en.iid, title: en.title, from: en.from || todayStr(), end, key: en.key }];
  }
  /* 期限切れになったバフを履歴へ移す（起動時に1回） */
  sweepExpiredBuffs() {
    const t = todayStr();
    const raw = (this.state.activeBuffs || []).map(x => (typeof x === 'string' ? { id: x, title: null, until: null, key: 'none' } : x));
    const expired = raw.filter(x => x && x.until && x.until < t);
    if (!expired.length) return;
    let log = this.state.buffLog || [];
    expired.forEach(en => { log = [...log.filter(l => !(l.id === en.id && l.from === en.from)), { id: en.id, title: en.title, from: en.from || en.until, end: en.until, key: en.key }]; });
    this.set({ activeBuffs: raw.filter(x => !(x.until && x.until < t)), buffLog: log });
    this.save();
  }
  openBuffCfg = (id, iid = null) => {
    const b = BUFFS.find(x => x.id === id);
    const existing = iid ? this.buffEntries().find(x => x.iid === iid) : null;
    this.set({
      buffCfgId: id, buffCfgIid: iid,
      buffCfgTitle: (existing && existing.title) || (b ? b.name : ''),
      buffCfgKey: (existing && existing.key) || 'none',
    });
  };
  closeBuffCfg = () => this.set({ buffCfgId: null, buffCfgIid: null });
  onBuffCfgTitle = (e) => this.set({ buffCfgTitle: e.target.value });
  pickBuffCfgKey = (key) => this.set({ buffCfgKey: key });
  saveBuffCfg = () => {
    const id = this.state.buffCfgId;
    if (!id) return;
    const period = this.BUFF_PERIODS.find(pp => pp.key === this.state.buffCfgKey) || this.BUFF_PERIODS[4];
    const until = period.days == null ? null : shiftDate(todayStr(), period.days);
    const b = BUFFS.find(x => x.id === id);
    const title = (this.state.buffCfgTitle || '').trim() || (b ? b.name : '');
    const iid = this.state.buffCfgIid;
    const cur = this.buffEntries();
    const prev = iid ? cur.find(x => x.iid === iid) : null;
    const entry = { id, iid: iid || ('bf' + Date.now() + Math.floor(Math.random() * 1000)), title, until, key: period.key, from: (prev && prev.from) || todayStr(), since: (prev && (prev.since || prev.dripAt)) || Date.now(), ...(prev && prev.dripAt ? { dripAt: prev.dripAt } : null) };
    // 編集ならそのインスタンスを差し替え、新規なら他を全部残して追加（＝同じ種類を重複できる）
    const rest = iid ? cur.filter(x => x.iid !== iid) : cur;
    this.set({ activeBuffs: [...rest, entry], buffCfgId: null, buffCfgIid: null });
    this.save();
  };
  /* いこいさんの声かけ: 体調（いまの調子の症状）・きもちに合わせたひとこと。いこいさん編集で変えられる */
  careLine(symId, moodId) {
    const pick = (k) => { const a = Ikoi.lines(k).filter(Boolean); return a.length ? a[Math.floor(Math.random() * a.length)] : ''; };
    return (symId && pick('CARE_' + symId.replace('sym:', ''))) || (moodId && pick('CARE_MOOD_' + moodId)) || '';
  }
  // いま付いている体調（症状）のうち、いちばん強いもの
  topSymptom() {
    const syms = this.buffEntries().filter(x => (x.id || '').startsWith('sym:'));
    return syms.length ? syms.reduce((a, b) => ((b.lv != null ? b.lv : 1) >= (a.lv != null ? a.lv : 1) ? b : a)) : null;
  }
  /* 記録画面（起床・就寝・つぶやき）の詳細から、いまの調子（バフ・デバフ）を強さつきでオン/オフ。lv=null でオフ */
  setBuffLevel = (id, lv) => {
    const cur = this.buffEntries();
    const insts = cur.filter(x => x.id === id);
    let log = this.state.buffLog || [];
    if (lv == null) {
      insts.forEach(en => { log = this.pushBuffLog(en, todayStr(), log); });
      this.set({ activeBuffs: cur.filter(x => x.id !== id), buffLog: log, buffTouched: true });
    } else {
      const b = BUFFS.find(x => x.id === id);
      const prev = insts[0];
      // 強さを変えたら、つぶやき由来の mult は外す（undefined を入れると保存そのものが失敗するので、項目ごと消す）
      const entry = prev ? (({ mult, ...rest }) => ({ ...rest, lv }))(prev) : { id, iid: 'bf' + Date.now() + Math.floor(Math.random() * 1000), title: b ? b.name : '', until: null, key: 'none', from: todayStr(), since: Date.now(), lv };
      // つぶやき中に選んだ体調は、そのつぶやきのアイコン・いこいさんの声かけに使う
      const tw = this.state.moodOpen && id.startsWith('sym:') ? { tweetSyms: [...(this.state.tweetSyms || []).filter(x => x !== id), id] } : {};
      this.set({ activeBuffs: [...cur.filter(x => x.id !== id), entry], buffTouched: true, ...tw });
    }
    this.save();
  };
  // 体調（body）・心の調子（mind）の詳細に出す調子
  BUFF_GROUPS = {
    sym: BUFFS.filter(b => b.sym).map(b => b.id),
    body: [...BUFFS.filter(b => b.sym).map(b => b.id), 'sick', 'sleepless', 'injury', 'weather', 'good'],
    mind: ['mental', 'holiday', 'weather', 'good'],
    other: ['sick', 'mental', 'sleepless', 'injury', 'weather', 'good', 'holiday'],
  };
  buffRows(group) {
    const cur = this.buffEntries();
    const excl = this.profileExcl();
    return (this.BUFF_GROUPS[group] || []).filter(id => {
      const b = BUFFS.find(x => x.id === id) || {};
      if (excl.has(normTitle(b.name || ''))) return false; // 男性には生理痛を出さない
      return !b.legacy || cur.some(x => x.id === id); // 「体調がわるい」は付いているときだけ（外せるように）
    }).map(id => {
      const b = BUFFS.find(x => x.id === id) || {};
      const en = cur.find(x => x.id === id);
      return { id, glyph: b.glyph, name: b.name, kind: b.kind, lv: en ? (en.lv != null ? en.lv : 1) : null, onSet: (lv) => this.setBuffLevel(id, lv) };
    });
  }

  /* ===== きもち・できごと ===== */
  // 💬 きもち・できごと・体調（つぶやき）: きもちを選ばなくてもOK。アイコンは気分の顔5種から。体調・心の調子・体温も
  openMood = () => this.set({ buffTouched: false, tweetSyms: [], moodOpen: true, moodId: null, moodStrength: 'b', moodNote: '', moodFace: '🙂', moodCond: null, moodMind: null, moodTemp: '', moodAt: this.tsToHm(Date.now()), moodSym: null, moodSymLv: 1 });
  closeMood = () => this.set({ moodOpen: false, moodEditIdx: null });
  // つぶやきの編集: 入れた内容で開き、記録で置きかえる
  openMoodEdit = (i) => {
    const e = this.state.entries[i]; if (!e) return;
    const m = MOODS.find(x => x.name === e.moodLabel);
    this.set({ moodOpen: true, moodEditIdx: i, moodId: m ? m.id : null, moodStrength: 'b', moodNote: e.note || '', moodFace: m ? '🙂' : (e.glyph || '🙂'),
      moodCond: e.cond != null ? e.cond : null, moodMind: e.mindCond != null ? e.mindCond : null, moodTemp: e.temp != null ? String(e.temp) : '', moodAt: e.from || '', moodSym: e.symId || null, moodSymLv: e.level != null ? e.level : 1 });
  };
  pickMood = (id) => this.set({ moodId: this.state.moodId === id ? null : id });
  pickMoodStrength = (key) => this.set({ moodStrength: key });
  onMoodNote = (e) => this.set({ moodNote: e.target.value });
  commitMood = () => {
    const st0 = this.state;
    const mood = MOODS.find(m => m.id === st0.moodId) || null;
    const temp = parseFloat(String(st0.moodTemp || '').replace(',', '.'));
    const symIt = st0.moodSym ? this.allItems().find(t => t.id === st0.moodSym) : null;
    if (!mood && !symIt && !(st0.tweetSyms || []).length && !(st0.moodNote || '').trim() && st0.moodCond == null && st0.moodMind == null && isNaN(temp)) return;
    const base = (MOOD_STRENGTHS.find(x => x.key === this.state.moodStrength) || MOOD_STRENGTHS[1]).v;
    const recover = !!mood && mood.kind === 'good';
    const isBody = !!mood && mood.axis === 'body'; // あつい・さむい＝体、きもち＝心
    const bm = this.buffMult();
    // 体/心それぞれの個人係数×バフ×周期を掛ける
    const coef = recover
      ? (isBody ? (this.state.bodyRecCoef || 1) * bm.bodyRec : (this.state.mindRecCoef || 1) * bm.mindRec)
      : (isBody ? (this.state.bodyFatCoef || 1) * bm.bodyFat : (this.state.mindFatCoef || 1) * bm.mindFat);
    const val = Math.max(1, Math.round(base * coef));
    const delta = !mood ? 0 : recover ? -val : val; // きもちを選ばないつぶやきは疲労に関係しない
    const recDate = this.homeDateStr();
    const slotId = this.state.slotId || this.slotNow();
    const slot = this.slotDef(slotId);
    const off = this.slotUsedMin(slotId);
    const note = (this.state.moodNote || '').trim();
    const at = st0.moodAt || (recDate === todayStr() ? this.tsToHm(Date.now()) : this.slotHm(slot, off)); // いまの時刻（変更可）
    const e = {
      ...baseEntry(note || (mood ? mood.name : 'つぶやき'), delta, recDate),
      glyph: mood ? mood.glyph : (st0.moodFace || '🙂'), min: 0, mood: 'event', event: true, _new: !!delta, moodLabel: mood ? mood.name : 'つぶやき', gid: 'g' + Date.now().toString(36),
      slot: this.slotOf({ from: at }), from: at, to: at,
    };
    if (note) e.note = note;
    if (st0.moodCond != null) e.cond = st0.moodCond;
    if (st0.moodMind != null) e.mindCond = st0.moodMind;
    if (!isNaN(temp)) e.temp = Math.round(temp * 10) / 10;
    // つぶやき中に選んだ体調（いまの調子）。きもちを選んでいなければ、アイコンと見出しはその体調に
    const twSyms = (st0.tweetSyms || []).map(id => this.buffEntries().find(x => x.id === id)).filter(Boolean);
    const twTop = twSyms.length ? twSyms.reduce((a, b) => ((b.lv != null ? b.lv : 1) >= (a.lv != null ? a.lv : 1) ? b : a)) : null;
    if (twSyms.length) e.syms = twSyms.map(x => ({ id: x.id, lv: x.lv != null ? x.lv : 1 }));
    if (twTop && !mood) { const bb = BUFFS.find(x => x.id === twTop.id) || {}; e.glyph = bb.glyph || e.glyph; e.moodLabel = bb.name || e.moodLabel; if (!note) e.title = bb.name || e.title; }
    // いこいさんの声かけ（体調 → きもち の順で）
    const care = this.careLine(twTop ? twTop.id : null, mood ? mood.id : null);
    if (care) this._careLine = care;
    // 体調・症状（頭痛など）: つらさに合わせた疲労＋自動デバフ。きもちを選んでいなければ、このつぶやき自体を症状の記録にする
    let symEntry = null;
    if (symIt) {
      const lv = st0.moodSymLv != null ? st0.moodSymLv : 1;
      const sd = this.effFat({ ...symIt, picks: [lv] }, symIt.defMin || 60);
      const symF = { symptom: true, symId: symIt.id, level: lv, buffLv: symIt.buffLv };
      if (!mood) { Object.assign(e, symF, { delta: sd, glyph: symIt.glyph, moodLabel: symIt.name, title: note || symIt.name, _new: true }); symEntry = e; }
      else symEntry = { ...baseEntry(symIt.name, sd, recDate), ...symF, glyph: symIt.glyph, min: 0, mood: 'event', event: true, _new: true, moodLabel: symIt.name, gid: e.gid, slot: e.slot, from: at, to: at };
    }
    // 編集: 元のつぶやきを置きかえる（まとまり・日付は引き継ぐ）
    const editI = st0.moodEditIdx;
    if (editI != null && this.state.entries[editI]) {
      const old = this.state.entries[editI];
      const ne = { ...e, gid: old.gid || e.gid, date: old.date, _new: false };
      const entries = this.state.entries.map((x, k) => (k === editI ? ne : x));
      this.set({ entries: sortEntries(entries), moodOpen: false, moodEditIdx: null, moodId: null, moodNote: '', ...(this._careLine ? { tapLine: this._careLine } : null) }); this._careLine = null;
      this.save(); this.toast('へんこうしました');
      return;
    }
    const adds = [e, ...(symEntry && symEntry !== e ? [symEntry] : [])];
    const sym = symEntry ? this.applySymptomEffects([symEntry], recDate, e.slot) : null;
    if (sym && sym.extraEntries.length) adds.push(...sym.extraEntries);
    const symPatch = sym ? { activeBuffs: sym.activeBuffs } : {};
    const totalDelta = adds.reduce((a, x) => a + (x.delta || 0), 0);
    if (!totalDelta) {
      // 疲労の増減がないつぶやきはシャカに行かずホームに残る
      this.set({ entries: sortEntries([...this.state.entries, ...adds]), moodOpen: false, moodId: null, moodNote: '', moodSym: null, ...symPatch, ...(this._careLine ? { tapLine: this._careLine } : null) }); this._careLine = null;
      this.save(); this.toast('つぶやきました');
      return;
    }
    const entries = sortEntries([...this.state.entries, ...adds]);
    this.set({
      ...symPatch, moodSym: null, ...(this._careLine ? { tapLine: this._careLine } : null),
      entries, moodOpen: false, moodId: null, moodNote: '',
      screen: 'shaka', dayOffset: 0,
      toast: symIt && !mood ? '体調を記録' : isBody ? 'からだを記録' : (recover ? 'きもちを記録（回復）' : 'きもちを記録'),
    });
    this.save();
    this.stopPhysics();
    this._careLine = null;
    if (delta < 0 && mood) this._pendingNeg = [...(this._pendingNeg || []), mood.glyph];
    requestAnimationFrame(() => { const el = document.getElementById('shakacase'); if (el) this.startPhysics(el); });
    clearTimeout(this._t); this._t = setTimeout(() => this.set({ toast: null }), 1600);
  };
  openBuffs = () => this.set({ buffOpen: true });
  closeBuffs = () => this.set({ buffOpen: false });

  /* ===== 月経周期の設定フォーム ===== */
  CYC_STEPS = { none: 1.0, slight: 1.1, some: 1.2, much: 1.35 };
  defaultCycForm() {
    const c = this.state.cycle || {};
    return {
      last: c.last || todayStr(),
      cycleLen: c.cycleLen || 28,
      periodLen: c.periodLen || 5,
      preDays: c.preDays || 4,
      preBody: c.preMult ? (c.preMult.bodyFat || 1) : 1.1,
      preMind: c.preMult ? (c.preMult.mindFat || 1) : 1.2,
      periodBody: c.periodMult ? (c.periodMult.bodyFat || 1) : 1.25,
      periodMind: c.periodMult ? (c.periodMult.mindFat || 1) : 1.15,
    };
  }
  openCycle = (fromOnboard) => this.set({ cycForm: this.defaultCycForm(), cycFromOnboard: !!fromOnboard, screen: 'cycle' });
  onCycField = (k, val) => this.set({ cycForm: { ...this.state.cycForm, [k]: val } });
  saveCycle = () => {
    const f = this.state.cycForm || this.defaultCycForm();
    const cycle = {
      enabled: true, last: f.last,
      cycleLen: Math.max(15, Math.min(45, parseInt(f.cycleLen, 10) || 28)),
      periodLen: Math.max(1, Math.min(10, parseInt(f.periodLen, 10) || 5)),
      preDays: Math.max(0, Math.min(10, parseInt(f.preDays, 10) || 4)),
      preMult: { bodyFat: f.preBody, mindFat: f.preMind },
      periodMult: { bodyFat: f.periodBody, mindFat: f.periodMind },
    };
    this.set({ cycle, cycForm: null, screen: this.state.cycFromOnboard ? 'onboard' : 'mypage' });
    this.save();
    if (this.state.cycFromOnboard) { this.set({ obStep: 12 }); }
  };
  cancelCycle = () => this.set({ cycForm: null, screen: this.state.cycFromOnboard ? 'onboard' : 'mypage' });
  disableCycle = () => { this.set({ cycle: { ...(this.state.cycle || {}), enabled: false }, cycForm: null, screen: 'mypage' }); this.save(); };

  /* 天気（マイページで選んだ地域）。足りない日は取りに行き、取れたら描き直す */
  setWeatherArea = (id) => {
    const prefs = { ...(this.state.prefs || {}) };
    if (id) prefs.weatherArea = id; else delete prefs.weatherArea;
    this.set({ prefs });
    this.save();
  };
  weatherOn = (dates) => {
    const id = (this.state.prefs || {}).weatherArea;
    if (!id) return null;
    Weather.ensure(id, dates, this._weatherDone);
    return dates.map(d => Weather.get(id, d));
  };
  _weatherDone = () => { if (!this._unmounted) this.forceUpdate(); };

  setPref = (name, val) => {
    const k = normTitle(name);
    if (!k) return;
    const prefs = { ...(this.state.prefs || {}) };
    if (val === 'normal') delete prefs[k]; else prefs[k] = val;
    this.set({ prefs });
    this.save();
  };
  /* 行動のりれき（月ごと）: 日ごとの回数・合計回数・合計時間・平均時間。ym='YYYY-MM' */
  actHistory(name, ym, prevNames = []) {
    const k = normTitle(name), days = {}, today = todayStr();
    const alias = new Set(prevNames.map(normTitle)); // 編集で名前を変えた行動は、前の名前の記録も数える
    const keyOf = (t) => { const n = normTitle(RENAMED_ACTS[(t || '').trim()] || t); return alias.has(n) ? k : n; }; // 旧名の記録も新名で数える
    let count = 0, total = 0, timed = 0, reps = 0;
    const toM = (hm) => { const [h, m] = (hm || '').split(':').map(Number); return h * 60 + (m || 0); };
    (this.state.entries || []).forEach(e => {
      if (e.exp || e.wakeAdd || !e.date || e.date.slice(0, 7) !== ym || e.date > today || keyOf(e.title) !== k) return; // 未来の日は数えない
      if (e.planned && !(e.dropped > 0)) return; // まだ来ていない予定は数えない
      const d = Number(e.date.slice(8, 10));
      days[d] = (days[d] || 0) + 1; count++;
      if (e.reps > 0) reps += e.reps;
      if (e.from && e.to) { let m = toM(e.to) - toM(e.from); if (m <= 0) m += 1440; total += m; timed++; }
    });
    return { days, count, totalMin: total, avgMin: timed ? Math.round(total / timed) : 0, reps };
  }
  /* 生活必須行動（req）・やりたいこと（fav）の頻度。val=null で解除 */
  setActFreq = (name, kind, val) => {
    const k = normTitle(name); if (!k) return;
    const all = { ...(this.state.actFreq || {}) }, cur = { ...(all[k] || {}) };
    if (val) cur[kind] = val; else delete cur[kind];
    if (cur.req || cur.fav) all[k] = cur; else delete all[k];
    this.set({ actFreq: all }); this.save();
  };
  /* 目標頻度（週あたり回数）。タップで 未設定→週1→…→週7→未設定 */
  cycleActGoal = (name) => {
    const k = normTitle(name); if (!k) return;
    const g = { ...(this.state.actGoals || {}) };
    const n = (g[k] || 0) + 1;
    if (n > 7) delete g[k]; else g[k] = n;
    this.set({ actGoals: g }); this.save();
  };
  /* 回数も記録するか: 自分で切りかえた値（actReps）→ 行動の初期値（筋トレなど reps: true） */
  repsOn(name, it) {
    const k = normTitle(name); if (!k) return false;
    const v = (this.state.actReps || {})[k];
    if (v != null) return !!v;
    const t = it || this.allItems().find(x => normTitle(x.name) === k);
    return !!(t && t.reps);
  }
  toggleActReps = (name) => {
    const k = normTitle(name); if (!k) return;
    this.set({ actReps: { ...(this.state.actReps || {}), [k]: !this.repsOn(name) } }); this.save();
  };
  /* 実行中の回数: run.reps[uid] = セット（ラップ）ごとの回数。いまのセット＝その行動のラップの数−1 */
  runSetIdx(r, uid) { let n = 0; r.segs.filter(s => s.uid === uid).forEach((s, i) => { if (i === 0 || s.lap) n++; }); return Math.max(0, n - 1); }
  runRepsSet = (n) => {
    const r = this.state.run; if (!r) return;
    const uid = (r.items[r.cur] || r.items[0]).uid, i = this.runSetIdx(r, uid);
    const sets = [...((r.reps || {})[uid] || [])];
    while (sets.length <= i) sets.push(0);
    sets[i] = Math.max(0, Math.min(9999, Math.round(Number(n) || 0)));
    this.setRun({ ...r, reps: { ...(r.reps || {}), [uid]: sets } });
  };
  runRepsAdd = (d) => {
    const r = this.state.run; if (!r) return;
    const uid = (r.items[r.cur] || r.items[0]).uid, i = this.runSetIdx(r, uid);
    this.runRepsSet((((r.reps || {})[uid] || [])[i] || 0) + d);
  };
  intensitySummary(item) {
    const qs = this.intensityQuestions(item);
    return (item.picks || []).map((p, idx) => qs[idx] ? qs[idx].opts[p] : '').filter(Boolean).join('・');
  }

  /* ================= 検索フロー ================= */
  remainingKw(resolved) {
    return this.state.keywords.map((k, i) => ({ k: (k || '').trim(), i })).filter(x => x.k && !resolved.includes(x.i));
  }
  searchGroupsData() {
    return this.remainingKw(this.state.resolvedIdx).map(({ k, i }) => { const res = this.searchHits(k); return { i, kw: k, count: res.length, items: res, noHit: res.length === 0 }; });
  }
  openSearch = () => this.set({ searchStep: 'input', keywords: Array(10).fill(''), searchCart: [], resolvedIdx: [], moreKw: null });
  closeSearch = () => this.set({ searchStep: null });
  setKeyword = (i, val) => {
    const k = [...this.state.keywords]; k[i] = val;
    if (i === k.length - 1 && val.trim() && k.length < 10) k.push('');
    this.set({ keywords: k });
  };
  clearKeyword = (i) => { const k = [...this.state.keywords]; if (k.length > 1) k.splice(i, 1); else k[0] = ''; this.set({ keywords: k }); };
  runSearch = () => { if (!this.state.keywords.some(k => (k || '').trim())) return; this.set({ searchStep: 'results', resolvedIdx: [] }); };
  goSearchConfirm = () => { if (this.state.searchCart.length) this.set({ searchStep: 'confirm', durRange: null, confirmOrigin: this.state.confirmOrigin === 'edit' ? 'edit' : 'search' }); };
  /* 時刻モード: 各行動は独立した時間範囲 ranges:[{from,to}] を1つ以上持つ。順不同・重複OK・全体長は個別で変わらない */
  rangeMin(r) { let d = Math.round((this.hmToTs(r.to) - this.hmToTs(r.from)) / 60000); if (d <= 0) d += 1440; return Math.max(1, d); }
  setConfirmMode = (mode) => {
    const items = this.state.searchCart || [];
    const n = items.length;
    // 枠（取り込み予定）がある時は、開始＝枠のstartTime から連続配置し、全体時刻(startTime→endTime)は変えない。
    const frameFill = this.state.framePlan && this.state.startTime && this.state.endTime;
    if (mode === 'time' && this.state.confirmMode !== 'time') {
      // いまの分の割り当てを初期の時間範囲に（枠がある時は枠の開始から・無ければ現在時刻から連続配置）
      const fr = (this.state.searchFracs && this.state.searchFracs.length === n) ? this.state.searchFracs : Array(n).fill(n ? 1 / n : 0);
      const total = (frameFill ? this.timeSpanMin() : this.state.searchTotalMin) || (n * 30) || 30;
      // 「記録」から来たときは終わりがいまになるように、合計ぶん前から
      const nowTs = (() => { const d = new Date(); d.setSeconds(0, 0); return d.getTime(); })();
      const endNow = this.state.confirmAnchor === 'end' && !this.state.anchorEnd;
      const startHm = frameFill ? this.state.startTime : this.tsToHm(endNow ? nowTs - total * 60000 : nowTs);
      let curMin = 0;
      const withRanges = items.map((it, i) => {
        const min = Math.max(1, Math.round((fr[i] || (n ? 1 / n : 1)) * total));
        const from = this.addHm(startHm, curMin);
        curMin += min;
        return { ...it, ranges: [{ from, to: this.addHm(startHm, curMin) }] };
      });
      // 全体時刻: 枠がある時は枠のまま、無ければ配置に合わせる
      const patch = { confirmMode: 'time', searchCart: withRanges };
      if (!frameFill) { patch.startTime = startHm; patch.endTime = this.addHm(startHm, curMin); }
      this.set(patch);
    } else if (mode !== 'time' && this.state.confirmMode === 'time') {
      // 所要時間モードへ戻す: ranges の合計を分に、比率も更新。全体時刻は保持する（枠を壊さない）。
      const mins = items.map(it => (it.ranges || []).reduce((a, r) => a + this.rangeMin(r), 0) || it.defMin || 30);
      const total = Math.max(1, mins.reduce((a, b) => a + b, 0));
      const stripped = items.map(it => { const { ranges, ...rest } = it; return rest; });
      this.set({ confirmMode: mode, searchCart: stripped, searchTotalMin: total, searchFracs: stripped.length ? mins.map(m => m / total) : [] });
    } else { this.set({ confirmMode: mode }); }
  };
  onStartTime = (e) => this.set({ startTime: e.target.value });
  onEndTime = (e) => this.set({ endTime: e.target.value });
  setRange = (ii, ri, key, hm) => {
    if (!hm) return;
    const cart = (this.state.searchCart || []).map((it, i) => {
      if (i !== ii) return it;
      // ranges が未設定/空のとき、表示（allocSegs）はフォールバックの初期レンジ（startTime基準）を出すが、
      // ここで空配列を触ると入力が捨てられ「勝手に元の時刻に戻る」不具合になる。表示と同じ初期レンジを土台にする。
      const s = this.state.startTime || '09:00';
      const rs = (it.ranges && it.ranges.length) ? it.ranges : [{ from: s, to: this.addHm(s, it.defMin || 30) }];
      return { ...it, ranges: rs.map((r, j) => j === ri ? { ...r, [key]: hm } : r) };
    });
    this.set({ searchCart: cart });
  };
  addRange = (ii) => {
    const cart = (this.state.searchCart || []).map((it, i) => {
      if (i !== ii) return it;
      const rs = it.ranges || [];
      const from = rs.length ? rs[rs.length - 1].to : (this.state.startTime || '09:00');
      return { ...it, ranges: [...rs, { from, to: this.addHm(from, it.defMin || 30) }] };
    });
    this.set({ searchCart: cart });
  };
  removeRange = (ii, ri) => {
    const cart = (this.state.searchCart || []).map((it, i) => {
      if (i !== ii) return it;
      const rs = (it.ranges || []).filter((_, j) => j !== ri);
      return { ...it, ranges: rs.length ? rs : it.ranges };
    });
    this.set({ searchCart: cart });
  };
  backFromConfirm = () => {
    // 編集フローだけは編集のキャンセル＝ホームへ
    if (this.state.confirmOrigin === 'edit') { this.set({ searchStep: null, searchCart: [], screen: 'home', editIdxs: null, confirmOrigin: 'search', confirmMode: 'duration', framePlan: null }); return; }
    // 実行画面の「記録」から来たときは、実行画面へ戻る（実行中のデータはそのまま）
    if (this.state.confirmOrigin === 'run' && this.state.run) { this.set({ screen: 'run', searchStep: null, searchCart: [], catId: null, cart: {}, confirmOrigin: 'search', confirmMode: 'duration', anchorEnd: null }); return; }
    // リストから来たときは、行動はリストのカードに残っているので確認カートは空にして戻る
    if (this.state.confirmOrigin === 'list') { this.set({ searchStep: null, searchCart: [], catId: null, cart: {}, confirmOrigin: 'search' }); return; }
    // それ以外は「記録を開いたとき最初の画面」（検索/予定/大カテゴリの入口）へ。
    // 確認カートの行動は消さない（入口下部のバーからいつでも確認へ戻れる）
    this.set({ searchStep: null, catId: null, cart: {}, keywords: [''], resolvedIdx: [] });
  };
  selectSearchItem = (kwIndex, item) => {
    const prev = this.state.searchCart || [];
    const n0 = prev.length;
    const picks = this.intensityQuestions(item).map(q => Math.floor(q.opts.length / 2));
    const id = 'sc' + Date.now() + Math.floor(Math.random() * 1000);
    const newMin = this.initialMinOf(item);
    const newItem = { id, name: item.name, glyph: item.glyph, fh: item.fh, body: item.body, mind: item.mind, defMin: newMin, kw: item.kw, picks, symId: item.id, symptom: item.symptom, buffLv: item.buffLv };
    // 枠フィル（mylifecore/カレンダー取り込みの予定に行動を入れる）: 最初の行動は
    // 行動固有の初期時間ではなく、枠にもともと記録されている時刻(from→to)まるごとを使う。
    const frameFill = this.state.framePlan && this.state.startTime && this.state.endTime;
    // 時刻モードなら初期の時間範囲を付ける
    if (this.state.confirmMode === 'time') {
      if (frameFill) {
        // 枠（取り込み予定）内では、前の行動の終わりから連続して置く（初期値。各行はあとで自由に編集できる）。
        // 枠の全体時刻(startTime→endTime)は動かさない。
        const lastEnd = prev.length ? (((prev[prev.length - 1].ranges || []).slice(-1)[0] || {}).to) : this.state.startTime;
        const from = lastEnd || this.state.startTime;
        newItem.ranges = [{ from, to: this.addHm(from, newMin) }];
      } else { const f = this.tsToHm(Date.now() - (this.state.confirmAnchor === 'end' ? newMin * 60000 : 0)); newItem.ranges = [{ from: f, to: this.addHm(f, newMin) }]; } // 現在時刻から defMin ぶん（「記録」から来たときは、いまで終わるように）
    }
    const cart = [...prev, newItem];
    const resolved = kwIndex == null ? this.state.resolvedIdx : [...this.state.resolvedIdx, kwIndex];
    const remaining = this.remainingKw(resolved);
    // 既に設定した各行の時間は保持し、新しい行に標準所要時間を足すだけ（追加で時間がリセットされない）
    const timeMode = this.state.confirmMode === 'time';
    const prevTotal = timeMode ? this.timeSpanMin() : (this.state.searchTotalMin || (n0 * 30) || 0);
    const prevFr = (this.state.searchFracs && this.state.searchFracs.length === n0) ? this.state.searchFracs : Array(n0).fill(n0 ? 1 / n0 : 0);
    const prevMins = prevFr.map(f => Math.max(1, Math.round(f * prevTotal)));
    const mins = n0 ? [...prevMins, newMin] : [newMin];
    const total = mins.reduce((a, b) => a + b, 0) || 30;
    const patch = { searchCart: cart, resolvedIdx: resolved, moreKw: null, searchStep: remaining.length ? 'results' : 'confirm', searchTotalMin: total, searchFracs: mins.map(m => m / total) };
    // 時間モードなら、開始はそのまま・終了を伸ばして既存の割り当てを保つ。
    // ただし枠（取り込み予定）がある時は「全体の時刻」を勝手に変えない（手動でだけ変更可）。
    if (timeMode && this.state.startTime && !this.state.framePlan) patch.endTime = this.addHm(this.state.startTime, total);
    this.set(patch);
  };
  /* コピー元の 体・心（コピー元の基準の時間あたり） */
  srcFatText(c) { if (!c) return ''; const sg = c.recover ? '−' : '+'; return `体${sg}${c.srcB} 心${sg}${c.srcM}／${this.fmtMin(c.dm)}`; }
  /* 目安: 数字で入れたときは基準の時間あたり、くらべたときは1時間あたり */
  fatEstText(c) {
    if (!c) return '';
    const sg = c.recover ? '−' : '+';
    if (c.manual) { const b = Math.round(c.body * c.dm / 60), m = Math.round(c.mind * c.dm / 60); return `${sg}${b + m}／${this.fmtMin(c.dm)}（体${b} 心${m}）`; }
    return `${sg}${c.body + c.mind}/h（体${c.body} 心${c.mind}）`;
  }
  /* 検索で見つからないとき: 「にているものをコピーして作る」と同じUI＋大カテゴリ選択で作る */
  newActSrcList() {
    // コピー元候補は「全カテゴリの行動」から選べる（他のカテゴリの似た行動も参照できる）。
    // 追加先カテゴリ(newActCatId)とは独立。非表示にした行動は候補から除く。
    const hidden = this.hiddenActSet();
    return this.allItems().filter(it => !hidden.has(normTitle(it.name)) && !REMOVED_NAMES.has(it.name));
  }
  addNewAction = (kwIndex, name) => {
    const visible = this.allCats().filter(c => !(this.state.hiddenCats || []).includes(c.id));
    const catId = visible[0] ? visible[0].id : null;
    // コピー元は名前が近いものを初期選択（無ければ先頭）。全カテゴリから選べる。
    const list = this.newActSrcList();
    const guess = list.find(it => it.name && name && (it.name.includes(name) || name.includes(it.name)));
    const src = guess || list[0];
    this.set({
      newActOpen: true, newActKwIndex: kwIndex, newActName: name,
      newActCatId: catId, newActGlyph: 'std',
      newActSrcId: src ? src.id : null, newActBodyIdx: 2, newActMindIdx: 2, newActManual: null,
    });
  };
  closeNewAct = () => this.set({ newActOpen: false });
  onNewActName = (e) => this.set({ newActName: e.target.value });
  pickNewActCat = (id) => {
    // 追加先カテゴリを変えるだけ。コピー元(newActSrcId)は全カテゴリ共通なのでそのまま保持する。
    this.set({ newActCatId: id });
  };
  pickNewActSrc = (id) => this.set({ newActSrcId: id });
  pickNewActGlyph = (g) => this.set({ newActGlyph: g });
  /* コピー元×倍率から（体, 心）を計算（行動をつくる=コピー式と同じ計算） */
  newActCalc() {
    const src = this.state.newActSrcId ? this.itemById(this.state.newActSrcId) : null;
    if (!src) return null;
    const bm = COMPARE_STEPS[this.state.newActBodyIdx].m;
    const mm = COMPARE_STEPS[this.state.newActMindIdx].m;
    const sb = typeof src.body === 'number' ? src.body : Math.abs(src.fh) / 2;
    const sm = typeof src.mind === 'number' ? src.mind : Math.abs(src.fh) / 2;
    let body = Math.round(sb * bm);
    let mind = Math.round(sm * mm);
    if (body + mind < 1) { if (sm >= sb) mind = 1; else body = 1; }
    const dm = src.defMin || 30;
    const srcB = Math.round(sb * dm / 60), srcM = Math.round(sm * dm / 60);
    const man = this.state.newActManual;
    if (man) {
      // 数字で入れたとき: コピー元の基準の時間あたりの値 → 1時間あたりにする
      const mb = Math.max(0, Math.round(Number(man.b) || 0)), mmv = Math.max(0, Math.round(Number(man.m) || 0));
      body = mb * 60 / dm; mind = mmv * 60 / dm;
      if (mb + mmv < 1) mind = 60 / dm;
    }
    const recover = src.fh < 0;
    return { src, body, mind, fh: (recover ? -1 : 1) * (body + mind), recover, dm, srcB, srcM, manual: !!man };
  }
  createNewAct = () => {
    const cat = this.allCats().find(c => c.id === this.state.newActCatId);
    const calc = this.newActCalc();
    const name = (this.state.newActName || '').trim();
    if (!cat || !calc || !name) { this.set({ newActOpen: false }); return; }
    const glyph = this.state.newActGlyph === 'std' ? (cat.glyph || calc.src.glyph || '⭐') : this.state.newActGlyph;
    const defMin = calc.src.defMin || 30;
    const est = Math.max(1, Math.round((calc.body + calc.mind) * defMin / 60));
    const id = 'act' + Date.now();
    const item = {
      id, glyph, icon: cat.icon, name,
      body: calc.body, mind: calc.mind, fh: calc.fh, defMin,
      last: `目安 ${calc.recover ? '−' : '+'}${est}（${this.fmtMin(defMin)}）`,
      kw: [cat.name, ...(calc.src.kw || []), name],
      copiedFrom: calc.src.id,
    };
    const customItems = { ...(this.state.customItems || {}) };
    customItems[cat.id] = [...(customItems[cat.id] || []), item];
    const searchEntry = { name, glyph, fh: calc.fh, body: calc.body, mind: calc.mind, defMin, kw: item.kw };
    this.set({
      customItems,
      customActions: [...(this.state.customActions || []), searchEntry],
      newActOpen: false,
    });
    this.save();
    this.selectSearchItem(this.state.newActKwIndex, item);
  };
  addRoughAction = (kwIndex, name) => this.selectSearchItem(kwIndex, { name, glyph: '🌀', fh: 6, body: 3, mind: 3, defMin: 30, kw: [name] });
  addTotal = (d) => this.set({ searchTotalMin: Math.max(1, Math.round((this.state.searchTotalMin || 30) + d)) });
  /* キーボード入力: 合計分を直接指定 */
  setTotalMin = (m) => {
    const v = Math.max(1, Math.round(Number(m) || 0) || 1);
    // 全体の時間を決めているときは、終わりはそのままで始まりを動かす
    const r = this.state.durRange;
    this.set(r ? { searchTotalMin: v, durRange: { from: this.addHm(r.to, -v), to: r.to } } : { searchTotalMin: v });
  };
  /* キーボード入力: 行の分を直接指定（他の行の分は維持し、合計を作り直す） */
  setRowMin = (idx, m) => {
    const items = this.state.searchCart;
    const n = items.length;
    if (!n || idx < 0 || idx >= n) return;
    const timeMode = this.state.confirmMode === 'time';
    const fr = (this.state.searchFracs && this.state.searchFracs.length === n) ? this.state.searchFracs : Array(n).fill(1 / n);
    const total = timeMode ? this.timeSpanMin() : (this.state.searchTotalMin || (n * 30));
    const mins = fr.map(f => Math.max(1, Math.round(f * total)));
    mins[idx] = Math.max(1, Math.round(Number(m) || 0) || 1);
    const newTotal = mins.reduce((a, b) => a + b, 0);
    const patch = { searchTotalMin: newTotal, searchFracs: mins.map(x => x / newTotal) };
    // 時間モードは終了時刻を伸縮させて各行の分を反映
    if (timeMode && this.state.startTime) patch.endTime = this.addHm(this.state.startTime, newTotal);
    this.set(patch);
  };
  /* 時刻モードで各行の開始/終了時刻を編集する。行は startTime から連続して並ぶ想定。
     which='to': この行の終了時刻＝hm（＝この行の長さが決まり、以降の行はそのぶんずれる）
     which=null(from): この行の開始時刻＝hm（＝前の行の終了、なければ全体のstartTime） */
  setRowTime = (idx, hm, which) => {
    const items = this.state.searchCart;
    const n = items.length;
    if (!n || idx < 0 || idx >= n || !hm) return;
    const fr = (this.state.searchFracs && this.state.searchFracs.length === n) ? this.state.searchFracs : Array(n).fill(1 / n);
    const total = this.timeSpanMin();
    const mins = fr.map(f => Math.max(1, Math.round(f * total)));
    const start = this.hmToTs(this.state.startTime);
    // 各行の開始tsを求める
    const starts = []; let cur = start;
    for (let i = 0; i < n; i++) { starts[i] = cur; cur += mins[i] * 60000; }
    let target = this.hmToTs(hm);
    if (which === 'to') {
      // 終了時刻。日をまたいで手前になったら+24h補正
      while (target <= starts[idx]) target += 24 * 3600000;
      mins[idx] = Math.max(1, Math.round((target - starts[idx]) / 60000));
    } else {
      // 開始時刻。前の行の終了を動かす（idx=0 は全体の開始）
      if (idx === 0) {
        this.set({ startTime: hm });
        return;
      }
      while (target <= starts[idx - 1]) target += 24 * 3600000;
      mins[idx - 1] = Math.max(1, Math.round((target - starts[idx - 1]) / 60000));
    }
    const newTotal = mins.reduce((a, b) => a + b, 0);
    this.set({ searchTotalMin: newTotal, searchFracs: mins.map(x => x / newTotal), endTime: this.addHm(this.state.startTime, newTotal) });
  };
  onFracDrag = (k) => (e) => {
    if (e.type === 'pointermove' && e.buttons === 0) return;
    const rect = e.currentTarget.parentElement.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const fr = [...(this.state.searchFracs || [])];
    if (k + 1 >= fr.length) return;
    const total = this.state.searchTotalMin || 30;
    const minF = 1 / total;
    let before = 0; for (let j = 0; j < k; j++) before += fr[j];
    const pairSum = fr[k] + fr[k + 1];
    const nk = Math.max(minF, Math.min(pairSum - minF, frac - before));
    fr[k] = nk; fr[k + 1] = pairSum - nk;
    this.set({ searchFracs: fr });
  };
  openMore = (kwIndex, kw) => this.set({ searchStep: 'more', moreKw: { i: kwIndex, kw }, moreFilter: 0 });
  closeMore = () => this.set({ searchStep: 'results' });
  setMoreFilter = (f) => this.set({ moreFilter: f });
  /* 記録の画面で回数を変える（セットごとの内訳は、合計を手で変えたら消す） */
  setCartReps = (idx, n) => {
    const v = Math.max(0, Math.min(9999, Math.round(Number(n) || 0)));
    this.set({ searchCart: (this.state.searchCart || []).map((it, i) => { if (i !== idx) return it; const { sets, ...rest } = it; return { ...rest, reps: v }; }) }); // eslint-disable-line no-unused-vars
  };
  removeSearchItem = (id) => {
    const cart = this.state.searchCart.filter(x => x.id !== id);
    const mins = cart.map(c => c.defMin || 30);
    const total = Math.max(1, mins.reduce((a, b) => a + b, 0));
    this.set({ searchCart: cart, searchTotalMin: total, searchFracs: cart.length ? mins.map(m => m / total) : [] });
  };
  // 「メニューを追加」は検索窓ではなく記録の入口画面（検索・予定・大カテゴリ）へ。確認カートは保持
  // 実行中から記録した確認画面で「行動を追加」→ 実行中のリストに足す画面へ（STARTしても実行した時間は残る）
  addMoreMenu = () => this.set({ searchStep: null, catId: null, cart: {}, keywords: [''], resolvedIdx: [], moreKw: null, ...(this.state.confirmOrigin === 'run' && this.state.run ? { runAdd: true } : null) });
  openIntensity = (id) => this.set({ intensityId: id });
  closeIntensity = () => this.set({ intensityId: null });
  setIntensityPick = (qIdx, optIdx) => {
    const cart = this.state.searchCart.map(it => {
      if (it.id !== this.state.intensityId) return it;
      const picks = [...(it.picks || [])]; picks[qIdx] = optIdx; return { ...it, picks };
    });
    this.set({ searchCart: cart });
  };

  /* ================= 記録の確定（統一確認UI → entries へ） ================= */
  /* その日に同名の mylifecore タスク（ptask:/daily:）があれば累計キーを返す。
     Googleタスク(gtask:)や手入力は対象外＝従来どおり別々の記録。 */
  mylifeTaskKeyFor(title, date) {
    const k = normTitle(title);
    if (!k) return null;
    const has = (this.state.tasks || []).some(t => t.date === date && normTitle(t.title) === k && /^(ptask:|daily:)/.test(this.taskOrigin(t.srcId)));
    return has ? ('mlt:' + k) : null;
  }
  /* mylifecoreタスクの累計: newEntries の taskKey ごとに、同じ taskKey の
     既存記録（baseEntries）と、新規どうしの重複を1件へ合算（分・疲労を足す）。古いぶんは消す。 */
  mergeTaskCumulative(baseEntries, newEntries, recDate, now, isToday, timeMode) {
    const isFuture = recDate > todayStr();
    const keys = [...new Set(newEntries.filter(e => e.taskKey).map(e => e.taskKey))];
    if (!keys.length) return baseEntries;
    let base = baseEntries;
    keys.forEach(key => {
      const group = newEntries.filter(e => e.taskKey === key);
      if (!group.length) return;
      const target = group[0];
      // 同じ taskKey の新規どうしをまとめる（先頭へ集約し、残りは newEntries から除去）
      for (let i = group.length - 1; i >= 1; i--) {
        target.min = (target.min || 0) + (group[i].min || 0);
        target.delta = (target.delta || 0) + (group[i].delta || 0);
        const gi = newEntries.indexOf(group[i]); if (gi >= 0) newEntries.splice(gi, 1);
      }
      // 既存記録（その日・同 taskKey・未ゴミ箱）を吸収して消す
      const olds = base.filter(e => e.taskKey === key && e.date === recDate && !e.exp);
      olds.forEach(o => {
        target.min = (target.min || 0) + (entryMin(o) || 0);
        target.delta = (target.delta || 0) + (o.delta || 0);
        const of = this.hmToTs(o.from || target.from), ot = this.hmToTs(o.to || target.to);
        if (o.from && of < this.hmToTs(target.from)) target.from = o.from;
        if (o.to && ot > this.hmToTs(target.to)) target.to = o.to;
      });
      if (olds.length) base = base.filter(e => !(e.taskKey === key && e.date === recDate && !e.exp));
      // 時刻モードは累計後の予定/確定を to で判定し直す。所要時間モードは常に確定（即記録）
      if (timeMode) {
        // 予定かどうかは日付ではなく実際の時刻で（終わりがいまより先なら予定）
        const endTs = hmToTsOn(recDate, target.to);
        const isPlanned = isFuture || endTs > now;
        if (isPlanned) { target.planned = true; target.dropped = isFuture ? 0 : planUnitsDue({ ...target, date: recDate }, now); target._new = target.dropped > 0; }
        else { delete target.planned; delete target.dropped; target._new = true; }
      } else if (isFuture) { target.planned = true; target.dropped = 0; target._new = false; }
      else { delete target.planned; delete target.dropped; target._new = true; }
    });
    return base;
  }

  commitSearch = () => {
    this._frameTemplates = null;
    const items = this.state.searchCart;
    // 編集モード: 元の記録を取り除いたうえで置き換える
    const isEdit = this.state.confirmOrigin === 'edit' && Array.isArray(this.state.editIdxs);
    const editSet = isEdit ? new Set(this.state.editIdxs) : null;
    let baseEntries = editSet ? this.state.entries.filter((_, i) => !editSet.has(i)) : this.state.entries;
    // 枠（カレンダー取り込みの予定）に記録するときは、同じ予定名の「空枠(needsSetup)」を必ず除く。
    // editIdxs は配列インデックスなので同期等でズレることがあり、それでも空枠が残らないようにする
    // 入れる枠: 開いた枠（editIdxs）。同じ名前のほかの日・ほかの時間の枠は消さない（くり返しの予定が消えないように）
    const frameOrig = this.state.framePlan ? (() => { const e0 = (this.state.editIdxs || []).map(i => this.state.entries[i]).find(e => e && e.needsSetup); return e0 || null; })() : null;
    if (this.state.framePlan) {
      const fp = this.state.framePlan;
      baseEntries = baseEntries.filter(e => !(e.needsSetup && !e.delta && e.plan === fp && (!frameOrig || (e.date === frameOrig.date && e.from === frameOrig.from))));
    }
    if (!items.length) {
      if (isEdit) this.trashOriginal(); // カートを空にして確定 = ゴミ箱へ
      else this.set({ searchStep: null });
      return;
    }
    const n = items.length;
    const timeMode = this.state.confirmMode === 'time';
    const now = Date.now();
    const slotId = this.state.slotId || this.slotNow();
    const slot = this.slotDef(slotId);
    // 記録先の日付: 確認画面で指定した日付(recordDate) > ホームで見ている日付。
    // 編集フローは元の記録の日付を維持する。
    let recDate = this.state.recordDate || this.homeDateStr();
    if (isEdit && Array.isArray(this.state.editIdxs) && this.state.editIdxs.length) {
      const oe = this.state.entries[this.state.editIdxs[0]];
      if (oe && oe.date) recDate = oe.date;
    }
    const isToday = recDate === todayStr();
    const isFuture = recDate > todayStr(); // 明日以降の記録は予定あつかい（その日になるまで降らせない）
    // 所要時間モードの各行の分（比率×合計）。枠（取り込み予定）がある時は合計＝全体の時間(startTime→endTime)。
    const frameFill = this.state.framePlan && this.state.startTime && this.state.endTime;
    // 所要時間モードで「全体」の時間を自分で決めたとき: その中で配分して、開始から順にならべる
    const rangeFill = !timeMode && !frameFill && this.state.durRange ? this.state.durRange : null;
    let frameCursor = 0; // 枠内での経過分（所要時間モードで枠の開始から連続配置）
    const fr = (this.state.searchFracs && this.state.searchFracs.length === n) ? this.state.searchFracs : Array(n).fill(1 / n);
    const durTotal = frameFill ? this.timeSpanMin() : rangeFill ? this.durSpan(rangeFill) : (this.state.searchTotalMin || (n * 30));
    const durMins = fr.map(f => Math.max(1, Math.round(f * durTotal)));
    if (durMins.length) { const d = durTotal - durMins.reduce((a, b) => a + b, 0); durMins[n - 1] = Math.max(1, durMins[n - 1] + d); }
    // 記録した時＝終わった時: 所要時間モードの記録は、終わりの時刻から逆にならべる。
    // 終わり＝実行画面の「記録」から来たときはその時刻（anchorEnd）、ふだんは今日のいまの枠ならいま。予定・編集・ほかの枠/日は従来どおり
    // 行動選択の「記録」＝終わりがいま、「予定」＝始まりがいま（いまより先のぶんは予定になり、時間どおりに降る）
    // 所要時間モードは右上の時間帯（slotId）を優先: いまの時刻（または実行の終わりの時刻）が選んだ時間帯でなければ、時刻に合わせず選んだ時間帯に入れる
    const nowSlot = this.slotNow();
    const anchorSlotOk = this.state.anchorEnd ? this.slotOf({ from: this.state.anchorEnd }) === slotId : nowSlot === slotId;
    const anchor = (!timeMode && !frameFill && !isEdit && isToday && !this.state.anchorEnd && anchorSlotOk) ? this.state.confirmAnchor : null;
    const nowMin = Math.floor(now / 60000) * 60000;
    const endAnchor = (!timeMode && !frameFill && !isEdit && isToday && anchorSlotOk)
      ? (this.state.anchorEnd ? hmToTsOn(recDate, this.state.anchorEnd) : (anchor === 'end' || (!anchor && slotId === nowSlot) ? nowMin : null)) : null;
    let backCursor = anchor === 'start' ? nowMin : endAnchor != null ? endAnchor - durMins.reduce((a, b) => a + b, 0) * 60000 : null;
    // 編集（所要時間モード）: 元の記録の始まりの時刻から順にならべる（時間帯の空きに詰め直すと、時刻がずれてしまう）
    const editOrig = isEdit ? (this.state.editIdxs || []).map(i => this.state.entries[i]).filter(e => e && e.from).sort((a, b) => a.from.localeCompare(b.from))[0] : null;
    // 右上で時間帯を変えた時は元の時刻を使わず、選んだ時間帯に入れ直す
    const editSlots = isEdit ? (this.state.editIdxs || []).map(i => this.state.entries[i]).filter(Boolean).map(e => this.slotOf(e)) : [];
    let editCursor = (editOrig && editSlots.includes(slotId)) ? editOrig.from : null;
    // 通常記録の配置位置: 同スロットの使用済み分（編集中は元の記録を除いて数える）
    let slotOffset = baseEntries
      .filter(e => e.date === recDate && !e.exp && !e.planned && this.slotOf(e) === slotId)
      .reduce((a, e) => a + entryMin(e), 0);
    const learnMin = [];
    const mkEntry = (t, min, fromHm, toHm, planned, taskKey) => {
      const fat = this.effFat(t, min);
      const e = { ...baseEntry(t.name, fat, recDate), glyph: t.glyph, min, _new: true };
      if (this.state.framePlan) e.plan = this.state.framePlan; else if (t.plan) e.plan = t.plan;
      if (t.after) e.after = Math.round(t.after * (min / 60));
      if (fromHm) { e.from = fromHm; e.to = toHm; }
      if (planned) { e.planned = true; e.dropped = isFuture ? 0 : planUnitsDue(e, now); e._new = e.dropped > 0; }
      if (t.symptom && t.symId) { e.symptom = true; e.symId = t.symId; e.level = (t.picks && t.picks[0] != null) ? t.picks[0] : 1; e.buffLv = t.buffLv; }
      if (taskKey) e.taskKey = taskKey;
      return e;
    };
    const newEntries = [];
    const firstIdx = []; // 行動ごとの最初の記録（回数をつける）
    items.forEach((t, i) => {
      firstIdx[i] = newEntries.length;
      // mylifecore由来のタスクと同名なら「その日1件に累計」する（複数の時間帯も合算）
      const taskKey = this.mylifeTaskKeyFor(t.name, recDate);
      if (timeMode) {
        // 各行動の時間範囲ごとに1件（同じ行動を複数の時間に記録できる）
        const ranges = (t.ranges && t.ranges.length) ? t.ranges : [{ from: this.state.startTime || this.tsToHm(now), to: this.addHm(this.state.startTime || this.tsToHm(now), t.defMin || 30) }];
        if (taskKey) {
          // mylifecoreタスク: 全レンジを合算して1件（from=最初・to=最後）
          let sum = 0, minFromTs = Infinity, maxToTs = -Infinity;
          ranges.forEach(r => {
            const min = this.rangeMin(r); sum += min;
            const fromTs = this.hmToTs(r.from); let toTs = this.hmToTs(r.to); if (toTs <= fromTs) toTs += 1440 * 60000;
            minFromTs = Math.min(minFromTs, fromTs); maxToTs = Math.max(maxToTs, toTs);
          });
          const lastTo = ranges.reduce((m, r) => Math.max(m, hmToTsOn(recDate, r.to <= r.from ? this.addHm(r.to, 1440) : r.to)), 0);
          newEntries.push(mkEntry(t, sum, this.tsToHm(minFromTs), this.tsToHm(maxToTs), isFuture || lastTo > now, taskKey));
          learnMin[i] = sum;
        } else {
          let sum = 0;
          ranges.forEach(r => {
            const min = this.rangeMin(r);
            sum += min;
            const fromTs = this.hmToTs(r.from);
            let toTs = this.hmToTs(r.to); if (toTs <= fromTs) toTs += 1440 * 60000;
            newEntries.push(mkEntry(t, min, this.tsToHm(fromTs), this.tsToHm(toTs), isFuture || hmToTsOn(recDate, r.to <= r.from ? this.addHm(r.to, 1440) : r.to) > now));
          });
          learnMin[i] = sum;
        }
      } else if (frameFill || rangeFill) {
        // 枠（取り込み予定）・自分で決めた全体の時間: 全体の時刻の中に、開始から連続して割り当てる
        const min = durMins[i];
        const base = rangeFill ? rangeFill.from : this.state.startTime;
        const fromHm = this.addHm(base, frameCursor);
        const toHm = this.addHm(base, frameCursor + min);
        const planned = isFuture || hmToTsOn(recDate, toHm) > now;
        newEntries.push(mkEntry(t, min, fromHm, toHm, planned, taskKey));
        frameCursor += min; learnMin[i] = min;
      } else {
        const min = durMins[i];
        const e = mkEntry(t, min, null, null, false, taskKey);
        e.slot = slotId;
        if (editCursor != null) { e.from = editCursor; e.to = this.addHm(editCursor, min); editCursor = e.to; }
        else if (backCursor != null) {
          e.from = this.tsToHm(backCursor); e.to = this.tsToHm(backCursor + min * 60000);
          if (anchor === 'start' && backCursor + min * 60000 > now) { e.planned = true; e.dropped = planUnitsDue(e, now); e._new = e.dropped > 0; }
          backCursor += min * 60000;
        }
        else { e.from = this.slotHm(slot, slotOffset); e.to = this.slotHm(slot, slotOffset + min); slotOffset += min; }
        if (isFuture) { e.planned = true; e.dropped = 0; e._new = false; }
        newEntries.push(e); learnMin[i] = min;
      }
    });
    // 回数（回数も記録する行動だけ）: その行動の最初の記録に。時刻モードで区間が分かれても1つ
    items.forEach((t, i) => {
      const e = newEntries[firstIdx[i]];
      if (e && t.reps > 0 && this.repsOn(t.name)) { e.reps = t.reps; if (t.sets && t.sets.length > 1) e.sets = t.sets; }
    });
    // mylifecoreタスクの累計: 同じ taskKey の既存記録があれば時間を合算して1件に更新（古いぶんは消す）
    baseEntries = this.mergeTaskCumulative(baseEntries, newEntries, recDate, now, isToday, timeMode);
    // 前回つかった時間を学習（次回の初期値になる）
    const lastMins = { ...(this.state.lastMins || {}) };
    items.forEach((t, i) => { const k = normTitle(t.name); if (k) lastMins[k] = learnMin[i] || durMins[i] || 30; });
    // テンプレは自動保存しない（確認画面の「テンプレにまとめる」ボタンで明示的に保存）
    const framePlan = this.state.framePlan;
    // 編集で症状のつらさ(level)が変わったら、あとでデバフ倍率の確認を出す
    let symLevelChange = null;
    if (isEdit) {
      items.forEach((t) => {
        if (t.symptom && t.symId && t._origLevel != null && t.picks && t.picks[0] != null && t.picks[0] !== t._origLevel) {
          const active = this.buffEntries().find(x => x.id === 'sym:' + t.symId);
          if (active) symLevelChange = { symId: t.symId, name: t.name, level: t.picks[0], buffLv: t.buffLv };
        }
      });
    }
    // ホームの投稿: 1回の記録＝1つのまとまり（gid）。書いた文章(note)は最初の記録に持たせる。編集ではまとまりを引き継ぐ
    const gid = (isEdit && this.state.editGid) || ('g' + Date.now().toString(36));
    const recNote = (this.state.recNote || '').trim();
    const recTitle = (this.state.recTitle || '').trim();
    newEntries.forEach((e, k) => { e.gid = gid; if (k === 0 && recNote) e.note = recNote; else delete e.note; if (k === 0 && recTitle) e.postTitle = recTitle; else delete e.postTitle; });
    // 枠に入れた行動は、もとの予定の id（srcId）を引きつぐ: つぎにカレンダーを読んだとき「消えた予定」とまちがえて、また枠を入れないように
    // 枠に入れたあとで編集したときも、予定の id を引きつぐ
    const calSrc = (frameOrig && frameOrig.srcId) || (isEdit ? (((this.state.editIdxs || []).map(i => this.state.entries[i]).find(e => e && /^(cal:|sched:|devcal:)/.test(String(e.srcId || ''))) || {}).srcId || '').split('#')[0] : '');
    if (calSrc) newEntries.forEach((e, k) => { if (!e.srcId) e.srcId = k === 0 ? calSrc : calSrc + '#' + k; });
    // 「同じ名前の予定には、この行動を自動で入れる」: テンプレにして、まだ空いている同じ名前の枠にも入れる
    let autoFillN = 0;
    if (framePlan && !this.state.frameAuto) {
      const tk = normTitle(framePlan), cur = (this.state.templates || {})[tk];
      if (cur && cur.auto) this._frameTemplates = { ...this.state.templates, [tk]: { ...cur, auto: false } }; // チェックを外したら自動はやめる
    }
    if (framePlan && this.state.frameAuto) {
      const tk = normTitle(framePlan);
      const tasks = items.map((t, i) => ({ name: t.name, glyph: t.glyph, min: durMins[i] || learnMin[i] || 30, fat: this.effFat(t, durMins[i] || learnMin[i] || 30) }));
      const templates = { ...(this.state.templates || {}) };
      templates[tk] = { ...(templates[tk] || {}), act: guessAct(framePlan) || '', delta: tasks.reduce((a, t) => a + t.fat, 0), tasks, auto: true };
      this._frameTemplates = templates;
      const filled = this.fillFramesWithTemplate(baseEntries, framePlan, templates[tk]);
      autoFillN = filled.n; baseEntries = filled.entries;
    }
    // 編集: タスクの記録とのつながり（taskrec の srcId・まとめたタスク）を引き継ぐ。切れるとタスクが未完了に戻ってしまう
    if (isEdit && newEntries.length) {
      const origs = (this.state.editIdxs || []).map(i => this.state.entries[i]).filter(Boolean);
      const tr = origs.find(e => /^taskrec:/.test(String(e.srcId || '')));
      if (tr) newEntries[0].srcId = tr.srcId;
      const tids = [...new Set(origs.flatMap(e => e.taskIds || []))];
      if (tids.length) newEntries[0].taskIds = tids;
    }
    // 実行画面から: 実行中にまとめたタスクを、その行動の記録に付ける（コメントにタスク名）
    if (this.state.confirmOrigin === 'run' && this.state.run && (this.state.run.tasks || []).length) {
      const rr = this.state.run;
      rr.tasks.forEach(x => {
        const nm = (rr.items.find(li => li.uid === x.uid) || {}).name;
        const e = newEntries.find(en => en.title === nm) || newEntries[0];
        if (!e) return;
        e.taskIds = [...(e.taskIds || []), x.srcId];
        e.note = (e.note ? e.note + '\n' : '') + '✅ ' + x.title;
      });
    }
    // 体調・症状を記録したら、自動デバフをオン＋その日の後続時間帯にも同じ症状を入れる
    const sym = this.applySymptomEffects(newEntries, recDate, slotId);
    if (sym.extraEntries.length) newEntries.push(...sym.extraEntries);
    const entries = sortEntries([...baseEntries, ...newEntries]);
    const anyImmediate = newEntries.some(r => !r.planned);
    const toastMsg = (isEdit ? 'へんこうしました' : (anyImmediate ? 'きろくしました' : '予定を追加した（時間どおりに記録）')) + (autoFillN ? '（同じ名前の予定' + autoFillN + '件にも入れました）' : '');
    // マイナス（回復）の記録は山から引かず、そのぶんの絵文字をシャカで降らせて衝突で消す。
    // 降らせた回復には記録ごとの印（nk）をつけ、編集したときに、その記録で消したぶんを戻せるようにする
    const negGlyphs = [];
    newEntries.forEach((e, k) => {
      if (!(e.delta < 0)) return;
      e.nk = 'n' + Date.now().toString(36) + k;
      if (!e.planned) { for (let i = 0; i < -e.delta; i++) negGlyphs.push({ g: e.glyph || entryGlyph(e), nk: e.nk }); }
    });
    // 編集: 元の回復の記録で消したぶんを山に戻し、ためた回復からも外す（このあと編集後のぶんを降らせなおす）
    let editRestore = 0, collected = this.state.collected || [];
    if (isEdit) {
      const r = this.undoRecovery((this.state.editIdxs || []).map(i => this.state.entries[i]).filter(Boolean), collected);
      editRestore = r.restore; collected = r.collected;
    }
    // ★ 物理の組み直しは setState のコールバック（state 反映後）で行う。
    // set は非同期のため、直後に startPhysics すると「新しい記録が入る前の古い山」で組んでしまい、
    // 記録した絵文字が降ってこない（何度かシャカに移動すると降る）不具合になっていた。
    // 実行画面から記録したら、実行中のデータはここで終わり（確認画面から戻るまでは残している）
    const fromRun = this.state.confirmOrigin === 'run';
    // 2026-12-01: ほかの端末にも「終わった」を送る（送っていなかったので、ほかの端末で実行中のまま残っていた）
    if (fromRun) { try { localStorage.removeItem('kame_run'); } catch (e) { /* ignore */ } this.pushRun(null); }
    // 2026-12-29: 実行中に降らせたぶんは一回リセットして、記録したぶんを新しく降らせる（アプリ版と同じ）。
    // 回復でぶつけて消したぶん（negHit）は山にもどし、まだ落ちている途中の実行中の回復は消す
    let runRestore = 0;
    const rd = fromRun ? this.state.run : null;
    if (rd && rd.drip) {
      runRestore = rd.negHit || 0;
      this._pendingNeg = (this._pendingNeg || []).filter(x => !(x && typeof x === 'object' && x.run === rd.startAt));
      (this.negBodies || []).forEach(n => {
        if (n.run !== rd.startAt || n.consumed) return;
        n.consumed = true;
        try { if (this.engine) Matter.World.remove(this.engine.world, n.body); } catch (e) { /* noop */ }
        if (n.el) n.el.remove();
      });
      this.negBodies = (this.negBodies || []).filter(n => !n.consumed);
      collected = collected.filter(c => c.run !== rd.startAt);
    }
    if (!isEdit && isToday && earnCoin(recDate, 'day')) this.coinToast(); // その日最初の手作業の記録でコイン1まい（時間帯は関係なし。アプリ版と同じ）
    this.setState({
      run: fromRun ? null : this.state.run,
      // リストで記録したらリストは空に。実行画面から記録したときは、実行した行動だけリストのカードから外す（実行していない行動は残す）
      pickList: this.state.confirmOrigin === 'list' ? { name: '', items: [], tplKey: null }
        : (this.state.confirmOrigin === 'run' && this.state.run && this.state.run.fromList)
          ? (() => { const done = new Set(this.state.run.doneUids || []), items = this.state.pickList.items.filter(x => !done.has(x.uid)); return { ...this.state.pickList, items, ...(items.length ? null : { name: '', tplKey: null }) }; })()
          : this.state.pickList,
      ...(this._frameTemplates ? { templates: this._frameTemplates } : null), frameAuto: false,
      entries, lastMins, tapLine: isEdit ? this.state.tapLine : null, lastRec: isEdit ? this.state.lastRec : { ts: Date.now(), rec: newEntries.length > 0 && newEntries.every(e => (e.delta || 0) < 0) }, screen: anyImmediate ? 'shaka' : 'home', dayOffset: 0, searchStep: null, searchCart: [], keywords: [''], resolvedIdx: [], cart: {}, catId: null, confirmMode: 'duration', editIdxs: null, confirmOrigin: 'search', framePlan: null, recordDate: null, anchorEnd: null, confirmAnchor: null, recNote: '', recTitle: '', editGid: null,
      toast: sym.buffAdded ? '記録＋「' + sym.buffAdded + '」を今の調子に追加' : toastMsg,
      activeBuffs: sym.activeBuffs,
      // 編集で山が縮んだ場合に consumed が超過しないように
      consumed: Math.min(Math.max(0, (this.state.consumed || 0) - runRestore - editRestore), this.pilePositiveTotal(entries)),
      collected,
      // 症状のつらさが変わったら、デバフの強さも合わせるか確認
      symAdjust: symLevelChange,
    }, () => {
      if (anyImmediate) {
        // 回復(🌙)を降らせるときは、startPhysics が箱を組む前に「回復中」フラグを立てておく。
        // こうしないとジャイロの閉じた箱で組んでしまい、🌙が蓋に阻まれて数個しか消えない。
        // 回復中は箱を開け・重力を真下に固定・傾き/振りセンサーを無視する。
        if (negGlyphs.length) this._recoverUntil = Date.now() + 9000;
        this.stopPhysics();
        if (negGlyphs.length) this._pendingNeg = [...(this._pendingNeg || []), ...negGlyphs];
        // startPhysics を確実に1回走らせる（rAFが遅れる/バックグラウンド等でも setTimeout で補完）。
        // !this.engine ガードで二重起動しない。記録直後に山が組まれず「降ってこない」不具合の対策。
        const runStart = () => { const el = document.getElementById('shakacase'); if (el && !this.engine) this.startPhysics(el); };
        requestAnimationFrame(() => requestAnimationFrame(runStart));
        setTimeout(runStart, 160);
      }
    });
    this.save();
    clearTimeout(this._t); this._t = setTimeout(() => this.set({ toast: null }), 1800);
  };

  /* 体調・症状の副作用: 自動デバフのオン（そのあとは起きているあいだアイコンが降る＝dripDebuffs） */
  applySymptomEffects(newEntries, recDate, slotId) {
    const out = { activeBuffs: this.state.activeBuffs || [], extraEntries: [], buffAdded: null };
    const symEntries = newEntries.filter(e => e.symptom && e.symId);
    if (!symEntries.length) return out;
    let buffs = [...(this.state.activeBuffs || [])];
    const seen = new Set();
    symEntries.forEach(e => {
      if (seen.has(e.symId)) return;
      seen.add(e.symId);
      const lv = e.level != null ? e.level : 1;
      const mult = (e.buffLv && e.buffLv[lv]) || { bodyFat: 1.2, mindFat: 1.15 };
      const id = 'sym:' + e.symId;
      const nm = e.title || e.name;
      // 自動デバフをオン（既にあれば mult/level を更新）
      const norm = buffs.map(x => (typeof x === 'string' ? { id: x } : x));
      const exists = norm.find(x => x.id === id);
      const entry = { id, title: nm, glyph: e.glyph, mult, symptom: true, symId: e.symId, level: lv, from: recDate, until: null, key: 'symptom', since: (exists && (exists.since || exists.dripAt)) || Date.now(), ...(exists && exists.dripAt ? { dripAt: exists.dripAt } : null) };
      buffs = norm.filter(x => x.id !== id).concat(entry);
      if (!exists) out.buffAdded = nm;
      // 後続の時間帯へのコピーはやめた（起きているあいだ、アイコンが少しずつ降る＝dripDebuffs）
    });
    out.activeBuffs = buffs;
    return out;
  }

  /* ---- テンプレにまとめる（確認画面の明示ボタン。自動では保存しない） ---- */
  openTplSave = () => {
    const first = this.state.searchCart[0];
    this.set({ tplOpen: true, tplName: this.state.framePlan || (first ? first.name : '') });
  };
  closeTpl = () => this.set({ tplOpen: false });
  onTplName = (e) => this.set({ tplName: e.target.value });
  saveTpl = () => {
    const items = this.state.searchCart;
    if (!items.length) { this.set({ tplOpen: false }); return; }
    const name = (this.state.tplName || '').trim() || (this.state.framePlan || items[0].name);
    const k = normTitle(name);
    if (!k) { this.set({ tplOpen: false }); return; }
    const n = items.length;
    const fr = (this.state.searchFracs && this.state.searchFracs.length === n) ? this.state.searchFracs : Array(n).fill(1 / n);
    const timeMode = this.state.confirmMode === 'time';
    const totalMin = timeMode ? this.timeSpanMin() : (this.state.searchTotalMin || (n * 30));
    const mins = fr.map(f => Math.max(1, Math.round(f * totalMin)));
    const d = totalMin - mins.reduce((a, b) => a + b, 0); mins[n - 1] = Math.max(1, mins[n - 1] + d);
    const tasks = items.map((t, i) => ({ name: t.name, glyph: t.glyph, min: mins[i], fat: this.effFat(t, mins[i]) }));
    const templates = { ...(this.state.templates || {}) };
    templates[k] = { act: guessAct(name) || '', delta: tasks.reduce((a, t) => a + t.fat, 0), tasks };
    this.set({ templates, tplOpen: false });
    this.save();
    this.toast('「' + name + '」をテンプレにまとめました');
  };

  /* ================= home / pile（疲労は日をまたいで持ち越す） ================= */
  r2(x) { return Math.round(x * 2) / 2; }
  fmtMD(d) { if (!d) return ''; const p = d.split('-'); return parseInt(p[1], 10) + '/' + parseInt(p[2], 10); }
  fmtMin(m) { m = Math.round(m); if (m < 60) return m + '分'; const h = Math.floor(m / 60), r = m % 60; return r ? h + '時間' + r + '分' : h + '時間'; }
  groupRecords(records) {
    const out = []; const planIdx = {};
    records.forEach(r => {
      const target = Math.abs(r.fat);
      const soFar = r.planned ? (r.dropped || 0) : target;
      const signedSoFar = (r.fat >= 0 ? 1 : -1) * soFar;
      const isPlanned = !!r.planned && (r.dropped || 0) < target;
      if (r.plan) {
        if (planIdx[r.plan] == null) { planIdx[r.plan] = out.length; out.push({ glyph: '📋', title: r.plan, _signed: 0, _planned: false, _count: 0, isPlan: true, idxs: [] }); }
        const g = out[planIdx[r.plan]];
        g._signed += signedSoFar; g._count += 1; if (isPlanned) g._planned = true;
        if (r.frame) g._frame = true;
        if (r._i != null) g.idxs.push(r._i);
      } else {
        out.push({
          glyph: r.glyph, title: r.name + (r.after ? ' ⏰' : ''), subText: '', hasSub: false, planned: isPlanned,
          fatText: isPlanned ? ((r.dropped || 0) + '/' + target) : (r.fat >= 0 ? '+' + r.fat : '' + r.fat),
          fatColor: isPlanned ? '#a5a39a' : '#f5994e',
          idx: r._i,
        });
      }
    });
    out.forEach(g => {
      if (!g.isPlan) return;
      if (g._frame && g._count === 1) {
        // 行動待ちの枠（カレンダー取り込み・初回）
        g.isFrame = true; g.subText = 'タップして行動を入れる'; g.hasSub = true;
        g.planned = true; g.fatText = ''; g.fatColor = '#a5a39a';
      } else {
        g.subText = g._count + '件のタスク'; g.hasSub = true; g.planned = g._planned;
        g.fatText = (g._signed >= 0 ? '+' + g._signed : '' + g._signed);
        g.fatColor = g._planned ? '#a5a39a' : '#f5994e';
      }
    });
    return out;
  }

  /* ホームのタイムライン（Figma「home」）: 1回の記録＝1つの投稿。起床・就寝は記録がなくても枠を出す。
     投稿の見出し＝テンプレ/予定名 → なければいちばん多かった行動（同数なら上のもの）。アイコンは実行時間がいちばん長い行動。
     終わった投稿は薄く。時間帯の区切り（朝・午前・午後・夜）ごとに並べる */
  homePosts() {
    const st = this.state, d = this.homeDateStr(), now = Date.now(), today = todayStr();
    const freq = st.actFreq || {};
    const colorOf = {}; this.allItems().forEach(it => { colorOf[it.name] = it.color; });
    const rows = st.entries.map((e, i) => ({ e, i })).filter(({ e }) => e.date === d && !e.exp && !e.wakeAdd);
    const groups = {}, order = [];
    rows.forEach(({ e, i }) => {
      const k = e.gid || (e.plan ? 'plan:' + e.plan : 'one:' + i);
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push({ e, i });
    });
    // 体調・心の調子の記録（起床・就寝・つぶやき）。前回の記録との差を矢印で
    const condRecs = [
      ...(st.wakeLog || []).map(w => ({ ts: w.ts, cond: w.cond, mood: w.mood })),
      ...(st.bedLog || []).map(b => ({ ts: b.ts, cond: b.cond, mood: b.mood })),
      ...st.entries.filter(e => !e.exp && e.event && (e.cond != null || e.mindCond != null) && e.from).map(e => ({ ts: entryStartTs(e), cond: e.cond, mood: e.mindCond })),
    ].filter(x => x.ts).sort((a, b) => a.ts - b.ts);
    const arrow0 = (cur, prev) => (cur == null || prev == null ? '' : cur > prev ? '↑' : cur < prev ? '↓' : '→');
    const condOf = (rec) => {
      if (!rec) return null;
      const before = condRecs.filter(x => x.ts < rec.ts);
      const pc = [...before].reverse().find(x => x.cond != null), pm = [...before].reverse().find(x => x.mood != null);
      return { body: rec.cond, mind: rec.mood, temp: rec.temp, bodyArrow: arrow0(rec.cond, pc && pc.cond), mindArrow: arrow0(rec.mood, pm && pm.mood) };
    };
    const sg = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '±0');
    const hmText = (hm) => (hm || '').replace(/^0(\d)/, '$1');
    const posts = order.map(k => {
      const list = groups[k].sort((a, b) => (a.e.from || '').localeCompare(b.e.from || ''));
      const es = list.map(x => x.e);
      const first = es[0];
      // いちばん多かった行動（同数なら上）
      const cnt = {}; es.forEach(e => { cnt[e.title] = (cnt[e.title] || 0) + 1; });
      let top = es[0]; es.forEach(e => { if (cnt[e.title] > cnt[top.title]) top = e; });
      // アイコンは実行時間がいちばん長い行動（同じ行動は合計・同じなら上）
      const durOf = {}; es.forEach(e => { durOf[e.title] = (durOf[e.title] || 0) + (entryMin(e) || 0); });
      let longest = es[0]; es.forEach(e => { if (durOf[e.title] > durOf[longest.title]) longest = e; });
      const label = (es.find(e => e.postTitle) || {}).postTitle || first.moodLabel || first.plan || top.title;
      const note = (es.find(e => e.note) || {}).note || '';
      const from = first.from || '';
      const lastEnd = es.filter(e => e.to).sort((a, b) => entryEndTs(b) - entryEndTs(a))[0];
      const to = lastEnd ? lastEnd.to : '';
      const endTs = Math.max(...es.map(e => (e.to ? entryEndTs(e) : 0)));
      const sum = es.reduce((a, e) => a + (e.delta || 0), 0);
      const frame = es.length === 1 && first.needsSetup;
      const g = { idxs: list.map(x => x.i), title: label, glyph: entryGlyph(longest), isPlan: !!first.plan && !first.gid, planName: first.plan || null, isFrame: frame, plan: first.plan };
      const isTweet = es.length === 1 && first.event;
      return {
        cond: isTweet && (first.cond != null || first.mindCond != null || first.temp != null) ? condOf({ ts: entryStartTs(first), cond: first.cond, mood: first.mindCond, temp: first.temp }) : null,
        key: k, sortHm: from, slot: this.slotOf(first),
        glyph: entryGlyph(longest), head: label + (es.length === 1 && es[0].reps > 0 ? ' ' + es[0].reps + '回' : ''), time: hmText(from) + (!isTweet && to && to !== from ? '〜' + hmText(to) : ''), main: note, isNote: !!note, // タイトルはいつも時刻の左。本文はコメントだけ
        sumText: frame || (isTweet && !sum) ? '' : sg(sum), planned: es.some(e => e.planned),
        frameHint: frame ? 'タップして行動を入れる' : '',
        items: es.length > 1 ? es.map(e => {
          const f = freq[normTitle(e.title)] || {};
          return { glyph: entryGlyph(e), name: e.title + (e.reps > 0 ? ' ' + e.reps + '回' : ''), sumText: sg(e.delta || 0), color: colorOf[e.title] || '#d8d5cb', req: !!f.req, fav: !!f.fav };
        }) : [],
        onTap: () => (isTweet ? this.openMoodEdit(list[0].i) : frame ? this.openFrameFill({ ...g, isPlan: true }) : this.openEditFlow(g)),
        onMenu: () => this.openRecMenu(isTweet ? { ...g, tweetIdx: list[0].i } : g),
      };
    });
    // 起床・就寝（記録がなくても出す。タップで記録画面へ）
    const wk = (st.wakeLog || []).find(w => w.date === d);
    const bd = (st.bedLog || []).find(b => b.date === d);
    const moon = (st.collected || []).reduce((a, c) => (c.glyph === '🌙' && c.ts && dateToStr(new Date(c.ts)) === d) ? a + (c.amount || 1) : a, 0);
    const wakeHm = wk ? (wk.up || tsToHmOn(d, wk.ts)) : '';
    const bedHm = bd ? tsToHmOn(d, bd.ts) : '';
    // 起床後の記録をまだ入れていない日は、右の回復の数（🌙）を出さない
    posts.push({
      key: 'wake', kind: 'wake', sortHm: wakeHm || '00:00', slot: 'asa', glyph: '🌅',
      head: '起床後の記録', time: hmText(wakeHm), main: wk ? (wk.note || '') : '', empty: !wk, isNote: !!(wk && wk.note),
      sumText: wk && moon ? '−' + moon : '', past: !!wk, cond: wk ? condOf({ ts: wk.ts, cond: wk.cond, mood: wk.mood }) : null,
      // 今日の枠は wakeDay（就寝を押し忘れて朝5時前に起きたら次の日の起床）。前の日の枠ならその日
      onTap: () => this.goSleep(d === today ? null : d), onMenu: wk ? () => this.openRecMenu({ logKind: 'wake', logDate: d, title: '起床後の記録', glyph: '🌅' }) : () => this.goSleep(d === today ? null : d),
    });
    posts.push({
      key: 'bed', kind: 'bed', sortHm: bedHm || '99:99', slot: 'yoru', glyph: '🌙',
      head: '就寝前の記録', time: hmText(bedHm), main: bd ? (bd.note || '') : '', empty: !bd, isNote: !!(bd && bd.note),
      sumText: '', past: !!bd, cond: bd ? condOf({ ts: bd.ts, cond: bd.cond, mood: bd.mood }) : null,
      onTap: () => this.goBed(d), onMenu: bd ? () => this.openRecMenu({ logKind: 'bed', logDate: d, title: '就寝前の記録', glyph: '🌙' }) : () => this.goBed(d),
    });
    // 就寝前の記録は薄くしない。就寝の記録をしたら、その日の記録はぜんぶ濃く
    // いまの時間帯（今日を見ているとき）の投稿だけ濃く、ほかの時間帯は薄く。
    // 就寝前の記録はいつも濃く、就寝を記録したらその日は全部濃く。今日以外の日は全部濃く
    const nowSlot = d === today ? this.slotNow() : null;
    posts.forEach(p => { p.past = !!nowSlot && !bd && p.kind !== 'bed' && p.slot !== nowSlot; });
    posts.sort((a, b) => (a.sortHm || '').localeCompare(b.sortHm || ''));
    // 時間帯の区切り
    const names = Object.fromEntries(SLOTS.map(x => [x.id, x.name]));
    // 時間帯はいつも全部出し、それぞれのいちばん下に「記録を追加」（その時間帯で記録画面を開く）
    const sidOf = (p) => (p.kind === 'wake' ? (wakeHm ? this.slotOf({ from: wakeHm }) : 'asa') : p.slot);
    const out = [];
    SLOTS.forEach(sl => {
      out.push({ divider: true, key: 'div:' + sl.id, slot: sl.id, name: names[sl.id] || '' });
      posts.filter(p => sidOf(p) === sl.id).forEach(p => out.push(p));
      out.push({ addRec: true, key: 'add:' + sl.id, slot: sl.id, onAdd: () => this.openRecord(sl.id) });
    });
    return { rows: out, isToday: d === today };
  }

  /* 時間に合わせたひとこと（ホーム）
     - 朝（5〜12時）でまだ今日の起床の記録がない → 睡眠はどうだった？起床後の記録で教えて
     - いつもの就寝の1時間前から（就寝の記録がまだ）→ そろそろ寝る時間ですね（いつもの就寝＝直近7回の平均、なければ23時） */
  timeOfDayLine() {
    const st = this.state, now = Date.now(), h = new Date(now).getHours();
    const pickL = (k) => { const a = Ikoi.lines(k); return a.length ? a[Math.floor(now / 3600000) % a.length] : ''; };
    if (h >= 5 && h < 12 && !(st.wakeLog || []).some(w => w.date === this.wakeDay())) return pickL('HOME_MORNING_NOWAKE');
    const t = todayStr();
    if ((st.bedLog || []).some(b => b.date === t)) return '';
    const mins = (st.bedLog || []).filter(b => b.ts && !b.late).slice(-7).map(b => (b.ts - hmToTsOn(b.date, '00:00')) / 60000).filter(m => m >= 18 * 60 && m < 30 * 60);
    const usual = mins.length ? mins.reduce((a, b) => a + b, 0) / mins.length : 23 * 60;
    const nowMin = (now - hmToTsOn(t, '00:00')) / 60000;
    if (nowMin >= usual - 60) return pickL('HOME_BEDTIME');
    return '';
  }

  /* 画面サイズ: 実際のアプリ画面要素を実測（PC表示のスマホ枠にも追従） */
  _screenRef = React.createRef();
  screenW() {
    const el = (this._foldSplit && this._shakaPaneRef.current) || this._screenRef.current;
    const rail = this._flip && this._flip.kind === 'cover' && !this._foldSplit ? (getFlip().railW || 56) : 0; // サブ: 右端の縦ナビのぶんを除く
    return ((el && el.clientWidth) || Math.min(480, window.innerWidth || 372)) - rail;
  }
  screenH() {
    if (this._foldSplit && this._shakaPaneRef.current) return this._shakaPaneRef.current.clientHeight || 300; // 折っている時: 折り目より上だけ（ナビは下の画面）
    const el = this._screenRef.current; return ((el && el.clientHeight) || window.innerHeight || 812) - this.navH();
  }
  /* ---- Galaxy Z Flip 用の表示（開発者モードだけ・flip.js） ---- */
  _shakaPaneRef = React.createRef();
  // 山の箱の大きさ（物理の座標）。サブの zoom 中は getBoundingClientRect が縮んだ値を返すので元の単位に戻す
  caseSize(el) {
    const r = el.getBoundingClientRect(), z = (this._flip && this._flip.zoom) || 1;
    return { width: r.width / z, height: r.height / z };
  }
  navH() { return this._flip && this._flip.kind === 'cover' ? (getFlip().navH || 0) : 64; }
  // シャカの山が見えているか（折っている時はホームでも上にシャカ）
  isFoldSplit(s = this.state) { return !!(this._flip && this._flip.kind === 'fold') && ['home', 'shaka'].includes(s.screen); }
  get _foldSplit() { return this.isFoldSplit(); }
  isShakaView(s = this.state) { return s.screen === 'shaka' || (s.screen === 'home' && this.isFoldSplit(s)) || (this.isDesk(s) && s.screen !== 'collect'); }
  /* PC の横画面（机）: 本棚・行動選択・実行中・ホーム・シャカを横に並べる。マウスで使う横長の画面（幅1200px以上）だけ */
  isDesk(s = this.state) { return !!this._desk && !['onboard', 'cycle', 'ipadTest'].includes(s.screen); }
  // 机の画面で、横に並べる画面（それ以外の画面は上に重ねて出す）
  isDeskBase(s = this.state) { return ['home', 'shaka', 'bookshelf', 'record', 'run'].includes(s.screen); }
  updateFlip = () => {
    const f = computeFlip(Ikoi.isDev());
    const prev = this._flip || {};
    this._flip = f;
    const b = document.body.classList;
    // iPad（開発者モードだけ）: スマホ枠をやめて画面いっぱい
    const tb = computeTablet(Ikoi.isDev()), prevTb = this._tablet || {};
    this._tablet = tb;
    b.toggle('kame-tablet', tb.on); b.toggle('kame-tablet-land', tb.on && tb.land);
    const tbChanged = prevTb.on !== tb.on || prevTb.land !== tb.land;
    b.toggle('kame-cover', f.kind === 'cover'); b.toggle('kame-fold', f.kind === 'fold');
    let fine = false; try { fine = window.matchMedia('(pointer: fine)').matches; } catch (e) { /* ignore */ }
    const desk = !tb.on && f.kind !== 'cover' && f.kind !== 'fold' && fine && window.innerWidth >= 1200 && window.innerWidth > window.innerHeight;
    const deskChanged = !!this._desk !== desk;
    this._desk = desk; b.toggle('kame-desk', desk); Ikoi.setDesk(desk);
    document.documentElement.style.setProperty('--kame-rail', (getFlip().railW || 56) + 'px');
    document.documentElement.style.setProperty('--kame-zoom', String(f.zoom || 1));
    const changed = tbChanged || prev.kind !== f.kind || prev.foldTop !== f.foldTop || prev.foldBottom !== f.foldBottom || prev.zoom !== f.zoom || prev.split !== f.split || this._flipNavKey !== JSON.stringify(getFlip());
    this._flipNavKey = JSON.stringify(getFlip());
    // サブのまま画面の高さだけ変わった時も、古い大きさの箱のままにしない
    const caseEl = f.kind === 'cover' && this.engine ? document.getElementById('shakacase') : null;
    const caseChanged = !!caseEl && (() => { const c = this.caseSize(caseEl); return Math.abs(c.width - this._caseW) > 2 || Math.abs(c.height - this._caseH) > 2; })();
    // 机の画面: 窓の大きさや並べる画面の数が変わってシャカの箱の大きさが変わったら作り直す
    const deskEl = this._desk && this.engine ? document.getElementById('shakacase') : null;
    const deskCase = !!deskEl && (() => { const c = this.caseSize(deskEl); return Math.abs(c.width - this._caseW) > 2 || Math.abs(c.height - this._caseH) > 2; })();
    if (changed || caseChanged || deskChanged || deskCase) {
      // 山の箱の大きさが変わるので作り直す（次の tick で新しい大きさで始まる）
      if (this.engine) { this._pileLayout = null; this.stopPhysics(); }
      this.forceUpdate();
    }
  };
  // 100個で画面全体を埋めるサイズ。100を超えたら縮小して画面に収める（あふれ対策）
  calcR(w, h, count) {
    const area = Math.max(1, w) * Math.max(1, h);
    // 【重要】絵文字100個でその画面が上から下まで満杯（100個の時は少し上にはみ出すくらい）になる大きさ。
    // 画面の実寸(area)から計算するので機種で自動調整。100を超えても縮小せず同じ大きさのまま画面の外（上）へ積む。
    // ※ memory: emoji-pile-fill-rule（何度も指摘される最重要ルール）
    // FILL_UNIT: この個数で画面いっぱいになる。物理でこんもり積む都合で実効の詰まりが良く、
    // 100だと6〜7割の量でも8割の高さまで来て「大きすぎ」に見えたため 125 に。100個で概ね満杯・少数でも高く見えすぎない。
    const FILL_UNIT = 125;
    const r = Math.sqrt(area * 1.0 / (FILL_UNIT * Math.PI));
    return Math.max(8, Math.min(r, 60));
  }
  /* 今この画面で積む絵文字の数（シャカ・ホーム・睡眠で共通） */
  pileCount() {
    return (this.state.dayOffset === 0 ? this.pileGlyphs().length : this.currentBag().length);
  }

  /* 積む絵文字（旧本番 createPileBag と同じ考え方）:
     山＝全日付の正の疲労だけ。マイナス（回復）記録は山から直接引かず、
     マイナスの絵文字が降ってプラスにぶつかったぶん（consumed）だけ古い順に減る。 */
  /* サンプル表示中は「山＝表示中の1日ぶんの負荷」に絞る（履歴は本棚で見る）。
     全日付を積むと年ぶんで巨大になり重いため、サンプル分だけ当日にしぼる。 */
  _sampleWindowDay() {
    const s = this.state.screen;
    if (s === 'bed1' || (s === 'shaka' && this.state.bedFlow)) return this.bedDay();
    return (s === 'home' || s === 'record' || s === 'wake1') ? this.homeDateStr() : todayStr();
  }
  pileSource() {
    const consumedRaw = this.state.consumed || 0;
    const day = this.state.sampleMode ? this._sampleWindowDay() : null;
    // 軽いキャッシュ（entries参照・consumed・当日が同じなら再計算しない）
    if (this._psRef === this.state.entries && this._psConsumed === consumedRaw && this._psDay === day && this._psRun === this.state.run && this._psArr) return this._psArr;
    let out;
    const bal = day != null && this._sampleBalance ? this._sampleBalance[day] : null;
    if (day != null && bal != null) {
      // サンプル: 前日からの繰り越し込みの「寝る前の山の量」= bal 個。直近の疲労絵文字から取る（逆順で必要数だけ）
      const sorted = sortEntries(this.state.entries);
      out = []; let need = bal;
      for (let i = sorted.length - 1; i >= 0 && need > 0; i--) {
        const r = sorted[i];
        if (r.exp || !r._sample || r.date > day || (r.delta || 0) <= 0) continue;
        const n = r.planned ? (r.dropped || 0) : r.delta;
        const take = Math.min(n, need);
        for (let k = 0; k < take; k++) out.push({ g: entryGlyph(r), isNew: false });
        need -= take;
      }
      out.reverse(); // 古い→新しい
      // 実ユーザーの記録（非サンプル）があれば上に足す
      this.state.entries.forEach(r => {
        if (r.exp || r._sample || (r.delta || 0) <= 0 || (r.date && r.date > todayStr())) return;
        const n = r.planned ? (r.dropped || 0) : r.delta;
        for (let k = 0; k < n; k++) out.push({ g: entryGlyph(r), isNew: !!r._new && k >= (r._newSkip || 0) });
      });
      this._pushRunUnits(out);
    } else {
      const src = day ? this.state.entries.filter(e => !e._sample || e.date === day) : this.state.entries;
      const stack = [], today = todayStr();
      sortEntries(src).forEach(r => {
        if (r.exp || (r.date && r.date > today)) return; // 明日以降の記録は今日の山に入れない
        if (r.delta > 0) {
          const n = r.planned ? (r.dropped || 0) : r.delta;
          for (let i = 0; i < n; i++) stack.push({ g: entryGlyph(r), isNew: !!r._new && i >= (r._newSkip || 0) }); // _newSkip: 実行中にもう降らせたぶん
        }
      });
      this._pushRunUnits(stack);
      const consumed = Math.min(consumedRaw, stack.length);
      out = stack.slice(consumed);
    }
    this._psRef = this.state.entries; this._psConsumed = consumedRaw; this._psDay = day; this._psRun = this.state.run; this._psArr = out;
    return out;
  }
  // 実行中にもう降らせたプラスの絵文字（いちばん新しい側に積む）
  _pushRunUnits(arr) {
    const units = this.runPosUnits(), nw = (this.state.run && this.state.run.newPos) || 0;
    units.forEach((g, k) => arr.push({ g, isNew: k >= units.length - nw }));
  }
  /* 山の正の合計（consumed のキャップ用・旧本番 pilePositiveTotal） */
  pilePositiveTotal(entries) {
    return (entries || this.state.entries).reduce((a, e) => a + (e.delta > 0 && !e.exp ? (e.planned ? (e.dropped || 0) : e.delta) : 0), 0)
      + (entries ? 0 : this.runPosUnits().length);
  }
  pileGlyphs() { return this.pileSource().map(x => x.g); }
  // old/new を分け、新しく記録した分だけ上から降らせる
  pileGlyphsMarked() {
    const kept = this.pileSource();
    const old = kept.filter(x => !x.isNew), nw = kept.filter(x => x.isNew);
    return [...old, ...nw];
  }
  clearNewFlags() {
    if (this.state.run && this.state.run.newPos) this.updRun(run => ({ ...run, newPos: 0 }));
    if (!this.state.entries.some(e => e._new)) return;
    const entries = this.state.entries.map(e => { if (!e._new) return e; const { _newSkip, ...rest } = e; return { ...rest, _new: false }; }); // eslint-disable-line no-unused-vars
    this.set({ entries });
  }

  /* 積む絵文字の配置（ホーム背景・睡眠画面で共通に使う唯一の生成元）。
     y は画面下端からの高さ（Sleep/Home は bottom:y で配置）。 */
  makePile(seed) {
    const W = this.screenW(), H = this.screenH();
    const count = this.pileCount();
    const r = this.calcR(W, H, count);
    const d = r * 2, font = Math.round(r * 1.6);
    // 振って変わった形が保存されていればそれを背景にも使う（勝手に整列しない）
    let saved = this._pileLayout;
    if (saved && saved.length) {
      // シャカで見えていた並び・余裕をそのまま使う（詰め直さない）。
      // 山が減っていたら（睡眠・ゴミ箱・消費）一番上の絵文字から外す。増えていたら（記録直後）山の上に足す。
      const glyphs = this.pileGlyphs();
      const target = glyphs.length;
      let base = saved.slice(0, 200).map(sp => ({
        e: sp.g,
        x: Math.round(sp.x * W - r),
        y: Math.round(H - sp.y * H - r),
        r2: Math.round(((sp.a || 0) * 180) / Math.PI),
        s: font,
      }));
      if (base.length > target) base = base.sort((p, q) => p.y - q.y).slice(0, target); // 低い（下の）ものを残す
      if (base.length && base.length < target) {
        const extras = glyphs.slice(base.length, Math.max(200, base.length));
        const cols = Math.max(1, Math.floor(W / d));
        const colTop = Array(cols).fill(0); // 各列の、いまの山の上端（下端からの高さ）
        base.forEach(p => { const c = Math.min(cols - 1, Math.max(0, Math.floor((p.x + r) / d))); colTop[c] = Math.max(colTop[c], p.y + d * 0.9); });
        let s2 = 11; const rng2 = () => { s2 = (s2 * 9301 + 49297) % 233280; return s2 / 233280; };
        extras.forEach((g) => {
          let c = 0; for (let k = 1; k < cols; k++) if (colTop[k] < colTop[c]) c = k; // いちばん低い列に積む（自然に山になる）
          base.push({ e: g, x: Math.round(c * d + (rng2() - 0.5) * d * 0.3), y: Math.round(colTop[c]), r2: Math.round((rng2() - 0.5) * 54), s: font });
          colTop[c] += d * 0.9;
        });
      }
      // 山全体が下端から浮いていたら（振った形の保存など）、形はそのままで下端に寄せて隙間を無くす
      if (base.length) {
        const minY = Math.min(...base.map(p => p.y));
        if (minY > 0) base.forEach(p => { p.y -= minY; });
      }
      return base;
    }
    const glyphs = this.pileGlyphs().slice(-200); // 上限は新しい側を残す
    let s = seed; const rng = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const cols = Math.max(1, Math.floor(W / d)), out = [];
    const n = glyphs.length;
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols), col = i % cols;
      const x = Math.round(col * d + (row % 2 ? d / 2 : 0) + (rng() - 0.5) * (d * 0.35));
      out.push({
        e: glyphs[i % glyphs.length],
        x: Math.max(-8, Math.min(W - d + 8, x)),
        y: Math.max(-6, Math.round(row * d * 0.82 + (rng() - 0.5) * (d * 0.25))),
        r2: Math.round((rng() - 0.5) * 54),
        s: font,
      });
    }
    return out;
  }

  cartItems() { return this.allItems().filter(t => this.state.cart[t.id]); }

  /* 過去日のシャカ: その日の entries から絵文字の袋を作る */
  currentBag() {
    if (this.state.dayOffset === 0) return this.pileGlyphs();
    const date = shiftDate(todayStr(), this.state.dayOffset);
    const g = [];
    sortEntries(this.state.entries).filter(e => e.date === date && !e.exp).forEach(r => {
      // 明日以降の日を見ているときは、予定ぶんも全部積んだ形で見せる
      if (r.delta > 0) { const n = r.planned && date <= todayStr() ? (r.dropped || 0) : r.delta; for (let i = 0; i < n; i++) g.push(entryGlyph(r)); }
    });
    return g;
  }
  rebuildPhysics() {
    this.stopPhysics();
    requestAnimationFrame(() => {
      const el = document.getElementById('shakacase');
      if (el && !this.engine) this.startPhysics(el);
    });
  }
  /* シャカで前後に動ける範囲。データがある最古〜最新の日（未来の予定も含む）をオフセットで返す。
     サンプル表示中は「毎年くりかえし」を1年ぶんたどれるよう広めにとり、移動時に ensureSample で生成する。 */
  dayOffsetRange() {
    const t = todayStr();
    let min = 0, max = 0;
    for (const e of this.state.entries) {
      if (e.exp || !(e.delta > 0 || e.planned)) continue;
      const off = Math.round((strToDate(e.date).getTime() - strToDate(t).getTime()) / 86400000);
      if (off < min) min = off;
      if (off > max) max = off;
    }
    if (this.state.sampleMode) { min = Math.min(min, -366); max = Math.max(max, 31); }
    return { min, max };
  }
  prevDay = () => {
    const { min } = this.dayOffsetRange();
    if (this.state.dayOffset <= min) return;
    const off = this.state.dayOffset - 1;
    if (this.state.sampleMode) this.ensureSample(shiftDate(todayStr(), off));
    this.set({ dayOffset: off, ...this._predSwitchDay(off) }); this.rebuildPhysics();
  };
  nextDay = () => {
    const { max } = this.dayOffsetRange();
    if (this.state.dayOffset >= max) return;
    const off = this.state.dayOffset + 1;
    if (this.state.sampleMode) this.ensureSample(shiftDate(todayStr(), off));
    this.set({ dayOffset: off, ...this._predSwitchDay(off) }); this.rebuildPhysics();
  };

  /* ================= navigation ================= */
  goHome = () => this.set({ screen: 'home' });
  goShaka = () => { this.set({ screen: 'shaka' }); if (this.state.gyroMode) this.enableMotion(); requestAnimationFrame(() => { const el = document.getElementById('shakacase'); if (el && !this.engine) this.startPhysics(el); }); };
  goRecordNow = () => this.openRecord(this.slotNow());
  setMainScreen = (v) => { this.set({ mainScreen: v }); this.save(); };
  goMypage = () => this.set({ screen: 'mypage' });
  goIkoiEdit = () => { this._ikoiBack = 'mypage'; this.set({ screen: 'ikoiEdit', ikoiTarget: null }); };
  /* いこいさんの編集マーク: いま出ているセリフの元のセリフを探して編集画面へ（つないだ文で複数あるときは選ぶ）。戻ると元の画面へ */
  editIkoiLine = (text) => {
    const ms = Ikoi.findLines(text);
    if (ms.length > 1) { this.set({ ikoiPick: ms }); return; }
    this.openIkoiAt(ms[0] || null);
  };
  openIkoiAt = (m) => { this._ikoiBack = this.state.screen; this.set({ ikoiPick: null, screen: 'ikoiEdit', ikoiTarget: m ? { key: m.key, idx: m.idx } : null }); };
  closeIkoiEdit = () => this.set({ screen: this._ikoiBack || 'mypage', ikoiTarget: null });
  goResearchAdmin = () => this.set({ screen: 'researchAdmin' });
  /* ---- 研究への協力（協力者ID） ---- */
  /* 協力者IDの頭のアルファベット＝実験の期間。その期間の収集期間（start〜end、空なら制限なし） */
  // 人ごとの開始日・終了日（config/research の people）があれば、そちらを優先
  researchPeriod(code) {
    const c = this._resCfg || {}, a = (c.periods || {})[(code || '')[0]] || null, o = (c.people || {})[code];
    if (!o) return a;
    return { ...(a || {}), ...(o.start ? { start: o.start } : {}), ...(o.end ? { end: o.end } : {}) };
  }
  inResearchPeriod(code, d) { const p = this.researchPeriod(code); if (!p) return true; return (!p.start || d >= p.start) && (!p.end || d <= p.end); }
  // 送る日: 期間内で、番号を変えた人は新しい番号で使い始めた日（start）から
  researchSendable(r, d) { return this.inResearchPeriod(r.code, d) && (!r.start || d >= r.start); }
  joinResearch = async (raw) => {
    const code = (raw || '').trim().toUpperCase();
    if (!/^[A-Z][0-9]{2}$/.test(code)) return '協力者IDはアルファベット1文字＋数字2桁です（例: A01）';
    if (!this.state.user) return 'ログインが必要です';
    try { this._resCfg = await loadResearchConfig(); } catch (e) { /* そのまま */ }
    const per = this.researchPeriod(code);
    if (!per) return '「' + code[0] + '」の期間はまだ設定されていません';
    if (per.end && todayStr() > per.end) return '「' + code[0] + '」の期間は終わっています';
    // 協力者IDを変える（B02 → C01 など）: 前の番号の送ったデータは残して止め、新しい番号で使い始めた日（期間の開始より前なら開始日）を1日目にする
    const old = this.state.research;
    const moving = !!(old && old.code && old.code !== code);
    const extra = moving
      ? { start: [todayStr(), per.start || ''].sort().pop(), prev: [...new Set([...(old.prev || []), old.code])].filter(c => c !== code) }
      : { ...(old && old.code === code && old.start ? { start: old.start } : {}), ...(old && old.prev ? { prev: old.prev } : {}) };
    try {
      await researchJoin(code);
      if (moving && old.on) { try { await researchStop(old.code); } catch (e) { /* 前の番号はそのまま */ } }
      const r = { on: true, code, since: Date.now(), ...extra };
      this.set({ research: r }); this.save();
      // それまでの記録からも集計して送る（その期間の日だけ）
      const days = summarizeDays(this.state, researchDates(this.state).filter(d => this.researchSendable(r, d)));
      if (Object.keys(days).length) await researchPutDays(code, days);
      this.set({ research: { ...r, lastSent: Date.now() } }); this.save();
      this.toast(moving ? old.code + ' から ' + code + ' に変えました' : '研究への協力を始めました');
      return '';
    } catch (e) {
      return e && e.code === 'permission-denied' ? 'このIDは使えません（ほかの人が使っているか、まだ準備ができていません）' : '送信できませんでした';
    }
  };
  /* 保存のたびに（少し待ってから）直近3日を集計して、最近2日ぶんを送る */
  researchSync() {
    const r = this.state.research;
    if (!r || !r.on || !r.code || !this.state.user) return;
    clearTimeout(this._resT);
    this._resT = setTimeout(async () => {
      const t = todayStr(), dates = [shiftDate(t, -2), shiftDate(t, -1), t];
      const all = summarizeDays(this.state, dates);
      // 収集期間の日だけ送る
      const send = {}; [dates[1], dates[2]].forEach(d => { if (this.researchSendable(r, d)) send[d] = all[d]; });
      if (!Object.keys(send).length) return;
      try {
        await researchPutDays(r.code, send);
        this.setState(s => ({ research: s.research && s.research.on ? { ...s.research, lastSent: Date.now() } : s.research }));
      } catch (e) { /* 通信できないときは次の保存で */ }
    }, 5000);
  }
  stopResearch = async () => {
    const r = this.state.research; if (!r) return;
    try { await researchStop(r.code); } catch (e) { /* ignore */ }
    clearTimeout(this._resT);
    this.set({ research: { ...r, on: false } }); this.save();
    this.toast('研究への協力をやめました');
  };
  deleteResearch = async () => {
    const r = this.state.research; if (!r || !r.code) return;
    try { await researchDelete(r.code); } catch (e) { this.toast('削除できませんでした'); return; }
    clearTimeout(this._resT);
    this.set({ research: null }); this.save();
    this.toast('送ったデータを削除しました');
  };
  /* 記録・予定の疲労を体と心に分ける（記録は合計しか持たないので、同じ名前の行動の体:心の比で分ける。わからなければ半々） */
  entryBodyMind(e) {
    const d = Math.abs(e.delta || 0);
    const it = this.allItems().find(t => t.name === e.title) || SEARCH_DB.find(t => t.name === e.title);
    const b = it && typeof it.body === 'number' ? it.body : 1, m = it && typeof it.mind === 'number' ? it.mind : 1;
    return b + m > 0 ? { body: d * b / (b + m), mind: d * m / (b + m) } : { body: d / 2, mind: d / 2 };
  }
  /* マイページの名前を3秒以内に7回タップ → 開発者モードの切り替え（スマホの「ビルド番号を連打」と同じ） */
  tapDevSecret = () => {
    const now = Date.now();
    this._devTaps = (this._devTaps || []).filter(t => now - t < 3000).concat(now);
    if (this._devTaps.length < 7) return;
    this._devTaps = [];
    const on = !Ikoi.isDev();
    Ikoi.setDev(on);
    this.set({ toast: on ? '開発者モードになりました' : '開発者モードを終了しました' });
    clearTimeout(this._t); this._t = setTimeout(() => this.set({ toast: null }), 1800);
  };
  goBookshelf = () => { this.set({ screen: 'bookshelf' }); this.ensureSample(todayStr()); };
  setBookFav = (key) => {
    const bookFav = { ...(this.state.bookFav || {}) };
    if (bookFav[key]) delete bookFav[key]; else bookFav[key] = true;
    this.set({ bookFav }); this.save();
  };
  /* 本棚のコメント（自分で書いていない日）: その日に自分で入れたコメントを、ホームの並び（時刻順）で1行ずつ空けて並べる
     起床後の記録のひとこと → 記録・つぶやきのコメント（まとまりは1つ） → 就寝前の記録のひとこと */
  bookAutoDiary(d) {
    const st = this.state, out = [];
    const wk = (st.wakeLog || []).find(w => w.date === d);
    if (wk && (wk.note || '').trim()) out.push({ t: wk.up || tsToHmOn(d, wk.ts), s: wk.note.trim() });
    const seen = new Set();
    (st.entries || []).forEach(e => {
      if (e.date !== d || e.exp || e._sample || !(e.note || '').trim()) return;
      const k = e.gid || e;
      if (seen.has(k)) return; seen.add(k);
      out.push({ t: e.from || '', s: e.note.trim() });
    });
    out.sort((a, b) => a.t.localeCompare(b.t));
    const bd = (st.bedLog || []).find(b => b.date === d);
    if (bd && (bd.note || '').trim()) out.push({ t: '99', s: bd.note.trim() });
    return out.map(x => x.s).join('\n\n');
  }
  setBookDiary = (key, val) => {
    const bookDiary = { ...(this.state.bookDiary || {}) };
    if (val) bookDiary[key] = val; else delete bookDiary[key];
    this.set({ bookDiary }); this.save();
  };
  /* 今週の目標（月曜の朝の「今日の予定」で決める・1行） */
  setWeekGoal = (val, day) => {
    const key = weekMonday(day || todayStr()), weekGoals = { ...(this.state.weekGoals || {}) };
    const t = String(val || '').replace(/\s*\n\s*/g, ' ').slice(0, WEEK_GOAL_MAX);
    if (t.trim()) weekGoals[key] = t; else delete weekGoals[key];
    this.set({ weekGoals }); this.save();
  };
  /* 今週の目標に関連する行動（目標の先頭にアイコン）。id=null で外す */
  setWeekGoalAct = (id, day) => {
    const key = weekMonday(day || todayStr()), weekGoalActs = { ...(this.state.weekGoalActs || {}) };
    if (id) weekGoalActs[key] = id; else delete weekGoalActs[key];
    this.set({ weekGoalActs }); this.save();
  };
  weekGoalGlyph(day) {
    const id = (this.state.weekGoalActs || {})[weekMonday(day || todayStr())];
    const it = id ? this.itemById(id) : null;
    return it ? it.glyph : null;
  }
  /* 目標に関連づける行動の候補（カテゴリごと。体調・非表示のカテゴリ・プロフィールで外した行動は出さない） */
  goalActCats() {
    const hc = this.state.hiddenCats || [], excl = this.profileExcl();
    return this.allCats().filter(c => !PICK_REMOVED_CATS.includes(c.id) && !hc.includes(c.id)).map(c => ({
      id: c.id, name: c.name, color: this.catColor(c.color),
      items: c.items.filter(t => !excl.has(normTitle(t.name))).map(t => ({ id: t.id, name: t.name, glyph: t.glyph })),
    })).filter(c => c.items.length);
  }
  /* その日の起床記録（サンプルモードではサンプルの起床も） */
  wakeOn(d) {
    const w = (this.state.wakeLog || []).find(x => x.date === d);
    if (w) return w;
    const sw = this.state.sampleMode ? (this._sampleWake || {})[d] : null;
    return sw ? { date: d, ts: hmToTsOn(d, '00:00') + sw.min * 60000, cond: sw.cond, mood: sw.mood, fatigue: sw.fatigue } : null;
  }
  /* 週間レポート: key＝その週の月曜。from＝閉じたら戻る先（'bed'→ホーム / 'wake'→今日の予定 / 'bookshelf'） */
  openWeekReport = (key, from) => {
    const weekReports = { ...(this.state.weekReports || {}) };
    if (!(weekReports[key] && weekReports[key].seen)) { weekReports[key] = { ...(weekReports[key] || {}), seen: true }; }
    this.set({ screen: 'weekReport', weekReportKey: key, weekReportFrom: from || 'home', weekReports });
    this.save();
  };
  closeWeekReport = () => {
    const from = this.state.weekReportFrom;
    this.set({ screen: from === 'wake' ? 'wake3' : from === 'bookshelf' ? 'bookshelf' : 'home' });
  };
  setWeekEval = (key, val) => {
    const weekReports = { ...(this.state.weekReports || {}) }, cur = { ...(weekReports[key] || {}) };
    if (cur.eval === val) delete cur.eval; else cur.eval = val;
    weekReports[key] = cur;
    this.set({ weekReports }); this.save();
    // 研究への協力: その週の日曜の集計に自己評価が入る。前の週を本棚からつけたときも送りなおす
    const r = this.state.research, sun = shiftDate(key, 6);
    if (r && r.on && r.code && this.state.user && this.researchSendable(r, sun) && sun < shiftDate(todayStr(), -1)) {
      setTimeout(() => {
        const all = summarizeDays(this.state, [shiftDate(sun, -1), sun]);
        researchPutDays(r.code, { [sun]: all[sun] }).catch(() => { /* 通信できないときはそのまま */ });
      }, 0);
    }
  };
  // day: どの日の起床か（ホームで日を見て押したらその日。ふだんは wakeDay）
  goSleep = (day) => {
    const d = typeof day === 'string' && day <= calendarTodayStr() ? day : this.wakeDay();
    this.set({ wakeTarget: d });
    // 翌朝＝睡眠記録のタイミングで、続いている調子（バフ・デバフ）をまだ続いているか確認
    if (this.buffEntries().length && this.state.lastBuffCheck !== todayStr()) {
      this.set({ buffCheckOpen: true });
      return;
    }
    this._enterWake(d);
  };
  /* 起床後記録: 1) 体調・気分・残りの疲労を入力 → 2) シャカで🌙が降って残りの量まで減る → 3) 昨日のふりかえり → 4) 今日の予定 */
  // 起床記録の日: アプリの「今日」（0時を過ぎてもまだ就寝していなければ前の日なので、その日の起床後の記録になる）。
  // 就寝を押し忘れて朝5時前に起きたとき（その日の起床はもう記録済み）は、カレンダーの今日
  wakeDay() {
    const t = todayStr(), c = calendarTodayStr();
    return t < c && (this.state.wakeLog || []).some(w => w.date === t) ? c : t;
  }
  // いま入力している起床後の記録の日（goSleep で決めた日）
  wakeTargetDay() { return this.state.wakeTarget || this.wakeDay(); }
  // カレンダーの今日より前の日の起床をあとから記録している（0時を過ぎて前の日の朝の分を入れる など）
  wakeIsLate(day) { return (day || this.wakeTargetDay()) < calendarTodayStr(); }
  _enterWake(dayIn) {
    // 今日すでに記録していれば、入力した内容をそのまま出す。起床時刻の初期値は「いま（この画面を開いた時刻）」、就寝は前回の就寝時刻（なければ23:00）
    const day = dayIn || this.wakeTargetDay(), late = this.wakeIsLate(day);
    const w = (this.state.wakeLog || []).find(x => x.date === day);
    const lastBed = late ? (this.state.bedLog || []).find(x => x.date === shiftDate(day, -1) && x.hm) // あとから: その前の夜の就寝
      : [...(this.state.bedLog || [])].reverse().find(x => x.hm && Date.now() - x.ts < 30 * 3600000); // 前夜の就寝記録
    const last = lastBed ? { bed: lastBed.hm } : [...(this.state.wakeLog || [])].reverse().find(x => x.bed);
    const lastUp = [...(this.state.wakeLog || [])].reverse().find(x => x.up && x.date < day);
    const nowHm = late ? ((lastUp && lastUp.up) || '08:00') // あとから記録するときは、いまの時刻ではなく前の起床時刻（なければ8時）
      : pad2(new Date().getHours()) + ':' + pad2(new Date().getMinutes()); // 起床時刻の入力欄は実際の時計
    const draft = w
      ? { note: w.note || '', cond: w.cond, mood: w.mood, fat: w.fatigue, bed: w.bed || (last && last.bed) || '23:00', up: w.up || this.tsToHm(w.ts) }
      : { cond: null, mood: null, fat: null, bed: (last && last.bed) || '23:00', up: nowHm };
    this.set({ screen: 'wake1', wakeDraft: draft, wakeFlow: false, buffCheckOpen: false, buffTouched: false });
  }
  /* ホームのおねえさんをタップ: 時間帯・その日の話題・雑談から、直前と同じにならないように言う（自動では元に戻さない）。
     TAP_ANNOY_WINDOW_SEC 秒のうちに TAP_ANNOY_FROM 回以上タップされたら、心配するセリフ（深呼吸の誘導など） */
  tapCharacter = () => {
    const now = Date.now();
    this._tapTimes = (this._tapTimes || []).filter(t => now - t < TAP_ANNOY_WINDOW_SEC * 1000);
    this._tapTimes.push(now);
    const text = tapLine(new Date(), this._tapRecent || [], this._tapTimes.length >= TAP_ANNOY_FROM);
    this._tapRecent = [...(this._tapRecent || []), text].slice(-8);
    this.set({ tapLine: text }); // 次にタップするまで（または記録するまで）そのまま出しておく
  };
  setWakeDraft = (k, val) => this.setState(prev => ({ wakeDraft: { ...prev.wakeDraft, [k]: val } }));
  /* 継続確認シート */
  buffCheckKeep = (id) => { /* 維持＝何もしない */ void id; };
  buffCheckEnd = (id) => {
    const en = this.buffEntries().find(x => x.id === id);
    const rest = this.buffEntries().filter(x => x.id !== id);
    this.set({ activeBuffs: rest, buffLog: en ? this.pushBuffLog(en, todayStr()) : this.state.buffLog });
    this.save();
  };
  finishBuffCheck = () => { this.set({ lastBuffCheck: todayStr() }); this.save(); this._enterWake(); };
  /* 症状のつらさ変更に合わせてデバフ倍率を更新するか */
  applySymAdjust = () => {
    const sa = this.state.symAdjust;
    if (!sa) return;
    const mult = (sa.buffLv && sa.buffLv[sa.level]) || { bodyFat: 1.2, mindFat: 1.15 };
    const buffs = this.buffEntries().map(x => x.id === 'sym:' + sa.symId ? { ...x, mult, level: sa.level } : x);
    this.set({ activeBuffs: buffs, symAdjust: null });
    this.save();
    this.toast('「' + sa.name + '」のデバフも調整しました');
  };
  dismissSymAdjust = () => this.set({ symAdjust: null });
  openRecord(id) { this._pickMem = {}; this.set({ recNote: '', recTitle: '', editGid: null, runAdd: false, anchorEnd: null, confirmAnchor: null, slotMenuOpen: false, screen: 'record', slotId: id, catId: null, cart: {}, degreeItem: null, planDetailId: null, planAddOpen: false, searchStep: null, keywords: [''], searchCart: [], resolvedIdx: [], moreKw: null, intensityId: null, editIdxs: null, confirmOrigin: 'search', framePlan: null }); }
  toggleSlotMenu = () => this.set({ slotMenuOpen: !this.state.slotMenuOpen });
  pickSlot = (id) => this.set({ slotId: id, slotMenuOpen: false });
  selectCat = (id) => this.set({ catId: id });
  backToCats = () => this.set({ catId: null });

  /* ================= カテゴリ追加 ================= */
  openCatAdd = () => this.set({ catAddOpen: true, newCatName: '', newCatIcon: 'category', newCatGlyph: '⭐' });
  closeCatAdd = () => this.set({ catAddOpen: false });
  onCatName = (e) => this.set({ newCatName: e.target.value });
  pickCatIcon = (icon) => this.set({ newCatIcon: icon });
  pickCatGlyph = (g) => this.set({ newCatGlyph: g });
  addCat = () => {
    const name = (this.state.newCatName || '').trim() || '新しいカテゴリ';
    const id = 'cust' + Date.now();
    const color = CAT_COLOR_CHOICES[(this.state.customCats || []).length % CAT_COLOR_CHOICES.length];
    const glyph = this.state.newCatGlyph || '⭐';
    // カテゴリ名を冠した行動は自動生成しない（空で作る）。行動は「＋行動を追加」から自分で足す。
    const cat = { id, icon: this.state.newCatIcon, color, glyph, name, sub: 'じぶんで追加', items: [] };
    this.set({ customCats: [...(this.state.customCats || []), cat], catAddOpen: false, catId: id });
    this.save();
  };

  /* ================= 行動をつくる（コピー式・設計書§2） =================
     コピー元を選ぶ → 「くらべてどう？」（体・心それぞれ5段階）→ 名前・絵文字 → 保存 */
  openActAdd = () => {
    // コピー元の初期選択は全カテゴリの先頭（空カテゴリでも選べる）
    const first = this.newActSrcList()[0];
    this.set({ actAddOpen: true, actSrcId: first ? first.id : null, actName: '', actGlyph: 'std', actBodyIdx: 2, actMindIdx: 2, actManual: null });
  };
  closeActAdd = () => this.set({ actAddOpen: false });
  pickActSrc = (id) => this.set({ actSrcId: id });
  onActName = (e) => this.set({ actName: e.target.value });
  pickActGlyph = (g) => this.set({ actGlyph: g });
  /* コピー元×倍率から新しい行動の（体, 心）を計算 */
  actAddCalc() {
    const src = this.state.actSrcId ? this.itemById(this.state.actSrcId) : null;
    if (!src) return null;
    const bm = COMPARE_STEPS[this.state.actBodyIdx].m;
    const mm = COMPARE_STEPS[this.state.actMindIdx].m;
    const sb = typeof src.body === 'number' ? src.body : Math.abs(src.fh) / 2;
    const sm = typeof src.mind === 'number' ? src.mind : Math.abs(src.fh) / 2;
    let body = Math.round(sb * bm);
    let mind = Math.round(sm * mm);
    if (body + mind < 1) { if (sm >= sb) mind = 1; else body = 1; }
    const dm = src.defMin || 30;
    const srcB = Math.round(sb * dm / 60), srcM = Math.round(sm * dm / 60);
    const man = this.state.actManual;
    if (man) {
      // 数字で入れたとき: コピー元の基準の時間あたりの値 → 1時間あたりにする
      const mb = Math.max(0, Math.round(Number(man.b) || 0)), mmv = Math.max(0, Math.round(Number(man.m) || 0));
      body = mb * 60 / dm; mind = mmv * 60 / dm;
      if (mb + mmv < 1) mind = 60 / dm;
    }
    const recover = src.fh < 0;
    return { src, body, mind, fh: (recover ? -1 : 1) * (body + mind), recover, dm, srcB, srcM, manual: !!man };
  }
  addAction = () => {
    const cat = this.allCats().find(c => c.id === this.state.catId);
    const calc = this.actAddCalc();
    if (!cat || !calc) { this.set({ actAddOpen: false }); return; }
    const name = (this.state.actName || '').trim() || (calc.src.name + 'のコピー');
    const glyph = this.state.actGlyph === 'std' ? (cat.glyph || calc.src.glyph || '⭐') : this.state.actGlyph;
    const id = 'act' + Date.now();
    const defMin = calc.src.defMin || 30;
    const est = Math.max(1, Math.round((calc.body + calc.mind) * defMin / 60));
    const item = {
      id, glyph, icon: calc.src.icon, name,
      body: calc.body, mind: calc.mind, fh: calc.fh, defMin,
      last: `目安 ${calc.recover ? '−' : '+'}${est}（${this.fmtMin(defMin)}）`,
      kw: [...(calc.src.kw || []), name],
      copiedFrom: calc.src.id,
    };
    const customItems = { ...(this.state.customItems || {}) };
    customItems[cat.id] = [...(customItems[cat.id] || []), item];
    // 検索からも見つかるように候補プールへ
    const searchEntry = { name, glyph, fh: calc.fh, body: calc.body, mind: calc.mind, defMin, kw: item.kw };
    this.set({
      customItems,
      customActions: [...(this.state.customActions || []), searchEntry],
      actAddOpen: false, catId: null,
    });
    this.save();
    this.toast('「' + name + '」をつくりました');
  };

  /* ================= 行動選択のリスト =================
     行動カードの「リスト＋」で積み、リストのカードで並べ替え・名前つけ・テンプレ保存。予定・記録・STARTでまとめて確認画面へ。
     予定（テンプレ含む）を開くと、そのタスクがリストに入り、名前の欄に予定名が入る。 */
  listItemFromAct(t) {
    return { uid: 'li' + Date.now() + Math.floor(Math.random() * 1000), itemId: t.id, name: t.name, glyph: t.glyph, min: this.initialMinOf(t) };
  }
  // リストの更新は必ず最新の state から（続けて押しても取りこぼさない）
  addToList = (t) => {
    const li = this.listItemFromAct(t);
    // 実行画面の「＋」から来たときは、実行中のリスト（リストのカードに出ている）に足す。続けて足せるよう画面はそのまま
    if (this.state.runAdd && this.state.run) {
      const r = this.state.run;
      // ポモドーロでいまの行動が合っていないとき（作業→休憩で回復の行動がなかった）は、足した行動に切りかえる
      const sw = r.pomo && r.pomo.on && this.pomoKind(li) === r.pomo.phase && this.pomoKind(r.items[r.cur]) !== r.pomo.phase;
      this.setRun({ ...r, items: [...r.items, li], ...(sw ? { cur: r.items.length } : null) });
      this.setState(s => ({ pickListTick: s.pickListTick + 1 }));
      this.toast('「' + t.name + '」を追加しました');
      return;
    }
    this.setState(s => ({ pickList: { ...s.pickList, items: [...s.pickList.items, li] }, pickListTick: s.pickListTick + 1 }));
  };
  /* 並べ替えは行の uid で指定する（押した瞬間に並びが変わっていても、押した行そのものを動かす） */
  moveListItem = (uid, d) => this.setState(s => {
    const items = [...s.pickList.items], i = items.findIndex(x => x.uid === uid), j = i + d;
    if (i < 0 || j < 0 || j >= items.length) return null;
    [items[i], items[j]] = [items[j], items[i]];
    return { pickList: { ...s.pickList, items } };
  });
  removeListItem = (uid) => this.setState(s => ({ pickList: { ...s.pickList, items: s.pickList.items.filter(x => x.uid !== uid) } }));
  /* 同じ行動を分けてやるとき（作業15分→休憩→作業20分…）用に、その行のすぐ下に同じ行動をもう1つ入れる */
  copyListItem = (uid) => this.setState(s => {
    const items = [...s.pickList.items], i = items.findIndex(x => x.uid === uid);
    if (i < 0) return null;
    items.splice(i + 1, 0, { ...items[i], uid: 'li' + Date.now() + Math.floor(Math.random() * 1000) });
    return { pickList: { ...s.pickList, items } };
  });
  setListName = (e) => {
    const name = e.target.value;
    if (this.state.runAdd && this.state.run) { this.setRun({ ...this.state.run, name }); return; }
    this.setState(s => ({ pickList: { ...s.pickList, name } }));
  };
  loadPlanToList = (plan) => {
    const tpl = String(plan.id).startsWith('tpl:') ? plan.id.slice(4) : null;
    const items = plan.tasks.map((t, i) => ({ uid: 'lp' + Date.now() + i, itemId: null, name: t.name, glyph: t.glyph, min: t.min || 30, fat: t.fat }));
    this.set({ pickList: { name: plan.name, items, tplKey: tpl }, pickListTick: this.state.pickListTick + 1 });
  };
  /* リストの1行の、表示と確認画面用の値（体・心・合計／分） */
  listItemVals(li) {
    const it = li.itemId ? this.itemById(li.itemId) : null;
    if (it) {
      const fh = this.effFh(it), k = li.min / 60, b0 = typeof it.body === 'number' ? it.body : 1, m0 = typeof it.mind === 'number' ? it.mind : 1;
      const tot = fh * k;
      return { it, total: Math.round(tot), body: Math.round(tot * b0 / (b0 + m0)), mind: Math.round(tot * m0 / (b0 + m0)) };
    }
    const f = li.fat || 0;
    return { it: null, total: f, body: Math.round(f / 2), mind: f - Math.round(f / 2) };
  }
  /* リストの行 → 確認画面のカート（名前があれば予定名として記録） */
  cartFromList(items, name) {
    return items.map((li, i) => {
      const { it } = this.listItemVals(li);
      const base = { id: 'scl' + Date.now() + i, name: li.name, glyph: li.glyph, defMin: li.min, ...(name ? { plan: name } : null) };
      if (it) return { ...base, fh: it.fh, body: it.body, mind: it.mind, kw: [...(it.kw || []), it.name], picks: this.intensityQuestions(it).map(q => Math.floor(q.opts.length / 2)), after: it.after || 0, symId: it.id, symptom: it.symptom, buffLv: it.buffLv };
      return { ...base, fh: li.min ? (li.fat * 60 / li.min) : li.fat, kw: [name, li.name].filter(Boolean), picks: [] };
    });
  }
  // anchor: 「記録」＝いちばん下の行動の終わりがいま／「予定」＝いちばん上の行動の始まりがいま
  listToConfirm = (anchor) => {
    const pl = this.state.pickList;
    if (!pl.items.length) return;
    const name = (pl.name || '').trim();
    const cart = this.cartFromList(pl.items, name);
    const total = cart.reduce((a, c) => a + (c.defMin || 30), 0) || 30;
    this.set({ screen: 'record', searchStep: 'confirm', durRange: null, searchCart: cart, searchTotalMin: total, searchFracs: cart.map(c => (c.defMin || 30) / total), confirmMode: 'duration', cart: {}, confirmOrigin: 'list', confirmAnchor: anchor === 'start' || anchor === 'end' ? anchor : null });
  };
  /* ================= タスク実行（START） =================
     run = { items: リストの行と同じ形, cur: いまの行, segs: [{ uid, a, b }]（行ごとの実行区間・b=null は実行中）, name, fromList }。
     ⏸で区間を閉じ、▶で開く。行を選ぶと区間を切り替える。「記録」で各行の区間を時刻モードの確認画面へ。 */
  setRun(run) { this.set({ run }); try { if (run) localStorage.setItem('kame_run', JSON.stringify(run)); else localStorage.removeItem('kame_run'); } catch (e) { /* ignore */ } this.pushRun(run); }
  /* ---- デバイス間同期（2026-11-21） ----
     実行中: 行動・区間・タイマー・ポモドーロなど（runCore）をクラウドの apps/kamepace_run に送り、ほかの端末の変更を受け取る。
     降らせた数（drip・negHit・newPos）と鳴らしたか（fired）は端末ごと（山は端末ごとなので） */
  devId() { if (!this._dev) { try { this._dev = localStorage.getItem('kame_dev_id'); if (!this._dev) { this._dev = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); localStorage.setItem('kame_dev_id', this._dev); } } catch (e) { this._dev = 'd' + Math.random().toString(36).slice(2); } } return this._dev; }
  runCore(run) { if (!run) return null; const { drip, negHit, newPos, fired, ...core } = run; return core; } // eslint-disable-line no-unused-vars
  pushRun(run) {
    if (!this.state.user) return;
    const j = JSON.stringify(this.runCore(run));
    if (j === this._runSent) return;
    this._runSent = j;
    clearTimeout(this._runPushT);
    this._runPushT = setTimeout(() => saveRunDoc(this.runCore(this.state.run), this.devId()), 400);
  }
  onRemoteRun = (run, dev, at) => {
    if (dev === this.devId()) return;
    const j = JSON.stringify(run);
    if (j === this._runSent) return;
    // この端末で、クラウドの版より後に始めた実行があれば、古い版で消さずにこちらを送る（開いていなかった端末の古い「終わり」など）
    const local = this.state.run;
    if (local && local.startAt && at && local.startAt > at && (!run || run.startAt !== local.startAt)) { this._runSent = null; this.pushRun(local); return; }
    this._runSent = j;
    const merged = run ? { ...run, drip: (local && local.drip) || {}, negHit: (local && local.negHit) || 0, newPos: (local && local.newPos) || 0, fired: (local && local.fired) || {} } : null;
    this.set({ run: merged, ...(!merged && this.state.screen === 'run' ? { screen: 'home' } : null) });
    try { if (merged) localStorage.setItem('kame_run', JSON.stringify(merged)); else localStorage.removeItem('kame_run'); } catch (e) { /* ignore */ }
  };
  // 記録など: ほかの端末が保存したら、入力の途中でない画面のときに読み込み直す（途中なら、終わってから）
  startSync() {
    this.stopSync();
    this._unCloud = watchCloud(() => { this._remotePending = true; this.applyRemote(); });
    this._unRun = watchRun(this.onRemoteRun);
  }
  stopSync() { if (this._unCloud) this._unCloud(); if (this._unRun) this._unRun(); this._unCloud = this._unRun = null; this._remotePending = false; }
  syncSafe() {
    const st = this.state, sc = st.screen;
    if (['shaka', 'home', 'mypage', 'bookshelf', 'run'].includes(sc)) return true;
    return sc === 'record' && !st.searchStep && this.isDesk(); // 机の画面では行動選択の一覧のときも
  }
  applyRemote() {
    clearTimeout(this._remoteT);
    this._remoteT = setTimeout(() => {
      if (!this._remotePending || !this.state.user) return;
      if (hasUnsaved() || !this.syncSafe()) { this._remoteT = setTimeout(() => this.applyRemote(), 3000); return; } // 保存中はぶつかったときにまぜるので待つ
      this._remotePending = false;
      this.loadCloud(true);
    }, 1200);
  }
  startRun = (items, name, fromList) => {
    if (!items.length) return;
    const now = Date.now();
    this.unlockBeep();
    // すでに実行中（記録の確認画面から行動を足したときなど）なら、置きかえずに足して続ける。
    // それまでに実行した時間は消さない（消えるのは「削除」か記録したときだけ）
    const cur0 = this.state.run;
    if (cur0 && Array.isArray(cur0.segs) && cur0.segs.length) {
      const segs = this.runClose(cur0, now);
      const add = items.map(x => ({ ...x }));
      const its = [...cur0.items, ...add];
      const idx = cur0.items.length;
      if (cur0.pomo && cur0.pomo.on && this.pomoKind(its[idx]) !== cur0.pomo.phase) { // ポモドーロで合わない行動はリストに足すだけ
        this.setRun({ ...cur0, items: its });
        this.set({ screen: 'run', runAdd: false, searchStep: null, confirmOrigin: 'search', searchCart: [], cart: {}, anchorEnd: null });
        this.toast((cur0.pomo.phase === 'work' ? '作業中' : '休憩中') + 'なので、リストに追加しました');
        return;
      }
      this.setRun({ ...cur0, items: its, cur: idx, segs: [...segs, { uid: its[idx].uid, a: now, b: null }] });
      this.set({ screen: 'run', runAdd: false, searchStep: null, confirmOrigin: 'search', searchCart: [], cart: {}, anchorEnd: null });
      return;
    }
    // alarm: 全体（all）と実施中（cur）。mode='alarm'＝時刻 at に鳴る／'timer'＝all は開始から min 分、cur はその行動の実施時間が予定（items[cur].min）に達したら
    // リスト（テンプレ）から始めたときは「再生」: 行動ごとに決めた時間で実施中タイマーを入れておき、
    // 時間がたったら知らせて「次へ」で次の行動へ。1つの行動から始めたときは時間なし（none）
    this.setRun({ items: items.map(x => ({ ...x })), cur: 0, segs: [{ uid: items[0].uid, a: now, b: null }], name: name || '', fromList: !!fromList, startAt: now,
      alarm: { all: { mode: 'timer', at: '', min: 0 }, cur: { mode: 'timer', at: '', none: !fromList } }, fired: {} });
    this.set({ screen: 'run' });
  };
  runClose(run, now) { return run.segs.map(s => (s.b == null ? { ...s, b: now } : s)); }
  /* 区間を開く。ほかの行動をやったあとに同じ行動へ戻ってきたときは、ラップの区切り（lap: true）にする（一時停止→再開は区切らない） */
  runOpenSeg(segs, uid, now) {
    const last = segs[segs.length - 1];
    const back = segs.some(s => s.uid === uid) && last && last.uid !== uid;
    return [...segs, back ? { uid, a: now, b: null, lap: true } : { uid, a: now, b: null }];
  }
  runToggle = () => {
    const r = this.state.run; if (!r) return;
    this.unlockBeep();
    const now = Date.now(), open = r.segs.some(s => s.b == null);
    this.setRun(open ? { ...r, segs: this.runClose(r, now) } : { ...r, segs: this.runOpenSeg(r.segs, r.items[r.cur].uid, now) });
  };
  runSelect = (i) => {
    const r = this.state.run; if (!r || i === r.cur || !r.items[i]) return;
    if (r.pomo && r.pomo.on && this.pomoKind(r.items[i]) !== r.pomo.phase) { this.toast(r.pomo.phase === 'work' ? '作業中は疲れる行動だけです' : '休憩中は回復する行動だけです'); return; }
    const now = Date.now(), open = r.segs.some(s => s.b == null);
    const segs = this.runClose(r, now);
    this.setRun({ ...r, cur: i, segs: open ? this.runOpenSeg(segs, r.items[i].uid, now) : segs });
  };
  /* ラップ: 実行中の区間をいまで区切り、新しいラップを始める（止めているときは何もしない） */
  runLap = () => {
    const r = this.state.run; if (!r) return;
    const now = Date.now(), open = r.segs.find(s => s.b == null);
    if (!open || now - open.a < 1000) return;
    this.setRun({ ...r, segs: [...this.runClose(r, now), { uid: open.uid, a: now, b: null, lap: true }] });
  };
  runMove = (uid, d) => {
    const r = this.state.run; if (!r) return;
    const items = [...r.items], i = items.findIndex(x => x.uid === uid), j = i + d;
    if (i < 0 || j < 0 || j >= items.length) return;
    const curUid = r.items[r.cur].uid;
    [items[i], items[j]] = [items[j], items[i]];
    this.setRun({ ...r, items, cur: items.findIndex(x => x.uid === curUid) });
  };
  runRemove = (uid) => {
    const r = this.state.run; if (!r || r.items.length <= 1) return;
    const curUid = r.items[r.cur].uid;
    if (uid === curUid) return; // いま実行中の行は消さない
    const items = r.items.filter(x => x.uid !== uid);
    this.setRun({ ...r, items, segs: r.segs.filter(s => s.uid !== uid), cur: items.findIndex(x => x.uid === curUid) });
  };
  /* 実行中のリストで行をコピー（すぐ下に同じ行動。実行した時間は引き継がない） */
  runCopy = (uid) => {
    const r = this.state.run; if (!r) return;
    const items = [...r.items], i = items.findIndex(x => x.uid === uid);
    if (i < 0) return;
    const curUid = r.items[r.cur].uid;
    items.splice(i + 1, 0, { ...items[i], uid: 'li' + Date.now() + Math.floor(Math.random() * 1000) });
    this.setRun({ ...r, items, cur: items.findIndex(x => x.uid === curUid) });
  };
  /* いまのラップ（その行動の最後のラップ）: a＝始まった時刻、ms＝そのラップの実施時間。最初の区間と lap: true の区間で区切る */
  runLapNow(r, uid, now) {
    const ss = r.segs.filter(s => s.uid === uid);
    let a = null, ms = 0;
    ss.forEach((s, i) => { if (i === 0 || s.lap) { a = s.a; ms = 0; } ms += (s.b == null ? now : s.b) - s.a; });
    return { a, ms };
  }
  runMs(r, uid, now) { return r.segs.filter(s => s.uid === uid).reduce((a, s) => a + ((s.b == null ? now : s.b) - s.a), 0); }
  /* 実行中の行動は、記録する前から実行した時間に合わせて降らせる（食事 −8/時なら 7分30秒ごとに1個）。
     run.drip[uid] = 降らせた個数（プラスの行動は＋、回復は−）。プラスは山に入り（pileSource）、
     回復はシャカで降らせて、ぶつかって消したぶんを run.negHit に数える。
     記録したら降らせたぶんは二重に降らせない。削除したらプラスは山から消え、回復で消したぶんは戻す */
  runRate(li) { const { it } = this.listItemVals(li); return it ? this.effFh(it) : (li.min ? (li.fat || 0) * 60 / li.min : 0); }
  runPosUnits(run = this.state.run) {
    const out = [];
    if (!run || !run.drip) return out;
    run.items.forEach(li => { for (let i = 0; i < (run.drip[li.uid] || 0); i++) out.push(li.glyph || '📝'); });
    return out;
  }
  // 実行中データの一部だけを確実に更新する（ぶつかった数は毎フレーム数えるため関数型で）
  updRun(fn) {
    this.setState(prev => {
      if (!prev.run) return null;
      const run = fn(prev.run);
      try { localStorage.setItem('kame_run', JSON.stringify(run)); } catch (e) { /* ignore */ }
      return { run };
    });
  }
  advanceRun() {
    const r = this.state.run; if (!r || !r.items || !r.segs) return;
    const now = Date.now(), upd = {}, pos = [], neg = [];
    r.items.forEach(li => {
      const rate = this.runRate(li); if (!rate) return;
      const due = Math.floor(Math.abs(rate) * this.runMs(r, li.uid, now) / 3600000);
      const had = Math.abs((r.drip || {})[li.uid] || 0);
      if (due <= had) return;
      for (let i = had; i < due; i++) (rate > 0 ? pos : neg).push(li.glyph || '📝');
      upd[li.uid] = rate > 0 ? due : -due;
    });
    if (!pos.length && !neg.length) return;
    // シャカを見ているときはその場で降らせる。見ていなければ次にシャカを開いたときに上から降る
    const onShaka = this.isShakaView() && !!this.engine;
    this.updRun(run => ({ ...run, drip: { ...(run.drip || {}), ...upd }, newPos: (run.newPos || 0) + (onShaka ? 0 : pos.length) }));
    if (pos.length && onShaka) this.addFallingBodies(pos);
    if (neg.length) this.dropNegativeBodies(neg.map(g => ({ g, run: r.startAt })));
  }
  /* 記録: やった行だけを、実際の時刻（区間）つきで確認画面へ */
  runFinish = () => {
    const r = this.state.run; if (!r) return;
    const now = Date.now(), segs = this.runClose(r, now);
    const done = r.items.filter(li => segs.some(s => s.uid === li.uid && s.b - s.a >= 1000));
    if (!done.length) { this.toast('まだ実行した行動がありません'); return; } // 消さない（やめるときは「削除」）
    const hmOf = (ts) => this.tsToHm(ts);
    const cart = this.cartFromList(done, r.name).map((c, i) => {
      const ss = segs.filter(s => s.uid === done[i].uid && s.b - s.a >= 1000);
      // 終わりは「記録」を押した時刻のまま。1分に満たないときは始まりを前にずらして1分にする（終わりを後ろにずらさない）
      const ranges = ss.map(s => ({ from: hmOf(Math.min(s.a, s.b - 60000)), to: hmOf(s.b) }));
      const min = Math.max(1, Math.round(ss.reduce((a, s) => a + (s.b - s.a), 0) / 60000));
      const sets = ((r.reps || {})[done[i].uid] || []).filter(n => n > 0);
      const reps = sets.reduce((a, n) => a + n, 0);
      return { ...c, defMin: min, ranges, ...(reps ? { reps, ...(sets.length > 1 ? { sets } : {}) } : {}) };
    });
    const all = segs.filter(s => s.b - s.a >= 1000);
    const start = Math.min(...all.map(s => s.a)), end = Math.max(...all.map(s => s.b));
    const total = cart.reduce((a, c) => a + c.defMin, 0);
    // 実行中のデータは記録が終わるまで残す（確認画面から戻ったら実行画面へ。区間は閉じて一時停止の状態）
    this.setRun({ ...r, segs, doneUids: done.map(li => li.uid) });
    // 確認画面は所要時間モードで、終わり（記録を押した時刻）にそろえる。分を変えても終わりは変わらない
    const cartD = cart.map(({ ranges, ...c }) => c); // eslint-disable-line no-unused-vars
    this.set({ screen: 'record', searchStep: 'confirm', durRange: null, searchCart: cartD, searchTotalMin: total, searchFracs: cartD.map(c => c.defMin / total), confirmMode: 'duration', startTime: hmOf(Math.min(start, end - 60000)), endTime: hmOf(end), anchorEnd: hmOf(end), cart: {}, confirmOrigin: 'run', framePlan: null, recordDate: null });
  };
  goRun = () => { if (!this.state.run) return; this._runFrom = this.state.screen === 'shaka' ? 'shaka' : 'home'; this.set({ screen: 'run', runAdd: false }); }; // _runFrom: 「小さくする」でもどる画面
  /* 実行中のタスクのタブ: チェックしたタスクは、いま実行中の行動の記録にまとめる（タスクの行動として別に記録しない＝がんばりを二重にしない）。
     もう一度押すと取り消し。記録すると、その行動の記録にタスク名（コメント）と taskIds が付く */
  runTaskToggle = (srcId) => {
    const r = this.state.run; if (!r) return;
    const t = (this.state.tasks || []).find(x => x.srcId === srcId); if (!t) return;
    const has = (r.tasks || []).some(x => x.srcId === srcId);
    const cur = r.items[r.cur] || r.items[0];
    const run = { ...r, tasks: has ? r.tasks.filter(x => x.srcId !== srcId) : [...(r.tasks || []), { srcId, uid: cur.uid, title: t.title }] };
    this.setRun(run);
    this.set({ tasks: (this.state.tasks || []).map(x => (x.srcId === srcId ? { ...x, done: !has } : x)) });
    this.save();
    if (!has) this.toast('✅ ' + t.title + ' を「' + cur.name + '」にまとめました');
  };
  /* 実行中のタスクを記録せずに捨てる */
  runRename = (name) => { const r = this.state.run; if (r) this.setRun({ ...r, name: (name || '').trim() }); };
  runDiscard = () => {
    const r = this.state.run, id = r && r.startAt, hit = (r && r.negHit) || 0;
    // 降らせた回復のうち、まだ降っていない・落ちている途中のものは消す（ぶつかっても消さない）
    this._pendingNeg = (this._pendingNeg || []).filter(x => !(x && x.run === id));
    this.setRun(null);
    // 実行中にまとめたタスクは未完了に戻す
    const rt = new Set(((r && r.tasks) || []).map(x => x.srcId));
    if (rt.size) { this.set({ tasks: (this.state.tasks || []).map(t => (rt.has(t.srcId) ? { ...t, done: false } : t)) }); this.save(); }
    // 回復で消したぶんは戻す（ためた回復からも外す）。プラスは run が消えれば山から消える
    this.set({ screen: 'record', runAdd: false, runAlarm: null,
      ...(hit ? { consumed: Math.max(0, (this.state.consumed || 0) - hit), collected: (this.state.collected || []).filter(c => c.run !== id) } : null) });
    if (hit) this.save();
    this.toast('実行中のタスクを削除しました');
  };
  /* ---- ポモドーロ ----
     run.pomo = { on, work: 作業の分, rest: 休憩の分, long: 長い休憩の分, every: 何セットごとに長い休憩か, phase: 'work'|'rest', at: いまの作業/休憩が始まった時刻, n: 何セット目 }。
     作業中は疲れる行動（疲労＞0）、休憩中は回復する行動（疲労＜0）だけ実行できる。時間は止めている間は進まない（実行した時間で数える） */
  pomoKind(li) {
    const it = li.itemId ? this.itemById(li.itemId) : null;
    const f = it ? this.effFh(it) : (li.fat || 0);
    return f > 0 ? 'work' : f < 0 ? 'rest' : null;
  }
  // いまの休憩が長い休憩か（every セットごと。n＝いま終えたセット）
  pomoLong(p) { const e = p.every || 4; return p.phase === 'rest' && (p.n || 1) % e === 0; }
  pomoMin(p) { return p.phase === 'work' ? p.work : this.pomoLong(p) ? (p.long || 15) : p.rest; }
  // 作業・休憩・長い休憩の分と、何セットごとに長い休憩か（実行中の設定 → 端末に覚えた設定 → 初期値）
  pomoConf(r) {
    let saved = (this.state.prefs || {}).pomo || {}; // アカウントに保存（ほかの端末でも同じ）。前の版の端末の値も読む
    if (!saved.work) { try { saved = JSON.parse(localStorage.getItem('kame_pomo') || '{}') || {}; } catch (e) { /* ignore */ } }
    const p = (r && r.pomo) || {};
    return { work: p.work || saved.work || 25, rest: p.rest || saved.rest || 5, long: p.long || saved.long || 15, every: p.every || saved.every || 4 };
  }
  pomoMs(r, now) { const at = (r.pomo && r.pomo.at) || 0; return r.segs.reduce((a, x) => a + Math.max(0, (x.b == null ? now : x.b) - Math.max(x.a, at)), 0); }
  // phase に合う行: 前の作業（休憩）で選んでいた行動 → さっきまで実行していた行動 → いまの行の次から順（なければ -1）
  pomoRow(r, phase) {
    const n = r.items.length, pick = ((r.pomo || {}).pick || {})[phase];
    for (const uid of [pick, ...r.segs.map(s => s.uid).reverse()]) { const i = r.items.findIndex(x => x.uid === uid); if (i >= 0 && this.pomoKind(r.items[i]) === phase) return i; }
    for (let k = 0; k < n; k++) { const i = (r.cur + k) % n; if (this.pomoKind(r.items[i]) === phase) return i; }
    return -1;
  }
  // 行を切りかえた run を返す（実行中なら区間も切りかえる）
  runSwitched(r, i, now) {
    if (i === r.cur || !r.items[i]) return r;
    const open = r.segs.some(x => x.b == null), segs = this.runClose(r, now);
    return { ...r, cur: i, segs: open ? this.runOpenSeg(segs, r.items[i].uid, now) : segs };
  }
  setPomo = (patch) => {
    const r = this.state.run; if (!r) return;
    const now = Date.now(), p0 = r.pomo || {};
    const p = { ...this.pomoConf(r), ...p0, ...patch };
    let r2 = r;
    if (patch.on && !p0.on) { // オンにしたとき: いまの行動が回復なら休憩から、それ以外は作業から
      p.phase = this.pomoKind(r.items[r.cur]) === 'rest' ? 'rest' : 'work'; p.at = now; p.n = 1;
      if (this.pomoKind(r.items[r.cur]) !== p.phase) { const i = this.pomoRow(r, p.phase); if (i >= 0) r2 = this.runSwitched(r, i, now); }
    }
    if (patch.work || patch.rest || patch.long || patch.every) {
      const conf = { work: p.work, rest: p.rest, long: p.long, every: p.every };
      try { localStorage.setItem('kame_pomo', JSON.stringify(conf)); } catch (e) { /* ignore */ }
      this.set({ prefs: { ...(this.state.prefs || {}), pomo: conf } });
      clearTimeout(this._pomoSaveT); this._pomoSaveT = setTimeout(() => this.save(), 1500);
    }
    this.setRun({ ...r2, pomo: p });
  };
  /* 作業⇄休憩を切りかえる。合う行動がリストになければ、止めて行動の追加へ */
  pomoNext = () => {
    const r = this.state.run; if (!r || !r.pomo || !r.pomo.on) return;
    const now = Date.now(), phase = r.pomo.phase === 'work' ? 'rest' : 'work';
    const p = { ...r.pomo, phase, at: now, n: (r.pomo.n || 1) + (phase === 'work' ? 1 : 0) };
    if (this.pomoKind(r.items[r.cur]) === r.pomo.phase) p.pick = { ...(r.pomo.pick || {}), [r.pomo.phase]: r.items[r.cur].uid }; // いま選んでいる行動を覚えて、次に戻ってきたときに選ぶ
    const i = this.pomoRow(r, phase);
    if (i >= 0) { this.setRun({ ...this.runSwitched(r, i, now), pomo: p }); return; }
    this.setRun({ ...r, segs: this.runClose(r, now), pomo: p });
    this.goRunAdd();
    this.toast(phase === 'rest' ? '休憩にする回復の行動を追加してください' : '作業にする行動を追加してください', 2600);
  };

  /* ---- アラーム・タイマー ---- */
  // which='all'|'cur'。cur のタイマーの分は、いまの行動の予定時間（items[cur].min）として持つ
  setRunAlarm = (which, patch) => {
    const r = this.state.run; if (!r) return;
    let items = r.items;
    // 実施中タイマー: 0（空）＝時間なし。1分以上なら、いまの行動の予定時間にする
    if (which === 'cur' && patch.min != null && patch.min > 0) { items = r.items.map((x, i) => (i === r.cur ? { ...x, min: patch.min } : x)); }
    const { min, ...rest } = patch;
    if (which === 'cur' && min != null) rest.none = !(min > 0);
    const a0 = r.alarm || {};
    const al = { all: { mode: 'timer', at: '', min: 0, ...(a0.all || {}) }, cur: { mode: 'timer', at: '', ...(a0.cur || {}) } };
    al[which] = { ...al[which], ...(which === 'all' && min != null ? { min } : null), ...rest };
    this.setRun({ ...r, items, alarm: al });
  };
  // 時刻（HH:MM）→ 実行開始より後のその時刻
  runAtTs(r, at) { let t = this.hmToTs(at); if (t < (r.startAt || 0) - 60000) t += 86400000; return t; }
  checkRunAlarms() {
    const r = this.state.run; if (!r || !r.alarm) return;
    const now = Date.now(), a = r.alarm, fired = r.fired || {}, cur = r.items[r.cur];
    const hits = [];
    if (a.all && a.all.mode === 'alarm' && a.all.at) { const k = 'allA:' + a.all.at; if (!fired[k] && now >= this.runAtTs(r, a.all.at)) hits.push([k, 'all', '全体アラーム', a.all.at + ' になりました']); }
    if (a.all && a.all.mode === 'timer' && a.all.min > 0) { const k = 'allT:' + a.all.min; if (!fired[k] && now >= (r.startAt || now) + a.all.min * 60000) hits.push([k, 'all', '全体タイマー', '始めてから' + this.fmtMin(a.all.min) + 'たちました']); }
    // 実施中はラップごと: タイマーはいまのラップの時間で測り、アラームはいまのラップが始まった後の時刻だけ鳴らす（ラップが変わるとまた鳴る）
    const po = r.pomo && r.pomo.on ? r.pomo : null;
    if (po) { // ポモドーロ中は実施中のタイマー・アラームのかわりに、作業／休憩の時間で知らせる
      const pm = this.pomoMin(po), lim = pm * 60000, k = 'pomo:' + po.at;
      const nextLong = po.phase === 'work' && (po.n || 1) % (po.every || 4) === 0;
      if (!fired[k] && this.pomoMs(r, now) >= lim) hits.push([k, 'pomo', po.phase === 'work' ? '作業おわり' : '休憩おわり', po.phase === 'work' ? (po.n || 1) + 'セット目の作業' + this.fmtMin(pm) + 'がおわりました' + (nextLong ? '。つぎは長い休憩です' : '') : (this.pomoLong(po) ? '長い休憩' : '休憩') + this.fmtMin(pm) + 'がおわりました']);
    }
    const lap = cur && !po ? this.runLapNow(r, cur.uid, now) : null;
    if (cur && lap && lap.a != null && a.cur && a.cur.mode === 'alarm' && a.cur.at) { const t = this.runAtTs(r, a.cur.at), k = 'curA:' + cur.uid + ':' + lap.a + ':' + a.cur.at; if (!fired[k] && t >= lap.a && now >= t) hits.push([k, 'cur', '実施中アラーム', cur.name + '・' + a.cur.at + ' になりました']); }
    if (cur && lap && lap.a != null && a.cur && a.cur.mode === 'timer' && !a.cur.none && cur.min > 0) { const k = 'curT:' + cur.uid + ':' + lap.a + ':' + cur.min; if (!fired[k] && lap.ms >= cur.min * 60000) hits.push([k, 'cur', '実施中タイマー', cur.name + 'の' + this.fmtMin(cur.min) + 'がたちました']); }
    if (!hits.length) return;
    const f = { ...fired }; hits.forEach(([k]) => { f[k] = true; });
    this.setRun({ ...r, fired: f });
    const h = hits[0];
    this.set({ runAlarm: { kind: h[1], title: h[2], msg: h[3], next: (h[1] === 'cur' && r.cur < r.items.length - 1) || h[1] === 'pomo', nextLabel: h[1] === 'pomo' ? (po.phase === 'work' ? '休憩へ' : '作業へ') : '' } });
    try { if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) { /* ignore */ }
    this.beep(po ? po.phase === 'rest' : !!cur && this.pomoKind(cur) === 'rest');
  }
  closeRunAlarm = () => this.set({ runAlarm: null });
  runAlarmNext = () => { const r = this.state.run, k = this.state.runAlarm && this.state.runAlarm.kind; this.set({ runAlarm: null }); if (k === 'pomo') { this.pomoNext(); return; } if (r) this.runSelect(r.cur + 1); };
  // 音: ユーザー操作（START・▶）のときに AudioContext を作っておき、鳴らすときに使う（iOSは操作中にしか音を出せない）
  unlockBeep() { try { if (!this._beepCtx) { const C = window.AudioContext || window.webkitAudioContext; if (C) this._beepCtx = new C(); } if (this._beepCtx && this._beepCtx.state === 'suspended') this._beepCtx.resume(); this.loadEndSounds(); } catch (e) { /* ignore */ } }
  // 終わりの音（アプリ版と同じ・効果音ラボの「ゲージ回復3」「成功音」）: 回復の行動（ポモドーロの休憩）の終わりは recover、それ以外は success
  loadEndSounds() {
    const c = this._beepCtx; if (!c || this._endBuf) return;
    this._endBuf = {};
    ['recover', 'success'].forEach(k => fetch('/sound/end_' + k + '.mp3').then(r => r.arrayBuffer()).then(ab => new Promise((ok, ng) => c.decodeAudioData(ab, ok, ng))).then(b => { this._endBuf[k] = b; }).catch(() => {}));
  }
  beep(rest) {
    const c = this._beepCtx; if (!c) return;
    try {
      const b = (this._endBuf || {})[rest ? 'recover' : 'success'];
      if (b) { const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(); return; }
      // 読みこめていないときは、前からの「ピピピ」
      [0, 0.35, 0.7].forEach(t0 => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = 880; o.connect(g); g.connect(c.destination);
        const t = c.currentTime + t0; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        o.start(t); o.stop(t + 0.27);
      });
    } catch (e) { /* ignore */ }
  }
  /* 実行画面のリストの「＋」: 行動選択画面へ（「リスト＋」で実行中のリストに足す） */
  goRunAdd = () => { this._pickMem = { ...(this._pickMem || {}), page: 1 }; this.set({ screen: 'record', runAdd: true, searchStep: null, catId: null }); }; // リストのカードを開いた状態で
  /* 実行画面に出す値 */
  /* シャカの時計の下に出す、実行中の行動の名前（出さないときは null） */
  _runNow(st) {
    const r = st.run; if (!r || !this.isShakaView(st) || st.dayOffset !== 0 || st.wakeFlow || st.bedFlow) return null;
    const cur = (r.items || [])[r.cur] || (r.items || [])[0], first = cur && (r.segs || []).find(s => s.uid === cur.uid);
    if (!first) return null;
    if (st.predictOpen && st.predictT && (st.predictT < first.a || st.predictT > Date.now() + 60000)) return null;
    return cur.name;
  }
  runVals() {
    const st = this.state, r = st.run, now = Date.now();
    const cur = r.items[r.cur] || r.items[0];
    const it = cur.itemId ? this.itemById(cur.itemId) : null;
    const cat = it ? this.allCats().find(c => c.id === it.catId) : null;
    const fq = (st.actFreq || {})[normTitle(cur.name)] || {};
    const first = r.segs.find(s => s.uid === cur.uid);
    // アラーム設定は、古い実行中データや片方だけ保存されたものでも読めるように初期値で埋める（欠けていると画面全体が描けなくなる）
    const al0 = r.alarm || {};
    const al = { all: { mode: 'timer', at: '', min: 0, ...(al0.all || {}) }, cur: { mode: 'timer', at: '', ...(al0.cur || {}) } };
    const po = r.pomo && r.pomo.on ? r.pomo : null;
    return {
      name: r.name, running: r.segs.some(s => s.b == null), now,
      pomo: po ? { ...this.pomoConf(r), on: true, phase: po.phase, isLong: this.pomoLong(po), n: po.n || 1, at: po.at, segs: r.segs, planMs: this.pomoMin(po) * 60000 } : { ...this.pomoConf(r), on: false },
      alarm: { all: { mode: al.all.mode, at: al.all.at || '', min: al.all.min || 0 }, cur: { mode: al.cur.mode, at: al.cur.at || '', min: al.cur.none ? 0 : (cur.min || 30) } },
      // 実施中に時間を設定していない（タイマー空・アラーム時刻なし）とき、シークバーは常にいっぱい
      curNoTime: al.cur.mode === 'timer' ? !!al.cur.none : !al.cur.at,
      // 実施中がアラーム（時刻）のとき、その時刻（シークバーの終わりに使う）
      curAlarmTs: al.cur.mode === 'alarm' && al.cur.at ? this.runAtTs(r, al.cur.at) : null,
      // segs: その行動の実行区間（経過時間は画面側で「いま」から毎秒計算する）
      cur: { name: cur.name, glyph: cur.glyph, cat: cat ? cat.name : (r.name || ''), color: cat ? cat.color : '#8a8a82', segs: r.segs.filter(s => s.uid === cur.uid),
        // 必・♡・りれき（行動カードと同じ）
        req: fq.req || null, fav: fq.fav || null, freq: fq.req || fq.fav || null, onFreq: (kind, val) => this.setActFreq(cur.name, kind, val),
        history: (ym) => this.actHistory(cur.name, ym), goal: (st.actGoals || {})[normTitle(cur.name)] || 0, onGoal: () => this.cycleActGoal(cur.name), startAt: first ? first.a : null, ms: this.runMs(r, cur.uid, now), planMs: (cur.min || 30) * 60000,
        repsOn: this.repsOn(cur.name, it), reps: { on: this.repsOn(cur.name, it), sets: (r.reps || {})[cur.uid] || [], idx: this.runSetIdx(r, cur.uid), onAdd: this.runRepsAdd, onSet: this.runRepsSet } },
      rows: r.items.map((li, i) => ({ ...li, ...this.listItemVals(li), it: undefined, reps: (r.reps || {})[li.uid] || [], minText: this.fmtMin(li.min), on: i === r.cur, ms: this.runMs(r, li.uid, now), segs: r.segs.filter(s => s.uid === li.uid), off: !!(po && this.pomoKind(li) !== po.phase),
        onTap: () => this.runSelect(i), onUp: () => this.runMove(li.uid, -1), onDown: () => this.runMove(li.uid, 1), onRemove: () => this.runRemove(li.uid), onCopy: () => this.runCopy(li.uid) })),
    };
  }
  /* リストをテンプレに保存（名前が必要）。同じ名前のテンプレは上書き */
  saveListTemplate = () => {
    const pl = this.state.pickList;
    const name = (pl.name || '').trim();
    if (!pl.items.length) return;
    if (!name) { this.toast('リストに名前をつけてください'); return; }
    const tpls = this.state.templates || {};
    const k = normTitle(name);
    // 読み込んだテンプレ（または同じ名前のテンプレ）があるときは、上書きか新しく保存かを聞く
    const overKey = (pl.tplKey && tpls[pl.tplKey]) ? pl.tplKey : (tpls[k] ? k : null);
    if (overKey) { this.set({ tplAsk: { name, over: overKey, newName: this.freeTplName(name) } }); return; }
    this.tplWrite('new');
  };
  /* 同じ名前のテンプレがあれば「名前（2）」のように空いている名前にする */
  freeTplName(name) {
    const tpls = this.state.templates || {};
    if (!tpls[normTitle(name)]) return name;
    const base = name.replace(/（\d+）$/, '');
    for (let n = 2; n < 100; n++) { const nm = base + '（' + n + '）'; if (!tpls[normTitle(nm)]) return nm; }
    return base + '（' + Date.now() + '）';
  }
  tplAskClose = () => this.set({ tplAsk: null });
  /* mode: 'over'＝読み込んだ（同じ名前の）テンプレを上書き／'new'＝別のテンプレとして保存 */
  tplWrite = (mode) => {
    const pl = this.state.pickList, ask = this.state.tplAsk;
    const tasks = pl.items.map(li => ({ name: li.name, glyph: li.glyph, min: li.min, fat: this.listItemVals(li).total || 1 }));
    const templates = { ...(this.state.templates || {}) };
    let name = (pl.name || '').trim();
    if (mode === 'new') name = (ask && ask.newName) || this.freeTplName(name);
    const k = normTitle(name);
    const old = mode === 'over' && ask ? ask.over : null;
    const base = (old && templates[old]) || templates[k] || {};
    if (old && old !== k) delete templates[old]; // 名前を変えて上書きしたときは、前の名前のテンプレを置きかえる
    templates[k] = { ...base, act: guessAct(name) || '', delta: tasks.reduce((a, t) => a + t.fat, 0), tasks };
    this.set({ templates, pickList: { ...pl, name, tplKey: k }, tplAsk: null });
    this.save();
    this.toast('「' + name + '」を' + (mode === 'over' ? '上書き保存' : 'テンプレに保存') + 'しました');
  };

  /* ================= 予定 ================= */
  planToConfirm(plan) {
    const totalMin = plan.tasks.reduce((a, t) => a + (t.min || 0), 0) || plan.tasks.length * 30;
    const cart = plan.tasks.map((t, i) => { const fh = t.min ? (t.fat * 60 / t.min) : t.fat; return { id: 'scp' + Date.now() + i, name: t.name, glyph: t.glyph, fh, kw: [plan.name, t.name], picks: [], plan: plan.name }; });
    const fracs = plan.tasks.map(t => (t.min || 30) / totalMin);
    this.set({ screen: 'record', searchStep: 'confirm', durRange: null, searchCart: cart, searchTotalMin: totalMin, searchFracs: fracs, confirmMode: 'duration', planDetailId: null, planAddOpen: false, confirmOrigin: this.state.confirmOrigin === 'edit' ? 'edit' : 'plan' });
  }
  openPlan = (id) => { const p = this.planById(id); if (p) this.planToConfirm(p); };
  closePlan = () => this.set({ planDetailId: null });
  openPlanAdd = () => this.set({ planAddOpen: true, newPlanName: '', newPlanTasks: [] });
  closePlanAdd = () => this.set({ planAddOpen: false });
  onPlanName = (e) => this.set({ newPlanName: e.target.value });
  togglePlanTask = (id) => {
    const cur = this.state.newPlanTasks || [];
    this.set({ newPlanTasks: cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id] });
  };
  togglePlanSync = () => this.set({ planSync: !this.state.planSync });
  addPlan = () => {
    const name = (this.state.newPlanName || '').trim() || '新しい予定';
    const picks = (this.state.newPlanTasks || []);
    const tasks = picks.map(id => { const it = this.itemById(id); return { glyph: it.glyph, name: it.name, min: 15, fat: Math.max(1, Math.round(Math.abs(it.fh) * 0.25)) * (it.fh < 0 ? -1 : 1) }; });
    if (!tasks.length) tasks.push({ glyph: '⭐', name, min: 30, fat: 6 });
    const id = 'plan' + Date.now();
    const plan = { id, name, tasks };
    this.set({ customPlans: [...(this.state.customPlans || []), plan], planAddOpen: false });
    this.save();
    this.planToConfirm(plan);
  };

  /* ================= 小カテゴリの選択・程度 ================= */
  tapItem = (item) => {
    if (this.state.cart[item.id]) { const c = { ...this.state.cart }; delete c[item.id]; this.set({ cart: c }); return; }
    if (item.degree) { this.set({ degreeItem: item.id, degreeIdx: 1 }); return; }
    this.set({ cart: { ...this.state.cart, [item.id]: { degIdx: null } } });
  };
  setDegree = (i) => this.set({ degreeIdx: i });
  closeDegree = () => this.set({ degreeItem: null });
  confirmDegree = () => {
    const id = this.state.degreeItem;
    // 行動選択画面からは、程度を決めたらそのまま時間を選ぶ画面へ（下の「登録を確認」バーは出さない）
    this.setState({ cart: { ...this.state.cart, [id]: { degIdx: this.state.degreeIdx } }, degreeItem: null }, () => { if (!this.state.searchStep) this.goConfirm(); });
  };
  cartFh(item) { const e = this.state.cart[item.id]; if (e && e.degIdx != null && item.degFh) return item.degFh[e.degIdx]; return item.fh; }
  goConfirm = () => {
    const items = this.cartItems();
    if (!items.length) return;
    const durOf = (t) => this.initialMinOf(t); // 前回の時間 > 標準所要時間（v3）
    const totalMin = items.reduce((a, t) => a + durOf(t), 0);
    const cart = items.map((t, i) => {
      // 程度（degFh）で fh が変わる場合は体・心も同じ比率でスケール
      const f = this.cartFh(t);
      const ratio = t.fh ? f / t.fh : 1;
      return {
        id: 'scc' + Date.now() + i, name: t.name, glyph: t.glyph, fh: f,
        body: t.body != null ? t.body * ratio : undefined,
        mind: t.mind != null ? t.mind * ratio : undefined,
        defMin: this.initialMinOf(t),
        kw: [...(t.kw || []), t.name], picks: this.intensityQuestions(t).map(q => Math.floor(q.opts.length / 2)),
        after: t.after || 0, symId: t.id, symptom: t.symptom, buffLv: t.buffLv,
      };
    });
    // 既に確認カートに積んである行動（確認→戻るで入口へ戻った分）は消さずに合流する
    const merged = [...(this.state.searchCart || []), ...cart];
    const allMins = merged.map(c => c.defMin || 30);
    const allTotal = allMins.reduce((a, b) => a + b, 0) || 30;
    const allFracs = allMins.map(m => m / allTotal);
    this.set({ screen: 'record', searchStep: 'confirm', durRange: null, searchCart: merged, searchTotalMin: allTotal, searchFracs: allFracs, cart: {}, confirmOrigin: this.state.confirmOrigin === 'edit' ? 'edit' : 'cat' });
  };
  toggleTemplateToast = () => {
    this.set({ toast: 'テンプレに保存しました' });
    clearTimeout(this._t); this._t = setTimeout(() => this.set({ toast: null }), 1600);
  };

  /* ================= 記録の編集 =================
     記録フローと同じ「登録を確認」画面に、元の記録をカートとして積んで入り直す。
     確定時に元の entries を置き換えるので、選び直した絵文字が山にもそのまま反映される。 */
  openEditFlow = (g) => {
    const idxs = g.idxs ? g.idxs : (g.idx != null ? [g.idx] : []);
    if (!idxs.length) return;
    const entries = this.state.entries;
    const mins = idxs.map(i => entryMin(entries[i]) || 30);
    const total = mins.reduce((a, b) => a + b, 0) || idxs.length * 30;
    const anyPlanned = idxs.some(i => !!entries[i].planned);
    const items = idxs.map((i, k) => {
      const e = entries[i];
      const min = entryMin(e) || 30;
      const fh = min ? (e.delta * 60 / min) : e.delta;
      const it = { id: 'sce' + Date.now() + k, name: e.title, glyph: entryGlyph(e), fh, defMin: min, kw: [e.act, e.title].filter(Boolean), picks: [] };
      if (e.plan) it.plan = e.plan;
      if (e.after) it.after = min ? (e.after * 60 / min) : e.after;
      if (e.reps > 0) { it.reps = e.reps; if (e.sets && e.sets.length > 1) it.sets = e.sets; }
      // 時刻編集: 元の記録の開始→終了を範囲として引き継ぐ
      if (anyPlanned) it.ranges = [{ from: e.from || '09:00', to: e.to || this.addHm(e.from || '09:00', min) }];
      // 症状: つらさ(level)を強度チップで再編集できるよう引き継ぐ
      if (e.symptom && e.symId) {
        it.symId = e.symId; it.symptom = true; it.buffLv = e.buffLv;
        it.picks = [e.level != null ? e.level : 1];
        it._origLevel = e.level != null ? e.level : 1;
      }
      return it;
    });
    const first = entries[idxs[0]], last = entries[idxs[idxs.length - 1]];
    // 予定グループを編集するときは framePlan をセット。あとで追加した行動も同じ予定の中に入る
    const planName = g.isPlan ? (g.planName || (first && first.plan) || g.title || '') : '';
    const noteE = idxs.map(i => entries[i]).find(e => e && e.note);
    this.set({
      screen: 'record', slotId: this.slotOf(first),
      searchStep: 'confirm', durRange: null, confirmOrigin: 'edit', editIdxs: idxs, framePlan: planName || null,
      editGid: (first && first.gid) || null, recNote: noteE ? noteE.note : '', recTitle: (idxs.map(i => entries[i]).find(e => e && e.postTitle) || {}).postTitle || '',
      searchCart: items, searchTotalMin: total, searchFracs: mins.map(m => m / total),
      confirmMode: anyPlanned ? 'time' : 'duration',
      startTime: anyPlanned ? (first.from || '') : '',
      endTime: anyPlanned ? (last.to || '') : '',
      catId: null, cart: {}, keywords: [''], resolvedIdx: [], moreKw: null, intensityId: null, slotMenuOpen: false,
    });
  };

  /* 回復の記録を取り消す（編集で置きかえるとき）: その記録で降らせた回復が消したぶん（山に戻す数）と、ためた回復から外したあとの一覧。
     印（nk）のある記録は、ぶつかって消えた数をそのまま戻す。まだ降っていない・落ちている途中のぶんも止める。
     印のない前からの記録は、降らせた数を消したものとして戻し、ためた回復の新しいほうから同じ絵文字の組を外す */
  undoRecovery(olds, collected) {
    let restore = 0, out = [...(collected || [])];
    olds.forEach(o => {
      if (o.exp || !(o.delta < 0)) return;
      if (o.nk) {
        restore += Math.floor(out.filter(c => c.nk === o.nk).length / 2);
        out = out.filter(c => c.nk !== o.nk);
        this._pendingNeg = (this._pendingNeg || []).filter(x => !(x && x.nk === o.nk));
        (this.negBodies || []).forEach(n => {
          if (n.nk !== o.nk || n.consumed) return;
          n.consumed = true;
          try { if (this.engine) Matter.World.remove(this.engine.world, n.body); } catch (e) { /* noop */ }
          n.el.remove();
        });
        this.negBodies = (this.negBodies || []).filter(n => !n.consumed);
        return;
      }
      const fell = o.planned ? (o.dropped || 0) : -o.delta, g = entryGlyph(o);
      restore += fell;
      for (let i = out.length - 2, h = 0; i >= 0 && h < fell; i--) {
        const c = out[i];
        if (c.glyph === g && !c.nk && !c.run) { out.splice(i, 2); h++; }
      }
    });
    return { restore, collected: out };
  }

  /* ================= ゴミ箱 =================
     完全削除せず exp:true にする（旧本番も exp は疲労計算から除外＝同期互換）。 */
  trashOriginal = (asked) => {
    const idxs = this.state.editIdxs;
    if (!Array.isArray(idxs) || !idxs.length) return;
    if (asked !== true && this._askTaskTrash(idxs, () => this.trashOriginal(true))) return;
    this.set({ ...this.trashPatch(idxs), searchStep: null, screen: 'home', editIdxs: null, confirmOrigin: 'search',
      confirmMode: 'duration', searchCart: [], framePlan: null });
    this.save();
    this.toast('ゴミ箱に移動しました');
  };
  /* ゴミ箱へ移すときの変更: 回復の記録なら、その回復で消したぶんを山に戻す（ためた回復からも外す） */
  trashPatch(idxs) {
    const set = new Set(idxs);
    const r = this.undoRecovery(idxs.map(i => this.state.entries[i]).filter(Boolean), this.state.collected);
    const entries = this.state.entries.map((e, i) => set.has(i) ? { ...e, exp: true, trashedAt: Date.now() } : e);
    if (r.restore) this._pileLayout = null;
    return { entries, collected: r.collected, consumed: Math.min(Math.max(0, (this.state.consumed || 0) - r.restore), this.pilePositiveTotal(entries)) };
  }
  goTrash = () => this.set({ screen: 'trash' });
  goBuffLog = () => this.set({ screen: 'buffLog' });

  /* ================= ホーム記録の長押しメニュー =================
     時間帯カードの記録を長押し → 編集 or ゴミ箱へ移動を選べる小メニュー。 */
  openRecMenu = (g) => this.set({ recMenu: g });
  /* 起床・就寝の記録を消す（まちがえて記録したとき）。そのとき足された疲労（起床/就寝時の疲労）の記録もいっしょに消す */
  deleteDayLog = (kind, date) => {
    const title = kind === 'wake' ? '起床時の疲労' : '就寝時の疲労';
    const key = kind === 'wake' ? 'wakeLog' : 'bedLog';
    const entries = this.state.entries.filter(e => !(e.wakeAdd && e.title === title && e.date === date));
    this.set({ [key]: (this.state[key] || []).filter(x => x.date !== date), entries, consumed: Math.min(this.state.consumed || 0, this.pilePositiveTotal(entries)) });
    this._pileLayout = null;
    this.save();
    this.toast(kind === 'wake' ? '起床後の記録を消しました' : '就寝前の記録を消しました');
  };
  closeRecMenu = () => this.set({ recMenu: null });
  recMenuEdit = () => {
    const g = this.state.recMenu;
    this.set({ recMenu: null });
    if (g && g.logKind) { if (g.logKind === 'wake') this.goSleep(g.logDate); else this.goBed(g.logDate); return; }
    if (g && g.tweetIdx != null) { this.openMoodEdit(g.tweetIdx); return; }
    if (g) (g.isFrame ? this.openFrameFill(g) : this.openEditFlow(g));
  };
  /* タスクを完了して記録したもの（taskrec）を消すときは、タスクを「未完了に戻す」か「削除」するかを選ぶ。
     選ぶまで消さない（何も聞かずに消すと、タスクが未完了で元の場所に戻ってきて不快なため） */
  _askTaskTrash(idxs, doTrash) {
    const ids = [...new Set(idxs.map(i => this.state.entries[i]).filter(e => e && !e.exp).flatMap(e => [...(/^taskrec:/.test(String(e.srcId || '')) ? [String(e.srcId).slice(8)] : []), ...(e.taskIds || [])]))];
    if (!ids.length) return false;
    this._pendingTrash = doTrash;
    const titles = ids.map(id => ((this.state.tasks || []).find(t => t.srcId === id) || {}).title).filter(Boolean);
    this.set({ taskTrashAsk: { ids, title: titles.join('・') } });
    return true;
  }
  /* mode: 'undo'＝記録を消してタスクを未完了に戻す／'delete'＝記録もタスクも消す／null＝やめる */
  taskTrashChoose = (mode) => {
    const ask = this.state.taskTrashAsk, run = this._pendingTrash;
    this._pendingTrash = null;
    this.set({ taskTrashAsk: null });
    if (!mode || !ask) return;
    if (run) run();
    if (mode === 'undo') {
      const ids = new Set(ask.ids);
      this.setState(prev => ({ tasks: (prev.tasks || []).map(t => (ids.has(t.srcId) ? { ...t, done: false } : t)) }), () => this.save());
    } else {
      ask.ids.forEach(id => this.deleteTask(id));
    }
  };
  recMenuTrash = () => {
    const g = this.state.recMenu;
    this.set({ recMenu: null });
    if (!g) return;
    if (g.logKind) { this.deleteDayLog(g.logKind, g.logDate); return; }
    const idxs = g.idxs ? g.idxs : (g.idx != null ? [g.idx] : []);
    if (!idxs.length) return;
    const run = () => {
      // 完全削除せず exp:true でゴミ箱へ（きろくの編集画面の「ゴミ箱へ」と同じ）
      this.set(this.trashPatch(idxs));
      this.save();
      this.toast('ゴミ箱に移動しました');
    };
    if (this._askTaskTrash(idxs, run)) return;
    run();
  };

  /* ================= オンボーディング =================
     初回起動（onboardDone が立っていない）で表示する9問ウィザード。
     職業→カテゴリの初期表示、疲れやすさ4問→個人係数に反映 */
  COEF_BY_LABEL = {
    'とても疲れやすい': 1.2, '疲れやすい': 1.1, 'ふつう': 1.0, '疲れにくい': 0.9, 'とても疲れにくい': 0.8,
    'とても回復しやすい': 1.2, '回復しやすい': 1.1, '回復しにくい': 0.9, 'とても回復しにくい': 0.8,
  };
  OCC_HIDDEN = {
    '学生': ['work', 'house'],
    '会社員（デスクワーク）': ['baito', 'school', 'club'],
    '立ち仕事・接客': ['baito', 'school', 'club'],
    '医療・介護': ['baito', 'school', 'club'],
    '主婦・主夫': ['work', 'baito', 'school', 'club'],
    'その他': [],
  };
  obPick = (k, val) => {
    const obSel = { ...this.state.obSel, [k]: val };
    // 職業を選んだら、非表示カテゴリの初期値をその職業のおすすめにする（自分で触っていなければ）
    if (k === 'occupation' && !obSel.hideTouched) obSel.hide = this.OCC_HIDDEN[val] || [];
    this.set({ obSel });
    // 選択したら少し待って自動で次へ（あすけん式）
    clearTimeout(this._obT);
    this._obT = setTimeout(() => { if (this.state.obStep < 12) this.set({ obStep: this.state.obStep + 1 }); }, 260);
  };
  // 複数選択（欠かさずやること・やりたいこと・非表示カテゴリ）
  obToggle = (k, val) => this.setState(s => {
    const cur = (s.obSel || {})[k] || [];
    return { obSel: { ...s.obSel, [k]: cur.includes(val) ? cur.filter(x => x !== val) : [...cur, val], ...(k === 'hide' ? { hideTouched: true } : {}) } };
  });
  obNext = () => { if (this.state.obStep < 12) this.set({ obStep: this.state.obStep + 1 }); };
  obBack = () => { if (this.state.obStep > 1) this.set({ obStep: this.state.obStep - 1 }); };
  skipOnboard = () => this.applyOnboard(true);
  finishOnboard = () => this.applyOnboard(false);
  applyOnboard(skipped) {
    const sel = this.state.obSel || {};
    const coef = (label) => this.COEF_BY_LABEL[label] || 1;
    const patch = {
      onboardDone: true,
      profile: { age: sel.age || null, gender: sel.gender || null, occupation: sel.occupation || null },
      screen: 'home', obStep: 1,
    };
    if (!skipped) {
      patch.bodyFatCoef = coef(sel.bodyFat);
      patch.bodyRecCoef = coef(sel.bodyRec);
      patch.mindFatCoef = coef(sel.mindFat);
      patch.mindRecCoef = coef(sel.mindRec);
      patch.calibAnchor = { bodyFatCoef: patch.bodyFatCoef, mindFatCoef: patch.mindFatCoef, bodyRecCoef: patch.bodyRecCoef, mindRecCoef: patch.mindRecCoef }; // 夜の調整の引きとめ先
      if (Array.isArray(sel.hide)) patch.hiddenCats = sel.hide;
      else if (sel.occupation && this.OCC_HIDDEN[sel.occupation]) patch.hiddenCats = this.OCC_HIDDEN[sel.occupation];
      // 欠かさずやること・やりたいことは「1日に1回」で登録
      const all = { ...(this.state.actFreq || {}) }, day = { k: 1, unit: '日', n: 1 };
      (sel.req || []).forEach(n => { const t = normTitle(n); all[t] = { ...(all[t] || {}), req: (sel.reqF || {})[n] || day }; });
      (sel.fav || []).forEach(n => { const t = normTitle(n); all[t] = { ...(all[t] || {}), fav: (sel.favF || {})[n] || day }; });
      patch.actFreq = all;
    }
    this.set(patch);
    this.save();
    // 自分の記録がまだ無いユーザーは、続けてチュートリアルへ（ゲスト・ログイン両方）
    if (this._tutorialAfterOnboard) {
      this._tutorialAfterOnboard = false;
      setTimeout(() => { if (!this.state.tutorial) this.startTutorial(); }, 450);
    }
  }

  /* ================= 操作チュートリアル =================
     実データを退避 → 学生の1日サンプルで実際のUIを操作して学ぶ → 終了/スキップで復元 */
  startTutorial = () => {
    if (!TUTORIAL_ON) return;
    this.stopPhysics(); // 先に止める（stopPhysics は _pileLayout を上書きするため）
    this._tutBackup = JSON.parse(JSON.stringify(this.dataState()));
    this._tutLayoutBackup = this._pileLayout || null;
    this._tutSampleBackup = this.state.sampleMode; // チュートリアル中はペルソナサンプルを止め、終了時に戻す
    this._pileLayout = null;
    const t = todayStr();
    // 学生サンプル: 午前まで記入済み
    const entries = [
      { from: '07:40', to: '08:10', title: '電車', act: '通勤', mood: '🙂', delta: 5, exp: false, date: t, glyph: '🚃', min: 30, slot: 'asa' },
      { from: '09:00', to: '10:30', title: '講義（聞く中心）', act: '勉強', mood: '🙂', delta: 10, exp: false, date: t, glyph: '📖', min: 90, slot: 'am' },
      { from: '10:40', to: '11:40', title: '自習', act: '勉強', mood: '🙂', delta: 6, exp: false, date: t, glyph: '📚', min: 60, slot: 'am' },
    ];
    this.set({
      ...freshState(), entries, sampleMode: false, // ペルソナ注入を止める（ensureSample は sampleMode で判定）
      tutorial: 1, tutFlags: {},
      screen: 'home', dayOffset: 0, slotId: null, catId: null, cart: {},
      searchStep: null, searchCart: [], keywords: [''], resolvedIdx: [],
      editIdxs: null, confirmOrigin: 'search', framePlan: null, confirmMode: 'duration',
    });
  };
  endTutorial = () => {
    this.stopPhysics(); // 先に止める（stopPhysics は _pileLayout を上書きするため）
    const b = this._tutBackup;
    this._tutBackup = null;
    this._pileLayout = this._tutLayoutBackup || null;
    this._tutLayoutBackup = null;
    const sampleBack = this._tutSampleBackup; this._tutSampleBackup = null;
    this.set({
      ...(b || {}),
      sampleMode: !!sampleBack, // チュートリアル前のペルソナ表示状態に戻す
      tutorial: 0, tutFlags: {},
      screen: 'home', dayOffset: 0, slotId: null, catId: null, cart: {},
      searchStep: null, searchCart: [], keywords: [''], resolvedIdx: [],
      editIdxs: null, confirmOrigin: 'search', framePlan: null, confirmMode: 'duration',
    });
  };
  /* ステップ移動（入るときの仕込みもここで） */
  gotoTutStep = (n) => {
    const patch = { tutorial: n, tutFlags: {} };
    if (n === 7) {
      // 1日分のサンプルを足してホームへ
      const t = todayStr();
      const evening = [
        { from: '18:00', to: '20:00', title: 'バイト接客', act: '仕事', mood: '🙂', delta: 26, exp: false, date: t, glyph: '🙋', min: 120, slot: 'yoru' },
        { from: '21:00', to: '21:30', title: '電車', act: '通勤', mood: '🙂', delta: 5, exp: false, date: t, glyph: '🚃', min: 30, slot: 'yoru' },
      ];
      patch.entries = sortEntries([...this.state.entries, ...evening]);
      patch.screen = 'home';
    }
    if (n === 8) {
      // 翌日に移動: サンプルの日付を昨日にして持ち越しを見せる
      const y = shiftDate(todayStr(), -1);
      patch.entries = this.state.entries.map(e => ({ ...e, date: y, _new: false }));
      patch.screen = 'home';
      this._pileLayout = null;
    }
    if (n === 9) patch.screen = 'home';
    this.set(patch);
  };
  tutNext = () => {
    const t = this.state.tutorial;
    if (t >= 12) { this.endTutorial(); return; }
    this.gotoTutStep(t + 1);
  };
  /* 操作の検知（componentDidUpdate から呼ばれる） */
  checkTutorial(prev) {
    const s = this.state;
    const t = s.tutorial;
    if (!t) return;
    switch (t) {
      case 1:
        if (s.screen === 'record' && s.slotId === 'pm') this.gotoTutStep(2);
        break;
      case 2:
        if (s.searchCart.some(it => /課題/.test(it.name))) this.gotoTutStep(3);
        break;
      case 3:
        if (s.searchCart.length >= 4) this.gotoTutStep(4);
        break;
      case 4: {
        if (s.screen === 'shaka') { this.gotoTutStep(6); break; } // 先に保存した
        const f = { ...s.tutFlags };
        let changed = false;
        const picks = (c) => JSON.stringify((c || []).map(i => i.picks));
        if (!f.int && picks(prev.searchCart) !== picks(s.searchCart)) { f.int = true; changed = true; }
        if (!f.time && (prev.searchTotalMin !== s.searchTotalMin || prev.searchFracs !== s.searchFracs)) { f.time = true; changed = true; }
        if (f.int && f.time) { this.gotoTutStep(5); break; }
        if (changed) this.set({ tutFlags: f });
        break;
      }
      case 5:
        if (s.screen === 'shaka') this.gotoTutStep(6);
        break;
      case 6:
        // 🔀を押したら shake() が tutFlags.shaken を立てる → カードに「次へ」が出る
        break;
      case 9:
        if (s.screen === 'wake1') this.gotoTutStep(10);
        break;
      case 10:
        if (s.screen === 'shaka' && s.wakeFlow) { this.gotoTutStep(11); this.set({ tutFlags: { slept: true } }); }
        break;
      default:
        break;
    }
  }

  /* ================= マイページの設定サブ画面 ================= */
  goSlotTimes = () => this.set({ screen: 'slotTimes' });
  goHelp = () => this.set({ screen: 'help' });
  setHelpPersona = (i) => this.set({ helpPersona: i });
  goCatsManage = () => this.set({ screen: 'catsManage' });
  goTemplates = () => this.set({ screen: 'templates' });
  goSensitivity = () => this.set({ screen: 'sensitivity' });
  /* 枠の開始時刻を±1h（前後の枠と最低1時間の間隔を保つ） */
  adjustSlotHour = (i, d) => {
    const h = [...this.slotHoursArr()];
    const nv = h[i] + d;
    const min = i === 0 ? 0 : h[i - 1] + 1;
    const max = i === 3 ? 23 : h[i + 1] - 1;
    if (nv < min || nv > max) return;
    h[i] = nv;
    this.set({ slotHours: h });
    this.save();
  };
  toggleCatHidden = (id) => {
    const cur = this.state.hiddenCats || [];
    this.set({ hiddenCats: cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id] });
    this.save();
  };
  deleteCustomCat = (id) => {
    const customItems = { ...(this.state.customItems || {}) };
    delete customItems[id];
    this.set({ customCats: (this.state.customCats || []).filter(c => c.id !== id), customItems });
    this.save();
    this.toast('カテゴリを削除しました');
  };
  /* 行動を非表示/表示（名前で管理・組み込みも自作も可・記録や検索からは消えるだけで元データは残る） */
  toggleActHidden = (name) => {
    const key = normTitle(name);
    const cur = this.state.hiddenActs || [];
    const has = cur.some(n => normTitle(n) === key);
    this.set({ hiddenActs: has ? cur.filter(n => normTitle(n) !== key) : [...cur, name] });
    this.save();
  };
  /* 自作の行動を完全に削除（customItems の該当カテゴリから id で・検索側 customActions から名前で） */
  deleteCustomAct = (catId, id, name) => {
    const customItems = { ...(this.state.customItems || {}) };
    if (customItems[catId]) customItems[catId] = customItems[catId].filter(it => it.id !== id);
    const key = normTitle(name || '');
    const customActions = (this.state.customActions || []).filter(a => normTitle(a.name) !== key);
    const hiddenActs = (this.state.hiddenActs || []).filter(n => normTitle(n) !== key);
    this.set({ customItems, customActions, hiddenActs });
    this.save();
    this.toast('行動を削除しました');
  };
  deleteTemplate = (key) => {
    const templates = { ...(this.state.templates || {}) };
    delete templates[key];
    this.set({ templates });
    this.save();
    this.toast('テンプレを削除しました');
  };
  // 自分で選んだ疲れやすさは、夜の調整の引きとめ先にもなる
  setAxisCoef = (key, v) => { this.set({ [key]: v, calibAnchor: { ...(this.state.calibAnchor || { bodyFatCoef: this.state.bodyFatCoef || 1, mindFatCoef: this.state.mindFatCoef || 1, bodyRecCoef: this.state.bodyRecCoef || 1, mindRecCoef: this.state.mindRecCoef || 1 }), [key]: v } }); this.save(); };
  restoreTrash = (idx) => {
    // 回復の記録をもどしたら、そのぶんの回復をまた降らせる（ゴミ箱へ移したときに山へ戻しているので）
    const o = this.state.entries[idx], nk = o && o.delta < 0 ? 'n' + Date.now().toString(36) : null;
    const entries = this.state.entries.map((e, i) => i === idx ? { ...e, exp: false, trashedAt: null, ...(nk ? { nk } : null) } : e);
    if (nk) {
      const n = o.planned ? (o.dropped || 0) : -o.delta, g = entryGlyph(o);
      if (n > 0) this._pendingNeg = [...(this._pendingNeg || []), ...Array.from({ length: Math.min(n, 160) }, () => ({ g, nk }))];
    }
    this.set({ entries });
    this.save();
    this.toast('もどしました');
  };
  purgeTrash = (idx) => {
    const entries = this.state.entries.filter((_, i) => i !== idx);
    this.set({ entries, consumed: Math.min(this.state.consumed || 0, this.pilePositiveTotal(entries)) });
    this.save();
    this.toast('完全に削除しました');
  };

  /* ---- 予定のゴミ箱（記録入口の「予定から」リスト）----
     entries と同じく完全削除せずゴミ箱へ。もどす／完全に削除ができる。 */
  trashPlan = (id) => {
    const p = this.allPlans().find(x => x.id === id);
    if (!p) return;
    const src = id.startsWith('tpl:') ? 'tpl' : ((this.state.customPlans || []).some(c => c.id === id) ? 'custom' : 'builtin');
    this.set({ trashedPlans: [...(this.state.trashedPlans || []), { plan: { id: p.id, name: p.name, tasks: p.tasks }, src, trashedAt: Date.now() }] });
    this.save();
    this.toast('まとめて入力をゴミ箱に移動しました');
  };
  restorePlanTrash = (id) => {
    const st = this.state;
    const item = (st.trashedPlans || []).find(t => t.plan.id === id);
    const patch = { trashedPlans: (st.trashedPlans || []).filter(t => t.plan.id !== id) };
    // テンプレ由来の予定は、ゴミ箱に入れている間にテンプレ本体が消えていたらカスタム予定として復元
    if (item && item.src === 'tpl') {
      const key = id.slice(4);
      const tpl = (st.templates || {})[key];
      if (!tpl || !Array.isArray(tpl.tasks) || !tpl.tasks.length) {
        patch.customPlans = [...(st.customPlans || []), { id: 'plan' + Date.now(), name: item.plan.name, tasks: item.plan.tasks }];
      }
    }
    this.set(patch);
    this.save();
    this.toast('もどしました');
  };
  purgePlanTrash = (id) => {
    const st = this.state;
    const patch = { trashedPlans: (st.trashedPlans || []).filter(t => t.plan.id !== id) };
    if ((st.customPlans || []).some(c => c.id === id)) {
      patch.customPlans = st.customPlans.filter(c => c.id !== id);
    } else if (id.startsWith('tpl:')) {
      const templates = { ...(st.templates || {}) };
      const key = id.slice(4);
      if (templates[key]) { const { tasks, ...rest } = templates[key]; templates[key] = rest; }
      patch.templates = templates;
    } else {
      patch.purgedPlanIds = [...(st.purgedPlanIds || []), id];
    }
    this.set(patch);
    this.save();
    this.toast('完全に削除しました');
  };

  /* カレンダー枠に行動を入れる: 記録フローの入口から選ばせ、確定時に枠を置き換えてテンプレ保存 */
  openFrameFill = (g) => {
    const idx = g.idxs && g.idxs[0];
    const e = idx != null ? this.state.entries[idx] : null;
    if (!e) return;
    this.set({
      screen: 'record', slotId: this.slotOf(e),
      searchStep: null, catId: null, cart: {},
      confirmOrigin: 'edit', editIdxs: [idx], framePlan: e.plan || e.title,
      frameAuto: !!(getTemplate(this.state.templates, e.plan || e.title) || {}).auto,
      confirmMode: 'time', startTime: e.from || '', endTime: e.to || '',
      keywords: [''], searchCart: [], resolvedIdx: [], moreKw: null, intensityId: null,
      slotMenuOpen: false, degreeItem: null, planDetailId: null, planAddOpen: false,
    });
  };

  /* ================= 睡眠（回復は consumed に積む＝日をまたいで持ち越し） ================= */
  /* 睡眠画面の山＝ホーム/シャカと完全に同じ配置（makePile）。
     下から積まれた順（y昇順）に rank を振り、残量ぶんを下から残す演出に使う。 */
  makeSleepPile() {
    if (this._sleepPile) return this._sleepPile;
    const pile = this.makePile(7).map(p => ({ ...p }));
    // y は下端からの高さ。小さい＝下＝先に積まれた
    const order = pile.map((p, i) => ({ i, y: p.y })).sort((a, b) => a.y - b.y);
    order.forEach((o, rank) => { pile[o.i].rank = rank; });
    this._sleepPile = pile;
    this._sleepN = pile.length;
    this._sleepYByRank = order.map(o => o.y); // rank→y（ライン位置に使う）
    this._sleepFont = pile[0] ? pile[0].s : 40;
    return pile;
  }
  sleepCount() { this.makeSleepPile(); return this._sleepN; }
  /* 回復落下が終わったら、ジャイロの閉じた箱（上辺で止める形）に戻す */
  _scheduleGyroRebuild() {
    if (!this.state.gyroMode) return;
    clearTimeout(this._recoverRebuildT);
    this._recoverRebuildT = setTimeout(() => {
      if (this.state.gyroMode && this.isShakaView()) { this._pileLayout = null; this.rebuildPhysics(); }
    }, 6300);
  }
  /* 画面1「つぎへ」: 入力を保存し、残りの疲労（山が満杯=100個）になるまで🌙を降らせる */
  finishWake1 = () => {
    const d = this.state.wakeDraft;
    if (d.fat == null) return;
    const today = this.wakeTargetDay();
    const up = d.up || (pad2(new Date().getHours()) + ':' + pad2(new Date().getMinutes()));
    // ts=起床時刻（予測バーの左端になる）。bed=就寝時刻(HH:MM)。就寝〜起床の時間は bed/up から出せる
    const wakeLog = [...(this.state.wakeLog || []).filter(w => w.date !== today), { date: today, ts: hmToTsOn(today, up), bed: d.bed || null, up, cond: d.cond, mood: d.mood, fatigue: d.fat, note: (d.note || '').trim() }];
    // 体調（症状）が付いていれば、ホームに戻ったときにいこいさんが声をかける
    // 前の日の起床をあとから記録: いまの山は動かさず、ふりかえりへ（前の日の就寝をあとから入れるときと同じ）
    if (this.wakeIsLate(today)) { this.set({ wakeLog, wakeFlow: false, screen: 'wake2' }); this.save(); return; }
    const tsym = this.topSymptom(); const care = tsym ? this.careLine(tsym.id, null) : '';
    if (earnCoin(today, 'asa')) this.coinToast(); // 起床後の記録＝朝のコイン
    this.applyFatigue(d.fat, '起床時の疲労', { wakeLog, wakeFlow: true, ...(care ? { tapLine: care } : null) });
  };
  /* 申告した疲労度に山を合わせる: 多ければ使った行動の絵文字から足し、少なければ差ぶんの🌙を降らせる */
  applyFatigue(fat, title, patch, day) {
    const today = day || todayStr();
    this._sleepPile = null;
    this._fatTarget = fat; // 「つぎへ」で🌙の落下を待たずに進んでも、この数に山を合わせる
    const n = this.sleepCount();
    const recovered = Math.max(0, n - fat); // いまの山 − 残りの疲労 ＝ 消す数
    if (fat > n) {
      // 足りない分は、今日やった行動の疲労の比率で割り振る（勉強10・移動10なら半分ずつ）。今日の記録がなければ全期間からランダム
      const todays = this.state.entries.filter(e => !e.exp && e.delta > 0 && !e.wakeAdd && e.date === today);
      const cnt = {};
      const need = fat - n;
      if (todays.length) {
        const w = {};
        todays.forEach(e => { const g = entryGlyph(e); w[g] = (w[g] || 0) + (e.planned ? (e.dropped || 0) : e.delta); });
        const total = Object.values(w).reduce((a, b) => a + b, 0) || 1;
        const parts = Object.keys(w).map(g => ({ g, q: need * w[g] / total }));
        parts.forEach(x => { cnt[x.g] = Math.floor(x.q); });
        let rest = need - Object.values(cnt).reduce((a, b) => a + b, 0);
        parts.sort((a, b) => (b.q - Math.floor(b.q)) - (a.q - Math.floor(a.q)));
        for (let i = 0; rest > 0; i = (i + 1) % parts.length, rest--) cnt[parts[i].g]++;
      } else {
        const pool = this.state.entries.filter(e => !e.exp && e.delta > 0 && !e.wakeAdd).map(e => entryGlyph(e));
        for (let i = 0; i < need; i++) { const g = pool.length ? pool[Math.floor(Math.random() * pool.length)] : '😮‍💨'; cnt[g] = (cnt[g] || 0) + 1; }
      }
      const hm = tsToHmOn(today, Date.now()); // 就寝が0時過ぎなら 25:10 のように
      const add = Object.keys(cnt).filter(g => cnt[g] > 0).map(g => ({ ...baseEntry(title, cnt[g], today), glyph: g, from: hm, to: hm, wakeAdd: true, _new: true }));
      patch.entries = sortEntries([...this.state.entries, ...add]);
    }
    this.set(patch); this.save();
    this._sleepPile = null;
    this.dropRecovery(recovered);
  }
  /* 就寝記録が属する日。0時を過ぎて（〜朝5時前に）記録したときは、まだ前の日の夜として扱う（日またぎ対策） */
  bedDay() { return nightDayStr(); }
  /* 就寝記録: 1) 体調・気分・疲労度 → 2) シャカで山を合わせる → 3) 今日のがんばりタイプ。記録した時刻は翌朝の起床記録の就寝時刻になる */
  // day: どの日の就寝か（ホームで前の日を見て押したらその日。ふだんは今夜＝nightDayStr）
  goBed = (day) => {
    const d = typeof day === 'string' ? day : this.bedDay();
    const b = (this.state.bedLog || []).find(x => x.date === d);
    const past = d < this.bedDay();
    this.set({ screen: 'bed1', bedTarget: d, bedFlow: false, buffTouched: false,
      bedDraft: { ...(b ? { cond: b.cond, mood: b.mood, fat: b.fatigue, note: b.note || '' } : { cond: null, mood: null, fat: null, note: '' }), hm: past ? ((b && b.hm) || '23:30') : null } });
  };
  setBedDraft = (k, val) => this.setState(prev => ({ bedDraft: { ...prev.bedDraft, [k]: val } }));
  finishBed1 = () => {
    const d = this.state.bedDraft;
    if (d.fat == null) return;
    const today = this.state.bedTarget || this.bedDay(), now = new Date(), hm = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    // 前の日の就寝をあとから記録: 時刻は入力したもの（0〜5時なら翌日の夜中）。いまの山は動かさず、ふりかえりへ
    if (today < this.bedDay()) {
      const bh = d.hm || '23:30', ts = hmToTsOn(today, bh < '05:00' ? this.addHm(bh, 1440) : bh);
      const bedLog = [...(this.state.bedLog || []).filter(b => b.date !== today), { date: today, ts, hm: bh, cond: d.cond, mood: d.mood, fatigue: d.fat, note: (d.note || '').trim(), late: true }];
      this.set({ bedLog, bedDay: today, bedFlow: false, screen: 'bed2' });
      this.save();
      return;
    }
    if (earnCoin(today, 'yoru', true)) this.coinToast(); // 就寝前の記録＝夜のコイン（0時すぎでも。前の日をあとから入れたときは上で return）
    const cal = this.calibNight(today, d.fat, !!d.seen);
    const bedLog = [...(this.state.bedLog || []).filter(b => b.date !== today), { date: today, ts: now.getTime(), hm, cond: d.cond, mood: d.mood, fatigue: d.fat, note: (d.note || '').trim(), pred: cal.predicted, seen: !!d.seen, ...(d.keep ? { keep: true } : {}) }];
    this.applyFatigue(d.fat, '就寝時の疲労', { bedLog, bedFlow: true, bedDay: today, ...cal.patch }, today);
  };
  /* 夜の申告で体感に合わせる（calib.js）: ずれ＝申告 − 現在地 と、その日の内訳を残し、係数と行動ごとの補正を少し動かす。
     同じ夜に記録しなおしたときは、最初の現在地・内訳を使い、その夜の調整をやり直す（2回ぶん動かさない） */
  calibNight(today, reported, seen) {
    const st = this.state;
    const prev = (st.calibLog || []).find(x => x.date === today);
    const predicted = prev ? prev.predicted : this.pileCount();
    if (st.sampleMode) return { predicted, patch: {} };
    const undo = st.calibUndo && st.calibUndo.date === today ? st.calibUndo : null;
    const base = undo ? undo.coefs : { bodyFatCoef: st.bodyFatCoef || 1, mindFatCoef: st.mindFatCoef || 1, bodyRecCoef: st.bodyRecCoef || 1, mindRecCoef: st.mindRecCoef || 1 };
    const baseAct = undo ? undo.actCal : (st.actCal || {});
    // 係数・行動ごとの補正を外した「もとの量」に直すための割り算（記録したときの値はわからないので、いまの値で近似）
    const div = (e) => ({ bf: base.bodyFatCoef, mf: base.mindFatCoef, rec: (base.bodyRecCoef + base.mindRecCoef) / 2, w: baseAct[normTitle(e.title)] || 1 });
    const parts = prev && prev.Bb != null ? { B: prev.B, M: prev.M, R: prev.R, Bb: prev.Bb, Mb: prev.Mb, Rb: prev.Rb, acts: prev.acts } : dayParts(
      st.entries.filter(e => e.date === today && !e.exp && !e.wakeAdd && !e._sample && e.delta),
      (e) => this.entryBodyMind(e), div, (e) => (e.event ? null : normTitle(e.title)));
    const rec = { date: today, reported, predicted, seen, buff: this.buffEntries().some(en => !this.isDebuff(en)), ...parts }; // デバフはアイコンで入っているので、バフ（倍率）のある晩だけ軽く扱う
    const calibLog = [...(st.calibLog || []).filter(x => x.date !== today), rec].sort((a, b) => a.date.localeCompare(b.date)).slice(-60);
    // 引きとめ先＝本人が設定した疲れやすさ（はじめての夜はその時の値）
    const calibAnchor = st.calibAnchor || base;
    const r = calibrate(calibLog, base, baseAct, calibAnchor);
    const patch = { calibLog, calibAnchor };
    if (r) Object.assign(patch, r.coefs, { actCal: r.actCal, calibUndo: { date: today, coefs: base, actCal: baseAct } });
    return { predicted, patch };
  }
  /* 🌙が落ち切る前に「つぎへ」を押しても、選んだ疲労度の数まで山を減らす */
  settleFatigue() {
    const target = this._fatTarget;
    this._fatTarget = null;
    if (target == null) return;
    const kept = this.pileSource();
    const extra = kept.length - target;
    if (extra <= 0) return;
    const gone = kept.slice(kept.length - extra).map(x => x.g);
    const now = Date.now();
    const add = gone.flatMap(g => [{ act: EMOJI_ACT['🌙'] || '', glyph: '🌙', amount: 1, ts: now }, { act: EMOJI_ACT[g] || '', glyph: g, amount: 1, ts: now }]);
    this.setState(prev => ({ collected: [...(prev.collected || []), ...add], consumed: Math.min((prev.consumed || 0) + extra, this.pilePositiveTotal()) }));
    this._pendingNeg = [];
    this._pileLayout = null; this._sleepPile = null;
    this.save();
  }
  goBed2 = () => { this.settleFatigue(); this.stopPhysics(); this.set({ screen: 'bed2', bedFlow: false }); };
  dropRecovery(recovered) {
    if (recovered > 0) {
      // 回復の🌙が落下中は、ジャイロ（傾き）でも重力を真下に固定する（横に流れて山に当たらず消えないのを防ぐ）
      this._recoverUntil = Date.now() + 6000;
      if (this.engine) { this.engine.world.gravity.x = 0; this.engine.world.gravity.y = 1.2; }
      this._scheduleGyroRebuild();
      // 他の回復と同じ: 🌙をシャカに降らせて、プラスの絵文字に触れたぶんだけ消す
      // （consumed・ためた回復への加算は衝突時に行われる）。多いときは複数回に分けて降らす
      this._pendingNeg = [...(this._pendingNeg || []), ...Array.from({ length: Math.min(recovered, 160) }, () => '🌙')];
    }
    this.set({ screen: 'shaka', dayOffset: 0 });
    this.stopPhysics();
    requestAnimationFrame(() => { const el = document.getElementById('shakacase'); if (el) this.startPhysics(el); });
  }
  goWake2 = () => { this.settleFatigue(); this.stopPhysics(); this.set({ screen: 'wake2', wakeFlow: false }); };
  goWake3 = () => {
    // 月曜の朝: 先週のレポートをまだ見ていなければ、今週の目標を決める前に見せる（日曜の夜に見ていれば出さない）
    const today = this.wakeTargetDay(), prev = shiftDate(weekMonday(today), -7);
    const seen = ((this.state.weekReports || {})[prev] || {}).seen;
    const had = (this.state.entries || []).some(e => !e.exp && e.date >= prev && e.date < weekMonday(today));
    if (strToDate(today).getDay() === 1 && !seen && had) { this.openWeekReport(prev, 'wake'); return; }
    this.set({ screen: 'wake3' });
  };
  backWake = (to) => () => this.set({ screen: to });
  /* 起床後記録の記録一覧（実記録＋サンプル）。日付ごとに1件・新しい7件 */
  wakeRecords() {
    const st = this.state, today = todayStr();
    const by = {};
    if (st.sampleMode) Object.keys(this._sampleWake).forEach(d => { if (d <= today) { const w = this._sampleWake[d]; by[d] = { date: d, ts: hmToTsOn(d, '00:00') + w.min * 60000, cond: w.cond, mood: w.mood, fatigue: w.fatigue }; } });
    (st.wakeLog || []).forEach(w => { by[w.date] = w; });
    return Object.keys(by).sort().map(d => by[d]).slice(-7);
  }
  /* 推移グラフのデータ: 朝・夜の記録（体調・気分・疲労度）と、疲労度が増減したところ（記録の終わりの時刻）。
     疲労度はその日の朝の記録を起点に、記録の増減を足していく（朝の記録がない日は前の日の続き）。0〜100に収める */
  chartData(days) {
    const st = this.state, now = Date.now(), recs = [], fat = [];
    const sw = st.sampleMode ? (this._sampleWake || {}) : {};
    let carry = null;
    days.forEach(d => {
      const w0 = (st.wakeLog || []).find(w => w.date === d);
      const w = w0 || (sw[d] ? { date: d, ts: hmToTsOn(d, '00:00') + sw[d].min * 60000, cond: sw[d].cond, mood: sw[d].mood, fatigue: sw[d].fatigue } : null);
      const b = (st.bedLog || []).find(x => x.date === d);
      let lv = w ? w.fatigue : carry;
      const start = w ? w.ts : hmToTsOn(d, '00:00');
      if (w) { recs.push(w); fat.push({ ts: w.ts, v: w.fatigue }); }
      // 起床〜就寝（就寝が0時を過ぎたら翌日の日付の記録も就寝まで）の記録だけ。起床より前に進んだ分（睡眠など）は足さない
      const end = Math.min(now, b ? b.ts : Infinity), d1 = shiftDate(d, 1);
      const list = st.entries.filter(e => (e.date === d || (b && e.date === d1)) && !e.exp && !e.wakeAdd && e.delta && e.from && e.to);
      const prog = (e, t) => { const a = entryStartTs(e), z = entryEndTs(e); return z <= a ? (t >= z ? 1 : 0) : Math.max(0, Math.min(1, (t - a) / (z - a))); };
      const base = lv;
      list.map(e => entryEndTs(e)).filter(t => t > start && t <= end).sort((x, y) => x - y)
        .forEach(t => {
          const nv = Math.max(0, Math.min(100, (base || 0) + list.reduce((sum, e) => sum + e.delta * (prog(e, t) - prog(e, start)), 0)));
          if (nv !== lv) fat.push({ ts: t, v: nv });
          lv = nv;
        });
      if (b) { recs.push(b); fat.push({ ts: b.ts, v: b.fatigue }); lv = b.fatigue; }
      carry = lv;
    });
    return { recs, fat };
  }
  /* 就寝記録の最後: 今日のがんばりタイプ（朝の疲労を起点に今日の記録から判定） */
  bedVals() {
    const st = this.state, today = this.state.bedDay || this.bedDay();
    const wk = (st.wakeLog || []).find(w => w.date === today);
    const bd = (st.bedLog || []).find(b => b.date === today);
    // 日中（起床〜就寝）の推移で判定
    const sum = daySummary(st.entries, today, wk ? wk.fatigue : 0, { from: wk ? wk.ts : null, to: bd ? bd.ts : Date.now() });
    return { sum, reviewText: reviewLine(sum, today) };
  }
  /* 画面3・4に出す値 */
  wakeVals() {
    const st = this.state, today = this.wakeTargetDay(), y = shiftDate(today, -1);
    const recs = this.wakeRecords();
    const yRec = recs.find(w => w.date === y);
    const yBed = (st.bedLog || []).find(b => b.date === y);
    // 就寝の記録がない夜は、今朝の起床の記録に入れた就寝時刻までを昨日にする
    const tw = (st.wakeLog || []).find(w => w.date === today), tb = tw && tw.bed;
    const yEnd = yBed ? yBed.ts : (tb ? hmToTsOn(y, tb < '05:00' ? this.addHm(tb, 1440) : tb) : null);
    const sum = daySummary(st.entries, y, yRec ? yRec.fatigue : 0, { from: yRec ? yRec.ts : null, to: yEnd });
    // 今日の予定: 押すと中身の登録（枠なら行動を入れる・それ以外は編集）へ。終わったらこの画面に戻る
    // 予定（plan）ごとに1行にまとめる（ホームのタイムラインと同じ）。見出し＝予定名、中の行動は下に小さく
    const rows = st.entries.map((e, i) => ({ e, i })).filter(({ e }) => e.date === today && this.isPlanLike(e))
      .sort((a, b) => (a.e.from || '').localeCompare(b.e.from || ''));
    const plans = [], byPlan = {};
    rows.forEach(({ e, i }) => {
      const g = e.plan ? byPlan[e.plan] : null;
      if (g) { g.idxs.push(i); g.delta += e.delta || 0; g.acts.push(e); if ((e.to || '') > (g.to || '')) g.to = e.to; return; }
      const row = { title: e.plan || e.title, from: e.from, to: e.to, delta: e.delta || 0, idxs: [i], acts: [e], plan: e.plan || null };
      plans.push(row); if (e.plan) byPlan[e.plan] = row;
    });
    plans.forEach(p => {
      const longest = p.acts.reduce((a, e) => (entryMin(e) > entryMin(a) ? e : a), p.acts[0]);
      p.glyph = entryGlyph(longest);
      p.sub = p.plan && !(p.acts.length === 1 && (p.acts[0].needsSetup || p.acts[0].title === p.plan)) ? p.acts.map(e => e.title).join('・') : '';
      const idxs = p.idxs;
      p.onTap = () => this.openPlanFromWake(idxs[0], p.plan && idxs.length > 1 ? idxs : null);
      delete p.acts; delete p.idxs;
    });
    const tasks = (st.tasks || []).filter(t => t.date === today && t.title);
    // 昨日やっていないタスク（まだ引き継ぐか聞いていないもの）
    const carry = (st.tasks || []).filter(t => t.date === y && t.title && !t.done && !t.carryAsked);
    const chart = this.chartData([...new Set(recs.map(r => r.date))].sort()); // 朝は直近7回ぶんの日
    const isMonday = strToDate(today).getDay() === 1, weekGoal = (st.weekGoals || {})[weekMonday(today)] || '';
    const weekGoalAct = (st.weekGoalActs || {})[weekMonday(today)] || null, weekGoalGlyph = this.weekGoalGlyph(today);
    return { recs, chart, sum, noBed: !yBed && sum.has, reviewText: reviewLine(sum, y), planText: planLine(plans, tasks, sum, today), plans, tasks, carry: carry.map(t => ({ id: t.srcId, title: t.title })), isMonday, weekGoal, weekGoalAct, weekGoalGlyph, weekGoalMax: WEEK_GOAL_MAX };
  }
  /* 朝の「今日の予定」から予定を押したとき: 中身の登録へ。保存・やめるのあとは「今日の予定」に戻る */
  openPlanFromWake = (i, planIdxs) => {
    const e = this.state.entries[i];
    if (!e) return;
    this._afterRecord = 'wake3';
    if (e.needsSetup) { this.openFrameFill({ idxs: [i] }); return; }
    if (planIdxs) { this.openEditFlow({ idxs: planIdxs, isPlan: true, planName: e.plan, title: e.plan }); return; }
    const idxs = e.gid ? this.state.entries.map((x, k) => (x.gid === e.gid && x.date === e.date ? k : -1)).filter(k => k >= 0) : [i];
    this.openEditFlow({ idxs, isPlan: !!e.plan && !e.gid, planName: e.plan || null, title: e.title });
  };
  /* 引き継いだタスク（carry:元のid:日付）の元のid。取り込み元（mylifecore・Google・手動）の判定に使う */
  taskOrigin = (srcId) => String(srcId || '').replace(/^(carry:)+/, '');
  /* 昨日やっていないタスクを今日に引き継ぐ（ids＝引き継ぐもの）。聞いたタスクは二度聞かない */
  carryTasks = (ids) => {
    const st = this.state, today = todayStr(), y = shiftDate(today, -1);
    const pick = new Set(ids || []);
    const tasks = [...(st.tasks || [])];
    const have = new Set(tasks.map(t => t.srcId));
    const add = [];
    for (let k = 0; k < tasks.length; k++) {
      const t = tasks[k];
      if (t.date !== y || !t.title || t.done || t.carryAsked) continue;
      tasks[k] = { ...t, carryAsked: true };
      const nid = 'carry:' + t.srcId + ':' + today;
      if (pick.has(t.srcId) && !have.has(nid)) {
        const { srcId, date, done, carryAsked, ...rest } = t;
        add.push({ ...rest, srcId: nid, date: today, done: false, carriedFrom: t.srcId });
      }
    }
    this.set({ tasks: [...tasks, ...add] });
    this.save();
    if (add.length) this.toast(add.length + '件のタスクを今日に引き継ぎました');
  };

  /* ================= 予定の時間進行（旧本番と統一） ================= */
  advancePlans() {
    const now = Date.now(); let changed = false; const drops = []; const negDrops = [];
    const entries = this.state.entries.map(e => {
      if (!e.planned || e.exp) return e;
      const N = Math.abs(e.delta); const due = planUnitsDue(e, now); let ne = e;
      // シャカ画面以外で進んだ分も、次のシャカ表示で降るように _new を立てる
      if (due > (e.dropped || 0)) {
        const add = due - (e.dropped || 0);
        if (e.delta > 0) { for (let i = 0; i < add; i++) drops.push(entryGlyph(e)); }
        else { for (let i = 0; i < add; i++) negDrops.push(e.nk ? { g: entryGlyph(e), nk: e.nk } : entryGlyph(e)); }
        ne = { ...e, dropped: due, _new: true }; changed = true;
      }
      if ((ne.dropped || 0) >= N) { ne = { ...ne, planned: false, dropped: N }; changed = true; }
      return ne;
    });
    if (changed) {
      this.set({ entries });
      this.save();
      if (this.isShakaView() && drops.length) this.addFallingBodies(drops);
      if (negDrops.length) this.dropNegativeBodies(negDrops); // シャカ以外なら保留→次のシャカ表示で降る
    }
  }

  /* ================= matter.js physics ================= */
  PR = 18;
  /* スイカゲーム風の「硬い」物理: 跳ねない・よく噛む・沈まない */
  BODY_OPTS = { restitution: 0.12, friction: 0.4, frictionStatic: 0.6, frictionAir: 0.012, density: 0.01, slop: 0.01, sleepThreshold: 30 };
  _tuneEngine(engine) {
    // iOS(WebKit)軽量化: 反復を更に削減（10/6→8/4）。fixed timestep＋スリープ＋硬めのボディで沈みを防ぎつつ
    // 振った時の solver コストを下げる。沈むようなら positionIterations を少し戻す。
    engine.positionIterations = 8; // めり込み解消の反復（沈み防止）
    engine.velocityIterations = 4;
    // 静止した絵文字は完全にスリープさせ、山の圧縮クリープ（じわじわ沈む）を止める
    engine.enableSleeping = true;
    // ジャイロ（傾き）モードは重力が強く落下が速いので、着地でめり込んで沈み込みやすい。
    // 硬く見せるために、①1ステップの移動量を絵文字の半径ぶんまでに抑える（速すぎて食い込むのを防ぐ）
    // ②めり込み解消の反復を増やす、を傾きモードのときだけ行う。
    Matter.Events.on(engine, 'beforeUpdate', () => {
      const gyro = !!this.state.gyroMode;
      engine.positionIterations = gyro ? 16 : 8;
      engine.velocityIterations = gyro ? 8 : 4;
      if (!gyro) return;
      const vmax = Math.max(6, (this.PR || 18) * 0.8);
      (this.bodies || []).forEach(({ body }) => {
        if (body.isSleeping || body.isStatic) return;
        const v = body.velocity, sp = Math.hypot(v.x, v.y);
        if (sp > vmax) Matter.Body.setVelocity(body, { x: v.x * vmax / sp, y: v.y * vmax / sp });
      });
    });
  }
  /* 画面ごとの利用時間（研究データのヒートマップ用）: 見えているあいだ、いまの画面に秒を足していく。
     30日より前は消す。保存は他の保存のついでに（同期データに入る） */
  screenLabel() {
    const st = this.state;
    if (st.moodOpen) return 'つぶやき';
    const s = st.screen;
    if (s === 'record') return st.searchStep === 'confirm' ? '登録確認' : '行動選択';
    const map = { shaka: 'シャカ', home: 'ホーム', run: '実行中', mypage: 'マイページ', bookshelf: '本棚', weekReport: '週間レポート', collect: 'ためた回復', onboard: 'オンボーディング', cycle: 'マイページ', ikoiEdit: '開発', researchAdmin: '開発' };
    if (map[s]) return map[s];
    if (/^wake/.test(s)) return '起床の記録';
    if (/^bed/.test(s)) return '就寝の記録';
    return 'その他';
  }
  /* 保存しようとしたら、ほかの端末（開きっぱなしの別の画面も）があとから保存していたとき: 上書きせずに、両方の記録を残してから保存する。
     記録は同じまとまり（gid）・同じ日の体調の記録、起床・就寝は同じ日、タスクは同じもの、がこの端末にあればこの端末のほうを使う */
  mergeRemote = (raw) => {
    const r = deserialize(raw), st = this.state;
    const gids = new Set(st.entries.map(e => e.gid).filter(Boolean));
    const key = (e) => (e.drip ? 'd:' + e.date + ':' + e.drip : 'e:' + e.date + ':' + e.title + ':' + (e.from || '') + ':' + (e.to || ''));
    const keys = new Set(st.entries.map(key));
    const addE = (r.entries || []).filter(e => (e.gid ? !gids.has(e.gid) : !keys.has(key(e))));
    const byDate = (mine, theirs) => [...mine, ...(theirs || []).filter(x => !mine.some(m => m.date === x.date))].sort((a, b) => a.date.localeCompare(b.date));
    const tkey = (t) => t.srcId || t.date + ':' + t.title;
    const tk = new Set((st.tasks || []).map(tkey));
    // 同じタスクは、どちらかで完了していれば完了（開いたままの古い画面の「未完了」で、ほかの端末の完了を戻さない。2026-10-26）
    const doneR = new Set((r.tasks || []).filter(t => t.done).map(tkey));
    const patch = {
      wakeLog: byDate(st.wakeLog || [], r.wakeLog), bedLog: byDate(st.bedLog || [], r.bedLog),
      tasks: [...(st.tasks || []).map(t => (!t.done && doneR.has(tkey(t)) ? { ...t, done: true } : t)), ...(r.tasks || []).filter(t => !tk.has(tkey(t)))],
    };
    if (addE.length) { patch.entries = sortEntries([...st.entries, ...addE]); this._pileLayout = null; }
    this.set(patch);
    this.save();
  };
  tickScreenTime = () => {
    const now = Date.now(), last = this._stLast || now;
    this._stLast = now;
    if (typeof document !== 'undefined' && document.hidden) return;
    const sec = Math.round((now - last) / 1000);
    if (sec <= 0 || sec > 120 || !this.state.booted || this.state.tutorial) return; // 長く止まっていた分は数えない
    const d = calendarTodayStr(), lab = this._stLabel || this.screenLabel();
    this.setState(s0 => {
      const all = { ...(s0.screenTime || {}) };
      const day = { ...(all[d] || {}) }; day[lab] = (day[lab] || 0) + sec; all[d] = day;
      const keep = shiftDate(d, -30); Object.keys(all).forEach(k => { if (k < keep) delete all[k]; });
      return { screenTime: all };
    });
  };
  componentDidMount() {
    this._stTimer = setInterval(this.tickScreenTime, 15000);
    this._unsubItems = subscribeItems(() => this.forceUpdate()); // コイン・服・ニット絵文字がかわったら出しなおす
    // プレゼントの日（クリスマス・いぬの誕生日の前日）は、ひらいたときに1回だけきく（アプリ版と同じ）
    setTimeout(() => { if (giftEventToday() && !this.state.giftOpen) this.set({ giftOpen: true }); }, 1500);
    document.addEventListener('visibilitychange', () => {
      this.tickScreenTime(); this._stLast = Date.now();
      // 画面に戻ってきたとき、ほかの端末で記録が増えていたら読み込みなおす（記録の途中の画面では読み込まない。保存のときにまぜる）
      if (!document.hidden && this.state.user && ['shaka', 'home', 'mypage', 'bookshelf'].includes(this.state.screen)) cloudIsNewer().then(n => { if (n && ['shaka', 'home', 'mypage', 'bookshelf'].includes(this.state.screen)) this.loadCloud(true); });
    });
    initShakaSound();
    // 前回の山の散らばり（振って変わった形）を復元
    try {
      const s = localStorage.getItem('shaka_pile_layout');
      if (s) this._pileLayout = JSON.parse(s);
    } catch (e) { /* ignore */ }
    // 旧本番と同じ外部フック（デバッグ・検証用）
    window.__importEvents = (items) => this.importEvents(items);
    window.__kameApp = this; // 検証用（状態の読み取りのみに使う）
    // いこいさんのセリフ・表情（みんなに反映された版）を読み、変わったら描き直す
    this._unIkoi = Ikoi.subscribe(() => { this.forceUpdate(); this.updateFlip(); });
    this._unFlip = subscribeFlip(this.updateFlip); this._unFlipEnv = watchFlipEnv(() => { setTimeout(this.updateFlip, 60); setTimeout(this.updateFlip, 400); }); this.updateFlip();
    ['ikoi', 'dog'].forEach(c => loadIkoi(c).then(d => { if (d) Ikoi.setPublished(d, c); }).catch(() => { /* 読めなければ serifu.js の初期値 */ })); // セリフはキャラごと
    // 研究の期間（協力者IDのアルファベットごとの収集期間）
    loadResearchConfig().then(c => { this._resCfg = c; }).catch(() => { /* 読めなければ期間の制限なし */ });
    // 保存に失敗したら知らせる（黙って失敗すると、リロードで記録が消えるまで気づけない）
    setConflictHandler(this.mergeRemote);
    setSaveErrorHandler(() => { clearTimeout(this._saveErrT); this._saveErrT = setTimeout(() => this.toast('保存できませんでした。通信を確かめてください'), 300); });
    this._unwatch = watchAuth((user) => {
      this.set({ user, authOpen: false, authPass: '' });
      if (user) { this.loadCloud().then(() => this.startSync()); } else { this.stopSync(); this.loadGuest(); }
    });
    this._tick = setInterval(() => {
      const shakaEl = document.getElementById('shakacase');
      const collectStack = document.getElementById('collectstack');
      const collectScroll = document.getElementById('collectscroll');
      if (this.isShakaView() && this._desk && !shakaEl) { if (this.engine) this.stopPhysics(); } // 机でシャカをしまっている
      else if (this.isShakaView()) {
        // データ読込前(booted false)に空の山で始めない。また空エンジンのまま固定されたら作り直す
        if (shakaEl && this.state.booted) {
          const emptyButShould = this.engine && (!this.bodies || this.bodies.length === 0) && this.pileCount() > 0;
          // 机: シャカの幅が変わったら、変わり終わってから（0.4秒同じなら）作り直す（幅をドラッグしているあいだは作り直さない）
          const deskResized = this._desk && this.engine && (() => {
            const c = this.caseSize(shakaEl), k = Math.round(c.width) + 'x' + Math.round(c.height);
            if (Math.abs(c.width - this._caseW) <= 2 && Math.abs(c.height - this._caseH) <= 2) { this._deskSz = null; return false; }
            if (!this._deskSz || this._deskSz.k !== k) { this._deskSz = { k, t: Date.now() }; return false; }
            return Date.now() - this._deskSz.t > 400;
          })();
          if (!this.engine || emptyButShould || deskResized) { if (this.engine) this.stopPhysics(); this.startPhysics(shakaEl); }
        }
        if (this.collectEngine) this.stopCollectPhysics();
      } else if (this.state.screen === 'collect') {
        if (collectStack && collectScroll && !this.collectEngine) this.startCollectPhysics(collectStack, collectScroll);
        if (this.engine) this.stopPhysics();
      } else {
        if (this.engine) this.stopPhysics();
        if (this.collectEngine) this.stopCollectPhysics();
      }
    }, 160);
    this._planT = setInterval(() => {
      this.advancePlans(); this.checkRunAlarms(); this.advanceRun();
      if (!this._dripAt || Date.now() - this._dripAt > 20000) { this._dripAt = Date.now(); this.dripDebuffs(); } // 体調のデバフのアイコン（20秒ごと）
    }, 1000);
    // シャカ画面のロック画面風時計（旧本番 tickClock 相当）
    this._clockT = setInterval(() => {
      const hm = this.tsToHm(Date.now());
      if (hm !== this.state.clockHm) this.set({ clockHm: hm });
    }, 1000);
    this.set({ clockHm: this.tsToHm(Date.now()) });
    // Android等の「戻る」ボタン: 画面内の戻ると同じ動きをさせる（番兵をpushして popstate で捕捉）
    try { window.history.pushState({ kame: 1 }, ''); } catch (e) { /* ignore */ }
    this._onPop = () => {
      // Bookshelf 等、ローカルstateを持つ画面に先に問い合わせる
      let consumed = false;
      try { window.dispatchEvent(new CustomEvent('kame-back', { detail: { consume: () => { consumed = true; } } })); } catch (e) { /* ignore */ }
      if (consumed || this.appBack()) {
        try { window.history.pushState({ kame: 1 }, ''); } catch (e) { /* ignore */ }
      }
      // どちらも処理しなかった場合は再pushせず、端末に任せて終了（アプリを閉じる）
    };
    window.addEventListener('popstate', this._onPop);
  }
  /* 端末の戻るボタン: 画面内の戻る/✕と同じ動き。処理したら true */
  appBack() {
    const s = this.state;
    // 手前に出ているポップアップ・シートを先に閉じる
    if (s.recMenu) { this.closeRecMenu(); return true; }
    if (s.newActOpen) { this.closeNewAct(); return true; }
    if (s.symAdjust) { this.dismissSymAdjust(); return true; }
    if (s.buffCfgId) { this.closeBuffCfg(); return true; }
    if (s.buffOpen) { this.closeBuffs(); return true; }
    if (s.moodOpen) { this.closeMood(); return true; }
    if (s.intensityId) { this.closeIntensity(); return true; }
    if (s.slotMenuOpen) { this.set({ slotMenuOpen: false }); return true; }
    if (s.authOpen) { this.set({ authOpen: false }); return true; }
    if (s.degreeItem) { this.set({ degreeItem: null }); return true; }
    if (s.planDetailId) { this.set({ planDetailId: null }); return true; }
    if (s.planAddOpen) { this.set({ planAddOpen: false }); return true; }
    if (s.catAddOpen) { this.set({ catAddOpen: false }); return true; }
    if (s.actAddOpen) { this.set({ actAddOpen: false }); return true; }
    switch (s.screen) {
      case 'record':
        if (s.searchStep === 'confirm') { this.backFromConfirm(); return true; }
        if (s.searchStep === 'more') { this.set({ moreKw: null, searchStep: 'results' }); return true; }
        if (s.searchStep) { this.set({ searchStep: null }); return true; }
        if (s.catId) { this.set({ catId: null }); return true; }
        this.goHome(); return true; // 入口の✕と同じ
      case 'wake1': case 'bed1': this.set({ screen: 'home' }); return true;
      case 'bed2': this.set({ screen: 'shaka' }); return true;
      case 'wake2': this.set({ screen: 'shaka' }); return true;
      case 'wake3': this.set({ screen: 'wake2' }); return true;
      case 'weekReport': this.closeWeekReport(); return true;
      case 'collect': this.goShaka(); return true;
      case 'trash': case 'buffLog': case 'slotTimes': case 'catsManage':
      case 'ipadTest': this.set({ screen: 'mypage' }); return true;
      case 'run': this.set({ screen: 'home', runAdd: false }); return true; // 実行画面は小さくしてホームへ（下に実施中のバー）
      case 'ikoiEdit': this.closeIkoiEdit(); return true; // 開いた元の画面へ
      case 'templates': case 'sensitivity': case 'help': case 'researchAdmin':
        this.goMypage(); return true;
      case 'cycle': this.cancelCycle(); return true;
      case 'onboard':
        if ((s.obStep || 1) > 1) { this.set({ obStep: s.obStep - 1 }); return true; }
        return true; // オンボード1問目では何もしない（誤爆でアプリ終了させない）
      case 'home': case 'shaka': case 'bookshelf': case 'mypage': {
        const main = s.mainScreen || 'shaka';
        if (s.screen !== main) { if (main === 'shaka') this.goShaka(); else this.goHome(); return true; }
        return false; // メイン画面ではアプリ終了に任せる
      }
      default: return false;
    }
  }
  componentDidUpdate(prevProps, prevState) {
    // 画面が変わったら、それまでの時間を前の画面に足してから切りかえる
    const lab = this.screenLabel();
    if (lab !== this._stLabel) { if (this._stLabel) this.tickScreenTime(); this._stLabel = lab; }
    if (this.state.tutorial) this.checkTutorial(prevState);
    if (this.state.predictOpen && !this.isShakaView()) { this._pred = null; this.set({ predictOpen: false }); }
    // 朝の「今日の予定」から開いた登録が終わったら（保存・やめる）、その画面に戻る
    if (this._afterRecord && prevState.screen === 'record' && this.state.screen !== 'record') {
      const to = this._afterRecord; this._afterRecord = null;
      if (['home', 'shaka'].includes(this.state.screen)) this.set({ screen: to });
    }
  }
  componentWillUnmount() {
    clearInterval(this._tick); clearInterval(this._planT); clearInterval(this._clockT); clearInterval(this._schedT);
    if (this._unwatch) this._unwatch();
    if (this._unIkoi) this._unIkoi();
    if (this._unFlip) this._unFlip(); if (this._unFlipEnv) this._unFlipEnv();
    if (this._motionOn) window.removeEventListener('devicemotion', this._onDeviceMotion);
    if (this._onPop) window.removeEventListener('popstate', this._onPop);
    this.stopPhysics(); this.stopCollectPhysics();
  }

  startPhysics(el) {
    if (!el || this.engine) return;
    this._pileKey = this.pileLayoutKey(this.state.user && this.state.user.uid);
    const { Engine, World, Bodies, Runner } = Matter;
    const rect = this.caseSize(el);
    const W = rect.width || 350, H = rect.height || 700;
    const r = this.calcR(W, H, this.pileCount()); // ホーム/睡眠と同じ個数基準で縮小
    this.PR = r;
    this._caseW = W; this._caseH = H;
    this.engine = Engine.create();
    this.engine.world.gravity.y = 1.2;
    this._tuneEngine(this.engine);
    attachCollisionSound(this.engine);
    // 上に「蓋」つきの閉じた箱。絵文字は画面の少し上まであふれるが、蓋で止まって外へ飛び出さない。
    // 満杯になると蓋との間でギチギチに詰まって動かなくなる。
    const t = 120;
    // ジャイロ（傾き）モードは上辺でも絵文字を止める＝画面ぴったりの閉じた箱（蓋を画面上端に）。
    // 通常モードは画面上へあふれてよいので蓋を画面外の上に置く。
    // ただし回復（睡眠含む）の落下中は、🌙が画面の上から落ちて山に届くよう、ジャイロでも開いた箱にする。
    const recovering = Date.now() < (this._recoverUntil || 0);
    const over = (this.state.gyroMode && !recovering) ? 0 : H * 0.75;
    const lidY = -over;               // 蓋の位置（通常=画面外・上／ジャイロ=画面上端）
    this._lidY = lidY;
    const wallCy = (H + lidY) / 2, wallH = (H - lidY) + t * 2;
    World.add(this.engine.world, [
      Bodies.rectangle(W / 2, H + t / 2, W + t * 2, t, { isStatic: true }),        // 床
      Bodies.rectangle(W / 2, lidY - t / 2, W + t * 2, t, { isStatic: true }),     // 蓋（上）
      Bodies.rectangle(-t / 2, wallCy, t, wallH, { isStatic: true }),              // 左（蓋〜床）
      Bodies.rectangle(W + t / 2, wallCy, t, wallH, { isStatic: true }),           // 右（蓋〜床）
    ]);
    this.bodies = [];
    // 表示上限は新しい側（末尾）を残す。画面に収まるのは約100個で、
    // それを超えたぶんは「あふれて」見える（=頑張りすぎの信号）。
    // 実際に積んだ絵文字（solid）＋ まだ来ていない予定（gray）。予定は灰色で settled（降らせない）。
    const baseMarks = this.state.dayOffset === 0
      ? this.pileGlyphsMarked()
      : this.currentBag().map(g => ({ g, isNew: false }));
    const oldSolid = baseMarks.filter(m => !m.isNew);
    const newSolid = baseMarks.filter(m => m.isNew);
    // 並び: [積み済み(old) → 新規(new, 上から降る)]。新規を末尾に置く
    let marks = [...oldSolid, ...newSolid].slice(-200);
    const newCount = marks.filter(m => m.isNew).length;
    const oldCount = marks.length - newCount;
    const perRow = Math.max(1, Math.floor(W / (2 * r)));
    // 前回保存した散らばり（振って変わった形）。今日の山のときだけ使う
    let saved = (this.state.dayOffset === 0 && this._pileLayout && this._pileLayout.length) ? this._pileLayout : null;
    // 保存した位置は「同じ絵文字」に返す（並び順で返すと、回復で山の途中の絵文字が消えたあとなどに
    // 絵文字と位置の組み合わせがずれて、リロード後に山の見た目が変わる）。絵文字ごとに保存順で取り出す
    const savedBy = {};
    if (saved) saved.forEach(s => { if (s && s.g) (savedBy[s.g] = savedBy[s.g] || []).push(s); });
    marks.forEach((m, idx) => {
      const glyph = m.g;
      const isNew = idx >= oldCount;
      const sv = !isNew && savedBy[glyph] && savedBy[glyph].length ? savedBy[glyph].shift() : null;
      let x, y, angle = 0;
      if (isNew) {
        // 新規記録分は「画面上端のすぐ上」から段積みで落とす＝全部そろってすぐ降ってくる。
        // 以前は最大0.6画面ぶん上に散らばり、遠くから1個ずつ降ってくるように見えていた（往復で徐々に出る症状）。
        const ni = idx - oldCount;
        const col = ni % perRow, row = Math.floor(ni / perRow);
        x = r + col * (2 * r) + (Math.random() - 0.5) * r * 0.4;
        y = -r - row * (2 * r) - Math.random() * r * 0.4;
      } else if (sv) {
        // 保存した位置・角度を復元（勝手に整列し直さない）
        x = Math.max(r, Math.min(W - r, sv.x * W));
        y = Math.max(r, Math.min(H - r, sv.y * H));
        angle = sv.a || 0;
      } else {
        // 初期配置は重なりを作らない（2r間隔）。重なると解消時に底が床を突き抜けて画面下へ弾かれる
        const row = Math.floor(idx / perRow), col = idx % perRow;
        x = r + col * (2 * r) + (Math.random() - 0.5) * r * 0.25;
        y = H - r - row * (2 * r) + (Math.random() - 0.5) * r * 0.12;
      }
      const body = Bodies.circle(x, y, r, this.BODY_OPTS);
      if (angle) Matter.Body.setAngle(body, angle);
      World.add(this.engine.world, body);
      const d = document.createElement('div');
      // iOS(WebKit)対策: 動く絵文字に filter:drop-shadow を付けると DPR²(iPhoneは最大3)でフレーム毎に再ラスタライズされ非常に重い。
      // 3D絵文字自体に陰影があるため影は外す（perf実験・見た目は影が消えるのみ）。
      d.style.cssText = 'position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;will-change:transform;pointer-events:none';
      d.style.width = d.style.height = (2 * r) + 'px';
      d.style.fontSize = Math.round(r * 1.6) + 'px';
      appendGlyph(d, glyph, Math.round(r * 1.9));
      el.appendChild(d);
      this.bodies.push({ body, el: d, glyph, gray: !!m.gray });
    });
    this.negBodies = [];
    this.predBodies = []; this.restBodies = [];
    if (this.state.predictOpen) setTimeout(() => this._applyPredict(this.state.predictT), 0);
    // iOS(WebKit)軽量化: fixed timestep（固定16.6ms）にする。可変デルタだとフレーム落ち時に
    // 1ステップが重くなり山が沈む→眠れず回り続ける悪循環になる。固定なら1フレーム=1ステップに固定。
    this.runner = Runner.create({ isFixed: true });
    Runner.run(this.runner, this.engine);
    this._running = true;
    if (newCount > 0) { clearTimeout(this._newT); this._newT = setTimeout(() => this.clearNewFlags(), 2600); }
    this._startLoop();
    this._mountDogRoam(el, W, H, r);
    // 保留中のマイナス絵文字（回復記録・予定の進行分）を降らせる
    if (this._pendingNeg && this._pendingNeg.length) {
      const pend = this._pendingNeg.splice(0);
      // 山を積み直した直後は、まだ落ち着いていない山を🌙がすり抜けて消費されない。
      // 山が落ち着くのを待ってから降らせる（記録画面から回復を記録したときに1個しか消えない不具合の対策）。
      clearTimeout(this._negDropT);
      this._negDropT = setTimeout(() => {
        if (this.engine && this.isShakaView()) this.dropNegativeBodies(pend);
        else this._pendingNeg = [...pend, ...(this._pendingNeg || [])]; // 画面を離れていたら次に降らせる
      }, 850);
    }
    // 固定モードなら落下が落ち着いてから演算を止める（絵文字は積もったまま静止）
    clearTimeout(this._settleT);
    if (!this.state.homeMotion && !this.state.gyroMode) this._settleT = setTimeout(() => this._maybeFreeze(), 2000);
  }
  /* キャラがやるきーぬのとき、シャカの山の上を自由に動く（歩く・登る・転がる・投げる・もぐる・満杯に近いと中継）。dogRoam.js */
  _mountDogRoam(el, W, H, r) {
    if (this._dogRoam) { this._dogRoam.dispose(); this._dogRoam = null; }
    if (Ikoi.getChara() !== 'dog') return;
    const solid = () => (this.bodies || []).filter(b => !b.gray && !b.hidden && !b.simHit);
    this._dogRoam = createDogRoam({
      box: el, engine: this.engine, W, H, r, dogH: Math.round(Math.min(W * 0.54, H * 0.34)), // 2026-11-21: 中継の顔くらい大きく（前は 0.36・0.24）
      pile: () => solid().map(b => b.body),
      glyphs: () => solid().slice(-30).map(b => b.glyph),
      wake: () => { // 投げた・もぐった絵文字を動かすため、止めた物理を動かし直して、落ち着いたらまた止める
        this.resumeMotion(); clearTimeout(this._settleT);
        if (!this.state.homeMotion && !this.state.gyroMode) this._settleT = setTimeout(() => this._maybeFreeze(), 2000);
      },
      liveTop: 150, // 時計の下
      canAct: () => this.isShakaView() && !this.state.predictOpen, // 2026-12-06: 今日以外の日のゲージでも動く
      onTapped: () => { if (this._desk) this.tapCharacter(); }, // 机の画面: なでると（タッチすると）ホームのひとことが変わる
    });
    if (this._dogAway && this._desk) this._dogRoam.away(true, true); // 実行中の画面に行っているあいだは、作り直してもいないまま
    // 机の画面: やるきーぬがホームのひとことをしゃべる（犬の右上の吹き出し）
    if (this._dogSay) { this._dogSay.remove(); this._dogSay = null; }
    if (this._desk) {
      const say = document.createElement('div');
      say.className = 'dog-say'; say.dataset.noshot = '1';
      say.style.maxWidth = Math.round(W * 0.62) + 'px';
      el.appendChild(say);
      this._dogSay = say; this._dogSayT = null; this._dogSayW = W; this._dogSayH = H;
    }
  }
  /* PC: 実行中の画面でやるきーぬを見せるあいだ、シャカの犬は左へ出ていく（もどったら左から入ってくる） */
  setRunDogShown = (on) => {
    const a = !!on && !!this._desk;
    if (a === !!this._dogAway) return;
    this._dogAway = a;
    if (this._dogRoam) this._dogRoam.away(a);
  };
  // 吹き出しを犬の右上に（右にはみ出すときは左上）。セリフが変わったら入れかえる
  _moveDogSay(p) {
    const say = this._dogSay; if (!say || !p) return;
    const t = p.gone || p.moving ? '' : (this._dogLine || ''); // 出入りの途中はしゃべらない
    if (say._t !== t) { say._t = t; say.textContent = t; say.style.display = t ? '' : 'none'; if (t) { say.style.animation = 'none'; void say.offsetWidth; say.style.animation = 'bubbleIn .18s ease-out'; } }
    if (!t) return;
    const W = this._dogSayW, H = this._dogSayH, bw = say.offsetWidth, bh = say.offsetHeight;
    const rightX = p.x + p.w * 0.3, leftX = p.x - p.w * 0.3 - bw;
    const bx = p.off ? (W - bw) / 2 : rightX + bw <= W - 6 ? rightX : Math.max(6, leftX);
    const by = p.off ? 150 : Math.min(H - bh - 10, Math.max(130, p.y - p.h - bh * 0.1));
    say.style.transform = `translate(${Math.round(bx)}px, ${Math.round(by)}px)`;
  }
  _startLoop() {
    this._phys = true;
    const loop = () => {
      if (!this._phys) return;
      const rr = this.PR, cH = this._caseH || 700, cW = this._caseW || 350, lidY = this._lidY || -400;
      this.bodies.forEach(({ body, el }) => {
        if (body.isSleeping) return; // 静止した絵文字はDOM(transform)更新をしない＝iOSの描画負荷を下げる
        // まれに底/横をすり抜けた絵文字は、下から湧かせず「上（蓋の少し下）から落とし直す」＝自然な落下に見せる
        if (body.position.y > cH + rr * 1.2 || body.position.y < lidY - rr || body.position.x < -rr * 2 || body.position.x > cW + rr * 2) {
          Matter.Body.setPosition(body, { x: rr + Math.random() * (cW - 2 * rr), y: lidY + rr + Math.random() * rr * 3 });
          Matter.Body.setVelocity(body, { x: 0, y: 0 });
        }
        el.style.transform = `translate(${body.position.x - rr}px, ${body.position.y - rr}px) rotate(${body.angle}rad)`;
      });
      if (this.negBodies && this.negBodies.length) {
        this.negBodies.forEach(({ body, el, consumed }) => {
          if (!consumed) el.style.transform = `translate(${body.position.x - rr}px, ${body.position.y - rr}px) rotate(${body.angle}rad)`;
        });
        this.checkNegativeCollisions();
      }
      if (this._dogRoam) { const p = this._dogRoam.update(); if (this._dogSay) this._moveDogSay(p); }
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }
  /* 固定モードの停止判定: マイナス絵文字が残っている間・まだ動いている絵文字がある間は止めない
     （振りすぎたとき空中で固まらないように、静止を確認してから凍結する） */
  _maybeFreeze(tries = 0) {
    if (this.state.homeMotion || this.state.gyroMode) return; // ジャイロ中は傾きに追従するため止めない
    if ((this.negBodies || []).some(n => !n.consumed)) {
      this._settleT = setTimeout(() => this._maybeFreeze(), 1000);
      return;
    }
    const moving = (this.bodies || []).some(({ body }) => {
      const vel = body.velocity;
      return (vel.x * vel.x + vel.y * vel.y) > 0.08 || Math.abs(body.angularVelocity) > 0.05;
    });
    // 30秒粘っても静まらない場合はほぼ静止とみなして止める（引っかかり対策）
    if (moving && tries < 50) {
      this._settleT = setTimeout(() => this._maybeFreeze(tries + 1), 600);
      return;
    }
    this.freezeMotion();
  }
  /* 山の散らばりを保存（振って変わった形を維持する）。今日の山のときだけ */
  /* 振った形（山の配置）はアカウントごとに端末に保存する（ゲストとログイン中で混ざらないように） */
  pileLayoutKey(uid) { return 'shaka_pile_layout:' + (uid || 'guest'); }
  readPileLayout(uid) {
    try {
      const s = localStorage.getItem(this.pileLayoutKey(uid)) || localStorage.getItem('shaka_pile_layout'); // 旧キーも読む
      const l = s ? JSON.parse(s) : null;
      return Array.isArray(l) && l.length ? l : null;
    } catch (e) { return null; }
  }
  _savePileLayout() {
    if (this._skipPileSave) { this._skipPileSave = false; return; } // データを入れる前に作った山の形は保存しない
    if (this.state.dayOffset !== 0) return;
    if (!this.bodies || !this.bodies.length) return;
    // 落下・散らばりの途中で画面を離れても「宙に浮いた形」を保存しない。
    // 全員がスリープ（静止）するまで物理を先送りしてから位置を読む（最大4秒ぶん）。
    // ただし凍結中（止まって見えている状態）は先送りしない。先送りすると、見えていた並びより
    // 下に沈んだ形が保存され、ホームでは押しつぶされ、シャカに戻ると上に戻って見える。
    if (this.engine && this._running) {
      let steps = 0;
      while (steps < 240 && this.bodies.some(({ body }) => !body.isSleeping)) {
        Matter.Engine.update(this.engine, 1000 / 60); steps++;
      }
    }
    const el = document.getElementById('shakacase');
    const rect = el ? this.caseSize(el) : null;
    const W = (rect && rect.width) || 350, H = (rect && rect.height) || 700;
    // 灰色（未来の予定）は保存しない。_pileLayout は Home/睡眠の背景でも使われるため、
    // 予定の絵文字が実績としてそれらに写り込まないようにする。
    const layout = this.bodies.filter(b => !b.gray).map(({ body, el: d, glyph }) => ({
      g: glyph || d.textContent,
      x: Math.max(0, Math.min(1, body.position.x / W)),
      y: Math.max(0, Math.min(1, body.position.y / H)),
      a: Math.round(body.angle * 100) / 100,
    }));
    this._pileLayout = layout;
    if (!this.state.tutorial) {
      try { localStorage.setItem(this._pileKey || this.pileLayoutKey(this.state.user && this.state.user.uid), JSON.stringify(layout)); } catch (e) { /* ignore */ }
    }
  }
  freezeMotion() {
    if (!this.runner || !this._running) return;
    this._running = false;
    Matter.Runner.stop(this.runner);
    this._savePileLayout();
  }
  resumeMotion() { if (!this.engine || this._running) return; this._running = true; Matter.Runner.run(this.runner, this.engine); if (!this._phys) this._startLoop(); }
  setCatPalette = (p) => {
    this.set({ catPalette: p });
    try { localStorage.setItem('kame_cat_palette', p); } catch (e) { /* ignore */ }
  };
  // やさしい色（パステル）: HSL で色相はそのまま、彩度を中くらい・明度を高く
  catColor(hex) {
    if (this.state.catPalette === 'vivid' || !/^#[0-9a-f]{6}$/i.test(hex || '')) return hex;
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
    const S = sat < 0.08 ? sat : 0.72, L = 0.84; // パステル: 色味はそのまま、明るく・くすませない
    const c = (1 - Math.abs(2 * L - 1)) * S, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = L - c / 2;
    const [R, G, B] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return '#' + [R, G, B].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
  }
  setMotion = (on) => {
    if (this.state.homeMotion === on) return;
    this.set({ homeMotion: on });
    try { localStorage.setItem('shaka_home_motion', on ? '1' : '0'); } catch (e) { /* ignore */ }
    if (this.isShakaView()) {
      if (on) { clearTimeout(this._settleT); this.resumeMotion(); }
      else this.freezeMotion();
    }
  };
  /* その日の、時刻つきの記録・予定（予測バーの印・時計の下の行動用）。entries が変わるまで使い回す（再生中の毎フレーム再計算を避ける） */
  _timedToday(day) {
    const t0 = day || todayStr();
    if (this._ttRef === this.state.entries && this._ttDay === t0) return this._ttArr;
    this._ttRef = this.state.entries; this._ttDay = t0;
    this._ttArr = this.state.entries.filter(e => e.date === t0 && !e.exp && !e.wakeAdd && e.title && e.from && e.to)
      .map(e => ({ e, a: entryStartTs(e), b: entryEndTs(e) })).sort((x, y) => x.e.from.localeCompare(y.e.from));
    return this._ttArr;
  }
  /* 上から降らせる絵文字の出現高さ。通常は画面の上（蓋は画面外）から。ジャイロは箱が上辺で閉じているので、箱の中の上端付近から */
  _spawnY(r, H) { return this.state.gyroMode ? r + Math.random() * r * 4 : -r - Math.random() * (H * 0.3); }
  /* ---- 予測バー: 時刻 T までに積もる予定ぶんを灰色で足す（保存しない）。消える回復ぶんは古い絵文字を薄くする ---- */
  /* 予測バーの軸の範囲: 左端=その日の起床時刻（記入がなければ8時）、右端=23:00。
     今日は「いま+30分」まで、他の日はその日の記録・予定が収まるように広げる */
  _predRange(off) {
    const d = shiftDate(todayStr(), off), now = Date.now();
    const wk = (this.state.wakeLog || []).find(w => w.date === d);
    let start = wk ? wk.ts : hmToTsOn(d, '08:00'), end = hmToTsOn(d, '23:00');
    if (off === 0) end = Math.max(end, now + 30 * 60000);
    else this._timedToday(d).forEach(x => { start = Math.min(start, x.a); end = Math.max(end, x.b); });
    return { start, end: Math.max(end, start + 60 * 60000) };
  }
  /* 予測バーの元データをその日のぶんで作り、最初の時刻を返す（今日=いま、過去の日=1日の終わり、未来の日=1日の始まり） */
  _initPredict(off) {
    const d = shiftDate(todayStr(), off);
    this._pred = predictUnits(this.state.entries, d);
    this._predToday = this.state.entries.filter(e => e.date === d && !e.exp);
    this._predRest = off === 0 ? consumedToday(this.state.collected, (ts) => dateToStr(new Date(ts)) === d) : [];
    const { start, end } = this._predRange(off);
    return off === 0 ? Date.now() : off < 0 ? end : start;
  }
  /* 予測バーを開いたまま日を移動したら、移動先の日のバーにする */
  _predSwitchDay(off) {
    if (!this.state.predictOpen) return {};
    return { predictT: this._initPredict(off) };
  }
  openPredict = () => {
    this._predSimTouched = false;
    const now = this._initPredict(this.state.dayOffset);
    this.set({ predictOpen: true, predictT: now });
    // 既存の未来予定（灰色）は外して、予測の時刻に合わせて足し直す
    const { World } = Matter;
    if (this.engine) {
      this.bodies = (this.bodies || []).filter(b => { if (!b.gray) return true; try { World.remove(this.engine.world, b.body); } catch (e) { /* noop */ } b.el.remove(); return false; });
      this.predBodies = []; this.restBodies = [];
    }
    this._applyPredict(now);
  };
  closePredict = () => {
    if (this._predSimTouched) { this._predSimTouched = false; this.set({ predictOpen: false }); this._pred = null; this._predToday = null; this._predRest = null; this._pileLayout = null; this.rebuildPhysics(); return; }
    // 過去や未来の時刻のまま閉じても、現在に戻すときと同じ動きで絵文字を元に戻す
    // （外れていた絵文字は上から落ちて戻り、薄くしていたものも戻る）
    if (this.engine && this._pred) {
      this._applyPredict(Date.now());
      this.set({ predictOpen: false, predictT: Date.now() });
      this._pred = null; this._predToday = null; this._predRest = null;
      return;
    }
    this.set({ predictOpen: false }); this._pred = null; this._predToday = null; this._predRest = null; this.rebuildPhysics();
  };
  setPredictT = (t) => {
    const T = Math.max(this._predRange(this.state.dayOffset).start, t);
    this.set({ predictT: T }); this._applyPredict(T);
  };
  _applyPredict(T) {
    if (!this.engine || !this._pred) return;
    // 過去の再生で回復を降らせて消した（シミュレーション）あと、いま以降に戻ったら、実際の山に組み直す
    if (this._predSimTouched && T >= Date.now() - 60000) { this._predSimTouched = false; this._pileLayout = null; this.rebuildPhysics(); return; }
    const { World, Bodies } = Matter;
    const el = document.getElementById('shakacase'); if (!el) return;
    this.predBodies = this.predBodies || [];
    const want = Math.min(80, this._pred.pos.filter(u => u.t <= T).length);
    while (this.predBodies.length > want) {
      const pb = this.predBodies.pop();
      try { World.remove(this.engine.world, pb.body); } catch (e) { /* noop */ }
      pb.el.remove();
      this.bodies = this.bodies.filter(b => b !== pb);
    }
    if (this.predBodies.length < want) {
      const rect = this.caseSize(el); const W = rect.width || 350, H = rect.height || 700; const r = this.PR;
      this.resumeMotion();
      while (this.predBodies.length < want) {
        const g = this._pred.pos[this.predBodies.length].g;
        const body = Bodies.circle(r + Math.random() * (W - 2 * r), this._spawnY(r, H), r, this.BODY_OPTS);
        World.add(this.engine.world, body);
        const d = document.createElement('div');
        d.style.cssText = 'position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;pointer-events:none;will-change:transform';
        d.style.width = d.style.height = (2 * r) + 'px'; d.style.fontSize = Math.round(r * 1.6) + 'px';
        appendGlyph(d, g, Math.round(r * 1.9));
        el.appendChild(d);
        const pb = { body, el: d, glyph: g, gray: true, pred: true };
        this.bodies.push(pb); this.predBodies.push(pb);
      }
    }
    // 過去へ動かしたとき: T より後に積もる疲労ぶんは外し、T より後に消える回復ぶんは戻す
    // 過去へ動かしたとき: 記録の時刻から、T より後に積もる疲労ぶんは外し、T より後に消えた絵文字は戻す（「いま」との差だけ）
    const hideN = Math.max(0, pastHide(this._predToday, T) - pastHide(this._predToday, Date.now()));
    const restList = (this._predRest || []).filter(x => x.ts > T);
    const past = { hide: hideN, restore: restList.length };
    const solidAll = this.bodies.filter(b => !b.gray && !b.simHit);
    // 未来で消える回復ぶんも、薄くせずに外す（過去で外す分と同じ扱い）
    const negK = T > Date.now() ? this._pred.neg.filter(u => u.t <= T).length : 0;
    const M = Math.min(past.hide + negK, solidAll.length);
    const rect0 = this.caseSize(el); const W0 = rect0.width || 350; const r0 = this.PR;
    solidAll.forEach((b, i) => {
      const hide = i >= solidAll.length - M;
      if (hide && !b.hidden) { try { World.remove(this.engine.world, b.body); } catch (e) { /* noop */ } b.el.style.opacity = '0'; b.hidden = true; }
      else if (!hide && b.hidden) {
        // 眠っていた絵文字を起こし、上から降らせて戻す（眠ったままだと落ちずに元の場所へぱっと出る）
        const nx = r0 + Math.random() * (W0 - 2 * r0), ny = this._spawnY(r0, rect0.height || 700);
        Matter.Sleeping.set(b.body, false);
        Matter.Body.setPosition(b.body, { x: nx, y: ny });
        Matter.Body.setVelocity(b.body, { x: 0, y: 0 }); Matter.Body.setAngularVelocity(b.body, 0);
        b.el.style.transform = `translate(${nx - r0}px, ${ny - r0}px)`;
        World.add(this.engine.world, b.body); b.el.style.opacity = ''; b.hidden = false; this.resumeMotion();
      }
    });
    this.restBodies = this.restBodies || [];
    const wantRest = Math.min(60, past.restore);
    // 回復ぶん: 時間を進めて回復の時刻を過ぎたら、上から回復を降らせて当たった絵文字を消す（シミュレーション）。
    // 戻したら、消えた絵文字を上から戻す
    const simHit = this.bodies.filter(b => b.simHit);
    const pendingSim = (this.negBodies || []).filter(n => n.sim && !n.consumed);
    let eff = this.restBodies.length - simHit.length - pendingSim.length;
    if (eff > wantRest) {
      this._predSimTouched = true;
      const crossed = (this._predRest || []).filter(x => x.ts <= T).sort((a, b) => b.ts - a.ts); // いちばん最近に起きた回復から
      this.dropNegativeBodies(Array.from({ length: eff - wantRest }, (_, k) => (crossed[k] && crossed[k].rg) || '🌙'), true);
      eff = wantRest;
    }
    if (eff < wantRest) {
      let need = wantRest - eff;
      // まだ降っている途中のシミュレーションを取り消す
      pendingSim.slice(0, need).forEach(n => { n.consumed = true; try { World.remove(this.engine.world, n.body); } catch (e) { /* noop */ } n.el.remove(); need--; });
      this.negBodies = (this.negBodies || []).filter(n => !n.consumed);
      // シミュレーションで消した絵文字を上から戻す
      simHit.slice(0, need).forEach(b => {
        const nx = r0 + Math.random() * (W0 - 2 * r0), ny = this._spawnY(r0, rect0.height || 700);
        Matter.Body.setPosition(b.body, { x: nx, y: ny }); Matter.Body.setVelocity(b.body, { x: 0, y: 0 });
        b.el.style.transition = ''; b.el.style.transform = `translate(${nx - r0}px, ${ny - r0}px)`;
        World.add(this.engine.world, b.body); b.el.style.opacity = ''; b.hidden = false; b.simHit = false; need--;
      });
      if (need > 0) this.resumeMotion();
      eff = wantRest - need;
    }
    const addN = Math.max(0, wantRest - (this.restBodies.length - this.bodies.filter(b => b.simHit).length - (this.negBodies || []).filter(n => n.sim && !n.consumed).length));
    for (let k = 0; k < addN; k++) {
      const g = (restList[(this.restBodies.length) % Math.max(1, restList.length)] || {}).g || '😮‍💨';
      const r = this.PR;
      const body = Bodies.circle(r + Math.random() * (W0 - 2 * r), this._spawnY(r, rect0.height || 700), r, this.BODY_OPTS);
      World.add(this.engine.world, body);
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;pointer-events:none;will-change:transform';
      d.style.width = d.style.height = (2 * r) + 'px'; d.style.fontSize = Math.round(r * 1.6) + 'px';
      appendGlyph(d, g, Math.round(r * 1.9));
      el.appendChild(d);
      const rb = { body, el: d, glyph: g, gray: true, predRest: true };
      this.bodies.push(rb); this.restBodies.push(rb);
      this.resumeMotion();
    }
    clearTimeout(this._settleT);
    if (!this.state.homeMotion && !this.state.gyroMode) this._settleT = setTimeout(() => this._maybeFreeze(), 2000);
  }
  addFallingBodies(glyphs) {
    if (!this.engine) return;
    const { World, Bodies } = Matter;
    const el = document.getElementById('shakacase'); if (!el) return;
    const rect = this.caseSize(el); const W = rect.width || 350, H = rect.height || 700; const r = this.PR;
    this.resumeMotion();
    glyphs.slice(0, 40).forEach(g => {
      const x = r + Math.random() * (W - 2 * r); const y = -r - Math.random() * (H * 0.4);
      const body = Bodies.circle(x, y, r, this.BODY_OPTS);
      World.add(this.engine.world, body);
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;pointer-events:none'; // drop-shadow除去(iOS DPR対策)
      d.style.width = d.style.height = (2 * r) + 'px'; d.style.fontSize = Math.round(r * 1.6) + 'px';
      appendGlyph(d, g, Math.round(r * 1.9));
      el.appendChild(d);
      this.bodies.push({ body, el: d, glyph: g });
    });
    clearTimeout(this._settleT);
    if (!this.state.homeMotion && !this.state.gyroMode) this._settleT = setTimeout(() => this._maybeFreeze(), 2000);
  }
  /* ---- マイナス（回復）絵文字: 降らせて、プラスに触れたら両方消して「ためた回復」へ ---- */
  // sim: 予測（過去の再生）用のシミュレーション。当たった絵文字を消すが、記録（consumed・ためた回復）は変えない
  dropNegativeBodies(glyphs, sim) {
    if (!glyphs || !glyphs.length) return;
    const el = document.getElementById('shakacase');
    if (!this.engine || !el) {
      if (sim) return;
      // シャカ画面が開いていなければ、次に開いたときに降らせる
      this._pendingNeg = [...(this._pendingNeg || []), ...glyphs];
      return;
    }
    // 回復落下中は傾き(ジャイロ)を無視して重力を真下に固定
    this._recoverUntil = Date.now() + 6000;
    if (this.state.gyroMode && !sim) { this.engine.world.gravity.x = 0; this.engine.world.gravity.y = 1.2; this._scheduleGyroRebuild(); }
    const { World, Bodies } = Matter;
    const rect = this.caseSize(el);
    const W = rect.width || 350, H = rect.height || 700, r = this.PR;
    this.resumeMotion();
    glyphs.slice(0, 160).forEach(g0 => {
      // { g, run }: 実行中の行動が降らせた回復（削除したら戻せるように印をつける）
      const g = typeof g0 === 'string' ? g0 : g0.g, runId = typeof g0 === 'string' ? null : g0.run, nk = typeof g0 === 'string' ? null : (g0.nk || null);
      const x = r + Math.random() * (W - 2 * r);
      // シミュレーションと、傾きモードで箱が閉じているとき（シャカを見ている最中に降る実行中・予定の回復）は
      // 箱の中（画面の上のほう）から落とす。蓋の上に出すと蓋に乗ったまま山に届かない
      const inside = sim || (this.state.gyroMode && (this._lidY || 0) >= 0);
      const y = inside ? (this._lidY || 0) + r + Math.random() * r * 4 : -r - Math.random() * (H * 0.6);
      const body = Bodies.circle(x, y, r, this.BODY_OPTS);
      body.isNegative = true;
      World.add(this.engine.world, body);
      const d = document.createElement('div');
      // iOS(WebKit)対策: 動く絵文字に filter:drop-shadow を付けると DPR²(iPhoneは最大3)でフレーム毎に再ラスタライズされ非常に重い。
      // 3D絵文字自体に陰影があるため影は外す（perf実験・見た目は影が消えるのみ）。
      d.style.cssText = 'position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;will-change:transform;pointer-events:none';
      d.style.width = d.style.height = (2 * r) + 'px';
      d.style.fontSize = Math.round(r * 1.6) + 'px';
      appendGlyph(d, g, Math.round(r * 1.9));
      el.appendChild(d);
      const neg = { body, el: d, consumed: false, glyph: g, sim: !!sim, run: runId, nk };
      this.negBodies.push(neg);
      // 30秒ぶつからなければフェードアウト（旧本番と同じ）
      setTimeout(() => {
        if (neg.consumed) return;
        neg.consumed = true;
        d.style.transition = 'opacity .4s';
        d.style.opacity = '0';
        try { World.remove(this.engine.world, body); } catch (e) { /* engine already gone */ }
        setTimeout(() => d.remove(), 400);
      }, 30000);
    });
    clearTimeout(this._settleT);
    if (!this.state.homeMotion && !this.state.gyroMode) this._settleT = setTimeout(() => this._maybeFreeze(), 2500);
  }
  /* 距離判定: マイナスがプラスに触れたら両方消して collected へ・consumed を加算（旧本番と同一挙動） */
  checkNegativeCollisions() {
    if (!this.negBodies || !this.negBodies.length || !this.bodies || !this.engine) return;
    const el = document.getElementById('shakacase');
    const r = this.PR, hitDist2 = (r * 2) * (r * 2);
    const collectedAdd = [];
    let hits = 0, runHits = 0;
    for (let ni = this.negBodies.length - 1; ni >= 0; ni--) {
      const neg = this.negBodies[ni];
      if (neg.consumed) continue;
      // 削除した実行中の回復はもう消さない
      if (neg.run && !(this.state.run && this.state.run.startAt === neg.run)) continue;
      const np = neg.body.position;
      for (let pi = this.bodies.length - 1; pi >= 0; pi--) {
        const pos = this.bodies[pi];
        const dx = np.x - pos.body.position.x, dy = np.y - pos.body.position.y;
        if (dx * dx + dy * dy < hitDist2) {
          if (pos.hidden) continue;
          const cx = (np.x + pos.body.position.x) / 2, cy = (np.y + pos.body.position.y) / 2;
          Matter.World.remove(this.engine.world, pos.body);
          Matter.World.remove(this.engine.world, neg.body);
          neg.consumed = true;
          if (neg.sim) {
            // 予測のシミュレーション: 戻した絵文字なら取りのぞく、もとからある絵文字なら隠すだけ（記録は変えない）
            if (pos.predRest) { this.bodies.splice(pi, 1); this.restBodies = (this.restBodies || []).filter(b => b !== pos); }
            else { pos.hidden = true; pos.simHit = true; }
            pos.el.style.transition = 'opacity .15s'; pos.el.style.opacity = '0';
            neg.el.style.transition = 'opacity .15s'; neg.el.style.opacity = '0';
            if (el) { const fx = document.createElement('div'); fx.className = 'pop-fx'; fx.style.left = cx + 'px'; fx.style.top = cy + 'px'; el.appendChild(fx); setTimeout(() => fx.remove(), 450); }
            const ne = neg.el, pe = pos.predRest ? pos.el : null;
            setTimeout(() => { ne.remove(); if (pe) pe.remove(); }, 400);
            break;
          }
          this.bodies.splice(pi, 1);
          collectedAdd.push({ g: neg.glyph, run: neg.run, nk: neg.nk }, { g: pos.glyph || pos.el.textContent, run: neg.run, nk: neg.nk }); // 使った回復＋消えたプラスの記録（nk: どの回復の記録で消したか）
          hits++;
          if (neg.run) runHits++;
          // パッと消える＋リングのポップエフェクト
          pos.el.style.transition = 'opacity .15s'; pos.el.style.opacity = '0';
          neg.el.style.transition = 'opacity .15s'; neg.el.style.opacity = '0';
          if (el) {
            const fx = document.createElement('div');
            fx.className = 'pop-fx';
            fx.style.left = cx + 'px'; fx.style.top = cy + 'px';
            el.appendChild(fx);
            setTimeout(() => fx.remove(), 450);
          }
          const pe = pos.el, ne = neg.el;
          setTimeout(() => { pe.remove(); ne.remove(); }, 400);
          break;
        }
      }
    }
    this.negBodies = this.negBodies.filter(n => !n.consumed);
    if (hits) {
      const now = Date.now();
      const add = collectedAdd.map(({ g, run, nk }) => ({ act: EMOJI_ACT[g] || '', glyph: g, amount: 1, ts: now, ...(run ? { run } : null), ...(nk ? { nk } : null) }));
      const cap = this.pilePositiveTotal();
      // 関数型 setState で確実に累積する。毎フレーム呼ばれるため this.state を直接読むと
      // 非同期バッチで古い値のまま上書きされ、消したぶん(consumed)が数個しか永続化されない不具合になる。
      this.setState(prev => ({
        collected: [...(prev.collected || []), ...add],
        // マイナスで消したぶんを永続化（山を再構築しても戻らないように）
        consumed: Math.min((prev.consumed || 0) + hits, cap),
      }));
      if (runHits) this.updRun(run => ({ ...run, negHit: (run.negHit || 0) + runHits }));
      this.save();
    }
  }
  stopPhysics() {
    if (this.engine) this._savePileLayout(); // 画面を離れるときの形を覚えておく
    this._phys = false; this._running = false; clearTimeout(this._settleT);
    if (this._raf) cancelAnimationFrame(this._raf);
    if (this._dogRoam) { this._dogRoam.dispose(); this._dogRoam = null; }
    if (this._dogSay) { this._dogSay.remove(); this._dogSay = null; }
    if (this.runner) Matter.Runner.stop(this.runner);
    if (this.engine) { Matter.World.clear(this.engine.world); Matter.Engine.clear(this.engine); }
    if (this.bodies) this.bodies.forEach(({ el }) => el.remove());
    if (this.negBodies) this.negBodies.forEach(({ el }) => el.remove());
    const caseEl = document.getElementById('shakacase');
    if (caseEl) caseEl.innerHTML = '';
    this.engine = null; this.runner = null; this.bodies = []; this.negBodies = []; this.predBodies = []; this.restBodies = [];
  }
  /* 絵文字に散らばる勢いを与える（k=強さ） */
  shakeImpulse(k) {
    if (!this.bodies || !this.engine) return;
    this.resumeMotion();
    this.bodies.forEach(({ body }) => {
      Matter.Sleeping.set(body, false); // スリープ中でも起こして飛ばす
      Matter.Body.setVelocity(body, { x: (Math.random() - 0.5) * 2 * k, y: -Math.random() * k * 0.9 });
      Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.4);
    });
    clearTimeout(this._settleT);
    if (!this.state.homeMotion && !this.state.gyroMode) this._settleT = setTimeout(() => this._maybeFreeze(), 2000);
  }
  shake = () => {
    if (!this.bodies) return;
    if (this.state.tutorial === 6 && !this.state.tutFlags.shaken) this.set({ tutFlags: { ...this.state.tutFlags, shaken: true } });
    this.enableMotion(); // 🔀タップ＝ユーザー操作のタイミングでセンサー許可を取る（iOS）
    this.shakeImpulse(9); // ボタンは軽めに（強すぎると絵文字が蓋まで飛びすぎる）
    if (this._dogRoam) { this._dogRoam.ctl.play('shake', 2); this._dogRoam.jolt(); } // やるきーぬもぴょーん
  };

  /* ---- スマホの加速度センサーで振る（旧本番 enableMotion/onMotion を移植） ---- */
  enableMotion() {
    if (this._motionOn) return;
    if (typeof DeviceMotionEvent === 'undefined') return; // 非対応端末では何もしない
    const attach = () => {
      window.addEventListener('devicemotion', this._onDeviceMotion);
      this._motionOn = true;
      this.toast('📳 本体を振ってもシャカシャカできます');
    };
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      // iOS はユーザー操作起点で許可が必要
      DeviceMotionEvent.requestPermission()
        .then(r => { if (r === 'granted') attach(); else this.toast('⚠️ 振動検知の許可が必要です'); })
        .catch(() => { /* 拒否・非対応は無視 */ });
    } else {
      attach();
    }
  }
  /* シャカの動かし方を切替（加速度＝振る／ジャイロ＝傾きで重力の向きが変わる） */
  setGyroMode = (on) => {
    if (this.state.gyroMode === on) return;
    this.set({ gyroMode: on });
    try { localStorage.setItem('shaka_gyro_mode', on ? '1' : '0'); } catch (e) { /* ignore */ }
    if (this.isShakaView()) {
      // 箱の形（蓋の位置）がモードで変わるので作り直す。ジャイロ中は傾きに追従して動かし続ける。
      this._pileLayout = null;
      this.rebuildPhysics();
      if (on) setTimeout(() => { clearTimeout(this._settleT); this.resumeMotion(); }, 60);
      else if (this.engine) { this.engine.world.gravity.x = 0; this.engine.world.gravity.y = 1.2; }
    }
    if (on) this.enableMotion(); // センサー未許可なら許可を促す
  };
  _onDeviceMotion = (event) => {
    // ジャイロ（傾き）モード: 実世界の下方向へ重力を向ける。逆さにすると上辺側へ絵文字が集まる。
    if (this.state.gyroMode && this.engine && this.isShakaView()) {
      // 回復（睡眠含む）の🌙が落下中は傾きを無視して重力を真下に固定（回復が確実に消費されるように）
      if (Date.now() < (this._recoverUntil || 0)) {
        this.engine.world.gravity.x = 0; this.engine.world.gravity.y = 1.2;
        if (!this._running) this.resumeMotion();
        return;
      }
      const ag = event.accelerationIncludingGravity;
      if (ag && ag.x != null) {
        const clamp = (v) => Math.max(-1, Math.min(1, v));
        const G = 3.2; // 重力を強めに（ふわふわ防止・傾け/振りでしっかり動く）
        // 実機検証: 上下(y)は iOS=-ag.y / Android=+ag.y で正しい。左右(x)は両方とも逆だったので
        // x は y と逆の割り当て（iOS=+ag.x / Android=-ag.x）にする＝左に傾けたら左に集まる。
        const xGrav = IS_IOS_DEVICE ? ag.x : -ag.x;
        const yGrav = IS_IOS_DEVICE ? -ag.y : ag.y;
        const gx = clamp((xGrav || 0) / 9.8) * G;
        const gy = clamp((yGrav || 0) / 9.8) * G;
        const prev = this._gyroGrav || { x: 0, y: G };
        this.engine.world.gravity.x = gx;
        this.engine.world.gravity.y = gy;
        // 重力の向きが変わっても寝ている絵文字は自動では起きないので、変化があれば起こす
        if (Math.abs(gx - prev.x) + Math.abs(gy - prev.y) > 0.08) {
          (this.bodies || []).forEach(({ body }) => { if (body.isSleeping) Matter.Sleeping.set(body, false); });
        }
        this._gyroGrav = { x: gx, y: gy };
        if (!this._running) this.resumeMotion();
      }
      this._lastMotion = { x: event.acceleration ? event.acceleration.x : 0, y: 0, z: 0 };
      return; // 傾きモード中は「振り」検出はしない
    }
    // 加速度（振る）モード: 従来どおり、大きく振ったらシャッフル
    const a = event.acceleration || event.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    const lm = this._lastMotion;
    if (lm && lm.x != null) {
      const d = Math.abs(a.x - lm.x) + Math.abs(a.y - lm.y) + Math.abs(a.z - lm.z);
      const now = performance.now();
      // シャカ画面表示中だけ反応（150msスロットルで暴走防止）
      if (d > 16 && this.isShakaView() && (!this._lastSensorShake || now - this._lastSensorShake > 150)) {
        this._lastSensorShake = now;
        if (this.state.tutorial === 6 && !this.state.tutFlags.shaken) this.set({ tutFlags: { ...this.state.tutFlags, shaken: true } });
        this.shakeImpulse(10);
      }
    }
    this._lastMotion = { x: a.x, y: a.y, z: a.z };
  };

  /* ---------- collected (ためた回復) tall scroll world ---------- */
  /* ためた回復＝「今日」ぶんだけ（今日消した疲労＋今日の回復）。過去分はデータには残すが表示しない */
  collectedToday() {
    const t = todayStr();
    return (this.state.collected || []).filter(c => c.ts && dateToStr(new Date(c.ts)) === t);
  }
  collectedGlyphs() {
    const g = [];
    this.collectedToday().forEach(c => {
      const glyph = c.glyph || ACT_EMOJI[c.act] || '✨';
      for (let i = 0; i < (c.amount || 0); i++) g.push(glyph);
    });
    return g;
  }
  collectedTotal() { return this.collectedToday().reduce((a, c) => a + (c.amount || 0), 0); }
  goCollect = () => {
    this.set({ screen: 'collect' });
    requestAnimationFrame(() => {
      const stackEl = document.getElementById('collectstack');
      const scrollEl = document.getElementById('collectscroll');
      if (stackEl && scrollEl && !this.collectEngine) this.startCollectPhysics(stackEl, scrollEl);
    });
  };
  startCollectPhysics(stackEl, scrollEl) {
    if (!stackEl || !scrollEl || this.collectEngine) return;
    const W = scrollEl.clientWidth || 350, Hv = scrollEl.clientHeight || 700;
    const r = this.calcR(W, Hv), itemPx = r * 2;
    const UNIT = 100;
    const glyphs = this.collectedGlyphs();
    const total = glyphs.length;
    const screens = Math.max(1, Math.ceil(total / UNIT) + 1);
    const worldH = Math.max(Hv, screens * Hv);
    stackEl.style.height = worldH + 'px';
    const levels = Math.ceil(worldH / Hv);
    for (let k = 1; k <= levels; k++) {
      const y = worldH - k * Hv;
      if (y < -2) continue;
      const line = document.createElement('div');
      line.style.cssText = `position:absolute;left:0;right:0;top:${y}px;border-top:1px dashed #e4e1d8`;
      stackEl.appendChild(line);
    }
    if (total === 0) {
      const em = document.createElement('div');
      em.style.cssText = 'position:absolute;left:24px;right:24px;bottom:24px;font-size:12.5px;line-height:1.8;color:#b4b2a8;text-align:center';
      em.textContent = 'まだ何も。睡眠・休憩で回復すると、ここに積もっていきます。';
      stackEl.appendChild(em);
      scrollEl.scrollTop = Math.max(0, worldH - Hv);
      return;
    }
    const { Engine, World, Bodies, Runner } = Matter;
    this.collectEngine = Engine.create();
    this.collectEngine.gravity.y = 1.2;
    this._tuneEngine(this.collectEngine);
    const wt = 140;
    World.add(this.collectEngine.world, [
      Bodies.rectangle(W / 2, worldH + wt / 2, W + wt * 2, wt, { isStatic: true }),
      Bodies.rectangle(-wt / 2, worldH / 2, wt, worldH * 2 + wt, { isStatic: true }),
      Bodies.rectangle(W + wt / 2, worldH / 2, wt, worldH * 2 + wt, { isStatic: true }),
    ]);
    this.collectBodies = [];
    glyphs.slice(-160).forEach(glyph => {
      const x = r + Math.random() * (W - 2 * r);
      const y = worldH - 60 - Math.random() * (worldH * 0.7);
      const body = Bodies.circle(x, y, r, this.BODY_OPTS);
      World.add(this.collectEngine.world, body);
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;will-change:transform;pointer-events:none';
      d.style.width = d.style.height = itemPx + 'px';
      d.style.fontSize = Math.round(r * 1.6) + 'px';
      appendGlyph(d, glyph, Math.round(r * 1.9));
      stackEl.appendChild(d);
      this.collectBodies.push({ body, el: d });
    });
    this.collectRunner = Runner.create({ isFixed: true }); // iOS軽量化: 固定timestep
    Runner.run(this.collectRunner, this.collectEngine);
    this._collectPhys = true;
    const loop = () => {
      if (!this._collectPhys) return;
      this.collectBodies.forEach(({ body, el }) => {
        el.style.transform = `translate(${body.position.x - r}px, ${body.position.y - r}px) rotate(${body.angle}rad)`;
      });
      this._collectRaf = requestAnimationFrame(loop);
    };
    this._collectRaf = requestAnimationFrame(loop);
    scrollEl.scrollTop = Math.max(0, worldH - Hv);
    this.set({ collectedSeen: Date.now() });
    this.save();
  }
  stopCollectPhysics() {
    this._collectPhys = false;
    if (this._collectRaf) cancelAnimationFrame(this._collectRaf);
    if (this.collectRunner) Matter.Runner.stop(this.collectRunner);
    if (this.collectEngine) { Matter.World.clear(this.collectEngine.world); Matter.Engine.clear(this.collectEngine); }
    if (this.collectBodies) this.collectBodies.forEach(({ el }) => el.remove());
    const stackEl = document.getElementById('collectstack');
    if (stackEl) stackEl.innerHTML = '';
    this.collectEngine = null; this.collectRunner = null; this.collectBodies = [];
  }

  /* ================= auth / calendar UI actions ================= */
  openAuth = () => this.set({ authOpen: true, authErr: '' });
  closeAuth = () => this.set({ authOpen: false });
  onAuthEmail = (e) => this.set({ authEmail: e.target.value });
  onAuthPass = (e) => this.set({ authPass: e.target.value });
  doLoginGoogle = async () => {
    this.set({ authErr: '', authBusy: true });
    try { await loginGoogle(); } catch (e) { this.set({ authErr: jpError(e && e.code) }); }
    this.set({ authBusy: false });
  };
  doLoginEmail = async () => {
    this.set({ authErr: '', authBusy: true });
    try { await loginEmail(this.state.authEmail.trim(), this.state.authPass); } catch (e) { this.set({ authErr: jpError(e && e.code) }); }
    this.set({ authBusy: false });
  };
  /* 実験番号でログイン（アカウントは研究者が「研究データ」で作っておく） */
  onAuthCode = (e) => this.set({ authCode: e.target.value });
  setAuthMode = (m) => this.set({ authMode: m, authErr: '' });
  doLoginCode = async () => {
    const code = (this.state.authCode || '').trim().toUpperCase();
    if (!/^[A-Z][0-9]{2}$/.test(code)) { this.set({ authErr: '実験番号はアルファベット1文字＋数字2桁です（例: A01）' }); return; }
    this.set({ authErr: '', authBusy: true });
    try { await loginCode(code); }
    catch (e) { const c = e && e.code; this.set({ authErr: (c === 'auth/invalid-credential' || c === 'auth/user-not-found' || c === 'auth/wrong-password' || c === 'auth/invalid-email') ? 'この実験番号は登録されていません' : jpError(c) }); }
    this.set({ authBusy: false });
  };
  doSignupEmail = async () => {
    this.set({ authErr: '', authBusy: true });
    try { await signupEmail(this.state.authEmail.trim(), this.state.authPass); } catch (e) { this.set({ authErr: jpError(e && e.code) }); }
    this.set({ authBusy: false });
  };
  doLogout = async () => { await logout(); this.toast('ログアウトしました'); };
  /* コインをもらったお知らせ（アプリ版と同じ: 黒い帯に コインのしるし） */
  coinToast() {
    clearTimeout(this._coinT);
    this._coinT = setTimeout(() => { this.set({ coinToast: 'コインを1まい もらったよ（いま ' + coinCount() + 'まい）' }); this._coinT = setTimeout(() => this.set({ coinToast: null }), 3000); }, 1200);
  }
  toast(text, ms = 1800) {
    this.set({ toast: text });
    clearTimeout(this._t); this._t = setTimeout(() => this.set({ toast: null }), ms);
  }

  /* カレンダーアプリ(my-schedule-app)の予定を取り込む。
     同じ予定は srcId で重複防止。テンプレ一致なら自動でタスク割り付け、無ければ「枠」になり、
     予定は時間どおりに進んで終了時刻で自動記録される（既存の planned/frame の仕組みに乗る） */
  async syncScheduleApp() {
    if (!this.state.user) return;
    this.applyGcalPending();
    const pf = this.state.prefs || {};
    // ほどふぉ単体の Google 連携があれば、それで Googleカレンダーを読む（mylifecore を通さない）
    const own = !!(pf.gcalLink && !pf.gcalOff);
    if (own) await this.syncOwnGcal(false);
    // mylifecore の連携を解除していても、Googleカレンダーの予定だけは自動で取り込む（Googleの連携を解除していなければ）。
    // 単体の連携があるときは、mylifecore 経由の Google の予定は読まない（同じ予定を二重に見ないように）
    if (pf.mlcOff) {
      if (pf.gcalOff || own) return;
      try {
        const n = this.importEvents(await fetchScheduleEvents(GCAL_DAYS, true), GCAL_DAYS);
        this.set({ lastGcalAt: Date.now(), lastGcalN: this._lastImportSeen });
        if (n > 0) this.toast('📅 Googleカレンダーから予定' + n + '件をとりこみました');
      } catch (e) { console.warn('[kamepace] gcal sync failed', e); }
      return;
    }
    try {
      const [items, projTasks, dailyTasks] = await Promise.all([
        fetchScheduleEvents().catch(() => []),
        fetchScheduleTasks().catch(() => []),
        fetchDailyTasks().catch(() => []),
      ]);
      const nEv = items.length ? this.importEvents(items) : 0;
      const taskItems = [...projTasks, ...dailyTasks];
      // mylifecore側で消えた/対象外になった取り込みタスクは掃除する（今日以降のみ・かめ側で完了済みは残す）
      const validIds = new Set(taskItems.map(t => t.srcId));
      const t0 = todayStr();
      const isSynced = (t) => /^(ptask|daily):/.test(String(t.srcId || ''));
      const pruned = (this.state.tasks || []).filter(t =>
        t.done || !isSynced(t) || t.date < t0 || validIds.has(t.srcId));
      if (pruned.length !== (this.state.tasks || []).length) { this.set({ tasks: pruned }); this.save(); }
      const nTask = taskItems.length ? this.importTasks(taskItems) : 0;
      if (nEv + nTask > 0) {
        this.toast('📅 mylifecoreから' + [nEv ? '予定' + nEv + '件' : '', nTask ? 'タスク' + nTask + '件' : ''].filter(Boolean).join('・') + 'をとりこみました');
      }
    } catch (e) {
      console.warn('[kamepace] schedule sync failed', e); // 権限・ネットワーク等は静かに再試行に任せる
    }
  }

  /* Google の同意画面から戻ってきた結果を使う（ログインしてデータを読んだあと） */
  applyGcalPending() {
    let p = null;
    try { p = JSON.parse(sessionStorage.getItem('kame_gcal_pending') || 'null'); sessionStorage.removeItem('kame_gcal_pending'); } catch (e) { /* ignore */ }
    if (!p) return;
    if (p.link) {
      this.set({ prefs: { ...(this.state.prefs || {}), gcalLink: p.link, gcalLinkBad: false, gcalOff: false } });
      this.state.prefs = { ...(this.state.prefs || {}), gcalLink: p.link, gcalLinkBad: false, gcalOff: false }; // このあとすぐ読むので手元にも
      this.save();
      this.toast('📅 Googleカレンダーと連携しました');
    } else this.toast('⚠️ Googleカレンダーと連携できませんでした' + (p.err === 'cancelled' ? '' : '（' + p.err + '）'));
  }
  /* ほどふぉ単体の連携で Googleカレンダーを読む。loud＝結果を必ずトーストで出す（「いま取り込む」） */
  async syncOwnGcal(loud) {
    const pf = this.state.prefs || {};
    if (!pf.gcalLink) return;
    try {
      const items = await fetchOwnGcal(pf.gcalLink, GCAL_DAYS);
      const n = this.importEvents(items, GCAL_DAYS, 'cal:');
      this.set({ lastGcalAt: Date.now(), lastGcalN: items.length, ...(pf.gcalLinkBad ? { prefs: { ...(this.state.prefs || {}), gcalLinkBad: false } } : null) });
      if (n > 0) this.toast('📅 Googleカレンダーから予定' + n + '件をとりこみました');
      else if (loud) this.toast('📅 Googleカレンダーの新しい予定はなし（予定 ' + items.length + '件）');
    } catch (e) {
      console.warn('[kamepace] own gcal sync failed', e);
      if (e && e.needsReauth) {
        if (!pf.gcalLinkBad) { this.set({ prefs: { ...(this.state.prefs || {}), gcalLinkBad: true } }); this.save(); }
        this.toast('⚠️ Googleカレンダーの連携が切れました。マイページでつなぎ直してください');
      } else if (loud) this.toast('⚠️ 取り込み失敗: ' + ((e && e.message) || ''));
    }
  }

  /* マイページ「いま同期」ボタン */
  syncMylifecore = async () => {
    if (!this.state.user) { this.openAuth(); return; }
    this.toast('⏳ mylifecoreと同期中…', 5000);
    await this.syncScheduleApp();
    this.set({ lastSyncAt: Date.now() });
    this.toast('🗓️ mylifecoreと同期しました');
  };

  /* ホームのタスク（夜の下）: チェックで完了。
     完了時は「押した時刻」で終わる記録にして、その時刻の時間帯へ移す（タスク欄からは消える）。
     タイトルは紐づけた行動（なければタスク名）、紐づけたときはタスク名をコメントに。mylifecore由来は本家側にも完了を書き戻す */
  // タスクの記録: 自分の記録（srcId=taskrec:…）か、実行中にまとめた行動の記録（taskIds）。実行中のリストにまとめたものも完了あつかい
  taskRecHit = (e, srcId) => e.srcId === 'taskrec:' + srcId || (Array.isArray(e.taskIds) && e.taskIds.includes(srcId));
  taskRecLive = (srcId) => this.state.entries.some(e => !e.exp && this.taskRecHit(e, srcId)) || !!(this.state.run && (this.state.run.tasks || []).some(x => x.srcId === srcId));
  // 完了に見せるか: 記録がゴミ箱に入っているときだけ未完了に見せる（以前の編集で記録とのつながりが切れたものも完了のまま）
  taskShownDone = (t) => !!t.done && (this.taskRecLive(t.srcId) || !this.state.entries.some(e => e.exp && this.taskRecHit(e, t.srcId)));
  toggleHomeTask = (srcId) => {
    const t0 = (this.state.tasks || []).find(x => x.srcId === srcId);
    // 記録がゴミ箱に行ったタスクは「未完了」に見せているので、押したら完了にし直す
    const nextDone = t0 ? !(t0.done && this.taskRecLive(srcId)) : true;
    const tasks = (this.state.tasks || []).map(t => (t.srcId === srcId ? { ...t, done: nextDone } : t));
    const t = tasks.find(x => x.srcId === srcId);
    let entries = this.state.entries;
    if (t && t.done && !this.taskRecLive(srcId)) {
      // 二重記録防止（ゴミ箱に入れた記録は数えない）
      const recId = 'taskrec:' + srcId;
      const min = t.min || t.linkMin || 30; // タスクで決めた時間（なければ紐づけた行動の標準）
      const now = Date.now(), today = todayStr();
      const startTs = Math.max(hmToTsOn(today, '00:00'), now - min * 60000);
      const slotId = this.slotOf({ from: this.tsToHm(now) });
      const slot = this.slotDef(slotId);
      // 紐づけた行動があればその疲労/絵文字、なければ推測＋標準の目安
      const fh = (t.linkFh != null) ? t.linkFh : null;
      const delta = fh != null ? Math.max(1, Math.round(fh * min / 60)) : IMPORT_DEFAULT_DELTA;
      const glyph = t.linkGlyph || ACT_EMOJI[guessAct(t.title)] || '📝';
      const isMylife = /^(ptask:|daily:)/.test(this.taskOrigin(srcId));
      const title = t.linkName || t.title;
      entries = sortEntries([...entries, {
        ...baseEntry(title, delta, today),
        act: t.linkAct || guessAct(t.title), glyph, min, srcId: recId, _new: true,
        slot: slotId, from: this.tsToHm(startTs), to: this.tsToHm(now),
        ...(t.linkName && t.linkName !== t.title ? { note: t.title } : {}),
        ...(isMylife ? { taskKey: 'mlt:' + normTitle(t.title) } : {}),
      }]);
      this.toast('✅ ' + t.title + ' を' + slot.name + 'に記録しました');
    }
    this.set({ tasks, entries });
    this.save();
    const orig = t ? this.taskOrigin(t.carriedFrom || srcId) : '';
    if (t && t.done && orig.startsWith('ptask:')) {
      completeScheduleTask(orig.slice(6)).catch(e => console.warn('[kamepace] task complete sync failed', e));
    }
    const dm = t && t.done ? orig.match(/^daily:(\d{4}-\d{2}-\d{2}):(.+)$/) : null;
    if (dm) completeDailyTask(dm[1], dm[2]).catch(e => console.warn('[kamepace] daily task complete sync failed', e));
  };

  /* かめペース内でタスクを追加（mylifecore/Google と同じ「タスク」欄に出る・行動と紐づけ可）。
     作ってすぐ編集ポップアップを開き、名前を付けずに閉じたら破棄する。 */
  // day: 入れる日（実行中の画面からは今日。ふだんはホームで見ている日）
  addLocalTask = (day) => {
    const srcId = 'local:' + Date.now();
    const tasks = [...(this.state.tasks || []), { srcId, title: '', done: false, date: typeof day === 'string' ? day : this.homeDateStr() }];
    this.set({ tasks, taskEdit: srcId, taskEditTitle: '', taskEditKw: '', taskEditLinkName: '', taskEditIsNew: true });
  };
  /* タスクの編集（名前・行動との紐づけ） */
  openTaskEdit = (srcId) => {
    const t = (this.state.tasks || []).find(x => x.srcId === srcId);
    if (!t) return;
    this.set({ taskEdit: srcId, taskEditTitle: t.title, taskEditKw: '', taskEditLinkName: t.linkName || '', taskEditIsNew: false });
  };
  closeTaskEdit = () => {
    // 新規タスクを名前なしで閉じたら破棄する
    if (this.state.taskEditIsNew && !(this.state.taskEditTitle || '').trim()) {
      const srcId = this.state.taskEdit;
      this.set({ tasks: (this.state.tasks || []).filter(t => t.srcId !== srcId), taskEdit: null, taskEditIsNew: false });
      return;
    }
    this.set({ taskEdit: null, taskEditIsNew: false });
  };
  saveTaskEdit = () => {
    const srcId = this.state.taskEdit;
    const title = (this.state.taskEditTitle || '').trim();
    if (this.state.taskEditIsNew && !title) { // 名前なしの新規は破棄
      this.set({ tasks: (this.state.tasks || []).filter(t => t.srcId !== srcId), taskEdit: null, taskEditIsNew: false });
      return;
    }
    const tasks = (this.state.tasks || []).map(t => (t.srcId === srcId && title ? { ...t, title } : t));
    this.set({ tasks, taskEdit: null, taskEditIsNew: false });
    this.save();
  };
  /* タスクを削除（mylifecore/Google から取り込んだものも、かめペースで追加したものも消せる）。
     取り込み元(mylifecore)は再同期で戻らないよう purge リストに覚えておく。 */
  deleteTaskEdit = () => {
    const srcId = this.state.taskEdit;
    if (!srcId) return;
    this.deleteTask(srcId);
    this.set({ taskEdit: null, taskEditIsNew: false });
  };
  deleteTask = (srcId) => {
    const tasks = (this.state.tasks || []).filter(t => t.srcId !== srcId);
    // 同期で復活しないように、取り込み系(ptask/daily/Google)の id は purge に記録
    const purged = /^(ptask:|daily:|cal:|tasks:|goog)/.test(String(srcId || ''))
      ? Array.from(new Set([...(this.state.purgedTaskIds || []), srcId]))
      : (this.state.purgedTaskIds || []);
    this.set({ tasks, purgedTaskIds: purged });
    this.save();
  };
  linkTaskAct = (item) => {
    const srcId = this.state.taskEdit;
    const tasks = (this.state.tasks || []).map(t => {
      if (t.srcId !== srcId) return t;
      if (!item) { const { linkName, linkGlyph, linkFh, linkMin, linkAct, ...rest } = t; return rest; }
      return { ...t, linkName: item.name, linkGlyph: item.glyph, linkFh: item.fh, linkMin: item.defMin || 30, linkAct: guessAct(item.name), min: item.defMin || 30 };
    });
    this.set({ tasks, taskEditLinkName: item ? item.name : '' });
    this.save();
  };

  /* タスクの時間（チェックしたとき、この長さの記録になる）。dir=±1 で TASK_MINS を1段ずつ */
  stepTaskMin = (dir) => {
    const srcId = this.state.taskEdit;
    const tasks = (this.state.tasks || []).map(t => {
      if (t.srcId !== srcId) return t;
      const cur = t.min || t.linkMin || 30;
      const lower = TASK_MINS.filter(m => m < cur);
      const next = dir > 0 ? (TASK_MINS.find(m => m > cur) || cur) : (lower.length ? lower[lower.length - 1] : cur);
      return { ...t, min: next };
    });
    this.set({ tasks }); this.save();
  };
  /* Googleカレンダー/ToDo 取り込み（旧本番と同一の entries 形式で追加） */
  /* 連携の解除（マイページ）: kind＝'mlc'（mylifecore）／'google'（Googleカレンダー・ToDo）。
     clear＝これから（今日以降）の取り込んだ予定・タスクのうち、まだ使っていないものも消す */
  openLinkOff = (kind) => this.set({ linkOff: kind });
  closeLinkOff = () => this.set({ linkOff: null });
  doLinkOff = async (clear) => {
    const kind = this.state.linkOff;
    this.set({ linkOff: null });
    if (!kind) return;
    if (kind === 'mlc') this.set({ prefs: { ...(this.state.prefs || {}), mlcOff: true } });
    else { const { gcalLink, gcalLinkBad, ...rest } = this.state.prefs || {}; this.set({ prefs: { ...rest, gcalOff: true } }); try { await disconnectGoogle(); } catch (e) { /* ignore */ } } // eslint-disable-line no-unused-vars
    if (clear) {
      const t0 = todayStr();
      const evRe = kind === 'mlc' ? /^sched:/ : /^(cal:|sched:google_)/, tkRe = kind === 'mlc' ? /^(ptask|daily):/ : /^task:/;
      const entries = this.state.entries.map(e => (e.srcId && evRe.test(String(e.srcId)) && e.date >= t0 && !e.exp && (e.needsSetup || e.planned)) ? { ...e, exp: true, trashedAt: Date.now() } : e);
      const gone = (this.state.tasks || []).filter(t => tkRe.test(String(t.srcId || '')) && !t.done && t.date >= t0).map(t => t.srcId);
      const tasks = (this.state.tasks || []).filter(t => !gone.includes(t.srcId));
      this.set({ entries, tasks, purgedTaskIds: Array.from(new Set([...(this.state.purgedTaskIds || []), ...gone])) });
    }
    this.save();
    this.toast((kind === 'mlc' ? 'mylifecore' : 'Googleカレンダー') + 'の連携を解除しました');
  };
  /* mylifecore の連携を戻す */
  mlcOn = () => { this.set({ prefs: { ...(this.state.prefs || {}), mlcOff: false } }); this.save(); setTimeout(() => this.syncMylifecore(), 0); };
  /* Googleカレンダー: 自動の取り込みをオンにして、いま取り込む（ログインし直しはいらない） */
  gcalAutoOn = async () => {
    if (!this.state.user) { this.openAuth(); return; }
    const pf = this.state.prefs || {};
    // ほどふぉ単体の連携がない・切れているときは、Google の同意画面へ（戻ってきたら自動で取り込みが始まる）
    if (!pf.gcalLink || pf.gcalLinkBad) {
      this.toast('⏳ Googleへ移動します…', 4000);
      try { await startOwnGcalLink(); } catch (e) { this.toast('⚠️ 連携を始められませんでした: ' + ((e && e.message) || '')); }
      return;
    }
    if (pf.gcalOff) { this.set({ prefs: { ...pf, gcalOff: false } }); this.save(); }
    if (pf.gcalLink) { await this.syncOwnGcal(true); return; }
    try {
      const n = this.importEvents(await fetchScheduleEvents(GCAL_DAYS, true), GCAL_DAYS);
      this.set({ lastGcalAt: Date.now(), lastGcalN: this._lastImportSeen });
      this.toast(n > 0 ? '📅 Googleカレンダーから予定' + n + '件をとりこみました' : '📅 Googleカレンダーの新しい予定はなし');
    } catch (e) { this.toast('⚠️ 取り込み失敗: ' + jpError((e && e.code) || '')); }
  };
  doCalendarSync = async () => {
    if (!this.state.user) { this.openAuth(); return; }
    this.toast('⏳ 取り込み中…', 6000);
    try {
      const { cal, tasks } = await fetchGoogleData();
      const nCal = this.importEvents(cal);
      const nTask = this.importTasks(tasks);
      const n = nCal + nTask;
      // 見つかった件数も出す（新しいものがないときに、読めていないのか・もう入っているのかがわかるように）
      this.toast(n > 0 ? `🗓️ 予定${nCal}件・ToDo${nTask}件をとりこみました` : `新しい予定はなし（Googleの予定 ${cal.length}件）`);
    } catch (e) {
      console.warn('[kamepace] sync failed', e);
      this.toast('⚠️ 取り込み失敗: ' + jpError((e && e.code) || ''));
    }
  };
  /* "HH:MM" に分を足す */
  addHm(hm, add) {
    const [h, m] = (hm || '0:0').split(':').map(Number);
    // 0時をまたいでも 24:30 のように続ける（その日の 00:00 起点）。マイナスは 00:00 に
    const t = Math.min(47 * 60 + 59, Math.max(0, (h || 0) * 60 + (m || 0) + add));
    return pad2(Math.floor(t / 60)) + ':' + pad2(t % 60);
  }
  /* カレンダーの予定は「枠」（タイトルだけ）として取り込む。
     - テンプレ（タスク構成つき）があれば自動適用: 枠の時間をタスクに配分して記録
     - 初めてのタイトルは行動待ちの枠として置く（ホームでタップして行動を入れる → テンプレ保存） */
  /* 同じ名前のまだ空いている枠（今日より先・行動未入力）に、テンプレの行動を時間の割合で入れる。もどり値 { entries, n } */
  fillFramesWithTemplate(entries, name, tmpl) {
    if (!tmpl || !Array.isArray(tmpl.tasks) || !tmpl.tasks.length) return { entries, n: 0 };
    const now = Date.now(), t0 = todayStr();
    let n = 0;
    const out = [];
    entries.forEach(e => {
      if (!(e.needsSetup && !e.delta && !e.exp && e.plan === name && e.date >= t0 && e.from && e.to && entryEndTs(e) > now)) { out.push(e); return; }
      let span = Math.round((hmToTsOn(e.date, e.to) - hmToTsOn(e.date, e.from)) / 60000); if (span <= 0) span += 1440; span = Math.max(1, span);
      const tTotal = tmpl.tasks.reduce((a, t) => a + (t.min || 0), 0) || tmpl.tasks.length * 30;
      let cur = 0;
      tmpl.tasks.forEach((task, k) => {
        const last = k === tmpl.tasks.length - 1;
        const min = Math.max(1, last ? span - cur : Math.round(span * (task.min || 30) / tTotal));
        const fh = task.min ? (task.fat * 60 / task.min) : (task.fat || 0);
        const delta = Math.round(fh * min / 60) || (fh < 0 ? -1 : 1);
        const ne = { from: this.addHm(e.from, cur), to: this.addHm(e.from, cur + min), title: task.name, act: guessAct(task.name) || tmpl.act || '', mood: '🙂', delta, exp: false, date: e.date, glyph: task.glyph, min, plan: name, _new: true, gid: 'g' + now.toString(36) + n };
        if (e.srcId) ne.srcId = k === 0 ? e.srcId : e.srcId + '#' + k;
        if (hmToTsOn(e.date, ne.to) > now) { ne.planned = true; ne.dropped = 0; }
        cur += min; out.push(ne);
      });
      n++;
    });
    return { entries: out, n };
  }
  importEvents(items, days, prefix) {
    if (!Array.isArray(items)) return 0;
    this._lastImportSeen = items.length;
    // カレンダー側で変わった・消えた予定を追いかける（まだ行動を入れていない「枠」だけ。記録したものや手で直したものはさわらない）
    const synced = this.syncImportedFrames(items, days, prefix); // 変えたときは新しい entries（まだ state には入れていない）
    const cur = synced || this.state.entries;
    // srcId は「cal:<id>#<タスク番号>」にもなるため、基部で重複判定。
    // Googleの予定は手動の取り込み（cal:<id>）と自動（sched:google_<id>）で同じものとみなす
    const base = (id) => String(id).split('#')[0].replace(/^sched:google_/, 'cal:');
    const existing = new Set(cur.filter(e => e.srcId).map(e => base(e.srcId)));
    let added = 0;
    const newEntries = [];
    const now = Date.now();
    items.forEach(it => {
      if (!it || !it.srcId || existing.has(base(it.srcId))) return; // 重複防止
      const title = it.title || '(無題)';
      let date = it.date || todayStr();
      let from = it.from || '00:00';
      let to = it.to || '23:59';
      if (to < from) to = this.addHm(to, 1440); // 0時をまたぐ予定は 25:00 のように
      // 0時〜5時に始まる予定は、前日の夜（24時〜29時）として置く
      if (it.from && from < '05:00') { date = shiftDate(date, -1); from = this.addHm(from, 1440); to = this.addHm(to, 1440); }
      const tmpl0 = getTemplate(this.state.templates, title);
      const tmpl = tmpl0 && tmpl0.auto ? tmpl0 : null; // 「同じ名前の予定に自動で入れる」にした予定だけ
      if (tmpl && Array.isArray(tmpl.tasks) && tmpl.tasks.length) {
        // テンプレ自動適用: 枠の時間をテンプレのタスク構成比で配分（日またぎは+24h補正）
        let spanMin = Math.round((hmToTsOn(date, to) - hmToTsOn(date, from)) / 60000);
        if (spanMin <= 0) spanMin += 1440;
        spanMin = Math.max(1, spanMin);
        const tmplTotal = tmpl.tasks.reduce((a, t) => a + (t.min || 0), 0) || tmpl.tasks.length * 30;
        let cursorMin = 0;
        tmpl.tasks.forEach((task, k) => {
          const last = k === tmpl.tasks.length - 1;
          const min = Math.max(1, last ? spanMin - cursorMin : Math.round(spanMin * (task.min || 30) / tmplTotal));
          const fh = task.min ? (task.fat * 60 / task.min) : (task.fat || 0);
          const delta = Math.round(fh * min / 60) || (fh < 0 ? -1 : 1); // 四捨五入で0でも最低±1
          const e = {
            from: this.addHm(from, cursorMin), to: this.addHm(from, cursorMin + min),
            title: task.name, act: guessAct(task.name) || tmpl.act || '', mood: '🙂',
            delta, exp: false, date, glyph: task.glyph, min, plan: title,
            srcId: it.srcId + '#' + k, _new: true,
          };
          cursorMin += min;
          if (hmToTsOn(date, e.to) > now) { e.planned = true; e.dropped = 0; }
          newEntries.push(e);
        });
      } else if (tmpl) {
        // 旧形式テンプレ（単発の act/delta）→ 従来どおり1件で記録
        const planned = entryEndTs({ date, to }) > now;
        newEntries.push({ from, to, title, act: tmpl.act, mood: '🙂', delta: tmpl.delta, exp: false, date, planned, dropped: 0, srcId: it.srcId, plan: title, _new: true });
      } else {
        // 初めての予定: 行動待ちの「枠」として置く（疲労0・ホームでタップして行動を入れる）
        newEntries.push({ from, to, title, act: guessAct(title), mood: '🙂', delta: 0, exp: false, date, planned: false, srcId: it.srcId, needsSetup: true, plan: title });
      }
      existing.add(it.srcId);
      added++;
    });
    if (added) {
      this.set({ entries: sortEntries([...cur, ...newEntries]) });
      setTimeout(() => this.advancePlans(), 0);
      this.save();
    } else if (synced) { this.set({ entries: sortEntries(synced) }); this.save(); }
    return added;
  }
  /* 取り込んだ予定の枠（needsSetup・行動未入力）を、いまのカレンダーに合わせる。
     - 時刻・名前・日付が変わっていたら直す
     - 取り込んだ範囲（今日〜days日）の予定でカレンダーから消えていたら、まだ終わっていない枠だけゴミ箱へ
     days なし（範囲がわからないとき）は消さない。戻り値: 変えたときは新しい entries、変えないときは null（state には入れない） */
  syncImportedFrames(items, days, prefix = 'sched:google_') {
    const base = (id) => String(id).split('#')[0].replace(/^sched:google_/, 'cal:');
    const place = (it) => { // importEvents と同じ置き方（0時またぎ・0〜5時は前日の夜）
      let date = it.date || todayStr(), from = it.from || '00:00', to = it.to || '23:59';
      if (to < from) to = this.addHm(to, 1440);
      if (it.from && from < '05:00') { date = shiftDate(date, -1); from = this.addHm(from, 1440); to = this.addHm(to, 1440); }
      return { date, from, to, title: it.title || '(無題)' };
    };
    const byId = new Map(items.filter(it => it && it.srcId).map(it => [base(it.srcId), it]));
    const t0 = todayStr(), tEnd = days ? shiftDate(t0, days - 1) : null, now = Date.now();
    let changed = false;
    const entries = this.state.entries.map(e => {
      // ここで消した枠（gcalGone）は、カレンダーにまた出てきたら戻す
      if (!e.srcId || (e.exp && !e.gcalGone) || !e.needsSetup || e.delta || String(e.srcId).includes('#') || !String(e.srcId).startsWith(prefix)) return e; // 読んだのと同じ取り込み元の枠だけ
      const it = byId.get(base(e.srcId));
      if (it) {
        const p = place(it);
        if (!e.exp && p.date === e.date && p.from === e.from && p.to === e.to && p.title === e.plan) return e;
        changed = true;
        const { gcalGone, trashedAt, ...rest } = e; // eslint-disable-line no-unused-vars
        return { ...rest, ...p, exp: false, plan: p.title, title: e.title === e.plan ? p.title : e.title, act: e.title === e.plan ? guessAct(p.title) : e.act };
      }
      if (e.exp) return e;
      // 範囲内（前日の夜に置いたぶんも考えて今日〜最後の日の前日まで）で、まだ終わっていない枠がカレンダーにない → 消えた予定
      if (tEnd && e.date >= t0 && e.date < tEnd && entryEndTs(e) > now) { changed = true; return { ...e, exp: true, trashedAt: now, gcalGone: true }; }
      return e;
    });
    return changed ? entries : null;
  }
  importTasks(items) {
    if (!Array.isArray(items)) return 0;
    let tasks = Array.isArray(this.state.tasks) ? [...this.state.tasks] : [];
    const purged = new Set(this.state.purgedTaskIds || []); // 手動で消したタスクは再取り込みしない
    const idx = new Map(tasks.map((t, i) => [t.srcId, i]));
    let added = 0; let changed = false;
    items.forEach(it => {
      if (!it || !it.srcId || purged.has(it.srcId)) return;
      const i = idx.get(it.srcId);
      if (i != null) {
        // 既存: mylifecore側で完了になっていたらこちらもチェック（タイトル変更も追従）
        const t = tasks[i];
        if ((it.done && !t.done) || (it.title && it.title !== t.title)) {
          tasks[i] = { ...t, done: t.done || !!it.done, title: it.title || t.title };
          changed = true;
        }
        return;
      }
      tasks.push({ srcId: it.srcId, title: it.title || '(無題)', done: !!it.done, date: it.date || todayStr() });
      idx.set(it.srcId, tasks.length - 1);
      added++;
    });
    if (added || changed) { this.set({ tasks }); this.save(); }
    return added;
  }

  /* ================= renderVals（プロトタイプの renderVals を移植） ================= */
  renderVals() {
    const st = this.state;
    const slotRecs = this.slotRecords();
    const slots = SLOTS.map(sd => {
      const records = slotRecs[sd.id] || [];
      const sum = records.reduce((a, r) => a + (r.planned ? (r.fat >= 0 ? 1 : -1) * (r.dropped || 0) : r.fat), 0);
      const empty = records.length === 0;
      return {
        id: sd.id, emoji: sd.emoji, name: sd.name,
        empty, hasRecords: !empty,
        sumText: empty ? '' : (sum >= 0 ? '+' + sum : '' + sum),
        circleBg: empty ? '#eef0e6' : '#eaf5c9',
        nameColor: empty ? '#8a8a82' : '#1b1b18',
        groups: this.groupRecords(records).map(g => ({ ...g, onTap: () => (g.isFrame ? this.openFrameFill(g) : this.openEditFlow(g)), onLongPress: () => this.openRecMenu(g) })),
        onAdd: () => this.openRecord(sd.id),
      };
    });

    const activeCat = this.allCats().find(c => c.id === st.catId);
    const hiddenCats = st.hiddenCats || [];
    // 非表示カテゴリはリストから隠すだけ（検索・既存記録からは到達可能）
    const cats = this.allCats().filter(c => !hiddenCats.includes(c.id)).map(c => ({ id: c.id, name: c.name, sub: c.sub, icon: c.icon, color: c.color, onSelect: () => this.selectCat(c.id) }));
    /* ---- 行動選択画面（カテゴリ＋行動のリスト）。予定・きもちもリストの一部として並べる ---- */
    // anchor: 「記録」＝終わりがいま／「予定」＝始まりがいま（確認画面の時刻の初期値）
    const startWith = (t, anchor) => () => {
      if (t.degree) { this.set({ degreeItem: t.id, degreeIdx: 1, cart: {}, confirmAnchor: anchor || null }); return; }
      this.setState({ cart: { [t.id]: { degIdx: null } }, confirmAnchor: anchor || null }, () => this.goConfirm());
    };
    const hiddenActs0 = this.hiddenActSet();
    const excl0 = this.profileExcl();
    const catInk = st.catPalette === 'vivid' ? '#fff' : '#1b1b18';
    const pickCats = [
      { id: '__plans', name: 'まとめて入力', color: this.catColor('#7a9a00'), ink: catInk, glyph: '📋', items: [
        ...this.allPlans().map(p => ({ key: 'plan:' + p.id, kind: 'plan', name: p.name, glyph: '📋', meta: this.planMeta(p).metaText, onStart: () => this.loadPlanToList(p), onTrash: () => this.trashPlan(p.id) })),
        { key: 'newplan', kind: 'plan', name: 'まとめて入力をつくる', glyph: '➕', meta: '', onStart: this.openPlanAdd },
      ] },
      // 右の目のボタン（pickShowHidden）で「表示中の行動」⇄「非表示の行動」を切り替える。
      // 非表示の行動を見ているときは、非表示のカテゴリ（中身ごと）と、非表示にした行動だけを出す
      // 体調・症状は行動選択から外した（ホームの💬つぶやきで記録する）
      ...this.allCats().filter(c => !PICK_REMOVED_CATS.includes(c.id)).filter(c => {
        const ch = (st.hiddenCats || []).includes(c.id);
        if (!st.pickShowHidden) return !ch;
        return ch || c.items.some(t => hiddenActs0.has(normTitle(t.name)) && !excl0.has(normTitle(t.name)));
      }).map(c => ({
        id: c.id, name: c.name, color: this.catColor(c.color), ink: catInk, glyph: c.glyph || '⭐',
        hidden: (st.hiddenCats || []).includes(c.id), onToggleHide: () => this.toggleCatHidden(c.id),
        items: [
          ...c.items.filter(t => !excl0.has(normTitle(t.name))).filter(t => {
            const h = hiddenActs0.has(normTitle(t.name));
            if (!st.pickShowHidden) return !h;
            return h || (st.hiddenCats || []).includes(c.id);
          }).map(t => {
            const pref = (st.prefs || {})[normTitle(t.name)] || 'normal';
            const fq = (st.actFreq || {})[normTitle(t.name)] || {};
            const mk = (pf) => this.actFatParts(t, pf === 'normal' ? null : pf);
            return { hidden: hiddenActs0.has(normTitle(t.name)), onToggleHide: () => this.toggleActHidden(t.name),
              key: 'act:' + t.id + (t.alsoIn ? '@' + c.id : ''), kind: 'act', name: t.name, glyph: t.glyph, ...mk(pref), pref, prefParts: { dislike: mk('dislike'), normal: mk('normal'), like: mk('like') }, onPref: (val) => this.setPref(t.name, val), onStart: startWith(t), onRec: startWith(t, 'end'), onPlan: startWith(t, 'start'), onRun: () => this.startRun([this.listItemFromAct(t)], ''), editVals: { ...this.actEditVals(t), cat: t.homeCat || c.id, also: ((st.actEdits || {})[t.id] || {}).also || [] }, onEdit: (vals) => this.editAct(t.id, vals), onReset: t.edited ? () => this.resetAct(t.id) : null, onList: () => this.addToList(t), history: (ym) => this.actHistory(t.name, ym, t.prevNames), goal: (st.actGoals || {})[normTitle(t.name)] || 0, onGoal: () => this.cycleActGoal(t.name), repsOn: this.repsOn(t.name, t), onToggleReps: () => this.toggleActReps(t.name),
              // 生活必須行動・やりたいこと（両方あるときの目標は生活必須行動の頻度）
              req: fq.req || null, fav: fq.fav || null, freq: fq.req || fq.fav || null, onFreq: (kind, val) => this.setActFreq(t.name, kind, val) };
          }),
          ...(st.pickShowHidden ? [] : [{ key: 'copy:' + c.id, kind: 'copy', name: 'にているものをコピーして作る', glyph: '➕', onStart: () => { this.set({ catId: c.id }); this.openActAdd(); } }]),
        ],
      })),
    ].filter(c => !st.pickShowHidden || !c.id.startsWith('__')); // 非表示の行動を見ているときは、予定・きもち（隠せない）は出さない
    const plans = this.allPlans().map(p => { const m = this.planMeta(p); return { id: p.id, name: p.name, meta: m.metaText, onOpen: () => this.openPlan(p.id), onTrash: () => this.trashPlan(p.id) }; });
    const detailPlan = st.planDetailId ? this.planById(st.planDetailId) : null;
    const detailMeta = detailPlan ? this.planMeta(detailPlan) : null;
    const planTasks = detailPlan ? detailPlan.tasks.map(t => ({ glyph: t.glyph, name: t.name, minText: this.fmtMin(t.min || 0), fatText: (t.fat >= 0 ? '+' + t.fat : '' + t.fat) })) : [];
    const planItemChoices = this.allItems().map(it => { const on = (st.newPlanTasks || []).includes(it.id); return { id: it.id, name: it.name, glyph: it.glyph, onToggle: () => this.togglePlanTask(it.id), border: on ? '2px solid #1b1b18' : '1.5px solid #e4e1d8', bg: on ? '#fbfdf0' : '#fff', mark: on ? '✓' : '＋', markColor: on ? '#2f3a00' : '#8a8a82' }; });

    /* ---- 検索フロー ---- */
    const ss = st.searchStep;
    const scPalette = ['#6f8fbf', '#c58b3d', '#4fa88a', '#b07bc4', '#d97a6a', '#7a9a00'];
    const fatOf = (fh) => { const v = Math.round(fh * 0.5); return v >= 0 ? '+' + v : '' + v; };
    const keywordRows = st.keywords.map((val, i) => ({
      val, i,
      onInput: (e) => this.setKeyword(i, e.target.value),
      onClear: () => this.clearKeyword(i),
      hasVal: !!(val && val.trim()),
      placeholder: KW_PLACEHOLDERS[i % KW_PLACEHOLDERS.length],
    }));
    const canSearch = st.keywords.some(k => (k || '').trim());
    const searchGroups = this.searchGroupsData().map(g => ({
      i: g.i, kw: g.kw, noHit: g.noHit, countText: g.noHit ? '見つかりません' : g.count + '件',
      onMore: () => this.openMore(g.i, g.kw), hasMore: g.count > 5,
      onAddNew: () => this.addNewAction(g.i, g.kw), onAddRough: () => this.addRoughAction(g.i, g.kw),
      items: g.items.slice(0, 5).map(it => ({ name: it.name, glyph: it.glyph, fatText: fatOf(it.fh), onAdd: () => this.selectSearchItem(g.i, it) })),
    }));
    const mk = st.moreKw;
    let moreData = { kw: '', countText: '', items: [] };
    if (mk) {
      const res = this.searchDB(mk.kw);
      moreData = { kw: mk.kw, countText: res.length + '件', items: res.map(it => ({ name: it.name, glyph: it.glyph, fatText: fatOf(it.fh), onAdd: () => this.selectSearchItem(mk.i, it) })) };
    }
    const moreFilters = ['おすすめ順', 'からだ', 'こころ'].map((t, idx) => { const on = st.moreFilter === idx; return { text: t, onPick: () => this.setMoreFilter(idx), border: on ? '#c4f000' : '#cfe08a', bg: on ? '#c4f000' : '#fff', color: on ? '#2f3a00' : '#7a9a00' }; });
    const scItems = st.searchCart;
    const scCount = scItems.length;
    const fr0 = (st.searchFracs && st.searchFracs.length === scCount && scCount) ? st.searchFracs : Array(scCount).fill(scCount ? 1 / scCount : 0);
    const timeMode = st.confirmMode === 'time';
    // 枠（取り込み予定）がある時は「全体の時間(startTime→endTime)」を合計に使う＝その中で分配する
    const overallActive = !!(st.framePlan && st.startTime && st.endTime);
    const totalMin = (timeMode || overallActive) ? this.timeSpanMin() : st.durRange ? this.durSpan(st.durRange) : (st.searchTotalMin || (scCount * 30) || 30);
    // 所要時間モードの「全体」: 決めていなければ、記録したときに並ぶ時刻（ふつうは いま で終わる）
    const durFromHm = !timeMode && !overallActive && st.searchStep === 'confirm' ? (st.durRange ? st.durRange.from : this.durDefaultFrom(totalMin)) : null;
    const durToHm = durFromHm ? (st.durRange ? st.durRange.to : this.addHm(durFromHm, totalMin)) : null;
    const mins = fr0.map(f => Math.max(1, Math.round(f * totalMin)));
    if (mins.length) { const d = totalMin - mins.reduce((a, b) => a + b, 0); mins[mins.length - 1] = Math.max(1, mins[mins.length - 1] + d); }
    // 各行動の分: 時刻モードは range 合計、所要時間モードは配分
    const itemMinAt = (it, idx) => timeMode ? ((it.ranges || []).reduce((a, r) => a + this.rangeMin(r), 0) || it.defMin || 30) : mins[idx];
    const searchCartRows = scItems.map((it, idx) => {
      const fat = this.effFat(it, itemMinAt(it, idx));
      return {
        id: it.id, name: it.name, glyph: it.glyph,
        intensityText: this.intensitySummary(it) || '強度',
        fatText: (fat >= 0 ? '+' + fat : '' + fat),
        onRemove: () => this.removeSearchItem(it.id),
        onIntensity: () => this.openIntensity(it.id),
        hasIntensity: this.intensityQuestions(it).length > 0,
        pref: (st.prefs || {})[normTitle(it.name)] || 'normal', onPref: (val) => this.setPref(it.name, val),
        req: !!((st.actFreq || {})[normTitle(it.name)] || {}).req, fav: !!((st.actFreq || {})[normTitle(it.name)] || {}).fav,
        repsOn: this.repsOn(it.name), reps: it.reps || 0, sets: it.sets && it.sets.length > 1 ? it.sets : null, onReps: (n) => this.setCartReps(idx, n),
      };
    });
    // 投稿のタイトルの初期値: 予定/テンプレ名 → いちばん多かった行動（ほかにもあれば「など」）
    const scTop = (() => { const cnt = {}; let top = null; scItems.forEach(it => { cnt[it.name] = (cnt[it.name] || 0) + 1; if (!top || cnt[it.name] > cnt[top.name]) top = it; }); return top; })();
    const recTitleAuto = st.framePlan || (scItems[0] && scItems[0].plan) || (scTop ? scTop.name + (scItems.length > 1 ? 'など' : '') : '');
    let segCursor = 0;
    const allocSegs = scItems.map((it, idx) => {
      const min = itemMinAt(it, idx);
      const fat = this.effFat(it, min);
      let widthPct = (fr0[idx] * 100) + '%';
      // 時刻モード: 各行動が持つ独立した時間範囲（複数可）
      const ranges = timeMode ? (it.ranges && it.ranges.length ? it.ranges : [{ from: st.startTime, to: this.addHm(st.startTime, it.defMin || 30) }]).map((r, ri) => ({
        fromHm: r.from, toHm: r.to,
        onSetFrom: (hm) => this.setRange(idx, ri, 'from', hm),
        onSetTo: (hm) => this.setRange(idx, ri, 'to', hm),
        // ±1時間ステッパー（分は type=time で1分刻み、時間はこのボタンでまとめて動かす）
        onStepFromH: (dir) => this.setRange(idx, ri, 'from', this.addHm(r.from, dir * 60)),
        onStepToH: (dir) => this.setRange(idx, ri, 'to', this.addHm(r.to, dir * 60)),
        onRemove: () => this.removeRange(idx, ri),
      })) : null;
      return {
        color: scPalette[idx % scPalette.length], widthPct, name: it.name,
        minText: this.fmtMin(min), fatText: (fat >= 0 ? '+' + fat : '' + fat), rawMin: min,
        onSetMin: (m) => this.setRowMin(idx, m),
        timeMode, ranges, canRemoveRange: !!(ranges && ranges.length > 1),
        onAddRange: () => this.addRange(idx),
      };
    });
    // 配分つまみ（つまみドラッグ）は所要時間モードのみ
    const allocHandles = [];
    if (!timeMode) { let cum = 0; for (let k = 0; k < scCount - 1; k++) { cum += fr0[k]; allocHandles.push({ leftPct: (cum * 100) + '%', onDrag: this.onFracDrag(k) }); } }
    const searchTotalFat = scItems.reduce((a, it, idx) => a + this.effFat(it, itemMinAt(it, idx)), 0);
    const searchTotalMinAll = scItems.reduce((a, it, idx) => a + itemMinAt(it, idx), 0);
    const intItem = st.intensityId ? scItems.find(x => x.id === st.intensityId) : null;
    const intQuestions = intItem ? this.intensityQuestions(intItem).map((q, qi) => ({
      label: q.label,
      opts: q.opts.map((o, oi) => { const on = (intItem.picks || [])[qi] === oi; return { text: o, onPick: () => this.setIntensityPick(qi, oi), border: on ? '#1b1b18' : '#e4e1d8', bg: on ? '#fbfdf0' : '#fff', color: on ? '#1b1b18' : '#55554e', weight: on ? '900' : '700' }; }),
    })) : [];
    const intFat = intItem ? this.effFat(intItem, itemMinAt(intItem, scItems.indexOf(intItem))) : 0;
    // 好き嫌い（行動ごとに永続・強度ポップアップで設定）
    const curPref = intItem ? ((st.prefs || {})[normTitle(intItem.name)] || 'normal') : 'normal';
    const prefOpts = intItem ? [
      { key: 'dislike', text: 'きつい' }, { key: 'normal', text: 'ふつう' }, { key: 'like', text: 'らく' },
    ].map(o => {
      const on = curPref === o.key;
      return { text: o.text, onPick: () => this.setPref(intItem.name, o.key), border: on ? '#1b1b18' : '#e4e1d8', bg: on ? '#fbfdf0' : '#fff', color: on ? '#1b1b18' : '#55554e', weight: on ? '900' : '700' };
    }) : [];
    const catIconChoices = CAT_ICON_CHOICES.map(ic => ({ icon: ic, onPick: () => this.pickCatIcon(ic), border: st.newCatIcon === ic ? '2px solid #1b1b18' : '1.5px solid #e4e1d8', bg: st.newCatIcon === ic ? '#fbfdf0' : '#fff' }));

    /* ---- 行動をつくる（コピー式） ---- */
    const actCat = activeCat;
    const actCalc = st.actAddOpen ? this.actAddCalc() : null;
    const actIsRecover = !!(actCalc && actCalc.recover);
    // コピー元は全カテゴリの行動から選べる（他カテゴリの似た行動も参照できる）。非表示分は除く。
    const actSrcChoices = (st.actAddOpen ? this.newActSrcList() : []).map(it2 => ({
      id: it2.id, glyph: it2.glyph, name: it2.name, catName: it2.catId ? (this.allCats().find(c => c.id === it2.catId) || {}).name : '',
      on: st.actSrcId === it2.id,
      onPick: () => this.pickActSrc(it2.id),
    }));
    // コピー元が回復系なら「回復の量」で比べる文言に
    const REC_CMP_LABELS = ['かなり少ない', '少し少ない', '同じ', '少し多い', 'かなり多い'];
    const cmpRow = (curIdx, onPick) => COMPARE_STEPS.map((c, i) => ({
      text: actIsRecover ? REC_CMP_LABELS[i] : c.label, on: curIdx === i, onPick: () => onPick(i),
    }));
    const actBodyOpts = cmpRow(st.actBodyIdx, (i) => this.set({ actBodyIdx: i }));
    const actMindOpts = cmpRow(st.actMindIdx, (i) => this.set({ actMindIdx: i }));
    const actStdGlyph = actCat ? (actCat.glyph || '⭐') : '⭐';
    const actEstText = this.fatEstText(actCalc);
    /* ---- 検索で見つからない→新しくつくる（コピー式・比較スライダー） ---- */
    const newActCalc = st.newActOpen ? this.newActCalc() : null;
    const newActIsRecoverV = !!(newActCalc && newActCalc.recover);
    const newCmpRow = (curIdx, onPick) => COMPARE_STEPS.map((c, i) => ({
      text: newActIsRecoverV ? REC_CMP_LABELS[i] : c.label, on: curIdx === i, onPick: () => onPick(i),
    }));
    const hiddenActs = this.hiddenActSet();
    const subItems = (activeCat ? activeCat.items.filter(t => !hiddenActs.has(normTitle(t.name))) : []).map(t => {
      const e = st.cart[t.id]; const sel = !!e;
      const lm = this.lastMinOf(t.name);
      const lastText = lm
        ? `前回 ${t.fh < 0 ? '−' : '+'}${Math.max(1, Math.round(Math.abs(t.fh) * lm / 60))}（${this.fmtMin(lm)}）`
        : t.last;
      const degTag = (e && e.degIdx != null && t.degLabels)
        ? ('（' + [t.degLabels[0], 'ふつう', t.degLabels[1]][e.degIdx] + '）') : '';
      return {
        id: t.id, icon: t.icon, color: activeCat.color, name: t.name,
        degreeTag: degTag, last: lastText,
        weight: sel ? '700' : '400',
        rowBg: sel ? '#fbfdf0' : 'transparent',
        btnBorder: sel ? 'none' : '1.5px solid #1b1b18',
        btnBg: sel ? '#c4f000' : 'transparent',
        btnColor: sel ? '#2f3a00' : '#1b1b18',
        btnLabel: sel ? '✓' : '＋',
        onTap: () => this.tapItem({ ...t, color: activeCat.color }),
      };
    });
    const degItem = st.degreeItem ? this.itemById(st.degreeItem) : null;
    const degCat = degItem ? CATS.find(c => c.items.some(x => x.id === degItem.id)) : null;
    const degFh = degItem && degItem.degFh ? degItem.degFh[st.degreeIdx] : 0;
    const degOn = (i) => st.degreeIdx === i;

    const items = this.cartItems();
    const count = items.length;
    const cartFat = items.reduce((a, t) => a + Math.round(this.cartFh(t) * ((t.defMin || 30) / 60)), 0);

    const activeSlot = this.slotDef(st.slotId || this.slotNow());
    const viewDateStr = shiftDate(todayStr(), st.dayOffset);
    this._dayRange = this.dayOffsetRange(); // シャカの前後移動の可動範囲（ボタン色に使用）

    const isEditFlow = st.confirmOrigin === 'edit';

    /* ---- マイページの設定サブ画面 ---- */
    const sh = this.slotHoursArr();
    const slotDefs = this.slotDefs();
    const slotTimeRows = slotDefs.map((s, i) => ({
      id: s.id, emoji: s.emoji, name: s.name,
      rangeText: s.fromH + ':00 – ' + (i < 3 ? sh[i + 1] + ':00' : '翌' + sh[0] + ':00'),
      startText: pad2(s.fromH) + ':00',
      onDec: () => this.adjustSlotHour(i, -1),
      onInc: () => this.adjustSlotHour(i, 1),
    }));
    const slotTimesSub = sh.map(x => x).join(' / ');
    const hiddenActSet = this.hiddenActSet();
    const customItemsById = st.customItems || {};
    const catRows = this.allCats().filter(c => !PICK_REMOVED_CATS.includes(c.id)).map(c => {
      const hidden = hiddenCats.includes(c.id);
      const isCustom = (st.customCats || []).some(x => x.id === c.id);
      const customIds = new Set((customItemsById[c.id] || []).map(it => it.id));
      // このカテゴリの行動一覧（非表示トグル＋自作は削除）
      const excl = this.profileExcl();
      const acts = c.items.filter(it => !excl.has(normTitle(it.name))).map(it => ({
        id: it.id, name: it.name, glyph: it.glyph,
        hidden: hiddenActSet.has(normTitle(it.name)),
        isCustom: customIds.has(it.id),
        onToggleHidden: () => this.toggleActHidden(it.name),
        onDelete: customIds.has(it.id) ? () => this.deleteCustomAct(c.id, it.id, it.name) : null,
      }));
      return {
        id: c.id, name: c.name, icon: c.icon, color: c.color,
        sub: c.items.length + '件の行動' + (isCustom ? ' ・ じぶんで追加' : ''),
        hidden, isCustom, acts,
        onToggle: () => this.toggleCatHidden(c.id),
        onDelete: isCustom ? () => this.deleteCustomCat(c.id) : null,
      };
    });
    const templateRows = Object.entries(st.templates || {}).map(([key, t]) => ({
      key, name: key,
      sub: (t.tasks && t.tasks.length)
        ? t.tasks.map(x => (x.glyph || '') + x.name).join(' ・ ')
        : ((t.act || 'その他') + ' ・ ' + (t.delta >= 0 ? '+' + t.delta : t.delta)),
      onDelete: () => this.deleteTemplate(key),
    }));
    const COEF_STEPS = [0.8, 0.9, 1, 1.1, 1.2];
    const coefOpts = (key, labels) => COEF_STEPS.map((v, i) => ({
      text: labels[i], v,
      on: COEF_STEPS.reduce((a, x) => Math.abs(x - (st[key] || 1)) < Math.abs(a - (st[key] || 1)) ? x : a) === v, // 夜の申告で少しずつ動くので、いちばん近い段を選択中にする
      onPick: () => this.setAxisCoef(key, v),
    }));
    const FAT_LABELS = ['かなり疲れにくい', '疲れにくい', 'ふつう', '疲れやすい', 'かなり疲れやすい'];
    const REC_LABELS = ['回復しにくい', 'やや回復しにくい', 'ふつう', 'やや回復しやすい', '回復しやすい'];
    const sensSections = [
      { label: '体の疲れやすさ', opts: coefOpts('bodyFatCoef', FAT_LABELS) },
      { label: '心の疲れやすさ', opts: coefOpts('mindFatCoef', FAT_LABELS) },
      { label: '体の回復しやすさ', opts: coefOpts('bodyRecCoef', REC_LABELS) },
      { label: '心の回復しやすさ', opts: coefOpts('mindRecCoef', REC_LABELS) },
    ];

    /* ---- ゴミ箱 ---- */
    const trashRows = st.entries
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => e.exp)
      .sort((a, b) => (b.e.trashedAt || 0) - (a.e.trashedAt || 0) || (b.e.date || '').localeCompare(a.e.date || ''))
      .map(({ e, i }) => ({
        i, glyph: entryGlyph(e), name: e.title,
        meta: (e.date || '') + (e.from ? ' · ' + e.from : '') + ' · ' + this.fmtMin(entryMin(e)),
        fatText: (e.delta >= 0 ? '+' + e.delta : '' + e.delta),
        onRestore: () => this.restoreTrash(i),
        onPurge: () => this.purgeTrash(i),
      }));
    const trashPlanRows = (st.trashedPlans || [])
      .slice()
      .sort((a, b) => (b.trashedAt || 0) - (a.trashedAt || 0))
      .map(t => {
        const m = this.planMeta(t.plan);
        return {
          id: t.plan.id, glyph: '📋', name: t.plan.name,
          meta: '予定 · ' + t.plan.tasks.length + '件 · ' + this.fmtMin(m.min),
          fatText: m.fatText,
          onRestore: () => this.restorePlanTrash(t.plan.id),
          onPurge: () => this.purgePlanTrash(t.plan.id),
        };
      });

    return {
      screenBg: st.screen === 'record' ? '#ffffff' : '#f7f4ec',
      isHome: (st.screen === 'home' || this.isFoldSplit(st)), isRecord: st.screen === 'record',
      setRunDogShown: this.setRunDogShown, desk: this.isDesk(st), deskBase: this.isDesk(st) && this.isDeskBase(st), deskMenu: !!st.deskMenu, toggleDeskMenu: () => this.set({ deskMenu: !st.deskMenu }),
      isWake: ['wake1', 'wake2', 'wake3'].includes(st.screen), isWake1: st.screen === 'wake1', isWake2: st.screen === 'wake2', isWake3: st.screen === 'wake3',
      isBed1: st.screen === 'bed1', isBed2: st.screen === 'bed2', isBed: ['bed1', 'bed2'].includes(st.screen),
      bedDraft: st.bedDraft, setBedDraft: this.setBedDraft, finishBed1: this.finishBed1, goBed: this.goBed, goBed2: this.goBed2,
      bedFlow: st.bedFlow && st.screen === 'shaka', backBed: () => this.set({ screen: 'shaka' }), wakeRecs: st.screen === 'bed2' ? this.chartData([st.bedDay || this.bedDay()]) : null /* 夜はその日のぶんだけ */, bed: st.screen === 'bed2' ? this.bedVals() : null,
      // 日曜の夜の就寝記録: 最後に今週の週間レポートへ
      bedWeekKey: st.screen === 'bed2' && strToDate(st.bedDay || this.bedDay()).getDay() === 0 ? weekMonday(st.bedDay || this.bedDay()) : null,
      homeComment: (st.screen === 'home' || this.isFoldSplit(st) || this.isDesk(st)) ? (st.tapLine || (() => {
        const d = this.homeDateStr(), nowHm = this.tsToHm(Date.now());
        const next = sortEntries(st.entries.filter(e => e.date === d && this.isPlanLike(e) && e.from && (d !== todayStr() || e.from > nowHm)))[0];
        const timed = d === todayStr() ? this.timeOfDayLine() : '';
        if (timed && !(st.lastRec && Date.now() - st.lastRec.ts < 3 * 60000)) return timed; // 記録した直後はそのひとことを優先
        return homeLine(Math.min(100, this.pileCount()), next && { ...next, ...this.entryBodyMind(next), title: next.plan || next.title }, d, st.lastRec, Date.now());
      })()) : '',
      tapCharacter: this.tapCharacter,
      predict: this.isShakaView(st) ? (() => {
        const now = Date.now(), off = st.dayOffset;
        // 左端=その日の起床時刻（記入がなければ8時）、右端=寝る時刻（就寝の記録は未作成なので23:00）
        const { start, end } = this._predRange(off);
        // スライダー上に印をつける、その日の記録・予定の時間帯
        const marks = st.predictOpen ? this._timedToday(viewDateStr).map(x => ({ a: x.a, b: x.b })) : [];
        // 過去の日は「記録」、今日と未来の日は「予測」
        return { open: !!st.predictOpen, marks, t: Math.min(end, Math.max(st.predictT || now, start)), now, start, end, past: off < 0 };
      })() : null,
      openPredict: this.openPredict, closePredict: this.closePredict, setPredictT: this.setPredictT,
      wakeDraft: st.wakeDraft, setWakeDraft: this.setWakeDraft, finishWake1: this.finishWake1,
      seenBedHere: () => { if (!(st.bedDraft && st.bedDraft.seen)) this.setBedDraft('seen', true); },
      // 疲労度スライダーの「現在地」＝いまの山の個数（あとから前の日の就寝を記録するときは出さない）
      fatNow: (st.screen === 'bed1' && !(st.bedDraft && st.bedDraft.hm != null)) ? Math.max(0, this.pileCount()) : null, // 就寝時「実感と同じ」用（100をこえてもそのまま）
      fatHere: ((st.screen === 'wake1' && !this.wakeIsLate()) || (st.screen === 'bed1' && !(st.bedDraft && st.bedDraft.hm != null))) ? Math.min(100, Math.max(0, this.pileCount())) : null,
      wakeFlow: st.wakeFlow && st.screen === 'shaka', goWake2: this.goWake2, goWake3: this.goWake3, backWake: this.backWake,
      wake: ['wake2', 'wake3'].includes(st.screen) ? this.wakeVals() : null, carryTasks: this.carryTasks, setWeekGoal: this.setWeekGoal,
      wakeHeader: (() => {
        if (!st.screen.startsWith('wake') && !st.screen.startsWith('bed')) return '';
        const t = st.screen.startsWith('bed') ? (st.bedTarget || st.bedDay || this.bedDay()) : this.wakeTargetDay(), d = strToDate(t);
        const firsts = [...st.entries.filter(e => !e._sample).map(e => e.date), ...(st.wakeLog || []).map(w => w.date)].filter(Boolean).sort();
        // 研究の番号を変えた人は、新しい番号で使い始めた日を1日目に
        const rs = st.research && st.research.start && t >= st.research.start ? st.research.start : null;
        const n = rs ? Math.round((d - strToDate(rs)) / 86400000) + 1 : firsts.length ? Math.round((d - strToDate(firsts[0])) / 86400000) + 1 : 1;
        return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + '日月火水木金土'[d.getDay()] + '曜日 ' + Math.max(1, n) + '日目';
      })(),
      wakeWeather: (st.screen.startsWith('wake') || st.screen.startsWith('bed')) ? (this.weatherOn([st.screen.startsWith('bed') ? (st.bedTarget || st.bedDay || this.bedDay()) : this.wakeTargetDay()]) || [])[0] || null : null,
      isShaka: this.isShakaView(st), isMypage: st.screen === 'mypage',
      // Galaxy Z Flip 用（開発者モードだけ）
      foldSplit: this.isFoldSplit(st), flipKind: (this._flip && this._flip.kind) || null, flip: this._flip || {},
      flipCfg: getFlip(), setFlip, tabletOn: !!(this._tablet && this._tablet.on),
      isIpadTest: st.screen === 'ipadTest', goIpadTest: () => this.set({ screen: 'ipadTest' }), closeIpadTest: () => this.set({ screen: 'mypage' }), coverNav: this._flip && this._flip.kind === 'cover' ? getFlip() : null, coverSplit: !!(this._flip && this._flip.kind === 'cover' && this._flip.split),
      shakaBottom: this.isFoldSplit(st) || this.isDesk(st) ? 0 : this.navH(),
      shakaRight: this._flip && this._flip.kind === 'cover' ? (getFlip().railW || 56) : 0, // サブ: 右端の縦ナビの下に山を入れない
      editIkoiLine: this.editIkoiLine, ikoiTarget: st.ikoiTarget, closeIkoiEdit: this.closeIkoiEdit,
      isIkoiEdit: st.screen === 'ikoiEdit', devMode: Ikoi.isDev(), goIkoiEdit: this.goIkoiEdit, tapDevSecret: this.tapDevSecret,
      isResearchAdmin: st.screen === 'researchAdmin', goResearchAdmin: this.goResearchAdmin,
      research: st.research, joinResearch: this.joinResearch, stopResearch: this.stopResearch, deleteResearch: this.deleteResearch,
      isTrash: st.screen === 'trash', isBuffLog: st.screen === 'buffLog',
      isCrane: st.screen === 'crane', goCrane: () => this.set({ screen: 'crane' }), coins: coinCount(),
      giftToday: !!giftEventToday() && this.homeDateStr() === todayStr(), openGift: () => this.set({ giftOpen: true }),
      dogBirthday: dogBirthday(), setDogBirthday: (md) => setDogBirthday(md),
      isBookshelf: st.screen === 'bookshelf',
      isWeekReport: st.screen === 'weekReport',
      weekReport: st.screen === 'weekReport' && st.weekReportKey ? buildWeek(st, st.weekReportKey, { wakeOn: (d) => this.wakeOn(d), items: this.allItems(), today: todayStr() }) : null,
      weekWeather: st.screen === 'weekReport' && st.weekReportKey ? this.weatherOn([0, 1, 2, 3, 4, 5, 6].map(i => shiftDate(st.weekReportKey, i))) : null,
      weekReportFrom: st.weekReportFrom, closeWeekReport: this.closeWeekReport, setWeekEval: this.setWeekEval,
      openWeekReport: this.openWeekReport, setWeekGoalAct: this.setWeekGoalAct,
      goalActCats: ['weekReport', 'home', 'wake3'].includes(st.screen) || this.isDesk(st) ? this.goalActCats() : [],
      isSlotTimes: st.screen === 'slotTimes', isCatsManage: st.screen === 'catsManage',
      isTemplates: st.screen === 'templates', isSensitivity: st.screen === 'sensitivity',
      isHelp: st.screen === 'help', helpPersona: st.helpPersona || 0,
      goHelp: this.goHelp, setHelpPersona: this.setHelpPersona,
      isOnboard: st.screen === 'onboard',
      isCycle: st.screen === 'cycle',
      cycForm: st.cycForm || this.defaultCycForm(),
      cycFromOnboard: !!st.cycFromOnboard,
      onCycField: this.onCycField, saveCycle: this.saveCycle, cancelCycle: this.cancelCycle, disableCycle: this.disableCycle,
      cycStrengthOpts: (cur, k) => [
        { label: '変わらない', v: 1.0 }, { label: '少し', v: 1.1 }, { label: 'まあまあ', v: 1.2 }, { label: 'かなり', v: 1.35 },
      ].map(o => ({ ...o, on: Math.abs((cur || 1) - o.v) < 0.001, onPick: () => this.onCycField(k, o.v) })),
      obStep: st.obStep || 1, obSel: st.obSel || {},
      obPick: this.obPick, obToggle: this.obToggle, obNext: this.obNext, obBack: this.obBack,
      obCats: st.screen === 'onboard' ? this.allCats().filter(c => !PICK_REMOVED_CATS.includes(c.id)).map(c => ({ id: c.id, name: c.name, glyph: c.glyph || '⭐', color: this.catColor(c.color), items: c.items.filter(t => !this.profileExcl().has(normTitle(t.name))).map(t => ({ name: t.name, glyph: t.glyph })) })) : [],
      obSetFreq: (k, name, f) => this.setState(s0 => ({ obSel: { ...s0.obSel, [k + 'F']: { ...((s0.obSel || {})[k + 'F'] || {}), [name]: f } } })),
      skipOnboard: this.skipOnboard, finishOnboard: this.finishOnboard,
      redoOnboard: () => this.set({ screen: 'onboard', obStep: 1, obSel: {} }),
      obIsFemale: (st.obSel && st.obSel.gender) === '女性',
      openCycleFromOnboard: () => this.openCycle(true),
      cycleEnabled: !!(st.cycle && st.cycle.enabled),
      obSummary: [
        { icon: '💼', label: '職業・活動', value: (st.obSel && st.obSel.occupation) || '—' },
        { icon: '💪', label: '体の疲れやすさ', value: (st.obSel && st.obSel.bodyFat) || 'ふつう' },
        { icon: '💪', label: '体の回復しやすさ', value: (st.obSel && st.obSel.bodyRec) || 'ふつう' },
        { icon: '🧠', label: '心の疲れやすさ', value: (st.obSel && st.obSel.mindFat) || 'ふつう' },
        { icon: '🧠', label: '心の回復しやすさ', value: (st.obSel && st.obSel.mindRec) || 'ふつう' },
      ],
      tutorial: st.tutorial, tutFlags: st.tutFlags, tutorialOn: TUTORIAL_ON,
      startTutorial: this.startTutorial, endTutorial: this.endTutorial, tutNext: this.tutNext,
      isCollect: st.screen === 'collect', collectedTotal: this.collectedTotal(),
      goCollect: this.goCollect, goRecordNow: this.goRecordNow,
      navHomeColor: ['home', 'record'].includes(st.screen) || this.isFoldSplit(st) ? '#1b1b18' : '#8a8a82',
      navHomeFill: ['home', 'record'].includes(st.screen) || this.isFoldSplit(st) ? 1 : 0,
      navShakaColor: ['shaka', 'collect'].includes(st.screen) || this.isFoldSplit(st) ? '#1b1b18' : '#8a8a82',
      navShakaFill: ['shaka', 'collect'].includes(st.screen) || this.isFoldSplit(st) ? 1 : 0,
      navBookColor: st.screen === 'bookshelf' ? '#1b1b18' : '#8a8a82',
      navBookFill: st.screen === 'bookshelf' ? 1 : 0,
      goBookshelf: this.goBookshelf,
      goBookDay: (dateStr) => { if (st.sampleMode) this._pileLayout = null; this.set({ screen: 'home', homeDate: dateStr, dayOffset: 0 }); this.ensureSample(dateStr); },
      bookEntries: st.entries, bookSlotHours: st.slotHours, bookCollected: st.collected,
      bookFav: st.sampleMode ? { ...this._sampleFav, ...(st.bookFav || {}) } : (st.bookFav || {}),
      bookDiary: st.sampleMode ? { ...this._sampleDiary, ...(st.bookDiary || {}) } : (st.bookDiary || {}),
      bookBeforeSleep: st.sampleMode ? this._sampleBalance : null, // 寝る前の疲労（繰り越し込み）

      setBookFav: this.setBookFav, setBookDiary: this.setBookDiary, bookAutoDiary: (d) => this.bookAutoDiary(d),
      navMypageColor: ['mypage', 'trash', 'slotTimes', 'catsManage', 'templates', 'sensitivity', 'help', 'buffLog'].includes(st.screen) ? '#1b1b18' : '#8a8a82',
      navMypageFill: ['mypage', 'trash', 'slotTimes', 'catsManage', 'templates', 'sensitivity', 'help', 'buffLog'].includes(st.screen) ? 1 : 0,
      homeDate: this.homeDateStr(),
      homeIsToday: this.homeDateStr() === todayStr(),
      homeNowSlot: this.homeDateStr() === todayStr() ? this.slotNow() : null,
      homeFeed: (st.screen === 'home' || this.isFoldSplit(st) || this.isDesk(st)) ? this.homePosts().rows : [], openRecordNow: () => this.openRecord(this.slotNow()),
      homeDateY: strToDate(this.homeDateStr()).getFullYear(),
      homeDateM: strToDate(this.homeDateStr()).getMonth() + 1,
      homeDateD: strToDate(this.homeDateStr()).getDate(),
      homeWeekGoal: (st.weekGoals || {})[weekMonday(this.homeDateStr())] || '',
      homeWeekGoalAct: (st.weekGoalActs || {})[weekMonday(this.homeDateStr())] || null, homeWeekGoalGlyph: this.weekGoalGlyph(this.homeDateStr()),
      setHomeWeekGoalAct: (id) => this.setWeekGoalAct(id, this.homeDateStr()),
      setHomeWeekGoal: (val) => this.setWeekGoal(val, this.homeDateStr()), weekGoalMax: WEEK_GOAL_MAX,
      homeDateWd: ['日', '月', '火', '水', '木', '金', '土'][strToDate(this.homeDateStr()).getDay()],
      homeDateLabel: this.homeDateStr() === todayStr() ? '今日'
        : this.homeDateStr() === shiftDate(todayStr(), -1) ? '昨日'
        : this.homeDateStr() === shiftDate(todayStr(), 1) ? '明日' : '',
      homePrevDay: this.homePrevDay, homeNextDay: this.homeNextDay,
      setHomeDate: this.setHomeDate, goToday: this.goToday,
      // 時間軸の下に出すタスク（mylifecore / GoogleのToDo / かめペースで手動追加）
      // 完了して記録に移ったタスクはタスク欄に出さない（記録をゴミ箱に入れたら未完了として戻る）
      homeTasks: (st.tasks || []).filter(t => t.date === this.homeDateStr() && !this.taskShownDone(t)).map(t => ({
        srcId: t.srcId, title: t.title, done: false,
        glyph: t.linkGlyph || null, linkName: t.linkName || '',
        srcLabel: /^(ptask:|daily:)/.test(this.taskOrigin(t.srcId)) ? 'mylifecore'
          : /^local:/.test(this.taskOrigin(t.srcId)) ? '' : 'Google',
        onToggle: () => this.toggleHomeTask(t.srcId),
        onEdit: () => this.openTaskEdit(t.srcId),
        onDelete: () => this.deleteTask(t.srcId),
      })),
      onAddTask: this.addLocalTask, onAddRunTask: () => this.addLocalTask(todayStr()),
      // 実行中の画面の「タスク」タブ: 今日のまだのタスク（チェックで記録・済んだものは出さない＝ホームと同じ）
      runTasks: (st.tasks || []).filter(t => t.date === todayStr() && t.title && !this.taskShownDone(t) && !(st.run && (st.run.tasks || []).some(x => x.srcId === t.srcId))).map(t => (
        { srcId: t.srcId, title: t.title, done: false, glyph: t.linkGlyph || null, linkName: t.linkName || '', minText: this.fmtMin(t.min || t.linkMin || 30), onToggle: () => this.runTaskToggle(t.srcId) }
      )),
      // タスク編集ポップアップ
      taskEditOpen: !!st.taskEdit,
      taskEditTitle: st.taskEditTitle || '',
      onTaskEditTitle: (e) => this.set({ taskEditTitle: e.target.value }),
      taskEditKw: st.taskEditKw || '',
      onTaskEditKw: (e) => this.set({ taskEditKw: e.target.value }),
      taskEditLinkName: st.taskEditLinkName || '',
      taskEditResults: (st.taskEdit && (st.taskEditKw || '').trim())
        ? this.searchDB((st.taskEditKw || '').trim()).slice(0, 6).map(it => ({
            name: it.name, glyph: it.glyph, fatText: (it.fh >= 0 ? '+' : '') + Math.round(it.fh * (it.defMin || 30) / 60),
            onPick: () => this.linkTaskAct(it),
          }))
        : [],
      clearTaskLink: () => this.linkTaskAct(null),
      ...(() => {
        const t = st.taskEdit && (st.tasks || []).find(x => x.srcId === st.taskEdit);
        const min = t ? (t.min || t.linkMin || 30) : 30;
        return {
          taskEditMinText: this.fmtMin(min),
          taskEditFat: t && t.linkFh != null ? '+' + Math.max(1, Math.round(t.linkFh * min / 60)) : '',
          taskMinDec: () => this.stepTaskMin(-1), taskMinInc: () => this.stepTaskMin(1),
          taskMinCanDec: min > TASK_MINS[0], taskMinCanInc: min < TASK_MINS[TASK_MINS.length - 1],
        };
      })(),
      taskEditIsNew: !!st.taskEditIsNew,
      saveTaskEdit: this.saveTaskEdit, closeTaskEdit: this.closeTaskEdit, deleteTaskEdit: this.deleteTaskEdit,
      // mylifecore 連携（同じFirebaseなのでログインしていれば自動連携中）
      mylifeConnected: !!st.user && !(st.prefs || {}).mlcOff, mylifeOff: !!st.user && !!(st.prefs || {}).mlcOff,
      linkOff: st.linkOff || null, openLinkOff: this.openLinkOff, closeLinkOff: this.closeLinkOff, doLinkOff: this.doLinkOff, mlcOn: this.mlcOn,
      mylifeStatusText: st.user && (st.prefs || {}).mlcOff ? '連携を解除しています'
        : st.user
        ? '連携中 · ' + (st.lastSyncAt ? this.tsToHm(st.lastSyncAt) + ' に同期' : 'ログイン時＋5分ごとに自動取り込み')
        : 'ログインすると予定・タスクを自動で取り込みます',
      syncMylifecore: this.syncMylifecore, gcalAutoOn: this.gcalAutoOn,
      gcalOff: !!(st.prefs || {}).gcalOff,
      gcalLinked: !!(st.prefs || {}).gcalLink && !(st.prefs || {}).gcalOff, gcalLinkBad: !!(st.prefs || {}).gcalLinkBad,
      gcalStatusText: !st.user ? '' : (st.prefs || {}).gcalOff ? '連携を解除しています'
        : (st.prefs || {}).gcalLinkBad ? '連携が切れています · つなぎ直してください'
        : (st.prefs || {}).gcalLink ? '5分ごとに自動 · ' + (st.lastGcalAt ? this.tsToHm(st.lastGcalAt) + ' に確認（予定 ' + (st.lastGcalN || 0) + '件）' : '予定を自動で取り込みます')
        : (st.lastGcalAt ? 'mylifecore 経由 · ' + this.tsToHm(st.lastGcalAt) + ' に確認（予定 ' + (st.lastGcalN || 0) + '件）' : '連携していません'),
      // 睡眠カードに出す、その日の睡眠回復量（ためた回復の🌙を日別集計）
      sleepRecText: (() => {
        const dd = this.homeDateStr();
        const n = (st.collected || []).reduce((a, c) => (c.glyph === '🌙' && c.ts && dateToStr(new Date(c.ts)) === dd) ? a + (c.amount || 1) : a, 0);
        return n > 0 ? '−' + n : '';
      })(),
      pile: [], // ホームの背景に絵文字は出さない
      // 山が高く積み上がって上部UI（時計・日付ナビ）に重なる量になったら白文字にする
      pileHigh: this.pileCount() >= 90,
      slots,
      plans,
      planDetailOpen: !!detailPlan, planDetailName: detailPlan ? detailPlan.name : '', planDetailMeta: detailMeta ? detailMeta.metaText : '', planDetailFat: detailMeta ? detailMeta.fatText : '', planTasks,
      openPlan: this.openPlan, closePlan: this.closePlan, openPlanAdd: this.openPlanAdd, closePlanAdd: this.closePlanAdd,
      planAddOpen: !!st.planAddOpen, newPlanName: st.newPlanName || '', onPlanName: this.onPlanName, addPlan: this.addPlan,
      planItemChoices, togglePlanSync: this.togglePlanSync, planSync: !!st.planSync,
      planSyncBg: st.planSync ? '#c4f000' : '#e4e1d8', planSyncDot: st.planSync ? '22px' : '3px',
      searchInputOpen: ss === 'input', searchResultsOpen: ss === 'results', searchMoreOpen: ss === 'more', searchConfirmOpen: ss === 'confirm',
      openSearch: this.openSearch, closeSearch: this.closeSearch, runSearch: this.runSearch, goSearchConfirm: this.goSearchConfirm, canSearch,
      searchBtnBg: canSearch ? '#c4f000' : '#e4e1d8', searchBtnColor: canSearch ? '#2f3a00' : '#a5a39a',
      keywordRows, searchGroups,
      moreData, moreFilters, closeMore: this.closeMore,
      searchCartRows, searchCount: scCount, searchTotalText: this.fmtMin(timeMode ? searchTotalMinAll : totalMin),
      searchTotalMinRaw: totalMin, setTotalMin: this.setTotalMin,
      allocSegs, allocHandles, confirmIsTime: timeMode,
      confirmMode: st.confirmMode, isTimeMode: timeMode, isDurationMode: !timeMode,
      setDurationMode: () => this.setConfirmMode('duration'), setTimeMode: () => this.setConfirmMode('time'),
      durTabBg: timeMode ? '#fff' : '#1b1b18', durTabColor: timeMode ? '#8a8a82' : '#fff',
      timeTabBg: timeMode ? '#1b1b18' : '#fff', timeTabColor: timeMode ? '#fff' : '#8a8a82',
      startTime: st.startTime, endTime: st.endTime, onStartTime: this.onStartTime, onEndTime: this.onEndTime,
      // 記録する日付（時刻モードで表示・当日以外＝前日の記録などに使う）
      recordDate: st.recordDate || this.homeDateStr(),
      onRecordDate: (v) => { if (v) this.set({ recordDate: v }); },
      // 全体の時間（取り込み予定＝枠がある時に表示。手動で変えられる。勝手には変わらない）
      hasOverallTime: overallActive,
      overallFromHm: st.startTime, overallToHm: st.endTime,
      onOverallFrom: (hm) => { if (hm) this.set({ startTime: hm }); },
      onOverallTo: (hm) => { if (hm) this.set({ endTime: hm }); },
      durFromHm, durToHm, durRangeSet: !!st.durRange,
      onDurFrom: (hm) => this.setDurRange('from', hm), onDurTo: (hm) => this.setDurRange('to', hm),
      onDurReset: () => this.set({ durRange: null }),
      onOverallStepFromH: (dir) => this.set({ startTime: this.addHm(st.startTime || '9:00', dir * 60) }),
      onOverallStepToH: (dir) => this.set({ endTime: this.addHm(st.endTime || '10:00', dir * 60) }),
      overallSpanText: overallActive ? this.fmtMin(this.timeSpanMin()) : '',
      commitShort: isEditFlow ? '保存' : '記録',
      commitLabel: (timeMode && hmToTsOn(st.recordDate || this.homeDateStr(), st.endTime) > Date.now())
        ? (isEditFlow ? '予定にへんこう' : '予定を追加')
        : (isEditFlow ? 'へんこうする' : 'きろくする'),
      confirmTitle: isEditFlow ? 'きろくを編集' : '登録を確認',
      isEditFlow, trashOriginal: this.trashOriginal,
      trashRows, trashPlanRows, trashCount: trashRows.length + trashPlanRows.length, goTrash: this.goTrash,
      /* マイページの設定サブ画面 */
      slotTimeRows, slotTimesSub, catRows, templateRows, sensSections,
      sensSub: '体×' + (st.bodyFatCoef || 1).toFixed(2) + ' ・ 心×' + (st.mindFatCoef || 1).toFixed(2),
      goSlotTimes: this.goSlotTimes, goCatsManage: this.goCatsManage,
      goTemplates: this.goTemplates, goSensitivity: this.goSensitivity,
      weatherArea: (st.prefs || {}).weatherArea || '', weatherAreas: Weather.AREAS, setWeatherArea: this.setWeatherArea,
      catPalette: st.catPalette, setCatSoft: () => this.setCatPalette('soft'), setCatVivid: () => this.setCatPalette('vivid'),
      chara: Ikoi.getChara(), charas: Ikoi.CHARAS, setChara: (id) => Ikoi.setChara(id), // ホームなどのキャラクター（いこいさん／やるきーぬ）
      homeMotion: st.homeMotion, setMotionFixed: () => this.setMotion(false), setMotionMove: () => this.setMotion(true),
      mainScreen: st.mainScreen || 'shaka', setMainShaka: () => this.setMainScreen('shaka'), setMainHome: () => this.setMainScreen('home'),
      motionFixedBg: st.homeMotion ? '#fff' : '#1b1b18', motionFixedColor: st.homeMotion ? '#8a8a82' : '#fff',
      motionMoveBg: st.homeMotion ? '#1b1b18' : '#fff', motionMoveColor: st.homeMotion ? '#fff' : '#8a8a82',
      // シャカの動かし方: 加速度（振る）／ジャイロ（傾き）
      gyroMode: st.gyroMode, setSensorAccel: () => this.setGyroMode(false), setSensorGyro: () => this.setGyroMode(true),
      sensorAccelBg: st.gyroMode ? '#fff' : '#1b1b18', sensorAccelColor: st.gyroMode ? '#8a8a82' : '#fff',
      sensorGyroBg: st.gyroMode ? '#1b1b18' : '#fff', sensorGyroColor: st.gyroMode ? '#fff' : '#8a8a82',
      sampleMode: !!st.sampleMode, toggleSample: this.toggleSample,
      sampleCycleOn: st.sampleCycleOn !== false, toggleSampleCycle: this.toggleSampleCycle,
      addTotalM1: () => this.addTotal(-1), addTotalP1: () => this.addTotal(1), addTotalM10: () => this.addTotal(-10), addTotalP10: () => this.addTotal(10),
      searchTotalFatText: (searchTotalFat >= 0 ? '+' + searchTotalFat : '' + searchTotalFat),
      addMoreMenu: this.addMoreMenu, commitSearch: this.commitSearch, backFromConfirm: this.backFromConfirm,
      tplOpen: !!st.tplOpen, tplName: st.tplName || '', onTplName: this.onTplName,
      openTplSave: this.openTplSave, saveTpl: this.saveTpl, closeTpl: this.closeTpl,
      newActOpen: !!st.newActOpen, newActName: st.newActName || '',
      onNewActName: this.onNewActName, closeNewAct: this.closeNewAct, createNewAct: this.createNewAct,
      newActGlyph: st.newActGlyph, pickNewActGlyph: this.pickNewActGlyph,
      newActCatChoices: this.allCats().filter(c => !hiddenCats.includes(c.id)).map(c => ({
        id: c.id, name: c.name, icon: c.icon, color: c.color,
        on: st.newActCatId === c.id, onPick: () => this.pickNewActCat(c.id),
      })),
      newActStdGlyph: (this.allCats().find(c => c.id === st.newActCatId) || {}).glyph || '⭐',
      // コピー元（にているもの）＝全カテゴリの行動から選べる（他カテゴリの似た行動も参照可）。比較スライダーで体・心を調整
      newActSrcChoices: (st.newActOpen ? this.newActSrcList() : []).map(it2 => ({
        id: it2.id, glyph: it2.glyph, name: it2.name, catName: it2.catId ? (this.allCats().find(c => c.id === it2.catId) || {}).name : '',
        on: st.newActSrcId === it2.id, onPick: () => this.pickNewActSrc(it2.id),
      })),
      newActIsRecover: !!(newActCalc && newActCalc.recover),
      newActSrcName: newActCalc ? newActCalc.src.name : '',
      newActBodyOpts: newCmpRow(st.newActBodyIdx, (i) => this.set({ newActBodyIdx: i })),
      newActMindOpts: newCmpRow(st.newActMindIdx, (i) => this.set({ newActMindIdx: i })),
      newActEstText: this.fatEstText(newActCalc),
      newActSrcFat: this.srcFatText(newActCalc), newActManual: st.newActManual || null,
      toggleNewActManual: () => this.set({ newActManual: st.newActManual ? null : { b: String(newActCalc ? newActCalc.srcB : 0), m: String(newActCalc ? newActCalc.srcM : 0) } }),
      setNewActManual: (k, val) => this.set({ newActManual: { ...(st.newActManual || {}), [k]: val } }),
      // ホーム記録の長押しメニュー
      recMenuOpen: !!st.recMenu,
      recMenuTitle: st.recMenu ? st.recMenu.title : '',
      recMenuGlyph: st.recMenu ? st.recMenu.glyph : '',
      recMenuIsPlan: st.recMenu ? !!st.recMenu.isPlan : false,
      recMenuIsLog: st.recMenu ? !!st.recMenu.logKind : false,
      closeRecMenu: this.closeRecMenu, recMenuEdit: this.recMenuEdit, recMenuTrash: this.recMenuTrash,
      intensityOpen: !!intItem, intensityName: intItem ? intItem.name : '', intensityGlyph: intItem ? intItem.glyph : '',
      intensityFatText: (intFat >= 0 ? '+' + intFat : '' + intFat), intQuestions, closeIntensity: this.closeIntensity,
      prefOpts,
      cats, showCats: st.screen === 'record' && !st.searchStep,
      showSub: false,
      pickList: st.screen === 'record' ? (st.runAdd && st.run ? {
        // 実行画面の「＋」から来たとき: リストのカードには実行中のリストを出す（並べ替え・外すも実行中のリストに）
        runMode: true, name: st.run.name, tplKey: null, tick: st.pickListTick,
        rows: st.run.items.map((li) => ({ ...li, ...this.listItemVals(li), it: undefined, minText: this.fmtMin(li.min), onUp: () => this.runMove(li.uid, -1), onDown: () => this.runMove(li.uid, 1), onRemove: () => this.runRemove(li.uid), onCopy: () => this.runCopy(li.uid) })),
      } : {
        name: st.pickList.name, tplKey: st.pickList.tplKey, tick: st.pickListTick,
        rows: st.pickList.items.map((li, i) => ({ ...li, ...this.listItemVals(li), it: undefined, minText: this.fmtMin(li.min), onUp: () => this.moveListItem(li.uid, -1), onDown: () => this.moveListItem(li.uid, 1), onRemove: () => this.removeListItem(li.uid), onCopy: () => this.copyListItem(li.uid) })),
      }) : null,
      setListName: this.setListName, listToConfirm: this.listToConfirm, listToRec: () => this.listToConfirm('end'), listToPlan: () => this.listToConfirm('start'), saveListTemplate: this.saveListTemplate, tplAsk: st.tplAsk || null, tplWrite: this.tplWrite, tplAskClose: this.tplAskClose,
      startListRun: () => { const pl = st.pickList; if (pl.items.length) this.startRun(pl.items, (pl.name || '').trim(), true); },
      run: st.run ? (() => { try { return this.runVals(); } catch (e) { console.warn('[kamepace] run', e); return null; } })() : null, isPickScreen: st.screen === 'record' && !st.searchStep && !st.catId, isRun: st.screen === 'run' && !!st.run, goRun: this.goRun, runToggle: this.runToggle, runLap: this.runLap, runSelect: this.runSelect, runMove: this.runMove, runRemove: this.runRemove, runFinish: this.runFinish, runDiscard: this.runDiscard, runRename: this.runRename, setRunAlarm: this.setRunAlarm,
      runAlarm: st.runAlarm, closeRunAlarm: this.closeRunAlarm, runAlarmNext: this.runAlarmNext, setPomo: this.setPomo, pomoNext: this.pomoNext,
      exitRun: () => this.set({ screen: 'record', runAdd: false }), minimizeRun: () => { const back = this._runFrom || 'home'; this._runFrom = null; if (back === 'shaka') { this.set({ runAdd: false }); this.goShaka(); } else this.set({ screen: 'home', runAdd: false }); }, goRunAdd: this.goRunAdd, runAdd: !!st.runAdd && !!st.run,
      pickCats, pickCatId: st.catId,
      // 行動の編集で選べるカテゴリ（まとめて入力・体調は除く。非表示のカテゴリは名前のあとに印）
      pickCatChoices: this.allCats().filter(c => !PICK_REMOVED_CATS.includes(c.id)).map(c => ({ id: c.id, name: c.name, hidden: (st.hiddenCats || []).includes(c.id) })), pickShowHidden: !!st.pickShowHidden, togglePickHidden: () => this.set({ pickShowHidden: !st.pickShowHidden }), pickMem: (this._pickMem = this._pickMem || {}), openCatAdd: this.openCatAdd,
      pickDateText: (() => { const d = strToDate(st.recordDate || this.homeDateStr()); return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'; })(),
      subItems, subName: activeCat ? activeCat.name : '', subIcon: activeCat ? activeCat.icon : 'category', subColor: activeCat ? activeCat.color : '#8a8a82',
      degreeOpen: !!st.degreeItem,
      degreeName: degItem ? degItem.name : '', degreeIcon: degItem ? degItem.icon : '', degreeColor: degCat ? degCat.color : '#4fa88a',
      degreeQuestion: degItem && degItem.degLabels ? (degItem.degLabels[0] + ' / ' + degItem.degLabels[1] + '？') : '程度',
      degreePaceText: degItem ? ((degItem.fh >= 0 ? '+' + degItem.fh : degItem.fh) + ' /h → ' + (degFh >= 0 ? '+' + Math.round(degFh * 0.5) : Math.round(degFh * 0.5))) : '',
      degBorderLo: degOn(0) ? '2px solid #1b1b18' : '1.5px solid #e4e1d8', degBgLo: degOn(0) ? '#fbfdf0' : '#fff', degWeightLo: degOn(0) ? '900' : '700',
      degBorderMid: degOn(1) ? '2px solid #1b1b18' : '1.5px solid #e4e1d8', degBgMid: degOn(1) ? '#fbfdf0' : '#fff', degWeightMid: degOn(1) ? '900' : '700',
      degBorderHi: degOn(2) ? '2px solid #1b1b18' : '1.5px solid #e4e1d8', degBgHi: degOn(2) ? '#fbfdf0' : '#fff', degWeightHi: degOn(2) ? '900' : '700',
      degLo: () => this.setDegree(0), degMid: () => this.setDegree(1), degHi: () => this.setDegree(2),
      closeDegree: this.closeDegree, confirmDegree: this.confirmDegree,
      backToCats: this.backToCats,
      catAddOpen: !!st.catAddOpen, newCatName: st.newCatName || '', catIconChoices,
      newCatGlyph: st.newCatGlyph || '⭐', pickCatGlyph: this.pickCatGlyph,
      openCatAdd: this.openCatAdd, closeCatAdd: this.closeCatAdd, onCatName: this.onCatName, addCat: this.addCat,
      actAddOpen: !!st.actAddOpen, actSrcChoices, actBodyOpts, actMindOpts, actEstText, actIsRecover,
      actSrcFat: this.srcFatText(actCalc), actManual: st.actManual || null,
      toggleActManual: () => this.set({ actManual: st.actManual ? null : { b: String(actCalc ? actCalc.srcB : 0), m: String(actCalc ? actCalc.srcM : 0) } }),
      setActManual: (k, val) => this.set({ actManual: { ...(st.actManual || {}), [k]: val } }),
      actGlyph: st.actGlyph, actStdGlyph, pickActGlyph: this.pickActGlyph,
      actSrcName: actCalc ? actCalc.src.name : '', actName: st.actName || '',
      openActAdd: this.openActAdd, closeActAdd: this.closeActAdd, onActName: this.onActName, addAction: this.addAction,
      recordSlotName: activeSlot.name, recordSlotEmoji: activeSlot.emoji,
      slotMenuOpen: !!st.slotMenuOpen, toggleSlotMenu: this.toggleSlotMenu,
      slotOptions: SLOTS.map(s => ({ id: s.id, emoji: s.emoji, name: s.name, active: s.id === (st.slotId || this.slotNow()), bg: s.id === (st.slotId || this.slotNow()) ? '#fbfdf0' : '#fff', onPick: () => this.pickSlot(s.id) })),
      // 入口/カテゴリのカートバー。確認→戻るで入口に戻った時は確認カート(searchCart)の内容で表示し、確認へ直帰できる
      showCart: count > 0 || (!st.searchStep && scCount > 0),
      cartMeta: count > 0
        ? count + '件 · ' + this.fmtMin(items.reduce((a, t) => a + (t.defMin || 30), 0) + (scCount ? (st.searchTotalMin || 0) : 0))
        : scCount + '件 · ' + this.fmtMin(st.searchTotalMin || totalMin),
      cartFatText: count > 0
        ? ((cartFat + searchTotalFat) >= 0 ? '+' + (cartFat + searchTotalFat) : '' + (cartFat + searchTotalFat))
        : (searchTotalFat >= 0 ? '+' + searchTotalFat : '' + searchTotalFat),
      goHome: this.goHome, goShaka: this.goShaka, goMypage: this.goMypage, goSleep: this.goSleep,
      moodOpen: !!st.moodOpen, openMood: this.openMood, closeMood: this.closeMood, commitMood: this.commitMood,
      recNote: st.recNote || '', setRecNote: (t) => this.set({ recNote: t }),
      frameAutoName: st.framePlan || '', frameAuto: !!st.frameAuto, toggleFrameAuto: () => this.set({ frameAuto: !st.frameAuto }),
      recTitle: st.recTitle || '', setRecTitle: (t) => this.set({ recTitle: t }), recTitleAuto, recGlyph: scTop ? scTop.glyph : '📝',
      moodNote: st.moodNote || '', onMoodNote: this.onMoodNote,
      moodChoices: MOODS.map(m => ({ id: m.id, glyph: m.glyph, name: m.name, kind: m.kind, axis: m.axis || 'mind', on: st.moodId === m.id, onPick: () => this.pickMood(m.id) })),
      moodStrengths: MOOD_STRENGTHS.map(x => ({ key: x.key, label: x.label, on: st.moodStrength === x.key, onPick: () => this.pickMoodStrength(x.key) })),
      buffRowsBody: this.buffRows('body'), buffRowsMind: this.buffRows('mind'), buffRowsSym: this.buffRows('sym'), buffRowsOther: this.buffRows('other'), buffTouched: !!st.buffTouched,
      moodCanSave: !!st.moodId || !!st.moodSym || (st.tweetSyms || []).length > 0 || !!(st.moodNote || '').trim() || st.moodCond != null || st.moodMind != null || !!String(st.moodTemp || '').trim(),
      moodFace: st.moodFace || '🙂', moodFaces: ['😆', '🙂', '😐', '😟', '😫'].map(g => ({ g, on: (st.moodFace || '🙂') === g, onPick: () => this.set({ moodFace: g }) })),
      moodIcon: (MOODS.find(m => m.id === st.moodId) || {}).glyph || (() => { const ids = (st.tweetSyms || []).filter(id => this.buffEntries().some(x => x.id === id)); const b = ids.length && BUFFS.find(x => x.id === ids[ids.length - 1]); return b ? b.glyph : null; })() || st.moodFace || '🙂',
      // 体調・症状（行動選択から外して、つぶやきで記録する）
      moodSyms: st.moodOpen ? ((CATS.find(c => c.id === 'health') || { items: [] }).items.filter(t => !this.profileExcl().has(normTitle(t.name))).map(t => ({ id: t.id, glyph: t.glyph, name: t.name, on: st.moodSym === t.id, onPick: () => this.set({ moodSym: st.moodSym === t.id ? null : t.id }) }))) : [],
      moodSymLv: st.moodSymLv != null ? st.moodSymLv : 1, moodSymLvs: ['軽い', 'ふつう', '強い'].map((l, i) => ({ label: l, on: (st.moodSymLv != null ? st.moodSymLv : 1) === i, onPick: () => this.set({ moodSymLv: i }) })), moodSymPicked: !!st.moodSym,
      moodCond: st.moodCond, setMoodCond: (n) => this.set({ moodCond: st.moodCond === n ? null : n }),
      moodMind: st.moodMind, setMoodMind: (n) => this.set({ moodMind: st.moodMind === n ? null : n }),
      moodTemp: st.moodTemp || '', setMoodTemp: (t) => this.set({ moodTemp: t }),
      moodAt: st.moodAt || '', setMoodAt: (t) => this.set({ moodAt: t }),
      moodPicked: !!st.moodId || !!st.moodSym || (st.tweetSyms || []).some(id => this.buffEntries().some(x => x.id === id)), moodIdPicked: !!st.moodId,
      /* バフ・デバフ */
      buffOpen: !!st.buffOpen, openBuffs: this.openBuffs, closeBuffs: this.closeBuffs,
      activeBuffGlyphs: this.topBuffGlyph() ? [this.topBuffGlyph()] : [],
      buffChoices: BUFFS.filter(b => (!b.legacy || this.buffEntries().some(x => x.id === b.id)) && !this.profileExcl().has(normTitle(b.name))).map(b => {
        const eff = [];
        if (b.kind === 'debuff') eff.push('1時間に約' + (Math.round(dripRate({ id: b.id }, b, st) * 10) / 10) + '個');
        else {
          if (b.mult.bodyFat) eff.push('体の疲労 ×' + b.mult.bodyFat);
          if (b.mult.mindFat) eff.push('心の疲労 ×' + b.mult.mindFat);
          if (b.mult.bodyRec) eff.push('体の回復 ×' + b.mult.bodyRec);
          if (b.mult.mindRec) eff.push('心の回復 ×' + b.mult.mindRec);
        }
        const insts = this.buffEntries().filter(x => x.id === b.id);
        const pText = (en) => en.until ? `${parseInt(en.until.split('-')[1], 10)}/${parseInt(en.until.split('-')[2], 10)}まで` : 'ずっと';
        const first = insts[0];
        return {
          id: b.id, glyph: b.glyph, name: (first && first.title) || b.name, presetName: b.name,
          desc: first ? `${b.name} ・ ${pText(first)}` : b.desc,
          kind: b.kind, effects: eff,
          on: insts.length > 0, count: insts.length,
          onToggle: () => this.toggleBuff(b.id),
          onEdit: first ? () => this.openBuffCfg(b.id, first.iid) : null,
          onAdd: () => this.addBuffInstance(b.id), // 同じ種類をもう1つ
          // 2個目以降のインスタンス（タイトル・期間・個別削除）
          instances: insts.slice(1).map(en => ({
            iid: en.iid, title: en.title, period: pText(en),
            onEdit: () => this.openBuffCfg(b.id, en.iid),
            onRemove: () => this.removeBuffInstance(en.iid),
          })),
        };
      }),
      goBuffLog: this.goBuffLog,
      goCycle: () => this.openCycle(false),
      cycleStatus: (() => {
        const ph = this.cyclePhase();
        if (!(st.cycle && st.cycle.enabled)) return '未設定';
        if (!ph) return '設定済み';
        return ph.phase === 'period' ? '生理中' : ph.phase === 'pre' ? '生理前' : '通常期';
      })(),
      cycPhaseNow: (() => { const ph = this.cyclePhase(); return ph ? ph.phase : null; })(),
      buffLogActive: this.buffEntries().map(en => {
        const b = BUFFS.find(x => x.id === en.id) || {};
        return { key: en.id + (en.from || ''), glyph: b.glyph, name: en.title || b.name, kind: b.kind,
          period: (en.from ? this.fmtMD(en.from) : '') + ' 〜 ' + (en.until ? this.fmtMD(en.until) : 'ずっと') };
      }),
      buffLogPast: [...(st.buffLog || [])].reverse().map((l, i) => {
        const b = BUFFS.find(x => x.id === l.id) || {};
        return { key: 'log' + i, glyph: b.glyph, name: l.title || b.name, kind: b.kind,
          period: this.fmtMD(l.from) + ' 〜 ' + this.fmtMD(l.end) };
      }),
      // 症状デバフ（プリセット外・動的）を BuffSheet 上部に表示
      activeSymptomBuffs: this.buffEntries().filter(en => en.symptom).map(en => ({
        id: en.id, glyph: en.glyph, name: en.title,
        level: ['軽い', 'ふつう', '強い'][en.level != null ? en.level : 1],
        onRemove: () => this.buffCheckEnd(en.id),
      })),
      // 翌朝の継続確認
      buffCheckOpen: !!st.buffCheckOpen,
      buffCheckRows: this.buffEntries().map(en => {
        const b = BUFFS.find(x => x.id === en.id) || {};
        return { id: en.id, glyph: en.glyph || b.glyph, name: en.title || b.name, kind: en.symptom ? 'debuff' : b.kind, onEnd: () => this.buffCheckEnd(en.id) };
      }),
      finishBuffCheck: this.finishBuffCheck,
      symAdjustOpen: !!st.symAdjust,
      symAdjustName: st.symAdjust ? st.symAdjust.name : '',
      symAdjustLevel: st.symAdjust ? ['軽い', 'ふつう', '強い'][st.symAdjust.level] : '',
      applySymAdjust: this.applySymAdjust, dismissSymAdjust: this.dismissSymAdjust,
      buffCfgOpen: !!st.buffCfgId,
      buffCfgGlyph: st.buffCfgId ? (BUFFS.find(b => b.id === st.buffCfgId) || {}).glyph : '',
      buffCfgPreset: st.buffCfgId ? (BUFFS.find(b => b.id === st.buffCfgId) || {}).name : '',
      buffCfgTitle: st.buffCfgTitle || '', onBuffCfgTitle: this.onBuffCfgTitle,
      buffCfgPeriods: this.BUFF_PERIODS.map(pp => ({ key: pp.key, label: pp.label, on: st.buffCfgKey === pp.key, onPick: () => this.pickBuffCfgKey(pp.key) })),
      saveBuffCfg: this.saveBuffCfg, closeBuffCfg: this.closeBuffCfg,
      goConfirm: (count === 0 && scCount > 0) ? this.goSearchConfirm : this.goConfirm,
      toggleTemplateToast: this.toggleTemplateToast, shake: this.shake,
      shakaDate: st.dayOffset === 0 ? formatDateShort(todayStr()) : formatDateShort(viewDateStr),
      clockHm: st.clockHm || this.tsToHm(Date.now()), // 大きい時計は常に現在時刻
      // 時計の下に、いまやっている行動を出す（予測バーを開いている間は、スライダーの時刻にやっていた/やっている/やる予定の行動）
      // 実行中の行動も時計の下に出す（今日だけ。起床／就寝の記録の途中では出さない。予測バーを開いているあいだは、スライダーが始めてから いままでのときだけ）
      runOnShaka: this._runNow(st) != null,
      predictActs: (this.isShakaView(st) && (st.dayOffset === 0 || st.predictOpen)) ? (() => {
        const T = st.predictOpen ? (st.predictT || Date.now()) : Date.now(); // 予測を開いていなければ「いま」
        // 表示は「予定名 - 絵文字 行動名 開始–終了」。Googleカレンダーなどの予定（枠）に行動を入れたときは、
        // 予定名を頭に付けて1行にまとめ、行動が入った枠そのもの（行動待ちの空枠）は重複するので出さない。
        const all = this._timedToday(viewDateStr);
        const planHasActs = new Set(all.filter(x => x.e.plan && x.e.plan !== x.e.title && !x.e.needsSetup).map(x => x.e.plan));
        const rn = this._runNow(st); // 同じ名前の予定は、実行中のほうだけ出す
        return all.filter(x => x.a <= T && T < x.b)
          .filter(x => !rn || normTitle(x.e.title) !== normTitle(rn))
          .filter(x => !(x.e.needsSetup && !x.e.delta && planHasActs.has(x.e.plan)))
          .map(x => ({ plan: (x.e.plan && x.e.plan !== x.e.title) ? x.e.plan : '', glyph: x.e.needsSetup && !x.e.delta ? '📅' : entryGlyph(x.e), title: x.e.title, from: x.e.from, to: x.e.to }));
      })() : [],
      prevDay: this.prevDay, nextDay: this.nextDay,
      prevColor: st.dayOffset <= this._dayRange.min ? '#d8d5cb' : '#55554e',
      nextColor: st.dayOffset >= this._dayRange.max ? '#d8d5cb' : '#55554e',
      showToast: !!st.toast, toastText: st.toast || '', toast: (t) => this.toast(t),
      /* auth / mypage */
      user: st.user,
      authOpen: st.authOpen, authEmail: st.authEmail, authPass: st.authPass, authErr: st.authErr, authBusy: st.authBusy,
      openAuth: this.openAuth, closeAuth: this.closeAuth,
      onAuthEmail: this.onAuthEmail, onAuthPass: this.onAuthPass, onAuthCode: this.onAuthCode, authCode: st.authCode || '', authMode: st.authMode || 'email', setAuthMode: this.setAuthMode, doLoginCode: this.doLoginCode,
      doLoginGoogle: this.doLoginGoogle, doLoginEmail: this.doLoginEmail, doSignupEmail: this.doSignupEmail,
      doLogout: this.doLogout, doCalendarSync: this.doCalendarSync,
    };
  }

  /* アラーム・タイマーが鳴ったとき（どの画面でも。PC の横画面では実行中の画面の中に） */
  renderRunAlarm(v) {
    if (!v.runAlarm) return null;
    return (
          <div style={{ position: 'absolute', inset: 0, zIndex: 20, background: 'rgba(27,27,24,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px' }}>
            <div style={{ width: '100%', background: '#fff', borderRadius: 22, padding: '20px 20px 18px', textAlign: 'center', boxShadow: '0 24px 60px rgba(27,27,24,.35)' }}>
              <div style={{ fontFamily: 'Material Symbols Rounded', fontVariationSettings: "'FILL' 1", fontSize: 40, color: '#1b1b18', lineHeight: 1 }}>alarm</div>
              <div style={{ fontSize: 16, fontWeight: 900, marginTop: 8 }}>{v.runAlarm.title}</div>
              <div style={{ fontSize: 13, color: '#55554e', marginTop: 6, lineHeight: 1.6 }}>{v.runAlarm.msg}</div>
              <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                <button onClick={v.closeRunAlarm} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: '#55554e', fontWeight: 800, fontSize: 14, padding: '12px 0', cursor: 'pointer' }}>OK</button>
                {v.runAlarm.next && <button onClick={v.runAlarmNext} style={{ flex: 1.4, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 900, fontSize: 14, padding: '12px 0', cursor: 'pointer' }}>{v.runAlarm.nextLabel || '次へ'}</button>}
              </div>
            </div>
          </div>
        );
  }
  /* 画面の上に重ねるもの（チュートリアル・確認・トースト・アラームなど）。ふつうの画面と机の画面で共通 */
  renderModals(v, st0) {
    return (<>
        {st0.coinToast && (
          <div style={{ position: 'absolute', left: 16, right: 16, bottom: 88, zIndex: 12, display: 'flex', alignItems: 'center', gap: 10, background: '#1b1b18', color: '#fff', borderRadius: 14, padding: '12px 16px', fontSize: 13.5, fontWeight: 800, boxShadow: '0 10px 24px rgba(27,27,24,.3)', animation: 'pop .25s ease' }}><CoinIcon size={24} />{st0.coinToast}</div>
        )}
        {st0.giftOpen && <GiftPopup onClose={() => this.set({ giftOpen: false })} />}
        {v.tutorial > 0 && <Tutorial v={v} />}
        {v.symAdjustOpen && (
          <div style={{ position: 'absolute', inset: 0, zIndex: 11, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 18px' }}>
            <div style={{ width: '100%', background: '#fff', borderRadius: 22, padding: '18px 20px 20px', boxShadow: '0 24px 60px rgba(27,27,24,.35)' }}>
              <div style={{ fontSize: 15, fontWeight: 900, textAlign: 'center' }}>デバフの強さも合わせる？</div>
              <div style={{ fontSize: 12.5, color: '#55554e', textAlign: 'center', marginTop: 10, lineHeight: 1.7 }}>「{v.symAdjustName}」のつらさを<b>{v.symAdjustLevel}</b>に変えました。<br />いまの調子のデバフも同じ強さにしますか？</div>
              <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
                <button onClick={v.dismissSymAdjust} style={{ flex: 1, border: '2px solid #e4e1d8', borderRadius: 13, background: '#fff', color: '#55554e', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>そのまま</button>
                <button onClick={v.applySymAdjust} style={{ flex: 1.5, border: 'none', borderRadius: 13, background: '#c4f000', color: '#2f3a00', fontWeight: 700, fontSize: 14, padding: '14px 0', cursor: 'pointer' }}>合わせる</button>
              </div>
            </div>
          </div>
        )}
        {st0.taskTrashAsk && (
          <div onClick={() => this.taskTrashChoose(null)} style={{ position: 'absolute', inset: 0, zIndex: 20, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px' }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 320, background: '#fff', borderRadius: 18, padding: '18px 16px 14px', boxShadow: '0 12px 32px rgba(27,27,24,.25)' }}>
              <div style={{ fontSize: 15, fontWeight: 900, marginBottom: 4 }}>タスクの記録を消す</div>
              <div style={{ fontSize: 13, color: '#55554e', marginBottom: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{st0.taskTrashAsk.title}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button onClick={() => this.taskTrashChoose('undo')} style={{ border: 'none', borderRadius: 12, background: '#1b1b18', color: '#fff', fontSize: 14, fontWeight: 800, padding: '11px 0', cursor: 'pointer', fontFamily: 'inherit' }}>未完了に戻す</button>
                <button onClick={() => this.taskTrashChoose('delete')} style={{ border: 'none', borderRadius: 12, background: '#fdeef0', color: '#c0395e', fontSize: 14, fontWeight: 800, padding: '11px 0', cursor: 'pointer', fontFamily: 'inherit' }}>削除</button>
                <button onClick={() => this.taskTrashChoose(null)} style={{ border: '1.5px solid #e4e1d8', borderRadius: 12, background: '#fff', color: '#55554e', fontSize: 13.5, fontWeight: 800, padding: '9px 0', cursor: 'pointer', fontFamily: 'inherit' }}>やめる</button>
              </div>
            </div>
          </div>
        )}
        {v.showToast && (
          <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 88, zIndex: 9, background: '#1b1b18', color: '#fff', borderRadius: 999, padding: '11px 20px', fontSize: 12.5, fontWeight: 700, boxShadow: '0 10px 24px rgba(27,27,24,.3)', whiteSpace: 'nowrap', animation: 'pop .25s ease' }}>{v.toastText}</div>
        )}
        {/* いこいさんの編集マーク: つないだ文のとき、どの部分を編集するか選ぶ */}
        {st0.ikoiPick && (
          <div onClick={() => this.set({ ikoiPick: null })} style={{ position: 'absolute', inset: 0, zIndex: 20, background: 'rgba(27,27,24,.45)', display: 'flex', alignItems: 'flex-end' }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', background: '#fff', borderRadius: '22px 22px 0 0', padding: '16px 16px calc(18px + env(safe-area-inset-bottom))' }}>
              <div style={{ fontSize: 15, fontWeight: 900, marginBottom: 10 }}>どのセリフを編集しますか？</div>
              {st0.ikoiPick.map((m, i) => (
                <button key={i} onClick={() => this.openIkoiAt(m)} style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', borderRadius: 12, background: '#f7f4ec', padding: '11px 12px', marginBottom: 8, fontSize: 13.5, lineHeight: 1.6, color: '#1b1b18', cursor: 'pointer', fontFamily: 'inherit' }}>{m.t}</button>
              ))}
            </div>
          </div>
        )}
        {!v.desk && this.renderRunAlarm(v)}
    </>);
  }
  /* PC の横画面（机）: 本棚・行動選択・実行中・ホーム・シャカを横に並べる。マイページなどは ☰ から、上に重ねて出す */
  renderDesk(v, st0) {
    const over = !v.deskBase; // 横に並べない画面（マイページ・起床/就寝の記録・週間レポートなど）
    const railTop = (<>
      <button onClick={v.toggleDeskMenu} aria-label="メニュー" className="desk-burger"><span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 26, color: '#1b1b18' }}>{v.deskMenu ? 'close' : 'menu'}</span></button>
      {v.deskMenu && <>
        <div onClick={v.toggleDeskMenu} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
        <div className="desk-menu">
          <button onClick={() => { this.set({ deskMenu: false }); v.goMypage(); }}><span style={{ fontFamily: 'Material Symbols Rounded', fontSize: 20 }}>person</span>マイページ</button>
        </div>
      </>}
    </>);
    const cols = [
      { key: 'book', label: '本棚', icon: 'auto_stories', avail: true, node: <Bookshelf v={v} /> },
      { key: 'record', label: '行動選択', icon: 'edit_note', avail: v.isRecord, node: v.isRecord ? <Record v={v} /> : null, style: { background: '#fff' } },
      { key: 'run', label: '実行中', icon: 'timer', avail: !!v.run, node: v.run ? <Run v={{ ...v, isRun: true }} /> : null },
      { key: 'home', label: 'ホーム', icon: 'home', avail: true, node: <Home v={v} /> },
      { key: 'shaka', label: 'シャカ', icon: 'blur_on', avail: true, node: <Shaka v={v} /> },
    ];
    return (<>
      <Desk cols={cols} railTop={railTop} runAlarm={this.renderRunAlarm(v)} />
      {over && (
        <div className="desk-over" onClick={() => { if (v.isMypage) v.goHome(); }}>
          <div className="desk-panel" onClick={(e) => e.stopPropagation()}>
            {v.isWake1 && <WakeCheck v={v} />}
            {v.isWake2 && <WakeReview v={v} />}
            {v.isWake3 && <WakePlan v={v} />}
            {v.isBed1 && <BedCheck v={v} />}
            {v.isBed2 && <BedReview v={v} />}
            {v.isCollect && <Collect v={v} />}
            {v.isMypage && <MyPage v={v} />}
            {v.isIkoiEdit && <IkoiEdit key={Ikoi.getChara()} v={v} />}
            {v.isResearchAdmin && <ResearchAdmin v={v} />}
            {v.isTrash && <Trash v={v} />}
            {v.isBuffLog && <BuffLog v={v} />}
            {v.isSlotTimes && <SlotTimes v={v} />}
            {v.isCatsManage && <CatsManage v={v} />}
            {v.isTemplates && <Templates v={v} />}
            {v.isSensitivity && <Sensitivity v={v} />}
            {v.isHelp && <Help v={v} />}
            {v.isWeekReport && v.weekReport && <WeekReport v={v} />}
            {v.isCrane && <Crane onBack={v.goHome} onRecord={v.openRecordNow} />}
          </div>
        </div>
      )}
      {this.renderModals(v, st0)}
      <RunPip v={v} />
    </>);
  }
  render() {
    const v = this.renderVals(), st0 = this.state;
    this._dogLine = v.desk ? v.homeComment : ''; // 机の画面: シャカのやるきーぬがしゃべる
    return (
      <div className="app-screen" ref={this._screenRef} style={{ background: v.screenBg, ...(v.isBookshelf ? { maxWidth: 'none' } : null) }}>
        {/* status bar spacer（本棚の横向きでは詰める＝下の kame-book-land ルール） */}
        <div className={'app-status-spacer' + (v.showCats || v.isRun ? ' tight' : '')} style={{ flex: '0 0 auto', zIndex: 5 }} />
        {v.isOnboard && <Onboard v={v} />}
        {v.isCycle && <Cycle v={v} />}
        {!v.isOnboard && v.desk && this.renderDesk(v, st0)}
        {!v.isOnboard && !v.desk && <>
        {v.foldSplit ? <>
          {/* 縦に折っている時: 折り目より上にシャカ、下にタイムライン */}
          <div ref={this._shakaPaneRef} style={{ position: 'relative', flex: '0 0 auto', height: 'calc(' + v.flip.foldTop + 'px - env(safe-area-inset-top))', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}><Shaka v={v} /></div>
          <div style={{ flex: '0 0 auto', height: Math.max(0, v.flip.foldBottom - v.flip.foldTop), background: '#f7f4ec' }} />
          <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}><Home v={v} /></div>
        </> : <>
          {v.isHome && <Home v={v} />}
          {v.isShaka && <Shaka v={v} />}
        </>}
        {v.isRecord && <Record v={v} />}
        {v.isWake1 && <WakeCheck v={v} />}
        {v.isWake2 && <WakeReview v={v} />}
        {v.isWake3 && <WakePlan v={v} />}
        {v.isBed1 && <BedCheck v={v} />}
        {v.isBed2 && <BedReview v={v} />}
        {v.isCollect && <Collect v={v} />}
        {v.isMypage && <MyPage v={v} />}
        {v.isIkoiEdit && <IkoiEdit key={Ikoi.getChara()} v={v} />}
        {v.isResearchAdmin && <ResearchAdmin v={v} />}
        {v.isRun && <Run v={v} />}
        {v.isTrash && <Trash v={v} />}
        {v.isBuffLog && <BuffLog v={v} />}
        {v.isSlotTimes && <SlotTimes v={v} />}
        {v.isCatsManage && <CatsManage v={v} />}
        {v.isTemplates && <Templates v={v} />}
        {v.isSensitivity && <Sensitivity v={v} />}
        {v.isHelp && <Help v={v} />}
        {v.isBookshelf && <Bookshelf v={v} />}
        {v.isIpadTest && <IpadTest v={v} />}
        {v.isWeekReport && v.weekReport && <WeekReport v={v} />}
        {v.isCrane && <Crane onBack={v.goHome} onRecord={v.openRecordNow} />}
        {this.renderModals(v, st0)}
        {/* 実施中のバー（ホーム・行動選択画面の下） */}
        {v.run && !v.isRun && (v.isHome || v.isPickScreen) && <MiniRun v={v} />}
        {/* 実行中のピクチャーインピクチャ（開いていないときは何も出さない） */}
        <RunPip v={v} />
        {!v.isBookshelf && !v.isWake && !v.isBed && !v.isIkoiEdit && !v.isResearchAdmin && !v.isWeekReport && !v.isIpadTest && !v.isCrane && <Nav v={v} />}
        {/* Z Flip のサブディスプレイ: ナビのない画面でも、カメラにかかる下の帯は空けておく */}
        {/* Z Flip のサブディスプレイ: ナビは右端に縦（アイコンだけ・下の帯の上まで） */}
        {v.coverNav && (v.isBookshelf || !(v.isWake || v.isBed || v.isIkoiEdit || v.isResearchAdmin || v.isWeekReport || v.isIpadTest)) && <CoverRail v={v} />}
        {v.coverNav && !v.isBookshelf && (v.isWake || v.isBed || v.isIkoiEdit || v.isResearchAdmin || v.isWeekReport) && <div style={{ flex: '0 0 auto', height: v.coverNav.navH }} />}
        </>}
        {!v.isOnboard && !st0.tutorial && <Install />}
      </div>
    );
  }
}
