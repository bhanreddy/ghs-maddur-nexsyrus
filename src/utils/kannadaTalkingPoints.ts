import type { TalkingPointsResult } from '../services/adminService';
import { regionalField } from '../config/language';

const subjectsInKannada: Record<string, string> = {
  'ఆంగ్లం': 'ಇಂಗ್ಲಿಷ್', 'తెలుగు': 'ತೆಲುಗು', 'హిందీ': 'ಹಿಂದಿ', 'గణితం': 'ಗಣಿತ', 'సైన్స్': 'ವಿಜ್ಞಾನ',
  'సాంఘిక శాస్త్రం': 'ಸಮಾಜ ವಿಜ್ಞಾನ', 'భౌతిక శాస్త్రం': 'ಭೌತವಿಜ್ಞಾನ', 'రసాయన శాస్త్రం': 'ರಸಾಯನಶಾಸ್ತ್ರ',
  'జీవ శాస్త్రం': 'ಜೀವವಿಜ್ಞಾನ', 'కంప్యూటర్ సైన్స్': 'ಗಣಕ ವಿಜ್ಞಾನ', 'పర్యావరణ శాస్త్రం': 'ಪರಿಸರ ವಿಜ್ಞಾನ',
  'సంస్కృతం': 'ಸಂಸ್ಕೃತ', 'సాధారణ జ్ఞానం': 'ಸಾಮಾನ್ಯ ಜ್ಞಾನ',
};

// Use the verified numbers returned by analytics. Do not translate or parse
// server-generated prose, which may come from an older Telugu-only server.
export function kannadaTalkingPoints(summary: NonNullable<TalkingPointsResult['summary']>): string[] {
  const { app, attendance, result, complaints, parent_visits: visits } = summary;
  const points: string[] = [];
  if (app) points.push(app.detected
    ? 'ಆ್ಯಪ್ ಬಳಸುತ್ತಿರುವ ಸಾಧನಗಳ ಸಂಖ್ಯೆ ' + app.device_count + '. ವಿದ್ಯಾರ್ಥಿಗಳ ಸಾಧನಗಳು ' + app.student_device_count + ', ಪೋಷಕರ ಸಾಧನಗಳು ' + app.parent_device_count + '.'
    : 'ಆ್ಯಪ್ ಬಳಸುತ್ತಿರುವ ಸಾಧನಗಳು ಕಂಡುಬಂದಿಲ್ಲ.');
  points.push(attendance.percentage == null ? 'ಹಾಜರಾತಿಯ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ.'
    : 'ಒಟ್ಟು ' + attendance.total_days + ' ದಿನಗಳಲ್ಲಿ ' + attendance.present_days + ' ದಿನ ಹಾಜರಿ, ' +
      attendance.absent_days + ' ದಿನ ಗೈರುಹಾಜರಿ. ಹಾಜರಾತಿ ' + attendance.percentage + '%.');
  const latest = result.latest_exam;
  if (latest) {
    const change = result.change_points;
    const trend = change == null ? '' : change === 0 ? ' ಹಿಂದಿನ ಪರೀಕ್ಷೆಗೆ ಹೋಲಿಸಿದರೆ ಬದಲಾವಣೆ ಇಲ್ಲ.'
      : ' ಹಿಂದಿನ ಪರೀಕ್ಷೆಗೆ ಹೋಲಿಸಿದರೆ ' + Math.abs(change) + ' ಶೇಕಡಾವಾರು ಅಂಕಗಳಷ್ಟು ' + (change > 0 ? 'ಏರಿಕೆ.' : 'ಇಳಿಕೆ.');
    points.push((regionalField(latest.exam_name_te) || latest.exam_name) + ' ಪರೀಕ್ಷೆಯ ಸರಾಸರಿ ' + latest.avg_pct + '%.' + trend);
    if (result.weak_subjects.length) {
      const subjects = result.weak_subjects.map(subject => {
        const name = regionalField(subject.name) || subjectsInKannada[subject.name] || 'ವಿಷಯ';
        return name + ' ' + (subject.is_absent ? 'ಗೈರುಹಾಜರಿ' : subject.current_pct == null ? 'ಅಂಕಗಳು ಲಭ್ಯವಿಲ್ಲ' : subject.current_pct + '%');
      });
      points.push('ಹೆಚ್ಚಿನ ಗಮನ ಅಗತ್ಯವಿರುವ ವಿಷಯಗಳು — ' + subjects.join(', ') + '. ಶಿಕ್ಷಕರೊಂದಿಗೆ ಅಭ್ಯಾಸದ ಯೋಜನೆ ರೂಪಿಸಿ.');
    } else points.push('ಇತ್ತೀಚಿನ ಪರೀಕ್ಷೆಯಲ್ಲಿ ಹೆಚ್ಚಿನ ಗಮನ ಅಗತ್ಯವಿರುವ ವಿಷಯಗಳು ಕಂಡುಬಂದಿಲ್ಲ.');
  } else points.push('ಪರೀಕ್ಷೆಯ ಫಲಿತಾಂಶ ಲಭ್ಯವಿಲ್ಲ.');
  points.push('ವರ್ತನೆಗೆ ಸಂಬಂಧಿಸಿದ ದೂರುಗಳು ' + complaints.behaviour + '. ಬಾಕಿ ಇರುವ ದೂರುಗಳು ' +
    complaints.open_behaviour + '. ಗಂಭೀರ ದೂರುಗಳು ' + complaints.serious + '.');
  points.push('ಪೋಷಕರ ಭೇಟಿಗಳ ಸಂಖ್ಯೆ ' + visits.total + '.' +
    (visits.last_visited_on ? ' ಕೊನೆಯ ಭೇಟಿ ' + visits.last_visited_on + '.' : ''));
  return points;
}
