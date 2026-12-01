import { api } from './apiClient';

export interface CommandFilterOptions {
  defaults: {
    academic_year_id: string | null;
    term_id: string | null;
  };
  academic_years: Array<{ id: string; name: string; code: string; status: string; start_date: string; end_date: string }>;
  terms: Array<{ id: string; academic_year_id: string; name: string; sequence: number; status: string }>;
  classes: Array<{ id: string; name: string }>;
  sections: Array<{ id: string; name: string; class_id: string }>;
  subjects: Array<{ id: string; name: string; code: string }>;
  teachers: Array<{ id: string; name: string; employee_id: string }>;
}

export interface ExecutiveOverview {
  scope: {
    school_id: number;
    academic_year_id: string | null;
    term_id: string | null;
    class_id: string | null;
    section_id: string | null;
    subject_id: string | null;
    teacher_id: string | null;
  };
  coverage: {
    actual: number;
    expected: number;
    variance: number;
    status: 'ON_TRACK' | 'WATCH' | 'DELAYED' | 'CRITICAL' | 'NO_DATA';
    total_lessons: number;
    completed_lessons: number;
    total_objectives: number;
    completed_objectives: number;
    tooltip: string;
  };
  pacing: {
    health_score: number;
    classes_behind: number;
    distribution: {
      on_track: number;
      watch: number;
      delayed: number;
      critical: number;
      total: number;
    };
    average_variance: number;
    tooltip: string;
  };
  teacher_execution: {
    completion_score: number;
    overdue_lessons: number;
    pending_evaluations: number;
    total_teachers: number;
    tooltip: string;
  };
  mastery: {
    overall: number | null;
    band: 'MASTERED' | 'DEVELOPING' | 'NEEDS_INTERVENTION' | 'CRITICAL' | 'NO_DATA';
    critical_gaps: number;
    has_data: boolean;
    distribution: {
      mastered: number;
      developing: number;
      needs_intervention: number;
      critical: number;
      total_assessed: number;
    };
    tooltip: string;
  };
  exceptions: {
    critical: number;
    high: number;
    warning: number;
    total_active: number;
  };
}

export interface CoverageData {
  has_data: boolean;
  actual: number;
  expected: number;
  variance: number;
  status: string;
  total_weight: number;
  completed_weight: number;
  total_lessons: number;
  completed_lessons: number;
  total_objectives: number;
  completed_objectives: number;
}

export interface PacingPlanItem {
  plan_id: string;
  class_id: string;
  class_name: string;
  section_id: string;
  section_name: string;
  subject_id: string;
  subject_name: string;
  teacher_id: string;
  teacher_name: string;
  actual_progress: number;
  expected_progress: number;
  pacing_variance: number;
  status: 'ON_TRACK' | 'WATCH' | 'DELAYED' | 'CRITICAL';
  total_topics: number;
  completed_topics: number;
  remaining_topics: number;
  consumed_periods: number;
  total_periods: number;
  remaining_periods: number;
  current_velocity: number;
  required_velocity: number;
  required_completion_date: string;
  projected_completion_date: string;
  estimated_days_behind: number;
  estimated_periods_behind: number;
  instructional_days_remaining: number;
}

export interface PacingData {
  has_data: boolean;
  health_score: number;
  average_variance: number;
  average_actual: number;
  average_expected: number;
  classes_behind: number;
  distribution: {
    on_track: number;
    watch: number;
    delayed: number;
    critical: number;
    total: number;
  };
  plans: PacingPlanItem[];
}

export interface TeacherMetricItem {
  teacher_id: string;
  teacher_name: string;
  employee_id: string;
  email: string;
  planned_lessons: number;
  completed_lessons: number;
  completion_percentage: number;
  on_time_percentage: number;
  overdue_lessons: number;
  pending_evaluations: number;
  objectives_covered: number;
  student_mastery: number | null;
  critical_mastery_gaps: number;
  days_since_last_update: number;
  execution_score: number;
  score_breakdown: {
    lesson_completion: number;
    on_time: number;
    objective_coverage: number;
    assessment: number;
    evaluation: number;
    freshness: number;
    remediation: number;
  };
  status: 'HEALTHY' | 'WATCH' | 'ATTENTION_REQUIRED';
}

