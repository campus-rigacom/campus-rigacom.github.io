/**
 * Приём заявок Beyahad Kids Academy Campus в Google-таблицу.
 * Вставить: таблица → Расширения → Apps Script. Затем запустить setup().
 */
const SHEET_NAME = 'Заявки';
const SETTINGS_NAME = 'Настройки';
const PROGRAM_NAME = 'Программа';
const NOTIFY_LABEL = 'Email для уведомлений'; // адреса пишутся на листе «Настройки», а не здесь: этот код открыт всем
const CLOSE_TIME = '11:00';   // в день занятия запись закрывается в это время по Риге
const CONFIRM_PARENT = false; // true = родителю уходит письмо-подтверждение

const COLUMNS = [
  ['Получено', null], ['Имя ребёнка', 'childName'], ['Дата рождения', 'dateOfBirth'], ['Класс', 'grade'],
  ['Школа', 'school'], ['Район', 'district'], ['Аллергии и особенности', 'medicalNotes'],
  ['Еврейские корни', 'jewishRoots'], ['Участие в программах общины', 'communityPrograms'],
  ['Имя родителя', 'parentName'], ['Телефон', 'parentPhone'], ['Email', 'parentEmail'],
  ['Экстренный контакт', 'emergencyContact'], ['Тип регистрации', 'registrationType'],
  ['Спринты', 'sprints'], ['Даты занятий', 'classes'], ['Сумма, €', 'total'],
  ['Откуда узнали', 'howHeard'], ['Пожелания', 'wishes'], ['Согласие на фото', 'photoConsent'],
  ['Согласие на данные', 'termsAccepted'], ['ID заявки', 'submissionId']
];
const REQUIRED = ['submissionId', 'childName', 'dateOfBirth', 'school', 'district', 'parentName', 'parentPhone', 'parentEmail', 'registrationType'];

/** Запустить один раз вручную: создаёт лист и запрашивает разрешения. */
function setup() {
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', SpreadsheetApp.getActiveSpreadsheet().getId());
  getSheet_();
  showStatus_(SpreadsheetApp.getActiveSpreadsheet());
}

function getSheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Сначала запустите setup()');
  const book = SpreadsheetApp.openById(id);
  let sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME, 0);
    sheet.getRange(1, 1, 1, COLUMNS.length).setValues([COLUMNS.map(c => c[0])]).setFontWeight('bold').setBackground('#dcebc8');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** Значение с листа «Настройки» по названию параметра. */
function setting_(book, label) {
  const sheet = book.getSheetByName(SETTINGS_NAME);
  const row = sheet && sheet.getDataRange().getValues().find(r => String(r[0]).trim() === label);
  return row ? row[1] : '';
}

function isoDate_(v, zone) {
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v) ? null : Utilities.formatDate(v, zone, 'yyyy-MM-dd');
  const m = String(v).trim().match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})$/);
  if (!m) return null;
  const iso = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'), d = new Date(iso + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

function price_(v) {
  const n = typeof v === 'number' ? v : Number(String(v).replace('€', '').replace(',', '.').trim() || NaN);
  return isFinite(n) && n >= 0 ? n : null;
}

