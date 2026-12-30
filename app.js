(() => {
  let C = window.CAMPUS;
  const $ = id => document.getElementById(id);
  // ?date=2027-02-15 или ?date=2027-02-14T12:00 показывает форму такой, какой она будет в этот момент (только просмотр)
  const preview = (new URLSearchParams(location.search).get("date") || "").match(/^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/)?.[0];
  // Сейчас в Риге: «2027-02-14T10:59». Такие строки можно сравнивать как даты
  const now = () => preview ? preview.slice(0, 10) + (preview.slice(10) || "T00:00") : new Intl.DateTimeFormat("sv-SE",
    { timeZone: "Europe/Riga", dateStyle: "short", timeStyle: "short" }).format(new Date()).replace(" ", "T");
  const today = () => now().slice(0, 10);
  const short = d => d.slice(8) + "." + d.slice(5, 7);
  const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a
    : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c;
  const ru = n => plural(n, "занятие", "занятия", "занятий");
  const lv = n => n % 10 === 1 && n % 100 !== 11 ? "nodarbība" : "nodarbības";

  let loading = true, type = "", picked = new Set(), sending = false;
  let submissionId = newId();
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

  function program() {
    const t = now(), day = t.slice(0, 10), over = d => t >= d + "T" + C.closeTime;
    let n = 0;
    // off — выбрать нельзя: время вышло или запись закрыли в таблице
    const sprints = C.sprints.map(s => ({ ...s, started: s.dates[0] < day, off: Boolean(s.closed) || over(s.dates[0]) }));
    const classes = sprints.flatMap(s => s.dates.map(d =>
      ({ id: d, n: ++n, sprint: s, past: d < day, off: (s.closedDates || []).includes(d) || over(d) })));
    const left = classes.filter(c => !c.off);
    return { sprints, classes, left,
      full: new Set(left.map(c => c.sprint.id)).size > 1,
      fullPrice: left.length * C.fullCoursePerClass };
  }
  function total(p) {
    if (type === "full") return p.fullPrice;
    if (type === "sprints") return p.sprints.filter(s => picked.has(s.id)).reduce((a, s) => a + s.price, 0);
    return picked.size * C.classPrice;
  }

  const SHUT = '<span class="tag">(запись закрыта / pieteikšanās slēgta)</span>';
  const row = (kind, id, body, past, on) =>
    `<label class="opt ${kind === "radio" ? "type" : ""} ${past ? "past" : ""} ${on ? "on" : ""}">
      <input type="${kind}" ${kind === "radio" ? 'name="type"' : ""} value="${id}" ${past ? "disabled" : ""} ${on || picked.has(id) ? "checked" : ""}>
      <span>${body}</span></label>`;

  const esc = s => String(s).replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";");

  function render() {
    if (loading) return;
    const p = program();
    // День мог смениться, пока страница открыта
    const open = new Set([...p.sprints, ...p.classes].filter(x => !x.off).map(x => x.id));
    picked = new Set([...picked].filter(id => open.has(id)));
    if (type === "full" && !p.full) type = "";
    const N = p.left.length, all = N === p.classes.length;
    const types = [];
    if (p.full) types.push(["full",
      `Все ${N} ${ru(N)} ${all ? "полугодия" : "до конца полугодия"} — ${p.fullPrice}€`,
      `Visas ${N} ${lv(N)} ${all ? "pusgadā" : "līdz pusgada beigām"} — ${p.fullPrice}€`]);
    types.push(["sprints", "Один или несколько спринтов целиком", "Viens vai vairāki sprinti pilnībā"]);
    types.push(["classes", `Отдельные занятия (${C.classPrice}€/занятие)`, `Atsevišķas nodarbības (${C.classPrice}€/nodarbība)`]);

    const sprintRow = s => {
      const k = s.dates.length, d = s.dates.map(short).join(", ");
      return row("checkbox", s.id,
        `Спринт ${s.number} «${esc(s.ru)}» — ${k} ${ru(k)}: ${d} — <strong>${s.price}€</strong>${s.off ? s.started ? '<span class="tag">(уже начался / jau sācies)</span>' : SHUT : ""}
         <i lang="lv">${s.number}. sprints «${esc(s.lv)}» — ${k} ${lv(k)}: ${d} — <strong>${s.price}€</strong></i>`, s.off);
    };
    const classRow = c => row("checkbox", c.id,
      `${short(c.id)} — Занятие ${c.n}, спринт «${esc(c.sprint.ru)}»${c.off ? c.past ? '<span class="tag">(прошло / pagājis)</span>' : SHUT : ""}
       <i lang="lv">${c.n}. nodarbība, sprints «${esc(c.sprint.lv)}»</i>`, c.off);
    const past = p.classes.filter(c => c.past);

    $("types").innerHTML = types.map(([id, r, l]) => {
      let h = row("radio", id, `${r}<i lang="lv">${l}</i>`, false, type === id);
      if (type === id && id === "sprints")
        h += `<div class="sub"><p class="label">Выберите спринты · <i lang="lv">Izvēlieties sprintus</i>:</p>${p.sprints.map(sprintRow).join("")}</div>`;
      if (type === id && id === "classes")
        h += `<div class="sub"><p class="label">Выберите занятия (${C.classPrice}€ за каждое) · <i lang="lv">Izvēlieties nodarbības (${C.classPrice}€ par katru)</i>:</p>
          ${p.classes.filter(c => !c.past).map(classRow).join("")}
          ${past.length ? '<p class="label pasthead">Прошедшие занятия: · <i lang="lv">Pagājušās nodarbības:</i></p>' : ""}
          ${past.map(classRow).join("")}</div>`;
      return h;
    }).join("");
    $("total").hidden = !type;
    $("sum").textContent = total(p) + "€";
  }

  $("types").addEventListener("change", e => {
    const { type: kind, value, checked } = e.target;
    if (kind === "radio") { type = value; picked.clear(); }
    else checked ? picked.add(value) : picked.delete(value);
    render();
    $("types").querySelector(`input[value="${value}"]`)?.focus({ preventScroll: true });
  });

  const dob = $("dateOfBirth");
  dob.addEventListener("input", e => {
    if (e.inputType?.startsWith("delete")) return;
    const v = dob.value;
    // Точки ставим сами, но 1.2.2018, набранное с точками, не ломаем
    if (/^\d{2}$/.test(v) || /^\d{1,2}\.\d{2}$/.test(v)) dob.value = v + ".";
    else if (/^\d{3,8}$/.test(v)) dob.value = [v.slice(0, 2), v.slice(2, 4), v.slice(4)].filter(Boolean).join(".");
  });
  function parseDob(v) {
    const m = v.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (!m) return null;
    const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`, d = new Date(iso + "T00:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === iso && iso <= today() && +m[3] > 1950 ? iso : null;
  }

  document.querySelectorAll("select").forEach(s => {
    const f = () => s.classList.toggle("empty", !s.value); f(); s.addEventListener("change", f);
  });

  let timer;
  function toast(msg) {
    $("toast").textContent = msg; $("toast").classList.add("show");
    clearTimeout(timer); timer = setTimeout(() => $("toast").classList.remove("show"), 6000);
  }
  const val = id => $(id).value.trim();
  function problem() {
    const need = [
      ["childName", "Укажите имя ребёнка · Norādiet bērna vārdu"],
      ["dateOfBirth", "Укажите дату рождения в формате ДД.ММ.ГГГГ · Norādiet dzimšanas datumu", v => parseDob(v)],
      ["school", "Укажите школу · Norādiet skolu"],
      ["district", "Укажите район проживания · Norādiet dzīvesvietas rajonu"],
      ["parentName", "Укажите имя родителя · Norādiet vecāka vārdu"],
      ["parentPhone", "Укажите телефон · Norādiet tālruni", v => v.replace(/\D/g, "").length >= 7],
      ["parentEmail", "Укажите корректный email · Norādiet pareizu e-pastu", v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)]
    ];
    for (const [id, msg, ok = Boolean] of need) if (!ok(val(id))) return [id, msg];
    if (loading) return ["types", "Загружаем расписание, подождите пару секунд · Ielādējam grafiku, uzgaidiet"];
    if (!type) return ["types", "Выберите программу · Izvēlieties programmu"];
    if (type === "sprints" && !picked.size) return ["types", "Выберите хотя бы один спринт · Izvēlieties vismaz vienu sprintu"];
    if (type === "classes" && !picked.size) return ["types", "Выберите хотя бы одно занятие · Izvēlieties vismaz vienu nodarbību"];
    if (!$("termsAccepted").checked) return ["termsAccepted", "Нужно согласие на обработку персональных данных · Nepieciešama piekrišana datu apstrādei"];
  }

  $("form").addEventListener("input", e => e.target.removeAttribute("aria-invalid"));
  $("form").addEventListener("submit", async e => {
    e.preventDefault();
    if (sending) return;
    const before = type + [...picked] + $("sum").textContent;
    render();
    if (before !== type + [...picked] + $("sum").textContent)
      return toast("Список занятий обновился, проверьте выбор · Saraksts ir atjaunināts, pārbaudiet izvēli");
    const bad = problem();
    if (bad) {
      const el = bad[0] === "types" ? $("types").querySelector("input") || $("program") : $(bad[0]);
      if (bad[0] !== "types") el.setAttribute("aria-invalid", "true");
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      return toast(bad[1]);
    }
    if (preview) return toast("Это режим просмотра (?date=). Заявка не отправлена.");
    if (!C.endpoint) return toast("Форма ещё не подключена к таблице: заполните endpoint в config.js");

    const p = program(), data = { submissionId, website: val("website") };
    for (const id of ["childName", "grade", "school", "district", "medicalNotes", "jewishRoots", "communityPrograms",
      "parentName", "parentPhone", "parentEmail", "emergencyContact", "howHeard", "wishes"]) data[id] = val(id);
    data.dateOfBirth = parseDob(val("dateOfBirth"));
    data.photoConsent = $("photoConsent").checked;
    data.termsAccepted = true;
    data.registrationType = { full: "Все оставшиеся занятия", sprints: "Спринты", classes: "Отдельные занятия" }[type];
    data.sprints = type === "sprints" ? p.sprints.filter(s => picked.has(s.id)).map(s => `Спринт ${s.number} «${s.ru}»`).join("; ") : "";
    data.classes = (type === "full" ? p.left
      : type === "sprints" ? p.classes.filter(c => picked.has(c.sprint.id))
      : p.classes.filter(c => picked.has(c.id))).map(c => short(c.id)).join(", ");
    data.total = total(p);
    data.choice = { type, ids: [...picked] }; // по этому выбору скрипт сам пересчитывает сумму

    const btn = $("submit"), text = btn.textContent;
    sending = btn.disabled = true; btn.textContent = "Отправка... · Nosūta...";
    try {
      // text/plain: иначе браузер шлёт предварительный запрос, на который Apps Script не отвечает
      const r = await fetch(C.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(data) });
      const out = await r.json();
      if (out.program) { // цены или даты поменяли, пока форма была открыта
        useProgram(out.program);
        $("types").scrollIntoView({ block: "center", behavior: "smooth" });
        return toast("Программа обновилась. Проверьте выбор и сумму и отправьте ещё раз · Programma ir atjaunināta. Pārbaudiet izvēli un summu un nosūtiet vēlreiz");
      }
      if (!out.ok) throw new Error(out.error);
      $("form").hidden = true; $("done").hidden = false;
      scrollTo(0, 0); $("done").querySelector("h1").focus();
    } catch (err) {
      console.error(err);
      toast("Произошла ошибка. Попробуйте ещё раз. · Radās kļūda. Mēģiniet vēlreiz.");
    } finally { sending = btn.disabled = false; btn.textContent = text; }
  });
  $("again").addEventListener("click", () => location.reload());

  function useProgram(program) {
    if (program) C = { ...C, ...program };
    loading = false;
    $("sub-ru").textContent = C.subtitle.ru;
    $("sub-lv").textContent = C.subtitle.lv;
    render();
  }
  // Программа берётся с листа «Программа» Google-таблицы; если она не ответила, из config.js
  async function loadProgram() {
    try {
      const r = await fetch(C.endpoint, { signal: AbortSignal.timeout(8000) });
      return (await r.json()).program;
    } catch (err) { console.warn("Программа взята из config.js:", err); }
  }

  $("title").textContent = C.title;
  $("form").reset();
  $("types").innerHTML = '<p class="loading">Загружаем расписание… · <i lang="lv">Ielādējam grafiku…</i></p>';
  loadProgram().then(useProgram);
})();
