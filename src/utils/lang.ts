import i18n from '../i18n';
import { isLocal, regionalField } from '../config/language';

export function t_field(enValue: string | null | undefined, localValue?: string | null): string {
  const translation = regionalField(localValue);
  if (isLocal(i18n.language) && translation?.trim()) return translation;
  return enValue ?? '';
}
