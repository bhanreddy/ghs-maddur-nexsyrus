/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { Text } from 'react-native';
import { OverviewPanel, HeatmapPanel, RecordsPanel, PlansPanel, ReportsPanel, StudentPanel, PanelProps } from '../features/exam-intelligence/WorkspacePanels';
import { StudentFinder } from '../features/exam-intelligence/StudentDirectory';
import { StudentBenchmarkChart, SelectedStudentBenchmark, studentBenchmarkPoints } from '../features/exam-intelligence/StudentBenchmarkChart';
import { HistoryChart } from '../features/exam-intelligence/IntelligenceCharts';
import { WorkspaceTabs } from '../features/exam-intelligence/WorkspaceChrome';
import { WorkspaceLayoutContext, workspaceLayout } from '../features/exam-intelligence/ResponsiveLayout';
import { analyticsCell } from '../features/exam-intelligence/palette';
import { intelligenceReportHtml } from '../utils/examIntelligenceExport';
import ExamIntelligenceScreen from '../features/exam-intelligence/ExamIntelligenceScreen';
import { ExamIntelligenceService as api, Report, StudentProfile } from '../services/examIntelligenceService';
const {
  create,
  act
} = require('react-test-renderer');
let mockAuth: any = {
  user: {
    id: 'operator'
  },
  schoolId: 1
};
let mockParams: Record<string, string> = {
  academic_year_id: 'year',
  exam_id: 'exam'
};
const mockSetParams = jest.fn(),
  mockPush = jest.fn();
