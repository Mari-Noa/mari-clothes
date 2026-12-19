import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from './theme/ThemeProvider';

/** A labelled text box that follows the current theme. */
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={{ color: theme.colors.muted }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.colors.muted}
        style={[
          styles.input,
          { color: theme.colors.text, borderColor: theme.colors.muted, borderRadius: theme.radius / 2 },
        ]}
        {...props}
      />
    </View>
  );
}

export function Button({
  title,
  onPress,
  disabled,
  quiet,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        { borderRadius: theme.radius / 2, borderColor: theme.colors.accent, opacity: disabled ? 0.5 : 1 },
        !quiet && { backgroundColor: theme.colors.accent },
      ]}
    >
      <Text style={{ color: quiet ? theme.colors.accent : '#FFFFFF', fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4 },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  button: { alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1 },
});

/** A pill you can switch on and off, for filters and multiple choice. */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[
        chipStyles.chip,
        { borderRadius: theme.radius, borderColor: theme.colors.accent },
        selected && { backgroundColor: theme.colors.accent },
      ]}
    >
      <Text style={{ color: selected ? '#FFFFFF' : theme.colors.accent }}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={chipStyles.row}>{children}</View>;
}

/** "multicolor" → "Multicolor" */
export const label = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const chipStyles = StyleSheet.create({
  chip: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 6 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
