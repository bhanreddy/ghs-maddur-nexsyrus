import { TourTarget, TourScrollView } from '@/src/features/app-tour';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  RefreshControl,
  Pressable,
  Platform,
  Alert,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import NativeDueSlips from '../../../src/components/fee-due-slips/NativeDueSlips';
import { useTheme } from '../../../src/hooks/useTheme';
import { useAccountsWebChrome } from '../../../src/contexts/AccountsWebChromeContext';
import AdminHeader from '../../../src/components/AdminHeader';
import { FeeDueSlipsHeader, ActiveTab } from '../../../src/components/fee-due-slips/FeeDueSlipsHeader';
import { StudentFilterPanel, FeeFilterState, ClassWithSections } from '../../../src/components/fee-due-slips/StudentFilterPanel';
import { StudentDueTable } from '../../../src/components/fee-due-slips/StudentDueTable';
import { TemplateListView } from '../../../src/components/fee-due-slips/TemplateListView';
import { GenerationHistoryView } from '../../../src/components/fee-due-slips/GenerationHistoryView';
import { TemplateDesignerModal } from '../../../src/components/fee-due-slips/TemplateDesignerModal';
import { SlipPrintPreviewModal } from '../../../src/components/fee-due-slips/SlipPrintPreviewModal';
import { BatchGenerationProgressModal } from '../../../src/components/fee-due-slips/BatchGenerationProgressModal';
import { FeeDueSlipService } from '../../../src/services/feeDueSlipService';
import { ClassService } from '../../../src/services/classService';
import { api } from '../../../src/services/apiClient';
import { printSlipsOnWeb, downloadBlob } from '../../../src/utils/documentSlipPdf';
import type {
  DocumentTemplate,
  DueStudentItem,
  FeeDueSummary,
  DocumentGenerationJob,
} from '../../../src/types/documentTemplate';

const DEFAULT_SUMMARY: FeeDueSummary = {
  total_students: 0,
  total_fee: 0,
  total_concession: 0,
  total_paid: 0,
  total_due: 0,
  total_transport_pending: 0,
};

const DEFAULT_FILTERS: FeeFilterState = {
  fee_status: 'Pending',
  search: '',
  class_id: undefined,
  section_id: undefined,
  min_due: '',
  max_due: '',
  due_date_before: '',
  overdue_days_min: '',
};

export default function FeeDueSlipsScreen() {
  const params = useLocalSearchParams<{ classId?: string }>();
  const classId = typeof params.classId === 'string' && params.classId ? params.classId : undefined;
  return Platform.OS === 'web' ? <WebDueSlips key={classId} classId={classId} /> : <NativeDueSlips key={classId} classId={classId} />;
}