/** Читает листы «Программа» и «Настройки». errors не пуст = показывать это на форме нельзя. */
function readProgram_(book) {
  const errors = [], sprints = [], dates = {}, numbers = {}, zone = book.getSpreadsheetTimeZone();
  const sheet = book.getSheetByName(PROGRAM_NAME);
  if (!sheet) return { errors: ['Нет листа «' + PROGRAM_NAME + '»'] };
  // Строка 1 — статус, строка 2 — заголовки, дальше спринты:
  // №, название рус., лат., цена, галочка «закрыть спринт», затем пары «дата, галочка закрыть занятие»
  sheet.getDataRange().getValues().slice(2).forEach((r, i) => {
    if (r.every(v => typeof v === 'boolean' || String(v).trim() === '')) return;
    const at = 'Строка ' + (i + 3) + ': ', number = Number(r[0]), price = price_(r[3]);
    const s = { id: 'sprint' + number, number: number, ru: String(r[1]).trim(), lv: String(r[2]).trim(), price: price, closed: r[4] === true, dates: [], closedDates: [] };
    if (!Number.isInteger(number) || number < 1) errors.push(at + 'укажите номер спринта');
    else if (numbers[number]) errors.push(at + 'номер ' + number + ' уже есть');
    numbers[number] = true;
    if (!s.ru) errors.push(at + 'нет названия на русском');
    if (!s.lv) errors.push(at + 'нет названия на латышском');
    if (price === null) errors.push(at + 'цена должна быть числом');
    r.slice(5).forEach((v, k, cells) => {
      if (k % 2 || String(v).trim() === '') return;
      const d = isoDate_(v, zone);
      if (!d) errors.push(at + 'не понимаю дату «' + v + '», нужен вид 10.01.2027');
      else if (dates[d]) errors.push(at + 'дата ' + d.split('-').reverse().join('.') + ' повторяется');
      else { dates[d] = true; s.dates.push(d); if (cells[k + 1] === true) s.closedDates.push(d); }
    });
    if (!s.dates.length) errors.push(at + 'нет ни одной даты');
    s.dates.sort();
    sprints.push(s);
  });
  if (!sprints.length) errors.push('Нет ни одного спринта');
  if (!errors.length) sprints.sort((a, b) => a.dates[0] < b.dates[0] ? -1 : 1);

  const classPrice = price_(setting_(book, 'Цена отдельного занятия, €'));
  const fullPrice = price_(setting_(book, 'Цена занятия при записи на всё полугодие, €'));
  const ru = String(setting_(book, 'Подзаголовок, русский')).trim(), lv = String(setting_(book, 'Подзаголовок, латышский')).trim();
  if (classPrice === null) errors.push('«Настройки»: проверьте цену отдельного занятия');
  if (fullPrice === null) errors.push('«Настройки»: проверьте цену занятия при записи на полугодие');
  if (!ru || !lv) errors.push('«Настройки»: заполните подзаголовок на двух языках');
  return { errors: errors, program: { subtitle: { ru: ru, lv: lv }, classPrice: classPrice, fullCoursePerClass: fullPrice, closeTime: CLOSE_TIME, sprints: sprints } };
}

/** Программа для формы. Если в таблице ошибка, отдаёт последнюю исправную версию. */
function currentProgram_(book) {
  const props = PropertiesService.getScriptProperties(), res = readProgram_(book), saved = props.getProperty('PROGRAM');
  if (res.errors.length) return saved ? JSON.parse(saved) : null;
  const json = JSON.stringify(res.program);
  if (json !== saved) props.setProperty('PROGRAM', json);
  return res.program;
}

/** Срабатывает сам при правке таблицы: пишет в первую строку «Программы», всё ли в порядке. */
function onEdit(e) {
  if ([PROGRAM_NAME, SETTINGS_NAME].indexOf(e.range.getSheet().getName()) >= 0) showStatus_(e.source);
}
function showStatus_(book) {
  const errors = readProgram_(book).errors, sheet = book.getSheetByName(PROGRAM_NAME);
  if (!sheet) return;
  sheet.getRange(1, 1).setValue(errors.length
    ? '⚠️ Форма показывает прежнюю программу. Исправьте: ' + errors.join('; ')
    : '✅ Всё в порядке: форма показывает эту программу')
    .setBackground(errors.length ? '#fbd9d3' : '#dcebc8');
}

/** Пересчитывает заявку по таблице. null = такого выбора в программе уже нет. */
function order_(program, choice, now) {
  const classes = [], ids = choice.ids || [], open = d => now < d + 'T' + CLOSE_TIME;
  program.sprints.forEach(s => s.dates.forEach(d => classes.push({ d: d, s: s })));
  const left = classes.filter(c => open(c.d) && c.s.closedDates.indexOf(c.d) < 0), short = c => c.d.slice(8) + '.' + c.d.slice(5, 7);
  if (choice.type === 'full') return left.length
    ? { total: left.length * program.fullCoursePerClass, sprints: '', classes: left.map(short).join(', ') } : null;
  if (!ids.length) return null;
  if (choice.type === 'sprints') {
    const list = program.sprints.filter(s => ids.indexOf(s.id) >= 0 && !s.closed && open(s.dates[0]));
    return list.length !== ids.length ? null : {
      total: list.reduce((a, s) => a + s.price, 0),
      sprints: list.map(s => 'Спринт ' + s.number + ' «' + s.ru + '»').join('; '),
      classes: classes.filter(c => list.indexOf(c.s) >= 0).map(short).join(', ') };
  }
  const list = left.filter(c => ids.indexOf(c.d) >= 0);
  return list.length !== ids.length ? null : { total: list.length * program.classPrice, sprints: '', classes: list.map(short).join(', ') };
}

