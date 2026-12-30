// Программу, цены и даты меняйте в Google-таблице, на листах «Программа» и «Настройки».
// Значения ниже запасные: форма покажет их, только если таблица не ответит.
window.CAMPUS = {
  // Адрес веб-приложения Apps Script (заканчивается на /exec)
  endpoint: "https://script.google.com/macros/s/AKfycbyjqVXOQhFBBObWpSEN3OLF6CGYbenSFEuK0Q3Ixvz_QfR1thtbdUf9JD78kryd5bMlWA/exec",

  title: "Beyahad Kids Academy Campus",
  subtitle: {
    ru: "Регистрация на образовательную программу для детей · Сезон 2026/2027, второе полугодие",
    lv: "Reģistrācija bērnu izglītības programmai · 2026/2027 sezona, otrais pusgads"
  },

  classPrice: 17,           // отдельное занятие, €
  fullCoursePerClass: 10,   // «все оставшиеся занятия»: цена за одно занятие, €

  closeTime: "11:00",       // в день занятия запись закрывается в это время по Риге

  // Даты в формате ГГГГ-ММ-ДД.
  sprints: [
    { id: "sprint4", number: 4, ru: "Театр еврейских героев", lv: "Ebreju varoņu teātris", price: 40,
      dates: ["2027-01-10", "2027-01-17", "2027-01-24"] },
    { id: "sprint5", number: 5, ru: "Еврейские учёные", lv: "Ebreju zinātnieki", price: 50,
      dates: ["2027-02-07", "2027-02-14", "2027-02-21", "2027-02-28"] },
    { id: "sprint6", number: 6, ru: "Еврейский Голливуд", lv: "Ebreju Holivuda", price: 60,
      dates: ["2027-03-28", "2027-04-04", "2027-04-11", "2027-04-18", "2027-04-25"] },
    { id: "sprint7", number: 7, ru: "Евреи Латвии", lv: "Latvijas ebreji", price: 50,
      dates: ["2027-05-02", "2027-05-09", "2027-05-16", "2027-05-23"] }
  ]
};
