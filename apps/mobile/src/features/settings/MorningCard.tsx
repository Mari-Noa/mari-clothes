import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isPushOn, pushSupported, testPush, turnOffPush, turnOnPush } from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Display, Text, useToast } from '../../ui';

/** Turn the 7:30 morning outfit notification on or off for this phone or browser. */
export function MorningCard() {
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

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.soft, borderRadius: theme.radius }]}>
      <Display size={20}>Morning outfit</Display>
      <Text style={{ color: theme.colors.muted }}>
        {supported
          ? 'Every day at 7:30: the weather and an outfit idea from your closet, on this device.'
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
            <Button title="Turn on" onPress={() => run(turnOnPush, 'See you tomorrow at 7:30', true)} />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
