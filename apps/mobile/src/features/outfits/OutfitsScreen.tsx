import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  deleteOutfit,
  dislikeOutfit,
  getOptions,
  getOutfits,
  getSuggestions,
  getToday,
  saveOutfit,
  updateOutfit,
  wearOutfit,
  type Outfit,
  type Suggestion,
  type Weather,
} from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ChipRow, Display, FadeIn, Kicker, Text, label, useToast } from '../../ui';
import { OutfitBuilder } from './OutfitBuilder';
import { OutfitCard } from './OutfitCard';
import { PackingScreen } from './PackingScreen';

export const SKY: Record<string, string> = {
  sunny: '☀️',
  'partly cloudy': '⛅',
  foggy: '🌫️',
  rainy: '🌧️',
  snowy: '❄️',
  stormy: '⛈️',
};

/** Outfit ideas from your closet, for any day or an occasion, and the outfits you saved. */
export function OutfitsScreen() {
  const { theme } = useTheme();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [tags, setTags] = useState<string[]>([]);
  const [tag, setTag] = useState<string | undefined>(undefined);
  const [ideas, setIdeas] = useState<Suggestion[] | null>(null);
  const [weather, setWeather] = useState<Weather | null | undefined>(undefined);
  const [saved, setSaved] = useState<Outfit[]>([]);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState<'ideas' | 'build' | 'pack'>('ideas');

  const shuffle = useCallback(() => {
    // Keep the old ideas on screen, dimmed, until the new ones arrive: the page doesn't collapse and jump.
    setLoading(true);
    setError(null);
    const fail = (e: Error) => setError(e.message);
    const done = tag
      ? getSuggestions({ tag, count: 4 }).then(setIdeas, fail)
      : getToday(4).then((t) => (setWeather(t.weather), setIdeas(t.ideas)), fail);
    done.finally(() => setLoading(false));
  }, [tag]);
  const loadSaved = () => getOutfits().then(setSaved, () => {});

  useEffect(() => {
    getOptions().then((o) => setTags(o.tags));
    loadSaved();
  }, []);
  useEffect(shuffle, [shuffle]);

  async function save(idea: Suggestion) {
    await saveOutfit(idea.items, `${tag ? label(tag) : 'Everyday'} look`);
    toast('Saved to your outfits');
    loadSaved();
  }

  async function dislike(idea: Suggestion) {
    await dislikeOutfit(idea.items);
    setIdeas((all) => all?.filter((x) => x !== idea) ?? null);
    toast('Got it, fewer ideas like that');
  }

  async function toggleFavorite(outfit: Outfit) {
    await updateOutfit(outfit.id, { favorite: !outfit.favorite });
    loadSaved();
  }

  async function remove(outfit: Outfit) {
    if (deleting !== outfit.id) return setDeleting(outfit.id); // first tap asks, second tap deletes
    await deleteOutfit(outfit.id);
    setDeleting(null);
    toast('Deleted');
    loadSaved();
  }

  const c = theme.colors;
  const cell = { width: `${100 / (width > 900 ? 4 : width > 560 ? 3 : 2)}%` as const }; // small cards, two on a phone

  if (page === 'build')
    return <OutfitBuilder onCancel={() => setPage('ideas')} onSaved={() => (setPage('ideas'), loadSaved())} />;
  if (page === 'pack') return <PackingScreen onBack={() => setPage('ideas')} />;

  return (
    <ScrollView contentContainerStyle={styles.screen} showsVerticalScrollIndicator={false}>
      <FadeIn>
        <Kicker>Ideas from your closet</Kicker>
        <Display size={width > 500 ? 44 : 36}>Outfits</Display>
      </FadeIn>
      <View style={styles.tools}>
        <Button kind="soft" title="✎ Build your own" onPress={() => setPage('build')} />
        <Button kind="soft" title="🧳 Pack for a trip" onPress={() => setPage('pack')} />
      </View>

      <ChipRow>
        <Chip label="Any day" selected={!tag} onPress={() => setTag(undefined)} />
        {tags.map((t) => (
          <Chip key={t} label={label(t)} selected={tag === t} onPress={() => setTag(tag === t ? undefined : t)} />
        ))}
      </ChipRow>

      {!tag && weather && (
        <FadeIn style={[styles.weather, { backgroundColor: c.soft, borderRadius: theme.radius }]}>
          <Text style={styles.sky}>{SKY[weather.sky] ?? '🌤️'}</Text>
          <View style={styles.grow}>
            <Display size={30}>{Math.round(weather.high)}°</Display>
            <Text style={{ color: c.muted }}>
              {weather.city} · {weather.sky}, feels {weather.feel}
              {weather.rain >= 30 ? ` · ${weather.rain}% rain` : ''}
            </Text>
          </View>
        </FadeIn>
      )}
      {!tag && weather === null && (
        <Text style={{ color: c.muted }}>Add your city on the Me tab and these ideas will follow the weather.</Text>
      )}

      <View style={styles.rowBetween}>
        <Display size={22}>{tag ? `For ${tag}` : 'For today'}</Display>
        <Button kind="soft" title="↻ Shuffle" onPress={shuffle} disabled={loading} />
      </View>

      {error && <Text style={{ color: c.danger }}>{error}</Text>}
      {!ideas && !error && <ActivityIndicator color={c.accent} />}
      {ideas?.length === 0 && (
        <View style={[styles.empty, { backgroundColor: c.soft, borderRadius: theme.radius }]}>
          <Display size={20}>No ideas yet</Display>
          <Text style={{ color: c.muted }}>
            {tag
              ? `Tag a few items with “${label(tag)}”, or try another occasion.`
              : 'Add a top and a bottom (or a dress) in the Closet tab, and ideas show up here.'}
          </Text>
        </View>
      )}
      <View style={[styles.grid, loading && styles.dim]}>
        {ideas?.map((idea, i) => (
          <FadeIn key={idea.items.map((x) => x.id).join('-')} index={i} style={[styles.cell, cell]}>
            <OutfitCard
              items={idea.items}
              title={`Idea ${i + 1}`}
              subtitle={idea.reason}
              actions={
                <>
                  <Button kind="soft" title="♡ Save" onPress={() => save(idea)} />
                  <Button kind="quiet" title="👎" accessibilityLabel="Not for me" onPress={() => dislike(idea)} />
                </>
              }
            />
          </FadeIn>
        ))}
      </View>

      <Display size={22}>Saved</Display>
      {saved.length === 0 ? (
        <Text style={{ color: c.muted }}>Outfits you save show up here.</Text>
      ) : (
        <View style={styles.grid}>
          {saved.map((outfit, i) => (
            <FadeIn key={outfit.id} index={i} style={[styles.cell, cell]}>
              <OutfitCard
                items={outfit.items}
                layout={outfit.layout}
                title={outfit.name}
                subtitle={outfit.items.length === 0 ? 'Its items were deleted' : undefined}
                actions={
                  <>
                    <Button
                      title="Wore it today"
                      onPress={() =>
                        wearOutfit(outfit).then(
                          () => toast('Marked every piece as worn'),
                          (e: Error) => toast(e.message),
                        )
                      }
                    />
                    <Button
                      kind="soft"
                      title={outfit.favorite ? '★ Favourite' : '☆ Favourite'}
                      onPress={() => toggleFavorite(outfit)}
                    />
                    <Button
                      kind={deleting === outfit.id ? 'danger' : 'quiet'}
                      title={deleting === outfit.id ? 'Tap again to delete' : 'Delete'}
                      onPress={() => remove(outfit)}
                    />
                  </>
                }
              />
            </FadeIn>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  weather: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18 },
  sky: { fontSize: 40 },
  grow: { flex: 1 },
  tools: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  screen: { gap: 18, paddingBottom: 32 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  empty: { padding: 20, gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cell: { padding: 6 },
  dim: { opacity: 0.5 },
});