jest.mock('../services/schoolService', () => ({
  SchoolService: {
    getProfile: jest.fn()
  }
}));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({
    setParams: mockSetParams,
    push: mockPush
  })
}));
jest.mock('../features/app-tour', () => ({
  TourTarget: ({
    children
  }: any) => children
}));
jest.mock('../hooks/useTheme', () => ({
  useTheme: () => ({
    isDark: false,
    theme: {
      colors: {
        background: '#f8fafc',
        primary: '#4338ca',
        card: '#ffffff',
        border: '#cbd5e1',
        text: '#172554',
        textStrong: '#172554',
        textSecondary: '#475569'
      }
    }
  })
}));
jest.mock('../hooks/useAuth', () => ({
  useAuth: () => mockAuth
}));
jest.mock('../components/AdminHeader', () => ({
  __esModule: true,
  default: () => null
}));
jest.mock('../components/AppTextInput', () => ({
  __esModule: true,
  default: require('react-native').TextInput
}));
jest.mock('../features/exam-intelligence/LegacyExamAnalyticsScreen', () => ({
  __esModule: true,
  default: () => null
}));
jest.mock('../services/examIntelligenceService', () => ({
  ExamIntelligenceService: {
    capabilities: jest.fn(),
    context: jest.fn(),
    summary: jest.fn(),
    students: jest.fn(),
    student: jest.fn(),
    actions: jest.fn(),
    views: jest.fn(),
    configure: jest.fn(),
    createActions: jest.fn(),
    saveView: jest.fn(),
    deleteView: jest.fn(),
    updateAction: jest.fn()
  }
}));
const stat = {
  n: 2,
  mean: 50,
  median: 50,
  minimum: 0,
  maximum: 100,
  standard_deviation: 50,
  q1: 25,
  q3: 75
};
const fraction = {
  numerator: 2,
  denominator: 3,
  percentage: 66.666666
};
const provenance = {
  calculation_version: 'test/v1',
  data_as_of: '2026-11-15T12:00:00Z',
  filters: {
    exam_id: 'exam'
  },
  publication: 'published',
  cohort_definition: 'Dated enrollments',
  achievement_definition: 'Valid assessed marks',
  participation_definition: 'Assessed / scheduled',
  quartiles: 'R7',
  standard_deviation: 'Population',
  percentile: 'Midrank',
  ranking_method: 'competition',
  minimum_sample: 10,
  exclusions: {
    absent: 1
  },
  eligibility_confirmed: false,
  limitations: ['Teacher history unavailable']
};
const report: Report = {
  exam: {
    id: 'exam',
    name: 'Custom school exam',
    results_published: true
  },
  summary: {
    students: 3,
    subjects: 1,
    complete_students: 0,
    mean_percentage: null,
    median_percentage: null,
    aggregate_definition: 'Complete eligible totals',
    pass_rate: {
      numerator: 0,
      denominator: 0,
      percentage: null
    },
    participation: fraction,
    entry_completion: fraction,
    needing_support: 1,
    states: {
      assessed: 2,
      absent: 1
    },
    invalid_records: 0
  },
  subjects: [{
    key: 'section:math',
    subject_id: 'math',
    subject_name: 'Mathematics',
    class_id: 'grade',
    class_section_id: 'section',
    class_name: '5',
    section_name: 'A',
    max_marks: 100,
    passing_marks: 40,
    statistics: stat,
    raw_statistics: stat,
    states: {
      assessed: 2,
      absent: 1
    },
    eligible_n: 3,
    participation: fraction,
    entry_completion: fraction,
    pass: {
      numerator: 1,
      denominator: 2,
      percentage: 50
    },
    distinction_rate: null,
    grade_distribution: [{
      grade: 'Pass',
      n: 1
    }, {
      grade: 'Support',
      n: 1
    }],
    distribution: [{
      from: 0,
      to: 20,
      n: 1
    }, {
      from: 80,
      to: 100,
      n: 1
    }],
    highest_tied_n: 1,
    lowest_tied_n: 1,
    low_sample: true
  }],
  comparisons: [],
  insights: [{
    id: 'support',
    rule_id: 'subject-support:math',
    rule_version: '1',
    severity: 'attention',
    title: 'Review support in Mathematics',
    evidence: {
      below_pass_n: 1,
      assessed_n: 2
    },
    filters: {
      exam_id: 'exam',
      class_section_id: 'section',
      subject_id: 'math'
    },
    n: 2,
    sufficient_data: false,
    data_as_of: provenance.data_as_of,
    deep_link: '/admin/exam-analytics?exam_id=exam'
  }],
  provenance,
  dependencies: {
    teacher_outcomes: 'Historical assignments unavailable'
  }
};
const studentProfile: StudentProfile = {
  student: {student_id:'zero',display_name:'Asha',admission_no:'001',class_section_id:'section',complete:false,percentage:null,obtained:null,maximum:null,rank:null,percentile:null,support_subjects:['math']},
  subjects:[{subject_id:'math',subject_name:'Mathematics',class_section_id:'section',cohort_label:'5-A',state:'assessed',score:0,max_marks:100,percentage:0,grade:'Support',benchmark:stat,deviation_pp:-50,change_pp:null,cohort_change_pp:null,trend:'No sustained trend established',history:[]}],
  attendance:{recorded_days:0,present_days:0,absent_days:0,scope:'Recorded attendance'},provenance,timeline:[]
};
const props = (): PanelProps => ({
  report,
  filters: {
    exam_id: 'exam',
    class_section_id: 'section'
  },
  context: {
    years: [],
    academic_year_id: 'year',
    exams: [],
    class_sections: [],
    exam_types: [],
    subjects: [],
    owners: []
  },
  refresh: 0,
  update: jest.fn(),
  onError: jest.fn(),
  onStudents: jest.fn(),
  onStudent: jest.fn()
});
let tree: any;
const visible = () => tree.root.findAllByType(Text).map((n: any) => n.props.children).flat(Infinity).filter((v: any) => typeof v === 'string' || typeof v === 'number').join(' ');
const button = (label: string) => tree.root.findAll((n: any) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = {
    user: {
      id: 'operator'
    },
    schoolId: 1
  };
  mockParams = {
    academic_year_id: 'year',
    exam_id: 'exam'
  };
  jest.mocked(api.students).mockResolvedValue({
    page: 1,
    limit: 25,
    total: 1,
    provenance,
    students: [{
      student_id: 'zero',
      display_name: 'Asha',
      admission_no: '001',
      class_section_id: 'section',
      complete: false,
      percentage: null,
      obtained: null,
      maximum: null,
      rank: null,
      percentile: null,
      support_subjects: ['math'],
      subjects: [{
        subject_id: 'math',
        subject_name: 'Mathematics',
        class_section_id: 'section',
        state: 'assessed',
        score: 0,
        max_marks: 100,
        percentage: 0,
        grade: 'Support',
        passed: false,
        published: false
      }]
    }]
  });
  jest.mocked(api.student).mockResolvedValue(studentProfile);
  jest.mocked(api.actions).mockResolvedValue([]);
  jest.mocked(api.views).mockResolvedValue([]);
});
afterEach(() => {
  act(() => tree?.unmount());
});
it('shows assessed class results when the complete-results mean is unavailable', async () => {
  const p = props();
  await act(async () => {
    tree = create(<OverviewPanel {...p} />);
  });
  expect(visible()).toContain('Low sample; descriptive only');
  expect(visible()).toMatch(/Complete-results mean\s+—/);
  expect(visible()).toMatch(/Overall class percentage\s+50%/);
  expect(visible()).toMatch(/Overall class average\s+50 \/ 100/);
  const math = p.report.subjects[0];
  await act(async () => {
    tree.update(<OverviewPanel {...p} report={{ ...p.report, subjects: [{ ...math, statistics: { ...stat, mean: 0 } }] }} />);
  });
  expect(visible()).toMatch(/Overall class percentage\s+0%/);
  expect(visible()).toMatch(/Overall class average\s+0 \/ 100/);
  await act(async () => {
    tree.update(<OverviewPanel {...p} report={{ ...p.report, subjects: [{ ...math, statistics: { ...stat, n: 0, mean: null } }] }} />);
  });
  expect(visible()).toMatch(/Overall class percentage\s+—/);
  expect(visible()).toMatch(/Overall class average\s+—/);
  expect(visible()).toContain('No assessed marks available.');
  await act(async () => {
    button('Support opportunities: 1. Learners below a configured paper pass mark').props.onPress();
  });
  expect(p.onStudents).toHaveBeenCalledWith('support');
});
it('heatmap cell drills down with the exact class/subject and accessible value', async () => {
  const p = props();
  await act(async () => {
    tree = create(<HeatmapPanel {...p} />);
  });
  const cell = button('5-A, Mathematics, mean, 50%, n=2');
  expect(cell).toBeDefined();
  await act(async () => cell.props.onPress());
  expect(p.onStudents).toHaveBeenCalledWith('', {
    class_section_id: 'section',
    subject_id: 'math',
    student_id: undefined
  });
  expect(visible()).toContain('0%');
});
it('unpublished class records preserve a legitimate zero and open Student 360', async () => {
  const p = props();
  await act(async () => {
    tree = create(<RecordsPanel {...p} state="" setState={jest.fn()} />);
  });
  expect(visible()).toContain('Class average');
  expect(visible()).toContain('Class minimum');
  expect(visible()).toContain('Class maximum');
  expect(visible()).toContain('Selected student');
  expect(visible()).not.toContain('Mathematics: 0/100');
  await act(async () => button('Show detailed records').props.onPress());
  expect(visible()).toContain('Mathematics: 0/100');
  expect(visible()).toContain('Overall incomplete or eligibility unconfirmed');
  await act(async () => button('Open student Asha').props.onPress());
  expect(p.onStudent).toHaveBeenCalledWith('zero');
  expect(api.students).toHaveBeenCalledWith(p.filters, expect.objectContaining({
    limit: 10,
    page: 1
  }));
});
it('support creation requires concern, action, objective and date', async () => {
  const p = props();
  await act(async () => {
    tree = create(<PlansPanel {...p} />);
  });
  expect(button('Assign support plan with evidence').props.disabled).toBe(true);
  expect(api.createActions).not.toHaveBeenCalled();
});
it('saved views clear stale dependent filters and retain the saved scope', async () => {
  const p = props();
  jest.mocked(api.views).mockResolvedValue([{
    id: 'v',
    name: 'Saved math',
    filters: {
      exam_id: 'other',
      subject_id: 'math'
    }
  }]);
  await act(async () => {
    tree = create(<ReportsPanel {...p} capabilities={{
      enabled: true,
      policy: {
        minimum_sample: 10
      },
      ranking_method: 'competition',
      calculation_version: 'v1'
    }} onConfigure={jest.fn()} />);
  });
  await act(async () => button('Open Saved math').props.onPress());
  expect(p.update).toHaveBeenCalledWith(expect.objectContaining({
    exam_id: 'other',
    subject_id: 'math',
    class_section_id: undefined,
    baseline_exam_id: undefined
  }), true);
});
it('disabled pilot preserves existing workflow without fetching private summaries', async () => {
  jest.mocked(api.capabilities).mockResolvedValue({
    enabled: false,
    policy: {
      minimum_sample: 10
    },
    ranking_method: 'competition',
    calculation_version: 'v1'
  });
  await act(async () => {
    tree = create(<ExamIntelligenceScreen />);
  });
  expect(visible()).toContain('Enable the school pilot');
  expect(button('Existing analytics')).toBeDefined();
  expect(api.summary).not.toHaveBeenCalled();
});
it('retains workspace context in a real screen heatmap drilldown', async () => {
  mockParams = {
    academic_year_id: 'year',
    exam_id: 'exam',
    workspace: 'Heatmaps'
  };
  jest.mocked(api.capabilities).mockResolvedValue({
    enabled: true,
    policy: {
      minimum_sample: 10
    },
    ranking_method: 'competition',
    calculation_version: 'v1'
  });
  jest.mocked(api.context).mockResolvedValue({
    years: [{
      id: 'year',
      code: '2026'
    }],
    academic_year_id: 'year',
    exams: [{
      id: 'exam',
      name: 'Exam',
      exam_type: 'custom',
      results_published: true
    }],
    class_sections: [],
    exam_types: ['custom'],
    subjects: [],
    owners: []
  });
  jest.mocked(api.summary).mockResolvedValue(report);
  await act(async () => {
    tree = create(<ExamIntelligenceScreen />);
  });
  await act(async () => button('5-A, Mathematics, mean, 50%, n=2').props.onPress());
  expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({
    params: expect.objectContaining({
      class_section_id: 'section',
      subject_id: 'math',
      workspace: 'Class analysis',
      result_state: ''
    })
  }));
  expect(button('Next matrix rows')).toBeDefined();
});
it('PDF evidence escapes names/notes and includes private action context explicitly', () => {
  const markup = intelligenceReportHtml({
    ...report,
    exam: {
      ...report.exam,
      name: '<script>alert(1)</script>'
    }
  }, 'తెలుగు School', 'School address', {
    actions: [{
      id: 'a',
      student_id: 's',
      display_name: 'Learner',
      title: 'Support',
      description: 'Practice',
      owner_name: 'Owner',
      target_date: '2026-12-01',
      status: 'FOLLOW_UP',
      measurable_objective: 'Reach pass rule',
      academic_context: {
        data_as_of: '2026-11-15',
        filters: {
          exam_id: 'exam'
        }
      },
      academic_progress_notes: [{
        user_id: 'owner',
        at: '2026-11-16',
        note: '<img onerror=alert(1)>'
      }]
    }]
  });
  expect(markup).toContain('తెలుగు School');
  expect(markup).toContain('&lt;script&gt;');
  expect(markup).not.toContain('<script>');
  expect(markup).toContain('&lt;img onerror=alert(1)&gt;');
  expect(markup).toContain('Evidence captured');
});
it('analytics semantic palettes meet 4.5:1 text contrast in both themes', () => {
  const luminance = (hex: string) => {
    const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  };
  for (const dark of [false, true]) for (const [value, change, state] of [[0, false, ''], [40, false, ''], [60, false, ''], [80, false, ''], [100, false, ''], [-20, true, ''], [0, true, ''], [20, true, ''], ...['absent', 'pending', 'exempt', 'withheld', 'invalid', 'unsubmitted'].map(s => [null, false, s])] as [number | null, boolean, string][]) {
    const color = analyticsCell(value, dark, change, state),
      a = luminance(color.color),
      b = luminance(color.backgroundColor);
    expect((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toBeGreaterThanOrEqual(4.5);
  }
});
it('clears sensitive views on canonical account or permission changes', async () => {
  mockAuth = {
    user: {
      userId: 'first',
      roles: ['admin'],
      permissions: ['admin.manage']
    },
    schoolId: 1
  };
  jest.mocked(api.capabilities).mockResolvedValue({
    enabled: true,
    policy: {
      minimum_sample: 10
    },
    ranking_method: 'competition',
    calculation_version: 'v1'
  });
  jest.mocked(api.context).mockResolvedValue({
    years: [],
    academic_year_id: 'year',
    exams: [{
      id: 'exam',
      name: 'Exam',
      exam_type: 'custom',
      results_published: true
    }],
    class_sections: [],
    exam_types: [],
    subjects: [],
    owners: []
  });
  jest.mocked(api.summary).mockResolvedValue(report);
  await act(async () => {
    tree = create(<ExamIntelligenceScreen />);
  });
  expect(visible()).toContain('Custom school exam');
  mockAuth = {
    user: {
      userId: 'second',
      roles: ['teacher'],
      permissions: []
    },
    schoolId: 1
  };
  jest.mocked(api.capabilities).mockRejectedValueOnce(new Error('Forbidden'));
  await act(async () => {
    tree.update(<ExamIntelligenceScreen />);
  });
  expect(visible()).not.toContain('Custom school exam');
  expect(visible()).toContain('Forbidden');
});
it('KPI drilldowns carry the result filter into the destination URL and records request', async () => {
  jest.mocked(api.capabilities).mockResolvedValue({
    enabled: true,
    policy: {
      minimum_sample: 10
    },
    ranking_method: 'competition',
    calculation_version: 'v1'
  });
  jest.mocked(api.context).mockResolvedValue({
    years: [],
    academic_year_id: 'year',
    exams: [{
      id: 'exam',
      name: 'Exam',
      exam_type: 'custom',
      results_published: true
    }],
    class_sections: [],
    exam_types: [],
    subjects: [],
    owners: []
  });
  jest.mocked(api.summary).mockResolvedValue(report);
  await act(async () => {
    tree = create(<ExamIntelligenceScreen />);
  });
  await act(async () => button('Support opportunities: 1. Learners below a configured paper pass mark').props.onPress());
  const destination = mockPush.mock.calls.at(-1)?.[0];
  expect(destination.params).toEqual(expect.objectContaining({
    workspace: 'Class analysis',
    result_state: 'support'
  }));
  expect(visible()).toContain('Attention, with evidence');
  mockParams = destination.params;
  await act(async () => tree.update(<ExamIntelligenceScreen />));
  expect(api.students).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({
    state: 'support'
  }));
});

it('does not display an old snapshot under newly selected filters while a request is pending',async()=>{
 jest.mocked(api.capabilities).mockResolvedValue({enabled:true,policy:{minimum_sample:10},ranking_method:'competition',calculation_version:'v1'});
 jest.mocked(api.context).mockResolvedValue({years:[],academic_year_id:'year',exams:[],class_sections:[],exam_types:[],subjects:[],owners:[]});
 jest.mocked(api.summary).mockResolvedValueOnce(report);
 await act(async()=>{tree=create(<ExamIntelligenceScreen/>);});
 expect(visible()).toContain('Custom school exam');
 jest.mocked(api.summary).mockReturnValueOnce(new Promise(()=>{}));
 mockParams={academic_year_id:'year',exam_id:'pending-exam'};
 await act(async()=>{tree.update(<ExamIntelligenceScreen/>);});
 expect(visible()).not.toContain('Custom school exam');expect(visible()).toContain('Refreshing the evidence');
});

it('the unpublished exam home shows every scheduled subject, preserves zero and opens subject evidence', async () => {
  const p = props();
  const math = report.subjects[0];
  p.filters = { exam_id: 'exam' };
  p.report = {...report, exam: {...report.exam, results_published: false}, subjects: [
    {...math, statistics: {...stat, n: 2, mean: 0}},
    {...math, key: 'other-section:math', class_section_id: 'other-section', section_name: 'B', statistics: {...stat, n: 8, mean: 75}, pass: {numerator: 7, denominator: 8, percentage: 87.5}},
    {...math, key: 'missing', subject_id: 'missing', subject_name: 'Science', statistics: {...stat, n: 0, mean: null}},
    ...['Art', 'English', 'Music', 'Reading', 'Telugu', 'Writing'].map((name, index) => ({
      ...math, key: name, subject_id: name, subject_name: name, statistics: {...stat, n: 1, mean: index * 20}
    }))
  ]};
  await act(async () => { tree = create(<OverviewPanel {...p} />); });
  expect(visible().indexOf('Subject performance')).toBeLessThan(visible().indexOf('Learners in focus'));
  expect(visible()).toMatch(/Overall exam percentage\s+56\.3%/);
  expect(visible()).toMatch(/Overall exam average\s+51\.4 \/ 100/);
  expect(visible()).toMatch(/8\s+subjects/);
  expect(button('Mathematics, 2 sections. Mean score 60%. 10 assessed')).toBeDefined();
  expect(button('Science, 5-A. Mean score unavailable. 0 assessed')).toBeDefined();
  expect(button('Art, 5-A. Mean score 0%. 1 assessed')).toBeDefined();
  await act(async () => button('Writing, 5-A. Mean score 100%. 1 assessed').props.onPress());
  await act(async () => button('Open subject evidence').props.onPress());
  expect(p.onStudents).toHaveBeenCalledWith('', {class_section_id: 'section', subject_id: 'Writing'});
  await act(async () => button('Mathematics, 2 sections. Mean score 60%. 10 assessed').props.onPress());
  await act(async () => button('Open subject evidence').props.onPress());
  expect(p.onStudents).toHaveBeenLastCalledWith('', {class_section_id: undefined, subject_id: 'math'});
  await act(async () => button('Pass rate').props.onPress());
  expect(button('Mathematics, 2 sections. Pass rate 80%. 8 of 10 entries')).toBeDefined();
  await act(async () => button('Marks entry').props.onPress());
  expect(button('Mathematics, 2 sections. Marks entry 66.7%. 4 of 6 entries')).toBeDefined();
});
it('keeps the class percentage and average across all subjects under a subject filter', async () => {
  const p = props();
  const math = p.report.subjects[0];
  const science = {
    ...math, key: 'section:science', subject_id: 'science', subject_name: 'Science', max_marks: 50,
    statistics: { ...stat, n: 1, mean: 100 }
  };
  jest.mocked(api.summary).mockResolvedValueOnce({ ...p.report, subjects: [math, science] });
  p.filters = { ...p.filters, subject_id: 'math', baseline_exam_id: 'earlier' };
  await act(async () => { tree = create(<OverviewPanel {...p} />); });
  const [request] = jest.mocked(api.summary).mock.lastCall!;
  expect(request).toMatchObject({ exam_id: 'exam', class_section_id: 'section' });
  expect(request.subject_id).toBeUndefined();
  expect(request.baseline_exam_id).toBeUndefined();
  expect(visible()).toMatch(/Overall class percentage\s+60%/);
  expect(visible()).toMatch(/Overall class average\s+75 \/ 100/);
  expect(visible().indexOf('Overall class average')).toBeLessThan(visible().indexOf('Mathematics'));
  expect(button('Science, 5-A. Mean score 100%. 1 assessed')).toBeUndefined();
});
it('shows the selected subject’s remaining students below the chart and keeps the evidence filter', async () => {
  const p = props();
  const page = await api.students(p.filters, { page: 1, limit: 10 });
  const learner = page.students[0];
  const failed = {
    ...learner,
    subjects: learner.subjects.map(subject => ({ ...subject, matches_filter: true }))
  };
  const absent = {
    ...learner,
    student_id: 'absent-id',
    display_name: 'Tara',
    subjects: learner.subjects.map(subject => ({ ...subject, state: 'medical_absence', score: null, matches_filter: true }))
  };
  const missing = {
    ...learner,
    student_id: 'missing-id',
    display_name: 'Riya',
    subjects: learner.subjects.map(subject => ({ ...subject, state: 'unsubmitted', score: null, matches_filter: true }))
  };
  jest.mocked(api.students).mockImplementation(async (filters, options) => {
    const results = options.state === 'support' ? [failed]
      : options.state === 'nonparticipating' && filters.subject_id === 'math' ? [absent, missing]
      : options.state === 'incomplete_entry' ? [missing] : [];
    return { ...page, students: results, total: results.length };
  });
  const math = p.report.subjects[0];
  p.report = { ...p.report, subjects: [
    math,
    { ...math, key: 'section:science', subject_id: 'science', subject_name: 'Science', participation: { numerator: 3, denominator: 3, percentage: 100 } }
  ] };
  p.filters = { ...p.filters, baseline_exam_id: 'earlier' };
  await act(async () => { tree = create(<OverviewPanel {...p} />); });
  expect(visible()).toMatch(/Overall class percentage\s+50%/);
  expect(visible()).not.toContain('Students below the pass mark');

  await act(async () => button('Pass rate').props.onPress());
  expect(visible()).toMatch(/Overall class percentage\s+50%/);
  expect(visible()).toMatch(/Overall class average\s+50 \/ 100/);
  expect(visible()).toContain('Students below the pass mark');
  expect(visible()).toContain('Asha');
  expect(visible()).toContain('0 / 100');
  expect(api.students).toHaveBeenLastCalledWith(
    expect.objectContaining({ exam_id: 'exam', class_section_id: 'section', subject_id: 'math', baseline_exam_id: undefined }),
    expect.objectContaining({ page: 1, state: 'support' })
  );
  await act(async () => button('Open student Asha, admission 001, 0 / 100').props.onPress());
  expect(p.onStudent).toHaveBeenCalledWith(learner.student_id, 'math');
  await act(async () => button('Open subject evidence').props.onPress());
  expect(p.onStudents).toHaveBeenCalledWith('support', { class_section_id: 'section', subject_id: 'math' });

  await act(async () => button('Participation').props.onPress());
  expect(visible()).toContain('Students without an assessed result');
  expect(visible()).toContain('Tara');
  expect(visible()).toContain('Medical absence');
  expect(visible()).toContain('Riya');
  expect(visible()).not.toContain('Asha');
  expect(api.students).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ state: 'nonparticipating' }));

  await act(async () => button('Science, 5-A. Participation 100%. 3 of 3 entries').props.onPress());
  expect(visible()).toContain('All eligible students have an assessed result.');
  expect(visible()).not.toContain('Tara');
  expect(api.students).toHaveBeenLastCalledWith(expect.objectContaining({ subject_id: 'science' }), expect.objectContaining({ page: 1 }));

  await act(async () => button('Marks entry').props.onPress());
  expect(visible()).toContain('Students with incomplete marks entry');
  expect(visible()).toContain('Riya');
  expect(visible()).toContain('Marks missing');
});
it('history graphs describe gaps as unavailable rather than zero scores', async () => {
  await act(async () => { tree = create(<HistoryChart points={[{label:'First',value:0},{label:'Pending',value:null},{label:'Latest',value:80}]} />); });
  const description = tree.root.findAll((node: any) => typeof node.props.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('Assessment history'))[0].props.accessibilityLabel;
  expect(description).toContain('First: 0%');
  expect(description).toContain('Pending: —');
  expect(description).toContain('Latest: 80%');
});

