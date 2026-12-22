const Plan = (() => {
  const p2 = n => String(n).padStart(2,'0');
  const key = d => d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
  /* חשבון לוח שנה טהור: אותו קלט נותן תמיד אותו פלט, ולכן אפשר לזכור */
  const shifts = new Map();
  const shift = (k, days) => {
    const id = k + '|' + days, hit = shifts.get(id); if (hit) return hit;
    const [y,m,d] = k.split('-').map(Number);
    const dt = new Date(y, m-1, d); dt.setDate(dt.getDate()+days);
    if (shifts.size > 20000) shifts.clear();
    const out = key(dt); shifts.set(id, out); return out;
  };
  /* בניית מפרמט תאריכים יקרה פי עשרות מהשימוש בו, ולכן אחד לכל צורה */
  /* UTC בכוונה: תאריך הוא יום בלוח, והתווית לא תלויה באזור הזמן שבו נפתחה האפליקציה */
  const fmtDay = new Intl.DateTimeFormat('he-IL',{weekday:'long',timeZone:'UTC'});
  const fmtLong = new Intl.DateTimeFormat('he-IL',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
  const today = () => key(new Date());
  const label = k => {
    if (k === today()) return 'היום';
    if (k === shift(today(), 1)) return 'מחר';
    if (k === shift(today(), -1)) return 'אתמול';
    const [y,m,d] = k.split('-').map(Number);
    return fmtDay.format(Date.UTC(y,m-1,d));
  };
  const longDate = k => {
    const [y,m,d] = k.split('-').map(Number);
    return fmtLong.format(Date.UTC(y,m-1,d));
  };
  /** כל מה שמתוכנן ליום, ממוין: אירועים לפי שעה, אחריהם משימות ללא שעה. */
  function agenda(date){
    const rows = [];
    Store.events(date).forEach(e => rows.push({ kind:'event', at:e.time, ref:e }));
    Store.plannedFor(date).forEach(t => {
      const at = (t.reminder && t.reminder.type === 'time') ? t.reminder.at : null;
      rows.push({ kind:'task', at, ref:t });
    });
    /* הרגלים יומיים נכנסים לבד — בלי לתכנן אותם ידנית כל יום */
    Store.habitsFor(date).forEach(t => {
      const now = new Date().toTimeString().slice(0,5);
      /* מוצג בשעת התזכורת הבאה שעוד לא עברה; אחרת בראשונה */
      const slots=Recur.times(t.repeat);
      /* כמה פעמים ביום: השורה מייצגת את השעה הבאה שעוד לא סומנה */
      if (Store.isDoses(t)){
        const dose = Store.nextDose(t, date);
        if (dose) rows.push({ kind:'habit', at:dose, ref:t, dose });
        return;
      }
      const at = (date===today()?slots.find(x => x >= now):null) || slots[0];
      rows.push({ kind:'habit', at, ref:t });
    });
    rows.sort((a,b) => {
      if (a.at && b.at) return a.at.localeCompare(b.at);
      if (a.at) return -1;
      if (b.at) return 1;
      return 0;
    });
    return rows;
  }
  return { key, shift, today, label, longDate, agenda };
})();

/* -------------------------------- Track --------------------------------- */
/* בדיקת מצב יציאה לפריטי "משאלות".
   ספרים: Google Books פתוח וללא מפתח. משחקים: אין API חינמי ויציב שעובד
   מהדפדפן, ולכן שם זו בדיקה ידנית דרך קישור — ואומרים את זה במפורש. */
