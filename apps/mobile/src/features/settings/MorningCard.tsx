import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isPushOn, pushSupported, testPush, turnOffPush, turnOnPush, updateMe, type User } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ChipRow, Display, Text, useToast } from '../../ui';

const TIMES = ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00'];

/** Turn the morning outfit notification on or off for this phone or browser, and pick its time. */
export function MorningCard({ user, onChange }: { user: User; onChange: (u: User) => void }) {
  const { theme } = useTheme();
  const toast = useToast();
  const [on, setOn] = useState<boolean | null>(null);
  const supported = pushSupported();
  useEffect(() => {
    isPushOn().then(setOn, () => setOn(false));
  }, []);

  const run = (call: () => Promise<unknown>, done: string, next: boolean) =>
    call().then(
      () => (setOn(next), toast(done)),
      (e: Error) => toast(e.message),
    );

  const at = user.morning_at ?? '07:30';
  // The time is in this device's time zone, so it follows you when you travel and save again.
  const pickTime = (time: string) =>
    updateMe({ morning_at: time, time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone }).then(
      (u) => (onChange(u), toast(`Every day at ${Number(time.slice(0, 2))}:${time.slice(3)}`)),
      (e: Error) => toast(e.message),
    );

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.soft, borderRadius: theme.radius }]}>
      <Display size={20}>Morning outfit</Display>
      <Text style={{ color: theme.colors.muted }}>
        {supported
          ? `Every day at ${Number(at.slice(0, 2))}:${at.slice(3)}: the weather and an outfit idea from your closet, on this device.`
          : 'On iPhone, add the app to your Home Screen first (Share, then Add to Home Screen) and open it from there.'}
      </Text>
      {supported && on !== null && (
        <View style={styles.row}>
          {on ? (
            <>
              <Button
                kind="soft"
                title="Send a test"
                onPress={() => run(testPush, 'Sent! It should pop up now', true)}
              />
              <Button quiet title="Turn off" onPress={() => run(turnOffPush, 'Morning outfit turned off', false)} />
            </>
          ) : (
            <Button title="Turn on" onPress={() => run(turnOnPush, 'See you tomorrow morning', true)} />
          )}
        </View>
      )}
      {supported && on && (
        <ChipRow wrap>
          {TIMES.map((t) => (
            <Chip
              key={t}
              label={`${Number(t.slice(0, 2))}:${t.slice(3)}`}
              selected={at === t}
              onPress={() => pickTime(t)}
            />
          ))}
        </ChipRow>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