function cell_(v) {
  if (v === true) return 'Да';
  if (v === false) return 'Нет';
  if (typeof v === 'number') return v;
  const s = String(v == null ? '' : v).slice(0, 2000);
  return /^\s*[=+\-@]/.test(s) ? "'" + s : s; // +371… и =… остаются текстом, а не формулой
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.website) return json_({ ok: true }); // скрытое поле заполняют только боты
    REQUIRED.forEach(k => { if (!String(d[k] || '').trim()) throw new Error('Не заполнено: ' + k); });
    if (d.termsAccepted !== true) throw new Error('Нет согласия на обработку данных');
    if (typeof d.total !== 'number' || !isFinite(d.total)) throw new Error('Неверная сумма');

    const program = d.choice && currentProgram_(getSheet_().getParent());
    if (program) {
      const order = order_(program, d.choice, Utilities.formatDate(new Date(), 'Europe/Riga', "yyyy-MM-dd'T'HH:mm"));
      // Сравниваем и даты: за ту же сумму расписание могло измениться
      if (!order || order.total !== d.total || order.classes !== d.classes) return json_({ ok: false, program: program });
      Object.assign(d, order);
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const sheet = getSheet_(), last = sheet.getLastRow();
      // Повторная отправка той же заявки не создаёт вторую строку
      if (last > 1) {
        const ids = sheet.getRange(2, COLUMNS.length, last - 1, 1).getValues();
        if (ids.some(r => r[0] === d.submissionId)) return json_({ ok: true });
      }
      sheet.appendRow(COLUMNS.map(c => c[1] ? cell_(d[c[1]]) : new Date()));
      SpreadsheetApp.flush();
    } finally { lock.releaseLock(); }

    try { mail_(d); } catch (err) { console.error('Письмо не отправлено: ' + err); }
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: String(err.message || err) });
  }
}

/** Адреса с листа «Настройки», через запятую. Пустая ячейка = не слать. */
function notifyEmails_() {
  return String(setting_(getSheet_().getParent(), NOTIFY_LABEL)).split(/[,;\s]+/).filter(String).join(',');
}

function mail_(d) {
  const program = [d.registrationType, d.sprints, 'Даты: ' + d.classes, 'Сумма: ' + d.total + '€'].filter(String).join('\n');
  const to = notifyEmails_();
  if (to) {
    // Сведения о здоровье в письмо не попадают, только напоминание посмотреть в таблице
    MailApp.sendEmail(to, 'Campus: новая заявка — ' + String(d.childName).replace(/\s+/g, ' ').slice(0, 80), [
      'Ребёнок: ' + d.childName + ', дата рождения ' + String(d.dateOfBirth).split('-').reverse().join('.'),
      'Родитель: ' + d.parentName, 'Телефон: ' + d.parentPhone, 'Email: ' + d.parentEmail, '', program,
      d.medicalNotes ? '\nРодитель заполнил поле об аллергиях и особенностях, смотрите в таблице.' : '',
      d.wishes ? '\nПожелания: ' + d.wishes : '',
      '\nТаблица: ' + getSheet_().getParent().getUrl()
    ].join('\n'), { name: 'Beyahad Kids Academy Campus' });
  }
  if (CONFIRM_PARENT) MailApp.sendEmail(d.parentEmail, 'Beyahad Kids Academy Campus: заявка получена · pieteikums saņemts',
    'Спасибо за регистрацию! Мы свяжемся с вами для подтверждения оплаты.\n' +
    'Paldies par reģistrāciju! Mēs sazināsimies ar jums, lai apstiprinātu apmaksu.\n\n' + program);
}

/** Форма при открытии забирает отсюда программу. */
function doGet() {
  try { return json_({ ok: true, program: currentProgram_(getSheet_().getParent()) }); }
  catch (err) { console.error(err); return json_({ ok: false, error: 'Программа недоступна' }); }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
