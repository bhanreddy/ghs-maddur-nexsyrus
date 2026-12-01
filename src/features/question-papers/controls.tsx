import React, { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../hooks/useTheme';
import { Radii, Spacing, Typography } from '../../theme/themes';

export type Icon = React.ComponentProps<typeof Ionicons>['name'];
export type Choice = { id: string; label: string; detail?: string };

export function Action({ label, icon, onPress, selected, disabled }: {
  label: string; icon?: Icon; onPress: () => void; selected?: boolean; disabled?: boolean;
}) {
  const { theme: { colors } } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.action, {
        backgroundColor: selected ? colors.navPill : colors.surface,
        borderColor: selected ? colors.navIconActive : colors.border,
        opacity: disabled ? 0.45 : pressed ? 0.72 : 1,
      }]}
    >
      {icon && <Ionicons name={icon} size={17} color={selected ? colors.navIconActive : colors.textSecondary} />}
      <Text style={[styles.label, { color: selected ? colors.navIconActive : colors.textStrong }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, multiline, ...input }: React.ComponentProps<typeof TextInput> & { label: string }) {
  const { theme: { colors } } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textStrong }]}>{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        multiline={multiline}
        placeholderTextColor={colors.textSecondary}
        style={[styles.input, multiline && styles.multiline, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.textStrong }, input.style]}
      />
    </View>
  );
}

export function PickerField({ label, placeholder, options, value, onChange, disabled, multiple = false, limit = 20, showSelectAll = true }: {
  label: string;
  placeholder: string;
  options: Choice[];
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  multiple?: boolean;
  limit?: number;
  showSelectAll?: boolean;
}) {
  const { theme: { colors } } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const close = () => { setOpen(false); setQuery(''); };
  const filtered = options.filter(option => option.label.toLowerCase().includes(query.trim().toLowerCase()));
  const visible = value.length
    ? multiple ? `${value.length} selected` : options.find(option => option.id === value[0])?.label
    : undefined;
  const inactive = disabled || !options.length;

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textStrong }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${visible || placeholder}`}
        accessibilityState={{ disabled: inactive, expanded: open }}
        disabled={inactive}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.input, styles.picker, {
          backgroundColor: inactive ? colors.background : colors.surface,
          borderColor: open ? colors.navIconActive : colors.border,
          opacity: pressed ? 0.72 : 1,
        }]}
      >
        <Text numberOfLines={1} style={[styles.pickerText, { color: visible ? colors.textStrong : colors.textSecondary }]}>
          {visible || placeholder}
        </Text>
        {!inactive && <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />}
      </Pressable>
      {open && (
        <Modal visible transparent animationType="fade" onRequestClose={close}>
          <View style={styles.overlay}>
            <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
            <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.dialogHeader}>
                <Text accessibilityRole="header" style={[Typography.subheading, { color: colors.textStrong }]}>{label}</Text>
                <Action label={multiple ? 'Done' : 'Close'} onPress={close} />
              </View>
              {options.length > 6 && <Field label={`Search ${label.toLowerCase()}`} value={query} onChangeText={setQuery} autoCorrect={false} />}
              {multiple && (
                <View style={styles.dialogHeader}>
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>{value.length}/{Math.min(options.length, limit)} selected</Text>
                  <View style={styles.actions}>
                    {showSelectAll && <Action label="Select all" disabled={options.length > limit || options.every(option => value.includes(option.id))} onPress={() => onChange(options.map(option => option.id))} />}
                    <Action label="Clear" disabled={!value.length} onPress={() => onChange([])} />
                  </View>
                </View>
              )}
              <FlatList
                data={filtered}
                keyExtractor={item => item.id}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={<Text style={[Typography.body, { color: colors.textSecondary }]}>No matches for this search.</Text>}
                renderItem={({ item }) => {
                  const checked = value.includes(item.id);
                  const atLimit = multiple && !checked && value.length >= limit;
                  return (
                    <Pressable
                      accessibilityRole={multiple ? 'checkbox' : 'radio'}
                      accessibilityLabel={[item.label, item.detail].filter(Boolean).join(', ')}
                      accessibilityState={{ checked, disabled: atLimit }}
                      disabled={atLimit}
                      onPress={() => {
                        onChange(multiple ? checked ? value.filter(id => id !== item.id) : [...value, item.id] : [item.id]);
                        if (!multiple) close();
                      }}
                      style={({ pressed }) => [styles.option, {
                        backgroundColor: checked ? colors.navPill : colors.surface,
                        borderColor: colors.borderLight,
                        opacity: atLimit || pressed ? 0.55 : 1,
                      }]}
                    >
                      <View style={styles.optionText}>
                        <Text style={[styles.label, { color: colors.textStrong }]}>{item.label}</Text>
                        {item.detail && <Text style={[Typography.caption, { color: colors.textSecondary }]}>{item.detail}</Text>}
                      </View>
                      <Ionicons name={checked ? 'checkmark-circle' : multiple ? 'square-outline' : 'ellipse-outline'} size={20} color={checked ? colors.navIconActive : colors.textSecondary} />
                    </Pressable>
                  );
                }}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.xs, minWidth: 0 },
  label: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  input: { ...Typography.body, borderWidth: 1, borderRadius: Radii.md, minHeight: 46, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  multiline: { minHeight: 110, textAlignVertical: 'top' },
  picker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.xs },
  pickerText: { ...Typography.body, flex: 1 },
  action: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xs, borderWidth: 1, borderRadius: Radii.md, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.md, backgroundColor: 'rgba(11,15,25,0.58)' },
  dialog: { width: '100%', maxWidth: 540, maxHeight: '85%', borderWidth: 1, borderRadius: Radii.xxl, padding: Spacing.md, gap: Spacing.sm },
  dialogHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: Spacing.xs },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.sm, borderBottomWidth: 1, borderRadius: Radii.sm },
  optionText: { flex: 1, gap: Spacing.xxs },
});
