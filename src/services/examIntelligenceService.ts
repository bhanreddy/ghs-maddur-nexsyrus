import { api } from './apiClient';
export type Filters = {
  academic_year_id?: string;
  exam_type?: string;
  exam_id?: string;
  class_section_id?: string;
  subject_id?: string;
  baseline_exam_id?: string;
  baseline_class_section_id?: string;
  student_id?: string;
};
export interface Stat {
  n: number;
  mean: number | null;
  median: number | null;
  minimum: number | null;
  maximum: number | null;
  standard_deviation: number | null;
  q1: number | null;
  q3: number | null;
}
export interface Fraction {
  numerator: number;
  denominator: number;
  percentage: number | null;
}
export interface Provenance {
  source_revision?: string;
  calculation_version: string;
  data_as_of: string;
  filters: Filters;
  publication: string;
  cohort_definition: string;
  achievement_definition: string;
  participation_definition: string;
  quartiles: string;
  standard_deviation: string;
  percentile: string;
  ranking_method: string;
  minimum_sample: number;
  exclusions: Record<string, number>;
  eligibility_confirmed: boolean;
  limitations: string[];
}
export interface SubjectSummary {
  key: string;
  subject_id: string;
  subject_name: string;
  class_id: string;
  class_section_id: string;
  class_name: string;
  section_name: string;
  max_marks: number;
  passing_marks: number | null;
  statistics: Stat;
  raw_statistics: Stat;
  states: Record<string, number>;
  eligible_n: number;
  participation: Fraction;
  entry_completion: Fraction;
  pass: Fraction;
  distinction_rate: number | null;
  grade_distribution: {
    grade: string;
    n: number;
  }[];
  distribution: {
    from: number;
    to: number;
    n: number;
  }[];
  highest_tied_n: number;
  lowest_tied_n: number;
  low_sample: boolean;
}
export interface Comparison {
  key: string;
  subject_id: string;
  subject_name: string;
  class_section_id: string;
  comparison: {
    chronology: 'forward' | 'same_date' | 'reverse' | 'undated';
    baseline_raw_statistics?: Stat;
    current_raw_statistics?: Stat;
    baseline_max_marks?: number;
    current_max_marks?: number;
    current_roster_n: number;
    baseline_roster_n: number;
    new_valid_results: number;
    lost_valid_results: number;
    baseline_statistics?: Stat;
    current_statistics?: Stat;
    band_migration?: {
      from: number;
      to: number;
      n: number;
    }[];
    status: string;
    reasons: string[];
    limitations: string[];
    matched_n: number;
    current_n: number;
    baseline_n: number;
    coverage_percentage: number | null;
    entrants: number;
    leavers: number;
    low_sample: boolean;
    mean_delta_pp: number | null;
    improving_n: number | null;
    declining_n: number | null;
  };
}
export interface Insight {
  id: string;
  rule_id: string;
  rule_version: string;
  severity: string;
  title: string;
  evidence: Record<string, unknown>;
  filters: Filters;
  n: number;
  sufficient_data: boolean;
  data_as_of: string;
  deep_link: string;
}
export interface Report {
  exam: {
    id: string;
    name: string;
    results_published: boolean;
  };
  summary: {
    students: number;
    subjects: number;
    complete_students: number;
    mean_percentage: number | null;
    median_percentage: number | null;
    aggregate_definition: string;
    pass_rate: Fraction;
    participation: Fraction;
    entry_completion: Fraction;
    needing_support: number;
    states: Record<string, number>;
    invalid_records: number;
  };
  subjects: SubjectSummary[];
  comparisons: Comparison[];
  insights: Insight[];
  provenance: Provenance;
  dependencies: Record<string, string | null>;
}
export interface StudentSubject {
  subject_id: string;
  subject_name: string;
  class_section_id: string;
  state: string;
  score: number | null;
  max_marks: number;
  percentage: number | null;
  grade: string | null;
  pass_margin_marks?: number | null;
  next_grade?: string | null;
  next_grade_gap_pp?: number | null;
  next_grade_gap_marks?: number | null;
  passed: boolean | null;
  published: boolean;
  matches_filter?: boolean;
}
export interface StudentRow {
  student_id: string;
  display_name: string;
  admission_no: string;
  class_section_id: string;
  complete: boolean;
  percentage: number | null;
  obtained: number | null;
  maximum: number | null;
  rank: number | null;
  percentile: number | null;
  support_subjects: string[];
  subjects: StudentSubject[];
}
export interface StudentPage {
  students: StudentRow[];
  page: number;
  limit: number;
  total: number;
  provenance: Provenance;
}
export interface StudentProfile {
  student: Omit<StudentRow, 'subjects'>;
  subjects: (Omit<StudentSubject, 'class_section_id' | 'published' | 'passed' | 'matches_filter'> & {
    key?: string;
    class_section_id?: string;
    cohort_label?: string;
    benchmark: Stat;
    deviation_pp: number | null;
    change_pp: number | null;
    cohort_change_pp: number | null;
    trend: string;
    persistent_failure?: boolean;
    standard_deviation_pp?: number | null;
    history: {
      exam_id: string;
      exam_name: string;
      date: string;
      percentage: number | null;
      class_mean: number | null;
      compatible: boolean;
      state: string;
    }[];
  })[];
  attendance: {
    recorded_days: number;
    present_days: number;
    absent_days: number;
    scope: string;
  };
  provenance: Provenance;
  timeline: {
    exam_id: string;
    exam_name: string;
    date: string;
    percentage: number | null;
    rank: number | null;
    percentile: number | null;
    class_section_id: string;
  }[];
}
export interface Context {
  years: {
    id: string;
    code: string;
  }[];
  academic_year_id: string | null;
  exams: {
    id: string;
    name: string;
    exam_type: string;
    results_published: boolean;
  }[];
  class_sections: {
    id: string;
    class_id: string;
    class_name: string;
    section_name: string;
  }[];
  exam_types: string[];
  baseline_exams?: {
    id: string;
    name: string;
    academic_year_id: string;
    academic_year: string;
  }[];
  baseline_class_sections?: {
    id: string;
    academic_year_id: string;
    class_name: string;
    section_name: string;
    academic_year: string;
  }[];
  subjects: {
    id: string;
    name: string;
  }[];
  owners: {
    id: string;
    display_name: string;
  }[];
}
export interface SavedView {
  id: string;
  name: string;
  filters: Filters;
}
export interface SupportAction {
  id: string;
  student_id: string;
  display_name: string;
  title: string;
  description: string;
  owner_name: string;
  target_date: string;
  status: string;
  measurable_objective: string;
  academic_context: {
    data_as_of: string;
    filters: Filters;
  };
  outcome_metric?: {
    subjects: {
      subject_id: string;
      delta_pp: number | null;
      comparison_status: string;
    }[];
    interpretation: string;
  };
  academic_progress_notes: {
    user_id: string;
    at: string;
    note: string;
  }[];
}
export interface Capabilities {
  schema_ready?: boolean;
  enabled: boolean;
  policy: {
    minimum_sample: number;
    eligibility_confirmed?: boolean;
    [key: string]: unknown;
  };
  ranking_method: string;
  calculation_version: string;
}
const root = '/results/exam-intelligence';
const get = <T,>(path: string, params?: Record<string, unknown>): Promise<T> => api.get(`${root}${path}`, params, {
  silent: true
});
export const ExamIntelligenceService = {
  search: (filters: Filters, search: string) => get<SearchHit[]>('/search', {
    ...filters,
    search
  }),
  trends: (filters: Filters) => get<TrendHistory>('/trends', filters),
  compareStudents: (filters: Filters, peerId: string) => get<StudentComparison>('/student-comparison', {
    ...filters,
    peer_id: peerId
  }),
  capabilities: () => get<Capabilities>('/capabilities'),
  configure: (body: {
    enabled?: boolean;
    policy?: Record<string, unknown>;
  }): Promise<Capabilities> => api.put(`${root}/configuration`, body),
  context: (filters: Filters) => get<Context>('/context', filters),
  summary: (filters: Filters) => get<Report>('/summary', filters),
  students: (filters: Filters, options: {
    page?: number;
    limit?: number;
    sort?: string;
    search?: string;
    state?: string;
  }) => get<StudentPage>('/students', {
    ...filters,
    ...options
  }),
  student: (filters: Filters) => get<StudentProfile>('/student', filters),
  views: () => get<SavedView[]>('/views'),
  saveView: (name: string, filters: Filters): Promise<SavedView> => api.post(`${root}/views`, {
    name,
    filters
  }),
  deleteView: (id: string) => api.delete(`${root}/views/${id}`),
  actions: (filters: Filters) => get<SupportAction[]>('/actions', filters),
  createActions: (body: {
    filters: Filters;
    title: string;
    description: string;
    measurable_objective: string;
    assigned_to?: string;
    target_date: string;
  }): Promise<{
    n: number;
  }> => api.post(`${root}/actions`, body),
  updateAction: (id: string, body: {
    note?: string;
    status?: string;
    follow_up_exam_id?: string;
  }): Promise<{
    outcome_metric?: {
      subjects: {
        subject_id: string;
        delta_pp: number | null;
        comparison_status: string;
      }[];
      interpretation: string;
    };
  }> => api.patch(`${root}/actions/${id}`, body),
  exportWorkbook: (filters: Filters) => get<{
    filename: string;
    content_base64: string;
  }>('/export', {
    ...filters,
    include_students: String(Boolean(filters.class_section_id || filters.student_id)),
    format: 'xlsx'
  }),
  export: (filters: Filters, students = false) => get<{
    filename: string;
    csv: string;
    report: Report;
    student?: StudentProfile;
    actions?: SupportAction[];
  }>('/export', {
    ...filters,
    include_students: String(students)
  })
};
export interface SearchHit {
  type: string;
  id: string;
  label: string;
  filters: Filters;
}
export interface TrendHistory {
  points: {
    exam: {
      id: string;
      name: string;
    };
    subjects: {
      subject_id: string;
      subject_name: string;
      statistics: Stat;
      comparison: {
        status: string;
        matched_n: number;
        coverage_percentage: number | null;
        mean_delta_pp: number | null;
        low_sample: boolean;
      };
    }[];
  }[];
  provenance: Provenance;
  limitations: string;
}
export interface StudentComparison {
  first: {
    id: string;
    name: string;
  };
  second: {
    id: string;
    name: string;
  };
  subjects: {
    subject_name: string;
    first_percentage: number | null;
    first_score: number | null;
    first_maximum: number;
    second_percentage: number | null;
    second_score: number | null;
    second_maximum: number | null;
    first_state: string;
    second_state: string;
    status: string;
    difference_pp: number | null;
    limitations: string[];
  }[];
}
