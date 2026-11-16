import { createContext, useContext, useState } from 'react';
import { LayoutChangeEvent, useWindowDimensions } from 'react-native';

/** Breakpoints use the workspace after the application sidebar, not the monitor. */
export function workspaceLayout(availableWidth: number) {
  const width = Math.max(240, Math.min(1800, availableWidth));
  const phone = width < 600;
  return {
    width,
    phone,
    tablet: width >= 600 && width < 1100,
    gutter: phone ? 12 : width < 1100 ? 18 : 24,
    gap: phone ? 12 : 18,
    columns: width >= 1000 ? 4 : 2,
    splitCharts: width >= 1100
  };
}
export const WorkspaceLayoutContext = createContext<ReturnType<typeof workspaceLayout> | null>(null);
export function useWorkspaceLayout() {
  const {
    width
  } = useWindowDimensions();
  return useContext(WorkspaceLayoutContext) || workspaceLayout(width);
}
export function useMeasuredWidth(fallback: number) {
  const [measured, setMeasured] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next > 0) setMeasured(old => old === next ? old : next);
  };
  return {
    width: measured || Math.max(220, fallback),
    onLayout
  };
}