it('mobile workspace navigation exposes every view without horizontal scrolling', async () => {
  const onSelect=jest.fn(),tabs=['Command centre','Class analysis','Comparison','Subject outcomes','Student 360','Heatmaps','Support plans','Reports & views'];
  await act(async()=>{tree=create(<WorkspaceLayoutContext.Provider value={workspaceLayout(320)}><WorkspaceTabs tabs={tabs} selected="Class analysis" onSelect={onSelect} /></WorkspaceLayoutContext.Provider>);});
  expect(button('Choose analysis workspace')).toBeDefined();
  expect(button('Heatmaps')).toBeUndefined();
  await act(async()=>button('Choose analysis workspace').props.onPress());
  for(const tab of tabs)expect(button(tab)).toBeDefined();
  await act(async()=>button('Heatmaps').props.onPress());
  expect(onSelect).toHaveBeenCalledWith('Heatmaps');
  expect(button('Choose analysis workspace').props.accessibilityState.expanded).toBe(false);
});
it('responsive layout follows the available workspace rather than the monitor width',()=>{
  expect(workspaceLayout(320)).toEqual(expect.objectContaining({phone:true,columns:2,gutter:12,splitCharts:false}));
  expect(workspaceLayout(768)).toEqual(expect.objectContaining({phone:false,tablet:true,columns:2,splitCharts:false}));
  expect(workspaceLayout(1024)).toEqual(expect.objectContaining({splitCharts:false}));
  expect(workspaceLayout(1280)).toEqual(expect.objectContaining({columns:4,splitCharts:true}));
  expect(workspaceLayout(2560).width).toBe(1800);
});

