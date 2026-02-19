/* =========================
   勉強タスクシステム（完全版）
   - NOW→タスク終了の残り時間
   - 移動: 60/30/30x2/なし
   - 時刻は時計型（2回目30分のみ選択式）
   - 2回目30分: 17:00-21:30 の 00/15/30（45なし）
   - 月水金/火木テンプレ + 編集可能
   ========================= */

const LS_KEYS = {
  settings: "study_planner_settings_v4",
  tasks: "study_planner_tasks_v4",
  templates: "study_planner_templates_v4",
};

const $ = (id) => document.getElementById(id);

const els = {
  templateSelect: $("templateSelect"),
  editTemplateBtn: $("editTemplateBtn"),
  resetTemplateBtn: $("resetTemplateBtn"),
  startTime: $("startTime"),
  nowBtn: $("nowBtn"),
  hardEndTime: $("hardEndTime"),
  useTemplateEndBtn: $("useTemplateEndBtn"),
  blockMinutes: $("blockMinutes"),
  breakMinutes: $("breakMinutes"),

  commuteMode: $("commuteMode"),
  commute1Start: $("commute1Start"),
  commute2Wrap: $("commute2Wrap"),
  commute2Start: $("commute2Start"),

  generateBtn: $("generateBtn"),
  copyBtn: $("copyBtn"),

  addTaskBtn: $("addTaskBtn"),
  clearTasksBtn: $("clearTasksBtn"),
  tasksTbody: $("tasksTbody"),
  minsPerPage: $("minsPerPage"),

  overflow: $("overflow"),
  timeline: $("timeline"),
  countdown: $("countdown"),
  taskEndLabel: $("taskEndLabel"),
  summaryPill: $("summaryPill"),
  freePill: $("freePill"),

  tplDialog: $("tplDialog"),
  tplTbody: $("tplTbody"),
  tplAddBtn: $("tplAddBtn"),
  tplSaveBtn: $("tplSaveBtn"),
};

