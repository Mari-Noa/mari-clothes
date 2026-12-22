import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { updateMe, type User } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { themes, type ThemeName } from '../../theme/themes';
import { Button, Chip, ChipRow, Display, FadeIn, Field, Kicker, Text, useToast } from '../../ui';
import { MorningCard } from './MorningCard';

const names = Object.keys(themes) as ThemeName[];

/** Name, city (for weather outfits later) and the app theme, which you see live before you save it. */
export function ProfileScreen({
  user,
  onChange,
  onLogout,
}: {
  user: User;
  onChange: (u: User) => void;
  onLogout: () => void;
}) {
  const { theme, themeName, setThemeName, photoMode, setPhotoMode, vibeCards, setVibeCards } = useTheme();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [city, setCity] = useState(user.city ?? '');
  const [weekdayStyle, setWeekdayStyle] = useState(user.weekday_style ?? true);
  const [error, setError] = useState<string | null>(null);
  const c = theme.colors;
  const unsaved =
    themeName !== user.theme ||
    photoMode !== (user.photo_mode ?? 'banner') ||
    vibeCards !== (user.vibe_cards ?? true) ||
    weekdayStyle !== (user.weekday_style ?? true) ||
    name !== user.name ||
    city.trim() !== (user.city ?? '');

  // Leaving without saving puts the saved theme back.
  const saved = useRef(user);
  saved.current = user;
  useEffect(
    () => () => {
      if (saved.current.theme in themes) setThemeName(saved.current.theme as ThemeName);
      setPhotoMode(saved.current.photo_mode ?? 'banner');
      setVibeCards(saved.current.vibe_cards ?? true);
    },
    [setThemeName, setPhotoMode, setVibeCards],
  );

  async function save() {
    setError(null);
    try {
      onChange(
        await updateMe({
          name,
          city: city.trim() || null,
          theme: themeName,
          photo_mode: photoMode,
          vibe_cards: vibeCards,
          weekday_style: weekdayStyle,
        }),
      );
      toast('Saved');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} showsVerticalScrollIndicator={false}>
      <FadeIn style={styles.head}>
        <View style={[styles.avatar, { backgroundColor: c.soft }]}>
          <Display size={26}>{user.name.charAt(0).toUpperCase()}</Display>
        </View>
        <View style={styles.grow}>
          <Display size={30}>{user.name}</Display>
          <Kicker>{user.email}</Kicker>
        </View>
      </FadeIn>

      <View style={styles.block}>
        <Display size={22}>Theme</Display>
        <View style={styles.themes}>
          {names.map((key, i) => {
            const t = themes[key];
            const selected = key === themeName;
            return (
              <FadeIn key={key} index={i} style={styles.themeCell}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${t.name} theme`}
                  onPress={() => setThemeName(key)}
                  style={[
                    styles.themeCard,
                    {
                      backgroundColor: t.colors.background,
                      borderRadius: t.radius,
                      borderColor: selected ? t.colors.accent : 'transparent',
                    },
                  ]}
                >
                  {t.photo && (
                    <Image
                      source={t.photo}
                      resizeMode="cover"
                      style={[styles.thumb, { borderRadius: Math.min(t.radius, 12) }]}
                      accessibilityIgnoresInvertColors
                    />
                  )}
                  <View style={styles.swatches}>
                    {t.colors.tiles.slice(0, 4).map((tile) => (
                      <View key={tile} style={[styles.swatch, { backgroundColor: tile }]} />
                    ))}
                    <View style={[styles.swatch, { backgroundColor: t.colors.accent }]} />
                  </View>
                  <Text style={[styles.themeName, { color: t.colors.text, fontFamily: t.fonts.display }]}>
                    {t.name}
                  </Text>
                  <Text style={{ color: t.colors.muted, fontFamily: t.fonts.body, fontSize: 12 }}>
                    {selected ? 'Selected' : 'Tap to try'}
                  </Text>
                </Pressable>
              </FadeIn>
            );
          })}
        </View>
        {theme.photo && (
          <View style={styles.block}>
            <Kicker>Show the photo as</Kicker>
            <ChipRow wrap>
              <Chip label="Home banner" selected={photoMode === 'banner'} onPress={() => setPhotoMode('banner')} />
              <Chip
                label="Background everywhere"
                selected={photoMode === 'background'}
                onPress={() => setPhotoMode('background')}
              />
            </ChipRow>
          </View>
        )}
        <View style={styles.block}>
          <Kicker>Outfit cards</Kicker>
          <ChipRow wrap>
            <Chip label="Dress for their vibe" selected={vibeCards} onPress={() => setVibeCards(true)} />
            <Chip label="All the same, my theme" selected={!vibeCards} onPress={() => setVibeCards(false)} />
          </ChipRow>
          <Kicker>Today's outfit</Kicker>
          <ChipRow wrap>
            <Chip label="Work pieces on weekdays" selected={weekdayStyle} onPress={() => setWeekdayStyle(true)} />
            <Chip label="Same every day" selected={!weekdayStyle} onPress={() => setWeekdayStyle(false)} />
          </ChipRow>
        </View>
      </View>

      <View style={styles.block}>
        <Display size={22}>Profile</Display>
        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="City (for weather outfits)" value={city} onChangeText={setCity} placeholder="Tel Aviv" />
      </View>

      {error && (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {error}
        </Text>
      )}
      {unsaved && <Kicker>You have changes that aren't saved yet.</Kicker>}
      <Button title="Save" onPress={save} />
      <MorningCard user={user} onChange={onChange} />
      <Button quiet title="Log out" onPress={onLogout} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 22, paddingBottom: 32, maxWidth: 560, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  block: { gap: 12 },
  themes: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  themeCell: { width: '50%', padding: 6 },
  themeCard: { padding: 14, gap: 8, borderWidth: 2, boxShadow: '0px 4px 14px rgba(40, 30, 30, 0.06)' },
  swatches: { flexDirection: 'row', gap: 4 },
  swatch: { width: 22, height: 22, borderRadius: 11 },
  themeName: { fontSize: 20, fontWeight: '600' },
  thumb: { width: '100%', height: 64 },
});
