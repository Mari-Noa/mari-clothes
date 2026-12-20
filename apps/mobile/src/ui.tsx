import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  Text as RNText,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useTheme } from './theme/ThemeProvider';

const native = Platform.OS !== 'web'; // the web build has no native animation driver
const softShadow = (strength: number) => ({
  boxShadow: `0px ${strength * 2}px ${strength * 6}px rgba(40, 30, 30, ${0.04 + strength * 0.015})`,
});

/** "multicolor" → "Multicolor" */
export const label = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** The colour names the API knows, as dots for the colour chips. */
export const swatches: Record<string, string> = {
  black: '#222222',
  white: '#FFFFFF',
  grey: '#A7A7A7',
  beige: '#E2D3B9',
  brown: '#8B6447',
  red: '#D9534F',
  orange: '#F0A060',
  yellow: '#F2D06B',
  green: '#8DB48A',
  blue: '#7FA7D9',
  navy: '#2E3B63',
  purple: '#A68BD8',
  pink: '#F2A7BB',
  gold: '#D4B36A',
  silver: '#CDD0D5',
  multicolor: 'conic-gradient(#F2A7BB, #F2D06B, #8DB48A, #7FA7D9, #A68BD8, #F2A7BB)',
};

/** Text in the theme's font and colour. Screens use this instead of React Native's Text. */
export function Text({ style, ...props }: TextProps) {
  const { theme } = useTheme();
  return <RNText style={[{ color: theme.colors.text, fontFamily: theme.fonts.body }, style]} {...props} />;
}

/** A headline in the theme's display font. */
export function Display({
  children,
  size = 32,
  style,
}: {
  children: ReactNode;
  size?: number;
  style?: StyleProp<TextStyle>;
}) {
  const { theme } = useTheme();
  return (
    <RNText
      accessibilityRole="header"
      style={[
        styles.display,
        { color: theme.colors.text, fontFamily: theme.fonts.display, fontSize: size, lineHeight: size * 1.15 },
        style,
      ]}
    >
      {children}
    </RNText>
  );
}

/** A small grey line above or under a headline. */
export function Kicker({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { theme } = useTheme();
  return (
    <RNText
      style={[
        styles.kicker,
        { color: theme.colors.muted, fontFamily: theme.fonts.body },
        theme.upperLabels && styles.upper,
        style,
      ]}
    >
      {children}
    </RNText>
  );
}

/** A small rounded label: "3 items", "Tops". */
export function Tag({ children, solid }: { children: ReactNode; solid?: boolean }) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <View style={[styles.tag, { backgroundColor: solid ? c.surface : c.soft }]}>
      <RNText style={[styles.tagText, { color: c.text, fontFamily: theme.fonts.body }]}>{children}</RNText>
    </View>
  );
}

/** Pressed and hovered state for anything you can tap. */
function usePress() {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  return {
    hovered,
    pressed,
    handlers: {
      onHoverIn: () => setHovered(true),
      onHoverOut: () => setHovered(false),
      onPressIn: () => setPressed(true),
      onPressOut: () => setPressed(false),
    },
  };
}