function pad2(n){ return String(n).padStart(2,"0"); }
function toHHMM(mins){
  const h = Math.floor(mins/60);
  const m = mins%60;
  return `${pad2(h)}:${pad2(m)}`;
}
function parseHHMM(s){
  if(!s || typeof s !== "string") return null;
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if(!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if(hh<0 || hh>23 || mm<0 || mm>59) return null;
  return hh*60 + mm;
}
function clamp(n, a, b){ return Math.max(a, Math.min(b, n)); }

function nowMinutes(){
  const d = new Date();
  return d.getHours()*60 + d.getMinutes();
}
function todayISO(){
  const d = new Date();
  const y = d.getFullYear();
  const m = pad2(d.getMonth()+1);
  const day = pad2(d.getDate());
  return `${y}-${m}-${day}`;
}

const DEFAULT_TEMPLATES = {
  mwf: {
    name: "月水金（授業+部活）",
    dayEnd: "23:30",
    fixed: [
      { title: "授業", start: "08:30", end: "16:00", kind: "fixed" },
      { title: "部活", start: "16:10", end: "18:30", kind: "fixed" },
      { title: "夕食", start: "19:10", end: "19:40", kind: "fixed" },
      { title: "風呂", start: "21:00", end: "21:30", kind: "fixed" },
    ]
  },
  tth: {
    name: "火木（授業のみ）",
    dayEnd: "23:30",
    fixed: [
      { title: "授業", start: "08:30", end: "16:00", kind: "fixed" },
      { title: "夕食", start: "18:30", end: "19:00", kind: "fixed" },
      { title: "風呂", start: "21:00", end: "21:30", kind: "fixed" },
    ]
  },
  weekend: {
    name: "土日（自由）",
    dayEnd: "23:30",
    fixed: [
      { title: "食事", start: "12:00", end: "12:30", kind: "fixed" },
      { title: "食事", start: "19:00", end: "19:30", kind: "fixed" },
    ]
  }
};

function loadTemplates(){
  try{
    const raw = localStorage.getItem(LS_KEYS.templates);
    if(!raw) return structuredClone(DEFAULT_TEMPLATES);
    const obj = JSON.parse(raw);
    // ざっくり補正
    for(const k of Object.keys(DEFAULT_TEMPLATES)){
      if(!obj[k]) obj[k] = structuredClone(DEFAULT_TEMPLATES[k]);
      if(!obj[k].fixed) obj[k].fixed = structuredClone(DEFAULT_TEMPLATES[k].fixed);
      if(!obj[k].dayEnd) obj[k].dayEnd = DEFAULT_TEMPLATES[k].dayEnd;
      if(!obj[k].name) obj[k].name = DEFAULT_TEMPLATES[k].name;
    }
    return obj;
  }catch{
    return structuredClone(DEFAULT_TEMPLATES);
  }
}
function saveTemplates(templates){
  localStorage.setItem(LS_KEYS.templates, JSON.stringify(templates));
}

function loadSettings(){
  const def = {
    templateKey: "mwf",
    startTime: "",          // empty => use now
    hardEndTime: "",        // empty => template dayEnd
    blockMinutes: 20,
    breakMinutes: 5,
    commuteMode: "none",
    commute1Start: "",
    // 指定: 月水金は2回目開始が空欄が正しい
    commute2Start: "",
    minsPerPage: 2,
  };
  try{
    const raw = localStorage.getItem(LS_KEYS.settings);
    if(!raw) return def;
    const obj = JSON.parse(raw);
    return { ...def, ...obj };
  }catch{
    return def;
  }
}
function saveSettings(s){
  localStorage.setItem(LS_KEYS.settings, JSON.stringify(s));
}

function loadTasks(){
  try{
    const raw = localStorage.getItem(LS_KEYS.tasks);
    if(!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  }catch{
    return [];
  }
}
function saveTasks(tasks){
  localStorage.setItem(LS_KEYS.tasks, JSON.stringify(tasks));
}

/* ========= 2回目30分の候補（17:00〜21:30 / 00,15,30） ========= */
function fillCommute2Options(){
  const sel = els.commute2Start;
  // 先頭の（未設定）以外を消す
  while(sel.options.length > 1) sel.remove(1);

  const start = 17*60;
  const end = 21*60 + 30;
  for(let t = start; t <= end; t += 15){
    const mm = t % 60;
    if(mm === 45) continue; // 45分は除外
    const opt = document.createElement("option");
    opt.value = toHHMM(t);
    opt.textContent = toHHMM(t);
    sel.appendChild(opt);
  }
}

/* ========= UI: タスク行 ========= */
function parseMinutesAndPriority(text){
  // 例: "60@1" => {minutes:60, priority:1}
  // "45" => minutes 45, priority 3(標準)
  const s = (text ?? "").trim();
  if(!s) return { minutes: null, priority: 3 };

  const m = s.match(/^(\d+)\s*(?:@\s*(\d+))?$/);
  if(!m) return { minutes: null, priority: 3 };

  const minutes = Number(m[1]);
  const priority = m[2] ? Number(m[2]) : 3;
  return {
    minutes: Number.isFinite(minutes) ? minutes : null,
    priority: Number.isFinite(priority) ? clamp(priority,1,9) : 3
  };
}

function addTaskRow(task){
  const tr = document.createElement("tr");

  const tdSub = document.createElement("td");
  const tdTitle = document.createElement("td");
  const tdP1 = document.createElement("td");
  const tdP2 = document.createElement("td");
  const tdMP = document.createElement("td");
  const tdDel = document.createElement("td");

  const sub = document.createElement("input");
  sub.placeholder = "例: 数学";
  sub.value = task.subject ?? "";

  const title = document.createElement("input");
  title.placeholder = "例: 青チャート p.120-130";
  title.value = task.title ?? "";

  const p1 = document.createElement("input");
  p1.type = "number";
  p1.placeholder = "開始";
  p1.value = task.pageStart ?? "";

  const p2 = document.createElement("input");
  p2.type = "number";
  p2.placeholder = "終了";
  p2.value = task.pageEnd ?? "";

  const mp = document.createElement("input");
  mp.placeholder = "例: 60@1";
  mp.value = task.minutesPriority ?? "";

  const del = document.createElement("button");
  del.className = "iconBtn";
  del.type = "button";
  del.textContent = "×";
  del.title = "削除";

  tdSub.appendChild(sub);
  tdTitle.appendChild(title);
  tdP1.appendChild(p1);
  tdP2.appendChild(p2);
  tdMP.appendChild(mp);
  tdDel.appendChild(del);

  tr.appendChild(tdSub);
  tr.appendChild(tdTitle);
  tr.appendChild(tdP1);
  tr.appendChild(tdP2);
  tr.appendChild(tdMP);
  tr.appendChild(tdDel);

  // change handlers
  const onChange = () => {
    syncTasksFromTable();
    autoSave();
  };
  [sub,title,p1,p2,mp].forEach(inp => inp.addEventListener("input", onChange));
  del.addEventListener("click", () => {
    tr.remove();
    syncTasksFromTable();
    autoSave();
  });

  els.tasksTbody.appendChild(tr);
}

function renderTasks(tasks){
  els.tasksTbody.innerHTML = "";
  for(const t of tasks){
    addTaskRow(t);
  }
}

function syncTasksFromTable(){
  const rows = Array.from(els.tasksTbody.querySelectorAll("tr"));
  const tasks = rows.map(r => {
    const inputs = r.querySelectorAll("input");
    const [sub,title,p1,p2,mp] = inputs;
    return {
      subject: sub.value.trim(),
      title: title.value.trim(),
      pageStart: p1.value ? Number(p1.value) : "",
      pageEnd: p2.value ? Number(p2.value) : "",
      minutesPriority: mp.value.trim(),
    };
  }).filter(t => (t.subject || t.title || t.pageStart !== "" || t.pageEnd !== "" || t.minutesPriority));

  state.tasks = tasks;
  saveTasks(state.tasks);
}

function autoSave(){
  const s = collectSettingsFromUI();
  saveSettings(s);
}

/* ========= テンプレ編集 ========= */
function renderTemplateEditor(){
  const key = els.templateSelect.value;
  const tpl = state.templates[key];

  els.tplTbody.innerHTML = "";
  tpl.fixed.forEach((ev, idx) => {
    const tr = document.createElement("tr");

    const tdTitle = document.createElement("td");
    const tdS = document.createElement("td");
    const tdE = document.createElement("td");
    const tdKind = document.createElement("td");
    const tdDel = document.createElement("td");

    const itTitle = document.createElement("input");
    itTitle.value = ev.title ?? "";
    itTitle.placeholder = "例: 授業";

    const itS = document.createElement("input");
    itS.type = "time"; itS.step = "60";
    itS.value = ev.start ?? "08:00";

    const itE = document.createElement("input");
    itE.type = "time"; itE.step = "60";
    itE.value = ev.end ?? "09:00";

    const selKind = document.createElement("select");
    ["fixed","move"].forEach(k => {
      const o = document.createElement("option");
      o.value = k;
      o.textContent = k === "fixed" ? "固定" : "移動";
      selKind.appendChild(o);
    });
    selKind.value = ev.kind ?? "fixed";

    const del = document.createElement("button");
    del.className = "iconBtn";
    del.type = "button";
    del.textContent = "×";
    del.title = "削除";

    tdTitle.appendChild(itTitle);
    tdS.appendChild(itS);
    tdE.appendChild(itE);
    tdKind.appendChild(selKind);
    tdDel.appendChild(del);

    tr.appendChild(tdTitle);
    tr.appendChild(tdS);
    tr.appendChild(tdE);
    tr.appendChild(tdKind);
    tr.appendChild(tdDel);

    del.addEventListener("click", () => {
      tpl.fixed.splice(idx,1);
      renderTemplateEditor();
    });

    [itTitle,itS,itE,selKind].forEach(el => el.addEventListener("input", () => {
      ev.title = itTitle.value;
      ev.start = itS.value;
      ev.end = itE.value;
      ev.kind = selKind.value;
    }));

    els.tplTbody.appendChild(tr);
  });
}

function saveTemplateEditor(){
  // 軽い整列
  const key = els.templateSelect.value;
  const tpl = state.templates[key];

  tpl.fixed = tpl.fixed
    .map(ev => ({
      title: (ev.title ?? "").trim() || "（無題）",
      start: ev.start ?? "08:00",
      end: ev.end ?? "09:00",
      kind: ev.kind === "move" ? "move" : "fixed"
    }))
    .filter(ev => parseHHMM(ev.start)!=null && parseHHMM(ev.end)!=null);

  tpl.fixed.sort((a,b) => parseHHMM(a.start) - parseHHMM(b.start));
  saveTemplates(state.templates);
}

/* ========= 予定生成ロジック ========= */
function normalizeFixedEvents(templateKey, startMin, endMin, commute){
  const tpl = state.templates[templateKey];

  const events = [];

  // テンプレ固定予定
  for(const ev of tpl.fixed){
    const s = parseHHMM(ev.start);
    const e = parseHHMM(ev.end);
    if(s==null || e==null) continue;
    if(e <= startMin || s >= endMin) continue;
    events.push({
      kind: ev.kind === "move" ? "move" : "fixed",
      title: ev.title,
      start: clamp(s, startMin, endMin),
      end: clamp(e, startMin, endMin),
      meta: "テンプレ"
    });
  }

  // 帰りの移動（指定）
  if(commute.mode !== "none"){
    const s1 = parseHHMM(commute.start1);
    if(s1 != null){
      const d1 = commute.mode === "60" ? 60 : 30;
      const e1 = s1 + d1;
      if(e1 > startMin && s1 < endMin){
        events.push({
          kind: "move",
          title: "移動（1）",
          start: clamp(s1, startMin, endMin),
          end: clamp(e1, startMin, endMin),
          meta: "帰り"
        });
      }
      if(commute.mode === "30x2"){
        const s2 = parseHHMM(commute.start2);
        if(s2 != null){
          const e2 = s2 + 30;
          if(e2 > startMin && s2 < endMin){
            events.push({
              kind: "move",
              title: "移動（2）",
              start: clamp(s2, startMin, endMin),
              end: clamp(e2, startMin, endMin),
              meta: "帰り"
            });
          }
        }
      }
    }
  }

  // クリップ & ソート
  const cleaned = events
    .filter(ev => ev.end > ev.start)
    .sort((a,b) => a.start - b.start || a.end - b.end);

  return mergeOverlaps(cleaned);
}

function mergeOverlaps(events){
  if(events.length === 0) return [];
  const out = [];
  let cur = { ...events[0] };
  for(let i=1;i<events.length;i++){
    const ev = events[i];
    if(ev.start <= cur.end){
      // 重なり: 早い方を残しつつ、区間を結合（タイトルは複雑になるので固定側優先）
      cur.end = Math.max(cur.end, ev.end);
      cur.title = cur.title; // keep
      cur.kind = cur.kind;   // keep
      cur.meta = cur.meta;
    }else{
      out.push(cur);
      cur = { ...ev };
    }
  }
  out.push(cur);
  return out;
}

function computeFreeIntervals(startMin, endMin, fixedEvents){
  const free = [];
  let t = startMin;
  for(const ev of fixedEvents){
    if(ev.start > t){
      free.push({ start: t, end: ev.start });
    }
    t = Math.max(t, ev.end);
  }
  if(t < endMin){
    free.push({ start: t, end: endMin });
  }
  return free.filter(x => x.end > x.start);
}

function buildTaskQueue(tasks, minsPerPage){
  const queue = [];
  for(const t of tasks){
    const mp = parseMinutesAndPriority(t.minutesPriority);
    let minutes = mp.minutes;

    const p1 = (t.pageStart === "" ? null : Number(t.pageStart));
    const p2 = (t.pageEnd === "" ? null : Number(t.pageEnd));

    if((minutes == null || minutes <= 0) && p1 != null && p2 != null){
      const pages = Math.max(0, Math.abs(p2 - p1) + 1);
      minutes = pages * minsPerPage;
    }

    if(minutes == null || minutes <= 0) continue;

    queue.push({
      subject: (t.subject || "").trim(),
      title: (t.title || "").trim(),
      total: Math.round(minutes),
      remaining: Math.round(minutes),
      priority: mp.priority,
    });
  }
  queue.sort((a,b) => a.priority - b.priority);
  return queue;
}

function allocateStudy(freeIntervals, taskQueue, blockMin, breakMin){
  const plan = [];
  let freeTotal = 0;
  for(const f of freeIntervals) freeTotal += (f.end - f.start);

  let qi = 0;
  for(const f of freeIntervals){
    let t = f.start;
    while(t < f.end){
      // 次のタスクがない => 余白で埋める/終了
      const task = taskQueue[qi];
      if(!task){
        plan.push({ kind:"free", title:"余白", start:t, end:f.end, meta:"" });
        t = f.end;
        break;
      }

      const chunk = Math.min(blockMin, task.remaining, f.end - t);
      if(chunk <= 0){
        qi++;
        continue;
      }

      const label = [task.subject, task.title].filter(Boolean).join("：") || "勉強";
      plan.push({ kind:"study", title: label, start:t, end:t+chunk, meta:`優先${task.priority}` });
      task.remaining -= chunk;
      t += chunk;

      if(task.remaining <= 0) qi++;

      // 休憩を挟む（区間内に余裕がある場合）
      if(breakMin > 0 && t < f.end){
        const b = Math.min(breakMin, f.end - t);
        // 次タスク/同タスクが続くなら休憩を入れる
        if(taskQueue[qi] || task.remaining > 0){
          plan.push({ kind:"break", title:"休憩", start:t, end:t+b, meta:"" });
          t += b;
        }
      }
    }
  }

  const overflow = taskQueue
    .filter(t => t.remaining > 0)
    .map(t => `・${[t.subject, t.title].filter(Boolean).join("：") || "勉強"}（残り${t.remaining}分 / 合計${t.total}分 / 優先${t.priority}）`);

  return { plan, overflow, freeTotal };
}

function combineTimeline(fixedEvents, studyPlan){
  const all = [...fixedEvents, ...studyPlan]
    .filter(ev => ev.end > ev.start)
    .sort((a,b) => a.start - b.start || a.end - b.end);

  // 同種の連続（余白や休憩）だけ軽く結合
  const out = [];
  for(const ev of all){
    const last = out[out.length-1];
    if(last && last.kind === ev.kind && last.title === ev.title && last.end === ev.start){
      last.end = ev.end;
    }else{
      out.push({ ...ev });
    }
  }
  return out;
}

function findTaskEnd(timeline, hardEndMin){
  // 最後の study の end を「タスク終了」とする。なければ hardEnd。
  const lastStudy = [...timeline].reverse().find(ev => ev.kind === "study");
  return lastStudy ? lastStudy.end : hardEndMin;
}

/* ========= レンダリング ========= */
function kindBadge(kind){
  if(kind === "fixed") return `<span class="badge badge--fixed">固定</span>`;
  if(kind === "study") return `<span class="badge badge--study">勉強</span>`;
  if(kind === "move") return `<span class="badge badge--move">移動</span>`;
  if(kind === "break") return `<span class="badge badge--break">休憩</span>`;
  return `<span class="badge">自由</span>`;
}

function renderTimeline(timeline, startMin, hardEndMin){
  els.timeline.innerHTML = "";

  const now = nowMinutes();
  timeline.forEach(ev => {
    const dur = ev.end - ev.start;
    const isNow = (now >= ev.start && now < ev.end);

    const card = document.createElement("div");
    card.className = "card" + (isNow ? " card--now" : "");
    card.innerHTML = `
      <div class="timebox">
        <div class="t">${toHHMM(ev.start)} → ${toHHMM(ev.end)}</div>
        <div class="d">${dur}分</div>
      </div>
      <div class="card__main">
        <div class="title">${escapeHtml(ev.title)}</div>
        <div class="meta">${escapeHtml(ev.meta || "")}</div>
      </div>
      <div>${kindBadge(ev.kind)}</div>
    `;
    els.timeline.appendChild(card);
  });

  const total = hardEndMin - startMin;
  const fixed = timeline.filter(e => e.kind==="fixed" || e.kind==="move").reduce((a,b)=>a+(b.end-b.start),0);
  const study = timeline.filter(e => e.kind==="study").reduce((a,b)=>a+(b.end-b.start),0);
  const brk = timeline.filter(e => e.kind==="break").reduce((a,b)=>a+(b.end-b.start),0);
  const free = Math.max(0, total - fixed - study - brk);

  els.summaryPill.textContent = `全体 ${total}分 / 勉強 ${study}分 / 固定+移動 ${fixed}分 / 休憩 ${brk}分`;
  els.freePill.textContent = `余白 ${free}分`;
}

function escapeHtml(s){
  return String(s ?? "")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#39;");
}

function renderOverflow(list){
  if(!list || list.length === 0){
    els.overflow.textContent = "なし";
    els.overflow.style.color = "var(--muted)";
    return;
  }
  els.overflow.innerHTML = `<div style="color:var(--text)">${list.map(x=>escapeHtml(x)).join("<br>")}</div>`;
}

/* ========= 生成〜カウントダウン ========= */
let countdownTimer = null;

function startCountdown(targetMinutes){
  // targetMinutes は「今日のタスク終了（分）」＝時刻(分)
  state.taskEndMinutes = targetMinutes;
  els.taskEndLabel.textContent = toHHMM(targetMinutes);

  const tick = () => {
    const now = new Date();
    const nowM = now.getHours()*60 + now.getMinutes();
    const nowS = now.getSeconds();
    let diff = (targetMinutes - nowM)*60 - nowS;
    if(diff < 0) diff = 0;

    const hh = Math.floor(diff/3600);
    const mm = Math.floor((diff%3600)/60);
    const ss = diff%60;
    els.countdown.textContent = `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
  };

  if(countdownTimer) clearInterval(countdownTimer);
  tick();
  countdownTimer = setInterval(tick, 1000);
}

function generate(){
  syncTasksFromTable();

  const s = collectSettingsFromUI();
  saveSettings(s);

  const templateKey = s.templateKey;

  // startMin: 空欄ならNOW
  const startMin = parseHHMM(s.startTime) ?? nowMinutes();

  const tplEnd = parseHHMM(state.templates[templateKey].dayEnd) ?? (23*60+30);
  const hardEndMin = parseHHMM(s.hardEndTime) ?? tplEnd;

  const endMin = Math.max(startMin+1, hardEndMin);

  // commute
  const commute = {
    mode: s.commuteMode,
    start1: s.commute1Start || "",
    start2: s.commute2Start || "",
  };

  const fixedEvents = normalizeFixedEvents(templateKey, startMin, endMin, commute);
  const freeIntervals = computeFreeIntervals(startMin, endMin, fixedEvents);

  const taskQueue = buildTaskQueue(state.tasks, s.minsPerPage);
  const { plan: studyPlan, overflow, freeTotal } =
    allocateStudy(freeIntervals, taskQueue, s.blockMinutes, s.breakMinutes);

  const timeline = combineTimeline(fixedEvents, studyPlan);
  state.timeline = timeline;

  renderTimeline(timeline, startMin, endMin);
  renderOverflow(overflow);

  const taskEnd = findTaskEnd(timeline, endMin);
  startCountdown(taskEnd);

  // コピー用テキストを更新
  state.lastText = buildTextSummary(timeline, taskEnd);
}

function buildTextSummary(timeline, taskEnd){
  const lines = [];
  lines.push(`【今日の予定】（タスク終了 ${toHHMM(taskEnd)}）`);
  for(const ev of timeline){
    lines.push(`${toHHMM(ev.start)}-${toHHMM(ev.end)}  ${ev.title}  [${ev.kind}]`);
  }
  return lines.join("\n");
}

/* ========= 設定の収集/反映 ========= */
function collectSettingsFromUI(){
  return {
    templateKey: els.templateSelect.value,
    startTime: els.startTime.value,
    hardEndTime: els.hardEndTime.value,
    blockMinutes: Number(els.blockMinutes.value),
    breakMinutes: Number(els.breakMinutes.value),
    commuteMode: els.commuteMode.value,
    commute1Start: els.commute1Start.value,
    commute2Start: els.commute2Start.value,
    minsPerPage: Number(els.minsPerPage.value) || 2,
  };
}

function applySettingsToUI(s){
  els.templateSelect.value = s.templateKey ?? "mwf";
  els.startTime.value = s.startTime ?? "";
  els.hardEndTime.value = s.hardEndTime ?? "";
  els.blockMinutes.value = String(s.blockMinutes ?? 20);
  els.breakMinutes.value = String(s.breakMinutes ?? 5);
  els.commuteMode.value = s.commuteMode ?? "none";
  els.commute1Start.value = s.commute1Start ?? "";
  els.commute2Start.value = s.commute2Start ?? "";
  els.minsPerPage.value = String(s.minsPerPage ?? 2);

  updateCommuteUI();
}

function updateCommuteUI(){
  const mode = els.commuteMode.value;
  const show2 = (mode === "30x2");
  els.commute2Wrap.style.display = show2 ? "flex" : "none";
}

function ensureMWFCommute2BlankIfNeeded(){
  // 指定: 月水金テンプレは2回目30分移動開始時間は空欄が正しい
  const s = collectSettingsFromUI();
  if(s.templateKey === "mwf" && s.commuteMode === "30x2" && !s.commute2Start){
    // 何もしない（空欄維持）
    return;
  }
}

/* ========= state ========= */
const state = {
  templates: loadTemplates(),
  settings: loadSettings(),
  tasks: loadTasks(),
  timeline: [],
  taskEndMinutes: null,
  lastText: "",
};

/* ========= 初期化 ========= */
function init(){
  fillCommute2Options();

  // 設定反映
  applySettingsToUI(state.settings);

  // 「終了時刻」が空ならテンプレのdayEndを見せる（UIの補助）
  if(!els.hardEndTime.value){
    const k = els.templateSelect.value;
    els.hardEndTime.value = state.templates[k].dayEnd;
  }

  // タスク描画
  renderTasks(state.tasks);

  // イベント
  els.nowBtn.addEventListener("click", () => {
    els.startTime.value = toHHMM(nowMinutes());
    autoSave();
  });

  els.useTemplateEndBtn.addEventListener("click", () => {
    const k = els.templateSelect.value;
    els.hardEndTime.value = state.templates[k].dayEnd;
    autoSave();
  });

  els.templateSelect.addEventListener("change", () => {
    const k = els.templateSelect.value;

    // テンプレ変更時に hardEnd が空 or テンプレ由来なら更新
    if(!els.hardEndTime.value || els.hardEndTime.value === state.settings.hardEndTime){
      els.hardEndTime.value = state.templates[k].dayEnd;
    }

    // 月水金: 2回目開始は空欄が正しい（テンプレ変更時も尊重）
    const s = collectSettingsFromUI();
    if(k === "mwf" && s.commuteMode === "30x2"){
      els.commute2Start.value = "";
    }

    autoSave();
  });

  els.commuteMode.addEventListener("change", () => {
    updateCommuteUI();

    const k = els.templateSelect.value;
    // 月水金の指定: 2回目開始は空欄
    if(k === "mwf" && els.commuteMode.value === "30x2"){
      els.commute2Start.value = "";
    }
    autoSave();
  });

  [els.startTime, els.hardEndTime, els.blockMinutes, els.breakMinutes, els.commute1Start, els.commute2Start, els.minsPerPage]
    .forEach(el => el.addEventListener("input", autoSave));

  els.generateBtn.addEventListener("click", () => {
    ensureMWFCommute2BlankIfNeeded();
    generate();
  });

  els.copyBtn.addEventListener("click", async () => {
    if(!state.lastText){
      generate();
    }
    try{
      await navigator.clipboard.writeText(state.lastText || "");
      els.copyBtn.textContent = "コピーしました";
      setTimeout(()=>els.copyBtn.textContent="テキストでコピー", 900);
    }catch{
      alert("コピーに失敗しました。ブラウザの権限を確認してください。");
    }
  });

  els.addTaskBtn.addEventListener("click", () => {
    addTaskRow({ subject:"", title:"", pageStart:"", pageEnd:"", minutesPriority:"" });
    syncTasksFromTable();
    autoSave();
  });

  els.clearTasksBtn.addEventListener("click", () => {
    if(!confirm("タスクを全消去しますか？")) return;
    els.tasksTbody.innerHTML = "";
    syncTasksFromTable();
    autoSave();
  });

  // テンプレ編集
  els.editTemplateBtn.addEventListener("click", () => {
    renderTemplateEditor();
    els.tplDialog.showModal();
  });

  els.tplAddBtn.addEventListener("click", () => {
    const k = els.templateSelect.value;
    state.templates[k].fixed.push({ title:"予定", start:"18:00", end:"18:30", kind:"fixed" });
    renderTemplateEditor();
  });

  els.tplSaveBtn.addEventListener("click", () => {
    saveTemplateEditor();

    // 終了時刻がテンプレのdayEndを使っているなら更新
    const k = els.templateSelect.value;
    if(!els.hardEndTime.value){
      els.hardEndTime.value = state.templates[k].dayEnd;
    }
    els.tplDialog.close();
  });

  els.resetTemplateBtn.addEventListener("click", () => {
    const k = els.templateSelect.value;
    if(!confirm("このテンプレを初期化しますか？")) return;
    state.templates[k] = structuredClone(DEFAULT_TEMPLATES[k]);
    saveTemplates(state.templates);

    // UI反映
    if(!els.hardEndTime.value || els.hardEndTime.value === state.settings.hardEndTime){
      els.hardEndTime.value = state.templates[k].dayEnd;
    }
    autoSave();
    alert("初期化しました。");
  });

  // 初回：開始時刻を空欄なら今にしておく（ただし保存はしない）
  if(!els.startTime.value){
    els.startTime.value = toHHMM(nowMinutes());
  }

  // commute 2表示
  updateCommuteUI();

  // すぐ生成（前回の続きがある前提）
  generate();
}

init();
