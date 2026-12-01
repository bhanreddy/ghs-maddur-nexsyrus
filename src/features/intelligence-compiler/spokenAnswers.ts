import type { Locale, Reply } from './client';

const words = {
  tuition: ['Tuition', 'ట్యూషన్ ఫీజు', 'शिक्षण शुल्क'], transport: ['Transport', 'రవాణా', 'परिवहन'],
  arrears: ['Arrears', 'పాత బకాయిలు', 'पिछला बकाया'], cash: ['Cash', 'నగదు', 'नकद'],
  card: ['Card', 'కార్డు', 'कार्ड'], upi: ['U P I', 'యూ పీ ఐ', 'यू पी आई'],
  bank_transfer: ['Bank transfer', 'బ్యాంకు బదిలీ', 'बैंक हस्तांतरण'], online: ['Online', 'ఆన్‌లైన్', 'ऑनलाइन'],
  cheque: ['Cheque', 'చెక్కు', 'चेक'],
};
function label(key: keyof typeof words, locale: Locale) {
  return words[key][locale === 'en-IN' ? 0 : locale === 'te-IN' ? 1 : 2];
}

export function spokenSummary(reply: Reply): string {
  if (reply.status !== 'answer') return reply.text;
  const { answer, locale } = reply;
  const te = locale === 'te-IN', hi = locale === 'hi-IN';
  if (answer.format === 'comparison' && reply.visualization) {
    const chart = reply.visualization;
    if (chart.metric === 'absent' || chart.metric === 'attendance_percentage') {
      const unit = chart.metric === 'absent' ? (te ? 'గైర్హాజరు' : hi ? 'अनुपस्थित' : 'absent') : '%';
      return chart.values.map(row => row.value === null
        ? `${row.label}, ${te ? 'హాజరు నమోదు కాలేదు' : hi ? 'उपस्थिति दर्ज नहीं हुई' : 'no recorded marks'}`
        : `${row.label}, ${row.value}${unit === '%' ? unit : ' ' + unit}`).join('. ') + '.';
    }
  }
  if (answer.format === 'approvals_breakdown') {
    return te ? `ఆమోదం కోసం ${answer.pending_count} అభ్యర్థనలు వేచి ఉన్నాయి.` : hi ? `स्वीकृति के लिए ${answer.pending_count} अनुरोध लंबित हैं।`
      : `${answer.pending_count} approval requests are pending.`;
  }
  if (answer.format === 'morning_briefing') {
    if (answer.registers?.registers_expected && answer.registers.class_count) {
      const n = answer.registers.class_count;
      return te ? `${n} తరగతుల్లో హాజరు ఇంకా నమోదు కాలేదు.` : hi ? `${n} कक्षाओं में अभी उपस्थिति दर्ज नहीं हुई है।`
        : `${n} ${n === 1 ? 'class has' : 'classes have'} no attendance marks yet.`;
    }
    if (answer.student_attendance?.attendance_percentage != null) {
      const pct = answer.student_attendance.attendance_percentage;
      return te ? `నమోదైన విద్యార్థుల హాజరు ${pct}%.` : hi ? `दर्ज विद्यार्थी उपस्थिति ${pct}% है।`
        : `Recorded student attendance is ${pct}%.`;
    }
  }
  if (answer.format === 'management_report') {
    const total = answer.current.fees.total_collected;
    const count = answer.current.admissions.submitted;
    return locale === 'te-IN' ? `ఎంచుకున్న కాలంలో నమోదైన ఫీజు వసూళ్లు INR ${total}. ప్రవేశ దరఖాస్తులు ${count}.`
      : locale === 'hi-IN' ? `चुनी अवधि में दर्ज फीस संग्रह INR ${total} है। ${count} प्रवेश आवेदन जमा हुए।`
      : `Posted collections total INR ${total} for the selected period. Admission applications submitted, ${count}.`;
  }
  return reply.text;
}

export function detailedSpokenText(reply?: Reply): string | null {
  if (!reply || reply.status !== 'answer') return null;
  const { answer, locale } = reply;
  const te = locale === 'te-IN', hi = locale === 'hi-IN';
  let items: string[];
  switch (answer.format) {
    case 'unmarked_classes':
      items = answer.classes.slice(0, 5).map(c => {
        const group = `${c.class_name} ${c.section_name}`.trim();
        if (c.missing_count === undefined) return group;
        return te ? `${group}, ${c.missing_count} హాజరు నమోదులు మిగిలాయి` : hi ? `${group}, ${c.missing_count} प्रविष्टियाँ बाकी हैं`
          : `${group}, ${c.missing_count} attendance marks missing`;
      });
      break;
    case 'class_attendance':
      items = answer.classes.slice(0, 5).map(c => c.attendance_percentage === null
        ? `${c.class_name}, ${te ? 'హాజరు నమోదు కాలేదు' : hi ? 'उपस्थिति दर्ज नहीं हुई' : 'no recorded marks'}`
        : `${c.class_name}, ${c.attendance_percentage}%`);
      break;
    case 'table':
      items = answer.students.slice(0, 5).map(s => `${s.name}, ${s.class_name} ${s.section_name}`);
      break;
    case 'school_fee_dues':
      items = answer.students.slice(0, 5).map(s => `${s.name}, INR ${s.due}`);
      break;
    case 'repeated_absences':
      items = answer.students.slice(0, 5).map(s => `${s.name}, ${s.absent_days} ${te ? 'రోజులు' : hi ? 'दिन' : 'days'}`);
      break;
    case 'financial_summary':
      items = answer.ledgers.map(l => `${label(l.ledger, locale)}, INR ${l.total_collected}`);
      break;
    case 'fee_payment_methods':
      items = answer.methods.slice(0, 5).map(m => `${m.ledger ? label(m.ledger, locale) + ', ' : ''}${label(m.method, locale)}, INR ${m.total_collected}`);
      break;
    default: {
      // Some source counts describe sections or groups. Speak only the verified window here.
      const { from, to } = reply.source.date_range;
      const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      const start = format.format(new Date(from + 'T00:00:00Z'));
      const end = format.format(new Date(to + 'T00:00:00Z'));
      if (from === to) return te ? `మూల రికార్డుల తేదీ ${start}.` : hi ? `स्रोत रिकॉर्ड की तारीख ${start} है।` : `Source records for ${start}.`;
      return te ? `మూల రికార్డులు ${start} నుంచి ${end} వరకు.` : hi ? `स्रोत रिकॉर्ड ${start} से ${end} तक के हैं।` : `Source records from ${start} to ${end}.`;
    }
  }
  return items.length ? items.join('. ') + '.' : null;
}