it('across-subject benchmarks convert actual paper maxima and preserve legitimate zeros',()=>{
  const profile={...studentProfile,subjects:[{...studentProfile.subjects[0],max_marks:25,score:0,percentage:0}]};
  expect(studentBenchmarkPoints(profile)[0]).toEqual(expect.objectContaining({average:12.5,minimum:0,maximumScore:25,student:0,n:2}));
  expect(studentBenchmarkPoints(profile,true)[0]).toEqual(expect.objectContaining({average:50,minimum:0,maximumScore:100,student:0}));
  const pending={...profile,subjects:[{...profile.subjects[0],state:'pending',score:null,percentage:null,benchmark:{...stat,n:0}}]};
  expect(studentBenchmarkPoints(pending)[0]).toEqual(expect.objectContaining({student:null,average:null,minimum:null,maximumScore:null}));
});
it('four-line chart exposes its bottom legend and raw or normalized point values',async()=>{
  await act(async()=>{tree=create(<StudentBenchmarkChart profile={studentProfile} />);});
  for(const label of ['Class average','Class minimum','Class maximum','Selected student'])expect(visible()).toContain(label);
  await act(async()=>button('Inspect Mathematics benchmark').props.onPress());
  expect(visible()).toContain('0');
  await act(async()=>button('Percentage').props.onPress());
  expect(tree.root.findAll((node:any)=>typeof node.props.accessibilityLabel==='string'&&node.props.accessibilityLabel.includes('Mathematics: student 0%, class average 50%, minimum 0%, maximum 100%')).length).toBeGreaterThan(0);
});
it('student comparison requests every subject and ignores a late result from the prior selection',async()=>{
  let finishFirst!:(value:StudentProfile)=>void;
  const pending=new Promise<StudentProfile>(resolve=>{finishFirst=resolve;});
  jest.mocked(api.student).mockReturnValueOnce(pending).mockResolvedValueOnce({...studentProfile,student:{...studentProfile.student,student_id:'second',display_name:'Second learner'}});
  const filters={exam_id:'exam',subject_id:'math'};
  await act(async()=>{tree=create(<SelectedStudentBenchmark filters={filters} studentId="first" refresh={0} onError={jest.fn()} />);});
  await act(async()=>{tree.update(<SelectedStudentBenchmark filters={filters} studentId="second" refresh={0} onError={jest.fn()} />);});
  await act(async()=>finishFirst({...studentProfile,student:{...studentProfile.student,display_name:'Prior learner'}}));
  expect(visible()).toContain('Second learner');
  expect(visible()).not.toContain('Prior learner');
  expect(api.student).toHaveBeenLastCalledWith(expect.objectContaining({student_id:'second',subject_id:undefined}));
});