function WebDueSlips({ classId }: { classId?: string }) {
  const { theme, isDark } = useTheme();
  const { shellActive } = useAccountsWebChrome();

  // Navigation & Tabs
  const [activeTab, setActiveTab] = useState<ActiveTab>('generate');

  // Filter State
  const [filters, setFilters] = useState<FeeFilterState>({ ...DEFAULT_FILTERS, class_id: classId });
  const [page, setPage] = useState(1);
  const [limit] = useState(50);
  const [totalPages, setTotalPages] = useState(1);

  // Metadata Sources
  const [classes, setClasses] = useState<ClassWithSections[]>([]);
  const [academicYears, setAcademicYears] = useState<{ id: string; code: string; name?: string }[]>([]);

  // Student Data
  const [students, setStudents] = useState<DueStudentItem[]>([]);
  const [summary, setSummary] = useState<FeeDueSummary>(DEFAULT_SUMMARY);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [studentsLoading, setStudentsLoading] = useState(false);

  // Template State
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [templatesLoading, setTemplatesLoading] = useState(false);

  // History State
  const [history, setHistory] = useState<DocumentGenerationJob[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Modals
  const [designerOpen, setDesignerOpen] = useState(false);
  const [designerTemplate, setDesignerTemplate] = useState<DocumentTemplate | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [previewStudentCount, setPreviewStudentCount] = useState<number>(1);

  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<number>(0);
  const [batchTotal, setBatchTotal] = useState<number>(0);
  const [batchProcessed, setBatchProcessed] = useState<number>(0);
  const [batchStatus, setBatchStatus] = useState<'processing' | 'completed' | 'failed' | 'cancelled'>('processing');
  const [batchError, setBatchError] = useState<string | null>(null);

  const requestId = useRef(0);
  const [loadError, setLoadError] = useState(false);
  const batch = useRef<{ html: string; ids: string[]; template?: string; year?: string } | null>(null);
  const generating = useRef(false);

  // ─── Fetch Metadata ────────────────────────────────────────────────────────
  useEffect(() => {
    const loadMetadata = async () => {
      try {
        const [clsData, ayData] = await Promise.all([
          ClassService.getClasses().catch(() => []),
          api.get<any[]>('/academics/academic-years').catch(() => []),
        ]);

        const enrichedClasses: ClassWithSections[] = Array.isArray(clsData)
          ? clsData.map((c) => ({ ...c, sections: [] }))
          : [];
        setClasses(enrichedClasses);

        if (Array.isArray(ayData)) {
          setAcademicYears(
            ayData.map((y) => ({
              id: y.id,
              code: y.code || y.name || y.academic_year || 'Current',
              name: y.name || y.code,
            }))
          );
        }
      } catch (err) {
        console.error('Failed to load classes or academic years:', err);
      }
    };
    loadMetadata();
  }, []);

  // ─── Fetch Templates ───────────────────────────────────────────────────────
  const loadTemplates = useCallback(async () => {
    setTemplatesLoading(true);
    try {
      const list = await FeeDueSlipService.fetchTemplates();
      setTemplates(list);
      if (list.length > 0) {
        const def = list.find((t: DocumentTemplate) => t.is_default) || list[0];
        setSelectedTemplate(def);
      }
    } catch (err) {
      console.error('Failed to load templates:', err);
    } finally {
      setTemplatesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  // ─── Fetch Students ────────────────────────────────────────────────────────
  const loadStudents = useCallback(async () => {
    const request = ++requestId.current;
    setStudentsLoading(true);
    setLoadError(false);
    setStudents([]);
    setSummary(DEFAULT_SUMMARY);
    try {
      const res = await FeeDueSlipService.fetchDueStudents({
        ...filters,
        page,
        limit,
      });
      if (requestId.current !== request) return;
      if (filters.class_id && res.students.some(row => row.class_id !== filters.class_id)) {
        throw new Error('Unexpected class in fee due list');
      }
      setStudents(res.students || []);
      setSummary(res.summary || DEFAULT_SUMMARY);
      setTotalPages(res.pagination?.total_pages || 1);
    } catch {
      if (requestId.current === request) setLoadError(true);
    } finally {
      if (requestId.current === request) setStudentsLoading(false);
    }
  }, [filters, page, limit]);

  useEffect(() => {
    if (activeTab === 'generate') {
      void loadStudents();
    } else {
      requestId.current++;
      setStudentsLoading(false);
    }
  }, [activeTab, loadStudents]);

  // ─── Fetch History ─────────────────────────────────────────────────────────
  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const list = await FeeDueSlipService.fetchJobHistory();
      setHistory(list);
    } catch (err) {
      console.error('Failed to load history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'history') {
      loadHistory();
    }
  }, [activeTab, loadHistory]);

  // ─── Selection Helpers ─────────────────────────────────────────────────────
  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleSelectAllVisible = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allVisibleSelected = students.every((s) => next.has(s.student_id));
      if (allVisibleSelected) {
        students.forEach((s) => next.delete(s.student_id));
      } else {
        students.forEach((s) => next.add(s.student_id));
      }
      return next;
    });
  }, [students]);

  const handleSelectAllFiltered = useCallback(() => {
    const all = new Set<string>();
    students.forEach((s) => all.add(s.student_id));
    setSelectedIds(all);
  }, [students]);

  const handleClearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  // ─── Preview & Single Actions ──────────────────────────────────────────────
  const openPreviewForHtml = useCallback((html: string, count: number) => {
    setPreviewHtml(html);
    setPreviewStudentCount(count);
    setPreviewOpen(true);
  }, []);

  const handleSinglePreview = useCallback(async (student: DueStudentItem) => {
    try {
      const html = await FeeDueSlipService.previewHtml(selectedTemplate?.id, {
        class_id: filters.class_id,
        academic_year_id: filters.academic_year_id,
        student_ids: [student.student_id],
      });
      openPreviewForHtml(html, 1);
    } catch (err: any) {
      Alert.alert('Preview Error', err.message || 'Failed to render preview');
    }
  }, [selectedTemplate, filters, openPreviewForHtml]);

  const handleSinglePrint = useCallback(async (student: DueStudentItem) => {
    try {
      const html = await FeeDueSlipService.previewHtml(selectedTemplate?.id, {
        class_id: filters.class_id,
        academic_year_id: filters.academic_year_id,
        student_ids: [student.student_id],
      });
      await printSlipsOnWeb(html);
    } catch (err: any) {
      Alert.alert('Print Error', err.message || 'Failed to print slip');
    }
  }, [selectedTemplate, filters]);

  const handleSingleGenerate = useCallback(async (student: DueStudentItem) => {
    await handleSinglePrint(student);
  }, [handleSinglePrint]);

  // ─── Bulk Actions ──────────────────────────────────────────────────────────
  const handleBulkPrint = useCallback(async () => {
    const targetIds = selectedIds.size > 0 ? Array.from(selectedIds) : students.map((s) => s.student_id);
    if (targetIds.length === 0) {
      Alert.alert('Selection Required', 'Please select at least one student.');
      return;
    }
    try {
      const html = await FeeDueSlipService.previewHtml(selectedTemplate?.id, {
        class_id: filters.class_id,
        academic_year_id: filters.academic_year_id,
        student_ids: targetIds,
      });
      openPreviewForHtml(html, targetIds.length);
    } catch (err: any) {
      Alert.alert('Preview Error', err.message || 'Failed to load preview');
    }
  }, [selectedTemplate, filters, selectedIds, students, openPreviewForHtml]);

  // The server returns the finished document. Its job endpoint only returns
  // metadata, so keep the rendered HTML in memory until the user dismisses it.
  const handleBulkCombinedPdf = useCallback(async () => {
    if (generating.current || !selectedIds.size) return;
    generating.current = true;
    const ids = Array.from(selectedIds);
    try {
      const res = await FeeDueSlipService.generateSlips({
        template_id: selectedTemplate?.id,
        academic_year_id: filters.academic_year_id,
        output_format: 'pdf',
        student_ids: ids,
        filters,
      });
      if (!res.html || res.student_count !== ids.length) throw new Error('Refresh the list and select students again.');
      batch.current = { html: res.html, ids, template: selectedTemplate?.id, year: filters.academic_year_id };
      setActiveJobId(res.job_id);
      setBatchProgress(res.progress);
      setBatchTotal(res.student_count);
      setBatchProcessed(res.student_count);
      setBatchStatus('completed');
      setBatchError(null);
      setBatchModalOpen(true);
    } catch (err: any) {
      Alert.alert('Generation Error', err.message || 'Failed to generate slips.');
    } finally {
      generating.current = false;
    }
  }, [selectedTemplate, selectedIds, filters]);

  const handleBulkZip = useCallback(async () => {
    const completed = batch.current;
    const ids = completed?.ids ?? Array.from(selectedIds);
    if (!ids.length || generating.current) return;
    generating.current = true;
    try {
      const blob = await FeeDueSlipService.exportZip({
        template_id: completed ? completed.template : selectedTemplate?.id,
        academic_year_id: completed ? completed.year : filters.academic_year_id,
        student_ids: ids,
      });
      downloadBlob(blob, 'Fee_Due_Slips.zip');
    } catch (err: any) {
      Alert.alert('Export Error', err.message || 'Failed to export ZIP.');
    } finally {
      generating.current = false;
    }
  }, [selectedTemplate, selectedIds, filters]);

  const printBatch = async () => {
    if (!batch.current) return;
    try {
      await printSlipsOnWeb(batch.current.html);
    } catch {
      Alert.alert('Print Error', 'Failed to open print preview.');
    }
  };

  const handleExportExcel = useCallback(async () => {
    try {
      const targetIds = selectedIds.size > 0 ? Array.from(selectedIds) : undefined;
      const blob = await FeeDueSlipService.downloadExcel({
        ...filters,
        student_ids: targetIds,
      });
      const filename = `Fee_Due_Report_${new Date().toISOString().slice(0, 10)}.xlsx`;
      downloadBlob(blob, filename);
    } catch (err: any) {
      Alert.alert('Export Error', err.message || 'Failed to export Excel.');
    }
  }, [filters, selectedIds]);

  const handleExportCsv = useCallback(async () => {
    try {
      const targetIds = selectedIds.size > 0 ? Array.from(selectedIds) : undefined;
      const csvContent = await FeeDueSlipService.downloadCsv({
        ...filters,
        student_ids: targetIds,
      });
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const filename = `Fee_Due_List_${new Date().toISOString().slice(0, 10)}.csv`;
      downloadBlob(blob, filename);
    } catch (err: any) {
      Alert.alert('Export Error', err.message || 'Failed to export CSV.');
    }
  }, [filters, selectedIds]);

  // ─── Template Management ───────────────────────────────────────────────────
  const handleCreateNewTemplate = useCallback(() => {
    setDesignerTemplate(null);
    setDesignerOpen(true);
  }, []);

  const handleEditTemplate = useCallback((tpl: DocumentTemplate) => {
    setDesignerTemplate(tpl);
    setDesignerOpen(true);
  }, []);

  const handleDuplicateTemplate = useCallback(async (tpl: DocumentTemplate) => {
    try {
      const copy = await FeeDueSlipService.duplicateTemplate(tpl.id);
      await loadTemplates();
      Alert.alert('Duplicated', `Template created: "${copy.name}"`);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to duplicate template');
    }
  }, [loadTemplates]);

  const handleSetDefaultTemplate = useCallback(async (tpl: DocumentTemplate) => {
    try {
      await FeeDueSlipService.setDefaultTemplate(tpl.id);
      await loadTemplates();
      Alert.alert('Default Updated', `"${tpl.name}" is now the default template.`);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to set default template');
    }
  }, [loadTemplates]);

  const handleArchiveTemplate = useCallback(async (tpl: DocumentTemplate) => {
    Alert.alert(
      'Archive Template',
      `Are you sure you want to archive "${tpl.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: async () => {
            try {
              await FeeDueSlipService.deleteTemplate(tpl.id);
              await loadTemplates();
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to archive template');
            }
          },
        },
      ]
    );
  }, [loadTemplates]);

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#0B0D14' : '#F8FAFC' }]}>
      <StatusBar
        barStyle="light-content"
      />
      {!shellActive && <AdminHeader title="Fee Due Slips" showBackButton />}

      {/* Screen Header & Mode Tabs */}
      <TourTarget id="screen.accounts-fees-fee-due-slips.overview"><FeeDueSlipsHeader
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab)}
        templatesCount={templates.length}
        historyCount={history.length}
        isDark={isDark}
      /></TourTarget>

      <TourTarget id="screen.accounts-fees-fee-due-slips.workspace" native><TourScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={studentsLoading || templatesLoading || historyLoading}
            onRefresh={() => {
              if (activeTab === 'generate') loadStudents();
              if (activeTab === 'templates') loadTemplates();
              if (activeTab === 'history') loadHistory();
            }}
            tintColor="#3B82F6"
          />
        }
      >
        {/* TAB 1: GENERATE SLIPS */}
        {activeTab === 'generate' && (
          <View style={styles.tabContent}>
            {/* Filter Panel */}
            <StudentFilterPanel
              filters={filters}
              onFilterChange={(updated) => {
                setSelectedIds(new Set());
                setFilters((prev) => ({ ...prev, ...updated }));
                setPage(1);
              }}
              onReset={() => {
                setSelectedIds(new Set());
                setFilters(DEFAULT_FILTERS);
                setPage(1);
              }}
              classes={classes}
              academicYears={academicYears}
              isDark={isDark}
            />

            {/* Students Table with Selection & Action Bar */}
            {loadError && <Pressable onPress={() => void loadStudents()} accessibilityRole="button">
              <Text style={{ color: theme.colors.textPrimary, padding: 12 }}>Couldn’t load due slips. Tap to retry.</Text>
            </Pressable>}
            <StudentDueTable
              students={students}
              summary={summary}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onSelectAllVisible={handleSelectAllVisible}
              onSelectAllFiltered={handleSelectAllFiltered}
              onClearSelection={handleClearSelection}
              onSingleGenerate={handleSingleGenerate}
              onSinglePreview={handleSinglePreview}
              onSinglePrint={handleSinglePrint}
              onBulkGenerate={handleBulkCombinedPdf}
              onBulkPrint={handleBulkPrint}
              onBulkCombinedPdf={handleBulkCombinedPdf}
              onBulkZip={handleBulkZip}
              onExportExcel={handleExportExcel}
              onExportCsv={handleExportCsv}
              page={page}
              totalPages={totalPages}
              onPageChange={(p) => setPage(p)}
              loading={studentsLoading}
              isDark={isDark}
            />
          </View>
        )}

        {/* TAB 2: TEMPLATE LIST */}
        {activeTab === 'templates' && (
          <View style={styles.tabContent}>
            <TemplateListView
              templates={templates}
              loading={templatesLoading}
              onEdit={handleEditTemplate}
              onDuplicate={handleDuplicateTemplate}
              onSetDefault={handleSetDefaultTemplate}
              onArchive={handleArchiveTemplate}
              onPreview={async (tpl) => {
                setSelectedTemplate(tpl);
                try {
                  const html = await FeeDueSlipService.previewHtml(tpl.id, {});
                  openPreviewForHtml(html, 1);
                } catch {
                  // Fallback
                }
              }}
              onCreateNew={handleCreateNewTemplate}
              isDark={isDark}
            />
          </View>
        )}

        {/* TAB 3: GENERATION AUDIT HISTORY */}
        {activeTab === 'history' && (
          <View style={styles.tabContent}>
            <GenerationHistoryView
              history={history}
              loading={historyLoading}
              onRefresh={loadHistory}
              isDark={isDark}
            />
          </View>
        )}
      </TourScrollView></TourTarget>

      {/* MODAL 1: Template Designer */}
      {designerOpen && (
        <TemplateDesignerModal
          visible={designerOpen}
          initialTemplate={designerTemplate}
          onClose={() => setDesignerOpen(false)}
          onSaved={(saved) => {
            loadTemplates();
            setDesignerOpen(false);
          }}
          isDark={isDark}
        />
      )}

      {/* MODAL 2: Slip Print Preview */}
      {previewOpen && (
        <SlipPrintPreviewModal
          visible={previewOpen}
          html={previewHtml}
          templateName={selectedTemplate?.name || 'Standard Fee Due Slip'}
          studentCount={previewStudentCount}
          layoutMode={selectedTemplate?.page_settings?.slips_per_page || 1}
          onClose={() => setPreviewOpen(false)}
          isDark={isDark}
        />
      )}

      {/* MODAL 3: Batch Generation & Live Progress */}
      {batchModalOpen && (
        <BatchGenerationProgressModal
          visible={batchModalOpen}
          progress={batchProgress}
          totalStudents={batchTotal}
          generatedCount={batchProcessed}
          status={batchStatus}
          errorMessage={batchError}
          onPrint={printBatch}
          onDownloadCombinedPdf={printBatch}
          onDownloadZip={handleBulkZip}
          onCancel={async () => {
            if (activeJobId) {
              await FeeDueSlipService.cancelBatchJob(activeJobId);
              setBatchStatus('cancelled');
            }
          }}
          onClose={() => {
            batch.current = null;
            setBatchModalOpen(false);
            loadHistory();
          }}
          isDark={isDark}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: Platform.select({ web: 24, default: 16 }),
    paddingBottom: 48,
  },
  tabContent: {
    gap: 16,
  },
});
