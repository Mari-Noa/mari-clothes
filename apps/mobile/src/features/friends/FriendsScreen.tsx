import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  getInvites,
  makeInvite,
  type Invite,
  acceptFriend,
  askFriend,
  getFriendCloset,
  getFriends,
  removeFriend,
  type FriendCloset,
  type Friends,
  type Person,
} from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ChipRow, Display, FadeIn, Field, Kicker, PressCard, Tag, Text, useToast } from '../../ui';
import { ItemPhoto } from '../closet/ItemPhoto';

/** Your friends, their requests, and a peek into a friend's closet. */
export function FriendsScreen() {
  const [open, setOpen] = useState<Person | null>(null);
  const toast = useToast();
  if (!open) return <FriendList onOpen={setOpen} />;
  return (
    <ClosetOf
      name={open.name}
      load={() => getFriendCloset(open.user_id)}
      backLabel="← Friends"
      onBack={() => setOpen(null)}
      onRemove={() =>
        removeFriend(open.id).then(
          () => (toast(`Removed ${open.name}`), setOpen(null)),
          (e: Error) => toast(e.message),
        )
      }
    />
  );
}

/** Friends who aren't on the app yet: make a one-time code for them to sign up with. */
function Invites() {
  const { theme } = useTheme();
  const toast = useToast();
  const [invites, setInvites] = useState<Invite[]>([]);
  const c = theme.colors;
  useEffect(() => {
    getInvites().then(setInvites, () => {});
  }, []);
  const open = invites.filter((i) => !i.used);

  const make = () =>
    makeInvite().then(
      (i) => setInvites([i, ...invites]),
      (e: Error) => toast(e.message),
    );

  return (
    <View style={[styles.box, { backgroundColor: c.surface, borderRadius: theme.radius }]}>
      <Text style={{ fontWeight: '600' }}>Not on Mari Clothes yet?</Text>
      <Text style={{ color: c.muted }}>
        Make an invite code and send it to them. It works for one sign-up, then add each other here.
      </Text>
      {open.map((i) => (
        <Text
          key={i.code}
          selectable
          style={styles.code}
          accessibilityLabel={`Invite code ${i.code.split('').join(' ')}`}
        >
          {i.code}
        </Text>
      ))}
      <Button kind="soft" title="+ Make an invite code" onPress={make} />
      {invites.length > open.length && (
        <Kicker>
          {invites.length - open.length === 1 ? '1 friend joined' : `${invites.length - open.length} friends joined`}{' '}
          with your codes
        </Kicker>
      )}
    </View>
  );
}