it('Student 360 keeps the across-subject graph complete when a subject detail filter is active',async()=>{
  const p=props();p.filters={...p.filters,student_id:'zero',subject_id:'math'};
  await act(async()=>{tree=create(<StudentPanel {...p} />);});
  expect(api.student).toHaveBeenCalledWith(expect.objectContaining({student_id:'zero',subject_id:undefined}));
  expect(visible()).toContain('Across-subject performance');
  expect(visible()).toContain('Class average');
  expect(visible()).toContain('Selected student');
});

const directoryPage=(page:number,id='zero',name='Asha',total=24)=>({page,limit:10,total,provenance,students:[{...studentProfile.student,student_id:id,display_name:name,subjects:[]}]});
it('pagination fetches the next server page and shows loading without the prior student graph',async()=>{
  let finish!:(value:ReturnType<typeof directoryPage>)=>void;
  jest.mocked(api.students).mockResolvedValueOnce(directoryPage(1)).mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
  jest.mocked(api.student).mockResolvedValueOnce(studentProfile).mockResolvedValueOnce({...studentProfile,student:{...studentProfile.student,student_id:'second',display_name:'Second learner'}});
  await act(async()=>{tree=create(<RecordsPanel {...props()} state="" setState={jest.fn()} />);});
  expect(visible()).toContain('Page 1 of 3');
  await act(async()=>button('Next page').props.onPress());
  expect(visible()).toContain('Loading students on page 2');
  expect(button('Next page').props.disabled).toBe(true);
  expect(visible()).not.toContain('Class average');
  await act(async()=>finish(directoryPage(2,'second','Second learner')));
  expect(api.students).toHaveBeenLastCalledWith(expect.anything(),expect.objectContaining({page:2,limit:10}));
  expect(visible()).toContain('Page 2 of 3');
  expect(visible()).toContain('Second learner');
});
it('student search is server-wide within the cohort, resets pagination and supports page-size changes',async()=>{
  jest.useFakeTimers();
  try{
    jest.mocked(api.students).mockResolvedValueOnce(directoryPage(1)).mockResolvedValueOnce(directoryPage(2,'other','Other learner')).mockResolvedValueOnce(directoryPage(1,'found','Charan',1)).mockResolvedValue(directoryPage(1,'found','Charan',1));
    await act(async()=>{tree=create(<RecordsPanel {...props()} state="" setState={jest.fn()} />);});
    await act(async()=>button('Next page').props.onPress());
    const input=tree.root.findAll((node:any)=>node.props.accessibilityLabel==='Search students'&&typeof node.props.onChangeText==='function')[0];
    await act(async()=>input.props.onChangeText('Charan'));
    expect(visible()).toContain('Searching students');
    await act(async()=>jest.advanceTimersByTime(250));
    expect(api.students).toHaveBeenLastCalledWith(expect.objectContaining({student_id:undefined}),expect.objectContaining({page:1,search:'Charan',limit:10}));
    expect(visible()).toContain('Page 1 of 1');
    await act(async()=>button('Filter and sort students').props.onPress());
    const size=tree.root.findAll((node:any)=>node.props.label==='Students per page'&&typeof node.props.onChange==='function')[0];
    await act(async()=>size.props.onChange('25'));
    expect(api.students).toHaveBeenLastCalledWith(expect.anything(),expect.objectContaining({page:1,limit:25,search:'Charan'}));
    await act(async()=>button('Clear student search').props.onPress());
    expect(api.students).toHaveBeenLastCalledWith(expect.anything(),expect.objectContaining({page:1,search:''}));
  }finally{jest.clearAllTimers();jest.useRealTimers();}
});
it('student page failures stop loading and can be retried',async()=>{
  jest.mocked(api.students).mockRejectedValueOnce(new Error('Temporary lookup failure')).mockResolvedValueOnce(directoryPage(1));
  await act(async()=>{tree=create(<RecordsPanel {...props()} state="" setState={jest.fn()} />);});
  expect(visible()).toContain('Temporary lookup failure');
  expect(visible()).not.toContain('Loading students on page');
  await act(async()=>button('Retry loading students').props.onPress());
  expect(visible()).toContain('Class average');
  expect(visible()).not.toContain('Temporary lookup failure');
});
it('direct Student 360 lookup searches by admission number and opens the selected analysis',async()=>{
  jest.useFakeTimers();
  try{
    const onSelect=jest.fn();jest.mocked(api.students).mockResolvedValue(directoryPage(1,'found','Found learner',1));
    await act(async()=>{tree=create(<StudentFinder filters={{exam_id:'exam',class_section_id:'section',student_id:'current'}} refresh={0} onSelect={onSelect} />);});
    expect(api.students).not.toHaveBeenCalled();
    const input=tree.root.findAll((node:any)=>node.props.accessibilityLabel==='Find another student'&&typeof node.props.onChangeText==='function')[0];
    await act(async()=>input.props.onChangeText('001'));
    await act(async()=>jest.advanceTimersByTime(250));
    expect(api.students).toHaveBeenCalledWith(expect.objectContaining({exam_id:'exam',class_section_id:'section',student_id:undefined}),expect.objectContaining({search:'001',page:1,limit:10}));
    await act(async()=>button('View analysis for Found learner, admission 001').props.onPress());
    expect(onSelect).toHaveBeenCalledWith('found');
    expect(tree.root.findAll((node:any)=>node.props.accessibilityLabel==='Find another student'&&node.props.value==='').length).toBeGreaterThan(0);
  }finally{jest.clearAllTimers();jest.useRealTimers();}
});