export interface TeacherExecutionData {
  has_data: boolean;
  overall_completion_score: number;
  total_teachers: number;
  overdue_lessons_count: number;
  pending_evaluations_count: number;
  teachers: TeacherMetricItem[];
  formula_explanation: string;
}

export interface MasteryData {
  has_data: boolean;
  overall_mastery: number | null;
  mastery_band: string;
  critical_gaps_count: number;
  distribution: {
    mastered: number;
    developing: number;
    needs_intervention: number;
    critical: number;
    total_assessed: number;
  };
  critical_gaps: Array<{
    student_id: string;
    student_name: string;
    class_name: string;
    section_name: string;
    competency_id: string;
    competency_name: string;
    score: number;
    subject_name: string;
    remediation_count: number;
  }>;
  competencies: Array<{
    competency_id: string;
    competency_name: string;
    subject_name: string;
    average_score: number;
    band: string;
    students_evaluated: number;
    critical_count: number;
  }>;
  subject_breakdown: Array<{
    subject_name: string;
    average_score: number;
    band: string;
    total_evaluations: number;
  }>;
}

export interface MatrixItem {
  plan_id: string;
  class_id: string;
  class_name: string;
  section_id: string;
  section_name: string;
  subject_id: string;
  subject_name: string;
  teacher_name: string;
  coverage_percentage: number;
  expected_coverage: number;
  pacing_variance: number;
  mastery_score: number | null;
  critical_mastery_gaps: number;
  quadrant: 'HEALTHY' | 'LEARNING_EFFECTIVENESS_ISSUE' | 'PACING_ISSUE' | 'CRITICAL_INTERVENTION';
  quadrant_label: string;
  quadrant_color: string;
}

export type MatrixEngineData = MatrixData;

export interface MatrixData {
  summary: {
    healthy_count: number;
    learning_issue_count: number;
    pacing_issue_count: number;
    critical_count: number;
    total_entities: number;
  };
  quadrants: {
    HEALTHY: { label: string; count: number; color: string; description?: string; recommended_action?: string; items: MatrixItem[] };
    LEARNING_EFFECTIVENESS_ISSUE: { label: string; count: number; color: string; description?: string; recommended_action?: string; items: MatrixItem[] };
    PACING_ISSUE: { label: string; count: number; color: string; description?: string; recommended_action?: string; items: MatrixItem[] };
    CRITICAL_INTERVENTION: { label: string; count: number; color: string; description?: string; recommended_action?: string; items: MatrixItem[] };
  };
  matrix_items: MatrixItem[];
}

export type AcademicExceptionItem = CurriculumExceptionItem;

export interface CurriculumExceptionItem {
  id: string;
  school_id: number;
  academic_year_id: string;
  class_id?: string;
  section_id?: string;
  subject_id?: string;
  teacher_id?: string;
  class_name?: string;
  section_name?: string;
  subject_name?: string;
  teacher_name?: string;
  exception_type: string;
  severity: 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL';
  title: string;
  description: string;
  metric_name?: string;
  actual_value?: number;
  expected_value?: number;
  variance?: number;
  detected_at: string;
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'SNOOZED' | 'RESOLVED';
  recommended_action?: string;
  acknowledged_by_name?: string;
}

export interface ExceptionsData {
  counts: {
    critical: number;
    high: number;
    warning: number;
    info: number;
    total_active: number;
  };
  items: CurriculumExceptionItem[];
}

export type PilotRecommendationItem = AcademicPilotRecommendation;

export interface AcademicPilotRecommendation {
  id: string;
  recommendation_type: string;
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  title: string;
  summary: string;
  reason: Record<string, any>;
  proposed_actions: Array<{ type: string; description: string; requires_approval: boolean }>;
  affected_entities: Array<{ class_name?: string; section_name?: string; subject_name?: string; teacher_name?: string }>;
  requires_approval: boolean;
  status: 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'EXECUTED' | 'SNOOZED';
  created_at: string;
  reviewed_by_name?: string;
  review_notes?: string;
}

