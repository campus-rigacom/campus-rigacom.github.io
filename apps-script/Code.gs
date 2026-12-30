/**
 * Приём заявок Beyahad Kids Academy Campus в Google-таблицу.
 * Вставить: таблица → Расширения → Apps Script. Затем запустить setup().
 */
const SHEET_NAME = 'Заявки';
const SETTINGS_NAME = 'Настройки';
const NOTIFY_LABEL = 'Email для уведомлений'; // адреса пишутся на листе «Настройки», а не здесь: этот код открыт всем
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
  const sheet = getSheet_().getParent().getSheetByName(SETTINGS_NAME);
  if (!sheet) return '';
  const row = sheet.getDataRange().getValues().find(r => String(r[0]).trim() === NOTIFY_LABEL);
  return row ? String(row[1] || '').split(/[,;\s]+/).filter(String).join(',') : '';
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

function doGet() { return json_({ ok: true, service: 'campus-form' }); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
