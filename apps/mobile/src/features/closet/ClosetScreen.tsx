import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  addSection,
  getItems,
  getOptions,
  getSections,
  getToday,
  dislikeOutfit,
  saveOutfit,
  type Item,
  type Options,
  type Section,
  type Suggestion,
  type Weather,
} from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Display, FadeIn, Field, Kicker, PressCard, Tag, Text, useToast } from '../../ui';
import { OutfitCard } from '../outfits/OutfitCard';
import { SKY } from '../outfits/OutfitsScreen';
import { ItemForm } from './ItemForm';
import { ItemPhoto } from './ItemPhoto';
import { ItemScreen } from './ItemScreen';
import { ItemsScreen } from './ItemsScreen';
import { WhatsNew } from './WhatsNew';

type Page =
  | { name: 'sections' }
  | { name: 'items'; section?: Section }
  | { name: 'item'; item: Item; from: Page }
  | { name: 'form'; item?: Item; section?: Section; from: Page }
  | { name: 'drafts' }; // filling in the details of photos from "Many photos", one after another

const count = (n: number) => (n === 1 ? '1 item' : `${n} items`);

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
};

/** The closet: the sections first, then the items in one, then one item. */
export function ClosetScreen({ userName }: { userName: string }) {
  const [today, setToday] = useState<{ weather: Weather | null; ideas: Suggestion[] } | null>(null);
  const [pick, setPick] = useState(0); // which of today's ideas is showing; Shuffle moves to the next
  useEffect(() => {
    getToday(3).then(setToday, () => {}); // the home page works without it
  }, []);
  const idea = today?.ideas.length ? today.ideas[pick % today.ideas.length] : null;
  const { theme, backdrop } = useTheme();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState<Page>({ name: 'sections' });
  const [sections, setSections] = useState<Section[] | null>(null);
  const [latest, setLatest] = useState<Item[]>([]);
  const [drafts, setDrafts] = useState<Item[]>([]);
  const [options, setOptions] = useState<Options | null>(null);
  const [adding, setAdding] = useState(false);
  const [newSection, setNewSection] = useState('');

  const reload = useCallback(() => {
    getSections().then(setSections);
    getItems().then(setLatest, () => {});
    getItems({ drafts: true }).then(setDrafts, () => {});
  }, []);
  useEffect(() => {
    reload();
    getOptions().then(setOptions);
  }, [reload]);

  if (!sections || !options) return <ActivityIndicator color={theme.colors.accent} />;

  if (page.name === 'form') {
    return (
      <ItemForm
        item={page.item}
        sectionId={page.section?.id}
        sections={sections}
        options={options}
        onCancel={() => setPage(page.from)}
        onDone={(item) => {
          reload();
          toast(page.item ? 'Saved' : 'Added to your closet');
          setPage(page.from.name === 'item' ? { ...page.from, item } : page.from);
        }}
      />
    );
  }
  if (page.name === 'drafts') {
    const [next, ...rest] = drafts;
    if (!next) return null;
    return (
      <ItemForm
        key={next.id}
        item={next}
        left={rest.length}
        sections={sections}
        options={options}
        onCancel={() => setPage({ name: 'sections' })}
        onDone={() => {
          toast('Added to your closet');
          if (!rest.length) setPage({ name: 'sections' });
          setDrafts(rest);
          reload();
        }}
      />
    );
  }
  if (page.name === 'item') {
    return (
      <ItemScreen
        item={page.item}
        sections={sections}
        onBack={() => setPage(page.from)}
        onChange={(item) => setPage({ ...page, item })}
        onEdit={() => setPage({ name: 'form', item: page.item, from: page })}
        onDeleted={() => {
          reload();
          toast('Deleted');
          setPage(page.from);
        }}
      />
    );
  }
  if (page.name === 'items') {
    return (
      <ItemsScreen
        key={page.section?.id ?? 'all'}
        title={page.section?.name ?? 'Everything'}
        sectionId={page.section?.id}
        sections={sections}
        options={options}
        onBack={() => (reload(), setPage({ name: 'sections' }))}
        onAdd={() => setPage({ name: 'form', section: page.section, from: page })}
        onFinishDrafts={() => getItems({ drafts: true }).then((d) => (setDrafts(d), setPage({ name: 'drafts' })))}
        onOpen={(item) => setPage({ name: 'item', item, from: page })}
      />
    );
  }

  async function createSection() {
    const name = newSection.trim();
    if (!name) return;
    try {
      await addSection(name);
      setNewSection('');
      setAdding(false);
      reload();
      toast(`Added ${name}`);
    } catch (e) {
      toast((e as Error).message);
    }
  }

  const c = theme.colors;
  const total = sections.reduce((n, s) => n + s.item_count, 0);
  const cardWidth = `${100 / (width > 760 ? 3 : 2)}%` as const;
  const newIn = latest.filter((i) => i.thumb_url).slice(0, 10);

  return (
    <ScrollView contentContainerStyle={styles.screen} showsVerticalScrollIndicator={false}>
      <FadeIn
        style={
          theme.photo && !backdrop
            ? [
                styles.banner,
                { borderRadius: theme.radius, backgroundColor: c.background },
                theme.photoSide && styles.bannerSide,
              ]
            : undefined
        }
      >
        {theme.photo && !backdrop && (
          <>
            <Image
              source={theme.photo}
              resizeMode="cover"
              style={theme.photoSide ? styles.bannerPhotoSide : styles.fill}
              accessibilityIgnoresInvertColors
            />
            {/* fades the photo into the page colour behind the words, so they stay readable */}
            {!theme.photoSide && <View style={[StyleSheet.absoluteFill, veil(c.background)]} />}
          </>
        )}
        <Kicker>
          {greeting()}, {userName}
        </Kicker>
        <Display size={width > 500 ? 44 : 36}>My closet</Display>
      </FadeIn>

      {today?.weather && (
        <FadeIn index={1} style={[styles.weather, { backgroundColor: c.soft, borderRadius: theme.radius }]}>
          <Text style={styles.sky}>{SKY[today.weather.sky] ?? '🌤️'}</Text>
          <View style={styles.weatherText}>
            <Text style={styles.weatherTitle}>
              {Math.round(today.weather.high)}° and {today.weather.sky} in {today.weather.city}
            </Text>
            <Text style={{ color: c.muted }} numberOfLines={2}>
              {idea ? 'Your outfit for it is further down' : 'Add a top and a bottom to get an outfit for today'}
            </Text>
          </View>
        </FadeIn>
      )}
      {today && !today.weather && (
        <Text style={{ color: c.muted }}>Add your city on the Me tab to see today's weather and an outfit for it.</Text>
      )}

      <FadeIn index={1}>
        <PressCard
          tint={c.soft}
          onPress={() => setPage({ name: 'items' })}
          accessibilityLabel={`Everything, ${count(total)}`}
          style={styles.hero}
        >
          <View style={styles.grow}>
            <Kicker>{count(total)}</Kicker>
            <Display size={24}>See everything</Display>
          </View>
          <View style={[styles.heroArrow, { backgroundColor: c.accent }]}>
            <Text style={{ color: c.onAccent, fontSize: 20 }}>→</Text>
          </View>
        </PressCard>
      </FadeIn>

      {drafts.length > 0 && (
        <FadeIn index={1}>
          <PressCard
            onPress={() => setPage({ name: 'drafts' })}
            accessibilityLabel="Fill in the details of your new photos"
            style={[styles.weather, { backgroundColor: c.soft, borderRadius: theme.radius }]}
          >
            <Text style={styles.sky}>📝</Text>
            <View style={styles.weatherText}>
              <Text style={styles.weatherTitle}>
                {drafts.length === 1 ? '1 new photo needs' : `${drafts.length} new photos need`} details
              </Text>
              <Text style={{ color: c.muted }}>They join your closet once you fill them in. Tap to start.</Text>
            </View>
          </PressCard>
        </FadeIn>
      )}

      <FadeIn index={2}>
        <WhatsNew />
      </FadeIn>

      {newIn.length > 0 && (
        <FadeIn index={2} style={styles.block}>
          <Display size={22}>Recently added</Display>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
            {newIn.map((item, i) => (
              <PressCard
                key={item.id}
                onPress={() => setPage({ name: 'item', item, from: page })}
                accessibilityLabel={item.name}
                style={styles.stripCard}
              >
                <View style={[styles.stripPhoto, { backgroundColor: c.tiles[i % c.tiles.length] }]}>
                  <ItemPhoto item={item} />
                </View>
                <Text numberOfLines={1} style={styles.stripName}>
                  {item.name}
                </Text>
              </PressCard>
            ))}
          </ScrollView>
        </FadeIn>
      )}

      {today?.weather && idea && (
        <FadeIn index={2} style={styles.block}>
          <Display size={22}>Today’s outfit</Display>
          <View style={styles.todayOutfit}>
            <OutfitCard
              items={idea.items}
              title="Wear today"
              subtitle={idea.reason}
              actions={
                <>
                  {today.ideas.length > 1 && <Button kind="soft" title="↻ Shuffle" onPress={() => setPick(pick + 1)} />}
                  <Button
                    kind="soft"
                    title="♡ Save"
                    onPress={() =>
                      saveOutfit(idea.items, 'Weather look').then(
                        () => toast('Saved to your outfits'),
                        (e: Error) => toast(e.message),
                      )
                    }
                  />
                  <Button
                    kind="quiet"
                    title="👎"
                    accessibilityLabel="Not for me"
                    onPress={() =>
                      dislikeOutfit(idea.items).then(
                        () => {
                          setToday({ ...today, ideas: today.ideas.filter((x) => x !== idea) });
                          toast('Got it, fewer ideas like that');
                        },
                        (e: Error) => toast(e.message),
                      )
                    }
                  />
                </>
              }
            />
          </View>
        </FadeIn>
      )}

      <View style={styles.block}>
        <Display size={22}>Sections</Display>
        <View style={styles.grid}>
          {sections.map((s, i) => (
            <FadeIn key={s.id} index={i + 3} style={[styles.cell, { width: cardWidth }]}>
              <PressCard
                tint={c.tiles[i % c.tiles.length]}
                onPress={() => setPage({ name: 'items', section: s })}
                accessibilityLabel={`${s.name}, ${count(s.item_count)}`}
                style={styles.section}
              >
                <Display size={19}>{s.name}</Display>
                <Tag solid>{s.item_count > 0 ? count(s.item_count) : 'Empty'}</Tag>
              </PressCard>
            </FadeIn>
          ))}
          <View style={[styles.cell, { width: cardWidth }]}>
            {adding ? (
              <View style={[styles.section, styles.newSection, { borderColor: c.soft, borderRadius: theme.radius }]}>
                <Field
                  label="Section name"
                  value={newSection}
                  onChangeText={setNewSection}
                  placeholder="Hats"
                  autoFocus
                  onSubmitEditing={createSection}
                />
                <Button title="Add" onPress={createSection} disabled={!newSection.trim()} />
              </View>
            ) : (
              <PressCard
                tint="transparent"
                onPress={() => setAdding(true)}
                style={[styles.section, styles.dashed, { borderColor: c.muted }]}
              >
                <Display size={30} style={{ color: c.muted }}>
                  +
                </Display>
                <Kicker>New section</Kicker>
              </PressCard>
            )}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const veil = (color: string) =>
  Platform.OS === 'web'
    ? ({ backgroundImage: `linear-gradient(90deg, ${color}F2 0%, ${color}C0 42%, ${color}00 78%)` } as object)
    : { backgroundColor: `${color}99` };

const styles = StyleSheet.create({
  banner: { minHeight: 180, padding: 18, justifyContent: 'flex-end', overflow: 'hidden' },
  bannerSide: { paddingRight: '50%' },
  bannerPhotoSide: { position: 'absolute', top: 0, right: 0, bottom: 0, width: '46%', height: '100%' },
  // On the web a bundled photo brings its own pixel size, so stretch it explicitly or it stays small.
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  weather: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  sky: { fontSize: 34 },
  weatherText: { flex: 1, gap: 2 },
  todayOutfit: { width: '100%', maxWidth: 190 },
  weatherTitle: { fontWeight: '700', fontSize: 16 },
  screen: { gap: 24, paddingBottom: 32 },
  grow: { flex: 1, gap: 2 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20 },
  heroArrow: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  block: { gap: 12 },
  strip: { gap: 12, paddingRight: 16, paddingBottom: 12, paddingTop: 2 },
  stripCard: { width: 132, padding: 0 },
  stripPhoto: { width: '100%', aspectRatio: 4 / 5 },
  stripName: { fontSize: 13, fontWeight: '600', padding: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cell: { padding: 6 },
  section: { minHeight: 116, justifyContent: 'space-between', gap: 8, padding: 16 },
  dashed: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: 'none',
  },
  newSection: { borderWidth: 1.5, borderStyle: 'dashed' },
});