export type DrilldownNode = DrilldownPlanItem;

export interface DrilldownPlanItem {
  plan_id: string;
  class_id: string;
  class_name: string;
  section_id: string;
  section_name: string;
  subject_id: string;
  subject_name: string;
  teacher_name: string;
  coverage_percentage: number;
  expected_coverage: number;
  pacing_variance: number;
  current_velocity: number;
  required_velocity: number;
  projected_completion_date?: string;
  projected_delay_days: number;
  total_topics: number;
  completed_topics: number;
  remaining_topics: number;
  mastery_score: number | null;
  exception_count: number;
  items: Array<{
    item_id: string;
    sequence: number;
    status: string;
    planned_periods: number;
    actual_periods_consumed: number;
    planned_start_date?: string;
    planned_end_date?: string;
    topic_title: string;
    chapter_title: string;
    unit_title: string;
  }>;
}

export const CurriculumCommandCenterService = {
  getFilters() {
    return api.get<CommandFilterOptions>('/management/curriculum/filters', undefined, { silent: true });
  },
  getFilterOptions() {
    return this.getFilters();
  },
  getOverview(params: Record<string, string | undefined> = {}) {
    return api.get<ExecutiveOverview>('/management/curriculum/overview', params, { silent: true });
  },
  getExecutiveOverview(params: Record<string, string | undefined> = {}) {
    return this.getOverview(params);
  },
  getCoverage(params: Record<string, string | undefined> = {}) {
    return api.get<CoverageData>('/management/curriculum/coverage', params, { silent: true });
  },
  getPacing(params: Record<string, string | undefined> = {}) {
    return api.get<PacingData>('/management/curriculum/pacing', params, { silent: true });
  },
  getTeachers(params: Record<string, string | undefined> = {}) {
    return api.get<TeacherExecutionData>('/management/curriculum/teachers', params, { silent: true });
  },
  getMastery(params: Record<string, string | undefined> = {}) {
    return api.get<MasteryData>('/management/curriculum/mastery', params, { silent: true });
  },
  getMatrix(params: Record<string, string | undefined> = {}) {
    return api.get<MatrixData>('/management/curriculum/matrix', params, { silent: true });
  },
  getExceptions(params: Record<string, string | undefined> = {}) {
    return api.get<ExceptionsData>('/management/curriculum/exceptions', params, { silent: true });
  },
  updateExceptionAction(id: string, action: 'ACKNOWLEDGE' | 'SNOOZE' | 'RESOLVE', notes?: string, snoozeDays?: number) {
    return api.post(`/management/curriculum/exceptions/${id}/action`, { action, notes, snooze_days: snoozeDays });
  },
  takeExceptionAction(id: string, action: 'ACKNOWLEDGE' | 'SNOOZE' | 'RESOLVE', notes?: string, snoozeDays?: number) {
    return this.updateExceptionAction(id, action, notes, snoozeDays);
  },
  getRecommendations(params: Record<string, string | undefined> = {}) {
    return api.get<{ recommendations: AcademicPilotRecommendation[] }>('/management/curriculum/recommendations', params, { silent: true });
  },
  reviewRecommendation(id: string, action: 'APPROVED' | 'REJECTED' | 'MODIFY' | 'SNOOZED' | 'APPROVE' | 'REJECT' | 'SNOOZE', notes?: string, modifiedActions?: any[]) {
    return api.post(`/management/curriculum/recommendations/${id}/review`, { action, notes, modified_actions: modifiedActions });
  },
  getDrilldown(params: Record<string, string | undefined> = {}) {
    return api.get<DrilldownPlanItem[]>('/management/curriculum/drilldown', params, { silent: true });
  }
};

export const curriculumCommandCenterService = CurriculumCommandCenterService;
export default CurriculumCommandCenterService;