/** A rounded card that floats up on hover and gives a little when pressed. */
export function PressCard({
  children,
  onPress,
  style,
  accessibilityLabel,
  tint,
}: {
  children: ReactNode;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  tint?: string;
}) {
  const { theme } = useTheme();
  const { hovered, pressed, handlers } = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      {...handlers}
      style={[
        styles.card,
        {
          backgroundColor: tint ?? theme.colors.surface,
          borderRadius: theme.radius,
          transform: [{ translateY: hovered && !pressed ? -3 : 0 }, { scale: pressed ? 0.97 : 1 }],
        },
        softShadow(hovered ? 3 : 1),
        theme.card,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

type ButtonKind = 'primary' | 'soft' | 'quiet' | 'danger';

export function Button({
  title,
  onPress,
  disabled,
  quiet,
  kind = quiet ? 'quiet' : 'primary',
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  quiet?: boolean;
  kind?: ButtonKind;
  accessibilityLabel?: string; // for a title that's only an emoji
}) {
  const { theme } = useTheme();
  const { hovered, pressed, handlers } = usePress();
  const c = theme.colors;
  const look = {
    primary: { bg: c.accent, fg: c.onAccent },
    soft: { bg: c.soft, fg: c.text },
    danger: { bg: c.danger, fg: '#FFFFFF' },
    quiet: { bg: hovered ? c.soft : 'transparent', fg: c.text },
  }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      {...handlers}
      style={[
        styles.button,
        {
          backgroundColor: look.bg,
          borderRadius: theme.buttonRadius ?? 999,
          opacity: disabled ? 0.45 : hovered && kind !== 'quiet' ? 0.9 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <RNText
        style={[
          styles.buttonText,
          { color: look.fg, fontFamily: theme.fonts.body },
          theme.upperButtons && styles.upper,
        ]}
      >
        {title}
      </RNText>
    </Pressable>
  );
}

/** A labelled text box with a soft ring while you type in it. */
export function Field({ label: text, ...props }: TextInputProps & { label: string }) {
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);
  const c = theme.colors;
  return (
    <View style={styles.field}>
      <Kicker>{text}</Kicker>
      <TextInput
        accessibilityLabel={text}
        placeholderTextColor={c.muted}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          {
            color: c.text,
            fontFamily: theme.fonts.body,
            borderColor: focused ? c.accent : c.soft,
            backgroundColor: c.surface,
            borderRadius: Math.min(theme.radius, 16),
          },
          focused && { boxShadow: `0px 0px 0px 4px ${c.soft}` },
          Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
        ]}
        {...props}
      />
    </View>
  );
}

/** A pill you can switch on and off, for filters and multiple choice. */
export function Chip({
  label: text,
  selected,
  onPress,
  swatch,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  swatch?: string;
}) {
  const { theme } = useTheme();
  const { hovered, handlers } = usePress();
  const c = theme.colors;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={text}
      onPress={onPress}
      onHoverIn={handlers.onHoverIn}
      onHoverOut={handlers.onHoverOut}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? c.accent : hovered ? c.soft : c.surface,
          borderColor: selected ? c.accent : c.soft,
        },
      ]}
    >
      {swatch && (
        <View
          style={[
            styles.swatch,
            { borderColor: selected ? c.onAccent : 'rgba(0,0,0,0.12)' },
            swatch.includes('gradient') ? ({ backgroundImage: swatch } as object) : { backgroundColor: swatch },
          ]}
        />
      )}
      <RNText style={[styles.chipText, { color: selected ? c.onAccent : c.text, fontFamily: theme.fonts.body }]}>
        {text}
      </RNText>
    </Pressable>
  );
}

/** Chips in one line you can scroll sideways, or wrapped over several lines in forms. */
export function ChipRow({ children, wrap }: { children: ReactNode; wrap?: boolean }) {
  if (wrap) return <View style={[styles.row, styles.wrap]}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {children}
    </ScrollView>
  );
}

/** Fades in from below when it first appears. `index` makes items in a grid arrive one after another. */
export function FadeIn({
  children,
  index = 0,
  style,
}: {
  children: ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 420,
      delay: Math.min(index, 12) * 40,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: native,
    }).start();
  }, [progress, index]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** A short message that pops up at the bottom and goes away by itself: "Saved", "Deleted". */
const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const [message, setMessage] = useState<string | null>(null);
  const pop = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = (text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    Animated.spring(pop, { toValue: 1, useNativeDriver: native, friction: 7 }).start();
    timer.current = setTimeout(
      () => Animated.timing(pop, { toValue: 0, duration: 200, useNativeDriver: native }).start(() => setMessage(null)),
      2200,
    );
  };

  return (
    <ToastContext.Provider value={show}>
      {children}
      {message && (
        <Animated.View
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          pointerEvents="none"
          style={[
            styles.toastLane,
            {
              opacity: pop,
              transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }],
            },
          ]}
        >
          <View style={[styles.toast, { backgroundColor: theme.colors.accent }, softShadow(3)]}>
            <RNText style={[styles.toastText, { color: theme.colors.onAccent, fontFamily: theme.fonts.body }]}>
              {message}
            </RNText>
          </View>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  display: { fontWeight: '600' },
  kicker: { fontSize: 13 },
  upper: { textTransform: 'uppercase', letterSpacing: 1.2 },
  tag: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tagText: { fontSize: 12, fontWeight: '600' },
  card: { padding: 14, overflow: 'hidden' },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 46, paddingHorizontal: 20, borderRadius: 999 },
  buttonText: { fontSize: 15, fontWeight: '600' },
  field: { gap: 6 },
  input: { borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  swatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
  row: { flexDirection: 'row', gap: 8, paddingVertical: 2, paddingRight: 8 },
  wrap: { flexWrap: 'wrap' },
  toastLane: { position: 'absolute', left: 0, right: 0, bottom: 100, alignItems: 'center' },
  toast: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12 },
  toastText: { fontSize: 14, fontWeight: '600' },
});
