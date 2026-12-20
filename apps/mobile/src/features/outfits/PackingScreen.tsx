import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { getPacking, type Packing } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ChipRow, Display, Field, Kicker, Text } from '../../ui';
import { ItemPhoto } from '../closet/ItemPhoto';
import { OutfitCard } from './OutfitCard';
import { SKY } from './OutfitsScreen';

const DAY_CHOICES = 30; // leaving today up to a month from now
const MAX_DAYS = 14;

/** A date on the phone's own calendar, as the server wants it: 2026-12-20. */
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const short = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** Pick a city and dates, get an outfit for each day's forecast and one list of everything to pack. */
export function PackingScreen({ onBack }: { onBack: () => void }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [city, setCity] = useState('');
  const [leave, setLeave] = useState(1); // days from today
  const [days, setDays] = useState(3);
  const [trip, setTrip] = useState<Packing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [packed, setPacked] = useState<Set<number>>(new Set()); // ticked off while packing, on this phone only

  const today = new Date();
  const start = addDays(today, leave);

  async function make() {
    setLoading(true);
    setError(null);
    try {
      setTrip(await getPacking(city.trim(), iso(start), iso(addDays(start, days - 1))));
      setPacked(new Set());
    } catch (e) {
      setError((e as Error).message);
    }
    setLoading(false);
  }

  const tick = (id: number) => {
    const next = new Set(packed);
    if (!next.delete(id)) next.add(id);
    setPacked(next);
  };

  return (
    <ScrollView contentContainerStyle={styles.screen} showsVerticalScrollIndicator={false}>
      <Button quiet title="← Outfits" onPress={onBack} />
      <Display size={32}>Pack for a trip</Display>

      <Field
        label="Where to?"
        value={city}
        onChangeText={setCity}
        placeholder="Your own city if you leave this empty"
      />
      <Kicker>Leaving</Kicker>
      <ChipRow>
        {Array.from({ length: DAY_CHOICES }, (_, n) => (
          <Chip
            key={n}
            label={n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : short(addDays(today, n))}
            selected={leave === n}
            onPress={() => setLeave(n)}
          />
        ))}
      </ChipRow>
      <Kicker>How many days</Kicker>
      <View style={styles.stepper}>
        <Button kind="soft" title="−" onPress={() => setDays(Math.max(1, days - 1))} />
        <Text style={styles.count}>
          {days} {days === 1 ? 'day' : 'days'} · back {short(addDays(start, days - 1))}
        </Text>
        <Button kind="soft" title="+" onPress={() => setDays(Math.min(MAX_DAYS, days + 1))} />
      </View>
      <Button title="🧳 Make my packing list" onPress={make} disabled={loading} />

      {loading && <ActivityIndicator color={c.accent} />}
      {error && <Text style={{ color: c.danger }}>{error}</Text>}

      {trip && !loading && (
        <>
          <Display size={24}>
            {trip.pack.length} pieces for {trip.city}
          </Display>
          {trip.pack.length === 0 && (
            <Text style={{ color: c.muted }}>Add a top and a bottom (or a dress) to your closet first.</Text>
          )}
          <View style={styles.list}>
            {trip.pack.map((item, i) => (
              <Pressable
                key={item.id}
                onPress={() => tick(item.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: packed.has(item.id) }}
                style={[styles.row, { backgroundColor: c.surface, borderRadius: Math.min(theme.radius, 16) }]}
              >
                <View style={[styles.rowPhoto, { backgroundColor: c.tiles[i % c.tiles.length] }]}>
                  <ItemPhoto item={item} />
                </View>
                <Text
                  style={[
                    styles.rowName,
                    packed.has(item.id) && { color: c.muted, textDecorationLine: 'line-through' },
                  ]}
                >
                  {item.name}
                </Text>
                <Text style={styles.check}>{packed.has(item.id) ? '✓' : '○'}</Text>
              </Pressable>
            ))}
          </View>

          <Display size={24}>Day by day</Display>
          {trip.days.some((d) => !d.weather) && (
            <Text style={{ color: c.muted }}>
              Days without a forecast (more than about two weeks away) follow the season instead.
            </Text>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
            {trip.days.map((d) => {
              const w = d.weather;
              const date = new Date(`${d.day}T12:00:00`);
              return (
                <View key={d.day} style={styles.day}>
                  <OutfitCard
                    items={d.items}
                    title={short(date)}
                    subtitle={w ? `${SKY[w.sky] ?? '🌤️'} ${Math.round(w.high)}° · ${w.sky}` : 'No forecast yet'}
                  />
                </View>
              );
            })}
          </ScrollView>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 14, paddingBottom: 40 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  count: { flex: 1, textAlign: 'center', fontWeight: '600' },
  list: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8 },
  rowPhoto: { width: 52, height: 52, borderRadius: 10, overflow: 'hidden' },
  rowName: { flex: 1, fontSize: 15 },
  check: { fontSize: 20, paddingHorizontal: 8 },
  days: { gap: 12, paddingVertical: 4 },
  day: { width: 240 },
});
