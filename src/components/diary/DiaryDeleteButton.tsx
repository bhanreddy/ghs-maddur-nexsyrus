import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../hooks/useTheme';
import { Spacing, Typography } from '../../theme/themes';

type DiaryDeleteButtonProps = {
  onPress: () => void;
  disabled?: boolean;
  pending?: boolean;
};

export function DiaryDeleteButton({ onPress, disabled = false, pending = false }: DiaryDeleteButtonProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const color = theme.colors.danger;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: pending, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}
    >
      <Ionicons name="trash-outline" size={Spacing.md} color={color} />
      <Text style={[styles.label, { color }]}>{t(pending ? 'staffDiary.deleting' : 'staffDiary.delete')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: Spacing.xxs, paddingHorizontal: Spacing.xs },
  dimmed: { opacity: 0.55 },
  label: { ...Typography.caption, fontWeight: '700' },
});
