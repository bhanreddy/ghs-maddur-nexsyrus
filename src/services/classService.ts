import { api, type APIOptions } from './apiClient';

export interface ClassInfo {
    id: string;
    name: string;
    code?: string;
    sort_order?: number;
}

export interface Section {
    id: string;
    name: string;
    code?: string;
}

export interface ClassSection {
    id: string;
    class_id: string;
    section_id: string;
    academic_year_id: string;
    class_name: string;
    section_name: string;
    academic_year: string;
    class_teacher_id?: string;
    class_teacher_name?: string;
}

export interface AcademicYear {
    is_current?: boolean;
    id: string;
    code: string;
    start_date: string;
    end_date: string;
}

export const ClassService = {
    getClasses: async (): Promise<ClassInfo[]> => {
        return api.get<ClassInfo[]>('/academics/classes');
    },

    getSections: async (classId?: number): Promise<Section[]> => {
        const params = classId ? { class_id: classId } : {};
        return api.get<Section[]>('/academics/sections', params);
    },

    getClassSections: async (academicYearId?: string): Promise<ClassSection[]> => {
        return api.get<ClassSection[]>('/academics/class-sections', { academic_year_id: academicYearId });
    },

    getAcademicYears: async (options?: Pick<APIOptions, 'transportIdentity' | 'silent'>): Promise<AcademicYear[]> => {
        return api.get<AcademicYear[]>('/academics/academic-years', undefined, options);
    },

    getCurrentAcademicYear: async (): Promise<AcademicYear | null> => {
        const years = await api.get<(AcademicYear & { is_current?: boolean })[]>('/academics/academic-years');
        // Prefer the backend-computed is_current flag (avoids client/server timezone mismatches)
        const current = years.find(y => y.is_current);
        if (current) return current;
        // Fallback: client-side check
        const now = new Date();
        const clientMatch = years.find(y =>
            new Date(y.start_date) <= now && new Date(y.end_date) >= now
        );
        if (clientMatch) return clientMatch;
        // Last resort: return the most recent year (first in the DESC-ordered list)
        return years.length > 0 ? years[0] : null;
    },

    createClass: async (data: { name: string, code?: string }): Promise<ClassInfo> => {
        return api.post<ClassInfo>('/academics/classes', data);
    },

    reorderClasses: async (classIds: string[]): Promise<ClassInfo[]> => {
        return api.put<ClassInfo[]>('/academics/classes/reorder', { class_ids: classIds });
    },

    createSection: async (data: { name: string, code?: string }): Promise<Section> => {
        return api.post<Section>('/academics/sections', data);
    },

    createAcademicYear: async (data: { code: string, start_date: string, end_date: string }): Promise<AcademicYear> => {
        return api.post<AcademicYear>('/academics/academic-years', data);
    },

    createClassSection: async (data: { class_id: string, section_id: string, academic_year_id: string }): Promise<ClassSection> => {
        return api.post<ClassSection>('/academics/class-sections', data);
    },

    deleteClassSection: async (id: string): Promise<void> => {
        return api.delete(`/academics/class-sections/${id}`);
    },

    deleteClass: async (id: string): Promise<void> => {
        return api.delete(`/academics/classes/${id}`);
    },

    deleteSection: async (id: string): Promise<void> => {
        return api.delete(`/academics/sections/${id}`);
    },

    deleteAcademicYear: async (id: string): Promise<void> => {
        return api.delete(`/academics/academic-years/${id}`);
    },
};