it('student graph failures show a retry instead of remaining in the loading state',async()=>{
  jest.mocked(api.student).mockRejectedValueOnce(new Error('Comparison unavailable')).mockResolvedValueOnce(studentProfile);
  await act(async()=>{tree=create(<SelectedStudentBenchmark filters={{exam_id:'exam'}} studentId="zero" refresh={0} onError={jest.fn()} />);});
  expect(visible()).toContain('Comparison unavailable');
  await act(async()=>button('Retry student analysis').props.onPress());
  expect(visible()).toContain('Class average');
  expect(visible()).not.toContain('Comparison unavailable');
});
it('Student 360 can search before a learner is selected',async()=>{
  await act(async()=>{tree=create(<StudentPanel {...props()} />);});
  expect(tree.root.findAll((node:any)=>node.props.accessibilityLabel==='Find another student'&&typeof node.props.onChangeText==='function').length).toBeGreaterThan(0);
  expect(api.student).not.toHaveBeenCalled();
});

it('chart legend controls hide reference lines while retaining at least one visible series',async()=>{
  await act(async()=>{tree=create(<StudentBenchmarkChart profile={studentProfile} />);});
  const summary=()=>tree.root.findAll((node:any)=>typeof node.props.accessibilityLabel==='string'&&node.props.accessibilityLabel.startsWith('Across-subject comparison'))[0].props.accessibilityLabel;
  expect(summary()).toContain('Visible lines: Class average, Class minimum, Class maximum, Selected student');
  for(const name of ['Class average','Class minimum','Class maximum'])await act(async()=>button(`Toggle ${name} line`).props.onPress());
  expect(summary()).toContain('Visible lines: Selected student.');
  await act(async()=>button('Toggle Selected student line').props.onPress());
  expect(button('Toggle Selected student line').props.accessibilityState.selected).toBe(true);
  await act(async()=>button('Toggle Class average line').props.onPress());
  expect(button('Toggle Class average line').props.accessibilityState.selected).toBe(true);
  expect(summary()).toContain('Mathematics: student 0, class average 50');
});
it('subject focus displays unavailable student marks as gaps while keeping real class benchmarks',async()=>{
  const profile={...studentProfile,subjects:[studentProfile.subjects[0],{...studentProfile.subjects[0],subject_id:'science',subject_name:'Science',state:'pending',score:null,percentage:null}]};
  await act(async()=>{tree=create(<StudentBenchmarkChart profile={profile} />);});
  await act(async()=>button('Inspect Science benchmark').props.onPress());
  expect(visible()).toContain('pending');
  expect(visible()).toContain('Missing marks appear as gaps.');
  expect(tree.root.findAll((node:any)=>typeof node.props.accessibilityLabel==='string'&&node.props.accessibilityLabel.includes('Science: student —, class average 50, minimum 0, maximum 100')).length).toBeGreaterThan(0);
});