function FriendList({ onOpen }: { onOpen: (p: Person) => void }) {
  const { theme } = useTheme();
  const [lists, setLists] = useState<Friends | null>(null);
  const [email, setEmail] = useState('');
  const toast = useToast();
  const c = theme.colors;

  useEffect(() => {
    getFriends().then(setLists, (e: Error) => toast(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- toast changes every render; load once

  const act = (call: Promise<Friends>, message: string) =>
    call.then(
      (l) => (setLists(l), toast(message)),
      (e: Error) => toast(e.message),
    );
  const ask = () => act(askFriend(email.trim()), 'Request sent').then(() => setEmail(''));

  if (!lists) return <ActivityIndicator color={c.accent} />;
  return (
    <ScrollView contentContainerStyle={styles.screen} showsVerticalScrollIndicator={false}>
      <FadeIn>
        <Kicker>Share your style</Kicker>
        <Display>Friends</Display>
      </FadeIn>

      <FadeIn index={1} style={[styles.box, { backgroundColor: c.soft, borderRadius: theme.radius }]}>
        <Field
          label="Add a friend by email"
          value={email}
          onChangeText={setEmail}
          placeholder="dana@example.com"
          autoCapitalize="none"
          keyboardType="email-address"
          onSubmitEditing={ask}
        />
        <Button title="Send request" disabled={!email.includes('@')} onPress={ask} />
      </FadeIn>

      <FadeIn index={1}>
        <Invites />
      </FadeIn>

      {lists.incoming.length > 0 && (
        <FadeIn index={2} style={styles.group}>
          <Display size={22}>Asked to be your friend</Display>
          {lists.incoming.map((p) => (
            <View key={p.id} style={[styles.row, { backgroundColor: c.surface, borderRadius: theme.radius }]}>
              <Avatar name={p.name} />
              <Text style={styles.name}>{p.name}</Text>
              <Button title="Accept" onPress={() => act(acceptFriend(p.id), `You and ${p.name} are friends`)} />
              <Button quiet title="Decline" onPress={() => act(removeFriend(p.id), 'Declined')} />
            </View>
          ))}
        </FadeIn>
      )}

      <FadeIn index={3} style={styles.group}>
        <Display size={22}>Your friends</Display>
        {lists.friends.length === 0 && (
          <Text style={{ color: c.muted }}>
            No friends yet. Once someone accepts, you can each look through the other's closet.
          </Text>
        )}
        {lists.friends.map((p) => (
          <PressCard key={p.id} onPress={() => onOpen(p)} accessibilityLabel={`Open ${p.name}'s closet`}>
            <View style={styles.rowInner}>
              <Avatar name={p.name} />
              <Text style={styles.name}>{p.name}</Text>
              <Text style={{ color: c.muted }}>See closet →</Text>
            </View>
          </PressCard>
        ))}
      </FadeIn>

      {lists.outgoing.length > 0 && (
        <FadeIn index={4} style={styles.group}>
          <Kicker>Waiting for an answer</Kicker>
          {lists.outgoing.map((p) => (
            <View key={p.id} style={styles.rowInner}>
              <Text style={[styles.name, { color: c.muted }]}>{p.name}</Text>
              <Button quiet title="Cancel" onPress={() => act(removeFriend(p.id), 'Request cancelled')} />
            </View>
          ))}
        </FadeIn>
      )}

      {lists.friends.length > 0 && (
        <Text style={[styles.note, { color: c.muted }]}>
          Friends can see all your items. Remove a friend from their closet page.
        </Text>
      )}
    </ScrollView>
  );
}

function Avatar({ name }: { name: string }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.avatar, { backgroundColor: theme.colors.tiles[name.length % theme.colors.tiles.length] }]}>
      <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

const SHAPES = [3 / 4, 1, 4 / 5, 2 / 3, 5 / 6, 1];

type ClosetProps = {
  name: string;
  load: () => Promise<FriendCloset>;
  backLabel: string;
  onBack: () => void;
  onRemove?: () => void; // friends get a "Remove friend" button; admins looking around don't
};

/** Someone else's closet: look only, no editing. Used for friends and on the admin panel. */
export function ClosetOf({ name, load, backLabel, onBack, onRemove }: ClosetProps) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const [closet, setCloset] = useState<FriendCloset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<number | null>(null);
  const [removing, setRemoving] = useState(false);
  const c = theme.colors;

  useEffect(() => {
    load().then(setCloset, (e: Error) => setError(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- load once per person

  const items = (closet?.items ?? []).filter((i) => section === null || i.section_id === section);
  const cols = width > 900 ? 4 : width > 600 ? 3 : 2;
  const columns = Array.from({ length: cols }, (_, col) => items.filter((_, i) => i % cols === col));

  const unfriend = () => (removing ? onRemove?.() : setRemoving(true));

  return (
    <ScrollView contentContainerStyle={styles.screen} showsVerticalScrollIndicator={false}>
      <View style={styles.back}>
        <Button quiet title={backLabel} onPress={onBack} />
      </View>
      <FadeIn style={styles.header}>
        <Display size={width > 500 ? 40 : 32} style={styles.grow}>
          {name}'s closet
        </Display>
        {closet && <Tag>{closet.items.length === 1 ? '1 item' : `${closet.items.length} items`}</Tag>}
      </FadeIn>

      {error && <Text style={{ color: c.danger }}>{error}</Text>}
      {!closet && !error && <ActivityIndicator color={c.accent} />}
      {closet && closet.sections.length > 1 && (
        <ChipRow>
          <Chip label="All" selected={section === null} onPress={() => setSection(null)} />
          {closet.sections.map((s) => (
            <Chip key={s.id} label={s.name} selected={section === s.id} onPress={() => setSection(s.id)} />
          ))}
        </ChipRow>
      )}
      {closet?.items.length === 0 && <Text style={{ color: c.muted }}>{name} hasn't added anything yet.</Text>}

      <View style={styles.wall}>
        {columns.map((list, col) => (
          <View key={col} style={styles.column}>
            {list.map((item) => {
              const i = items.indexOf(item);
              return (
                <FadeIn key={item.id} index={i}>
                  <View style={[styles.card, { backgroundColor: c.surface, borderRadius: theme.radius }]}>
                    <View
                      style={[
                        styles.photo,
                        { aspectRatio: SHAPES[i % SHAPES.length], backgroundColor: c.tiles[i % c.tiles.length] },
                      ]}
                    >
                      {item.thumb_url ? <ItemPhoto item={item} /> : <Kicker>No photo</Kicker>}
                    </View>
                    <View style={styles.info}>
                      <Text numberOfLines={1} style={styles.itemName}>
                        {item.name}
                      </Text>
                      {item.brand && (
                        <Text numberOfLines={1} style={[styles.sub, { color: c.muted }]}>
                          {item.brand}
                        </Text>
                      )}
                    </View>
                  </View>
                </FadeIn>
              );
            })}
          </View>
        ))}
      </View>

      {closet && onRemove && (
        <View style={styles.back}>
          <Button
            kind={removing ? 'danger' : 'quiet'}
            title={removing ? `Tap again to remove ${name}` : 'Remove friend'}
            onPress={unfriend}
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  code: { fontSize: 22, fontWeight: '700', letterSpacing: 3, fontFamily: 'monospace' },
  screen: { gap: 16, paddingBottom: 32 },
  box: { gap: 12, padding: 16 },
  group: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  rowInner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, fontSize: 16, fontWeight: '600' },
  note: { fontSize: 13 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '700' },
  back: { alignSelf: 'flex-start', marginLeft: -8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  wall: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  column: { flex: 1, gap: 12 },
  card: { overflow: 'hidden' },
  photo: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  info: { paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  itemName: { fontSize: 14, fontWeight: '600' },
  sub: { fontSize: 12 },
});
