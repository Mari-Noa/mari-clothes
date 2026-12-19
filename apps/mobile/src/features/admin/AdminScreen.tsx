import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  getAdminCloset,
  getAdminOverview,
  getAdminUsers,
  getProblems,
  retryCutout,
  type AdminOverview,
  type AdminUser,
  type ProblemItem,
} from '../../api/client';
import { useTheme } from '../../theme/ThemeProvider';
import { Button, Display, FadeIn, Kicker, PressCard, Tag, Text, useToast } from '../../ui';
import { ClosetOf } from '../friends/FriendsScreen';

const GB = 1024 ** 3;
const size = (bytes: number | null | undefined) =>
  bytes == null ? '—' : bytes >= GB ? `${(bytes / GB).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
const percent = (part: number | null) => (part == null ? '—' : `${Math.round(part * 100)}%`);
const uptime = (s: number | null) =>
  s == null ? '—' : s > 86400 ? `${Math.floor(s / 86400)} days` : `${Math.floor(s / 3600)} hours`;

/** Everything about the app and the Pis on one page. Only admins see this tab. */
export function AdminScreen() {
  const [open, setOpen] = useState<AdminUser | null>(null);
  if (open)
    return (
      <ClosetOf
        name={open.name}
        load={() => getAdminCloset(open.id)}
        backLabel="← Admin"
        onBack={() => setOpen(null)}
      />
    );
  return <Dashboard onOpen={setOpen} />;
}

function Dashboard({ onOpen }: { onOpen: (u: AdminUser) => void }) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [problems, setProblems] = useState<ProblemItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const c = theme.colors;

  const load = useCallback(() => {
    setError(null);
    getAdminOverview().then(setOverview, (e: Error) => setError(e.message));
    getAdminUsers().then(setUsers, () => {});
    getProblems().then(setProblems, () => {});
  }, []);
  useEffect(load, [load]);

  if (error) return <Text style={{ color: c.danger }}>{error}</Text>;
  if (!overview) return <ActivityIndicator color={c.accent} />;
  const n = overview.counts;
  const tiles: [string, string][] = [
    ['People', String(n.users)],
    ['Items', String(n.items)],
    ['Outfits saved', String(n.outfits)],
    ['Friendships', String(n.friendships)],
    ['Worn this week', String(n.wears_this_week)],
    ['Phones with alerts', String(n.push_devices)],
    ['Photos', size(n.photo_bytes)],
    ['Database', size(n.database_bytes)],
    ['Jobs waiting', n.queue_jobs == null ? '—' : String(n.queue_jobs)],
    ['Cut-outs', `${n.cutouts_ready} ready`],
    ['Photos in progress', String(n.photos_processing)],
    ['Photos failed', String(n.photos_failed)],
  ];
  const tile = { width: `${100 / (width > 900 ? 4 : width > 560 ? 3 : 2)}%` as const };
  const box = { backgroundColor: c.surface, borderRadius: theme.radius };

  return (
    <ScrollView contentContainerStyle={styles.screen} showsVerticalScrollIndicator={false}>
      <FadeIn style={styles.header}>
        <View style={styles.grow}>
          <Kicker>Version {overview.version.slice(0, 7)}</Kicker>
          <Display>Admin</Display>
        </View>
        <Button kind="soft" title="↻ Refresh" onPress={load} />
      </FadeIn>

      <View style={styles.tiles}>
        {tiles.map(([label, value], i) => (
          <FadeIn key={label} index={i} style={[styles.tileCell, tile]}>
            <View style={[styles.tile, { backgroundColor: c.tiles[i % c.tiles.length], borderRadius: theme.radius }]}>
              <Display size={26}>{value}</Display>
              <Text style={{ color: c.muted }}>{label}</Text>
            </View>
          </FadeIn>
        ))}
      </View>

      <Display size={22}>Health</Display>
      <View style={[styles.list, box]}>
        {overview.checks.map((check) => (
          <View
            key={check.name}
            style={styles.row}
            accessibilityLabel={`${check.name}: ${check.ok ? 'OK' : 'problem'}`}
          >
            <View style={[styles.dot, { backgroundColor: check.ok ? '#5BAE7C' : c.danger }]} />
            <Text style={styles.rowTitle}>{check.name}</Text>
            <Text numberOfLines={2} style={[styles.rowDetail, { color: check.ok ? c.muted : c.danger }]}>
              {check.detail}
            </Text>
          </View>
        ))}
      </View>

      <Display size={22}>Disk space</Display>
      {overview.disks.length === 0 && (
        <Text style={{ color: c.muted }}>No disk numbers: the metrics server didn't answer.</Text>
      )}
      <View style={[styles.list, box]}>
        {overview.disks.map((d) => {
          const used = 1 - d.free_bytes / d.size_bytes;
          const color = used > 0.85 ? c.danger : used > 0.7 ? '#E0A040' : c.accent;
          return (
            <View key={d.pi + d.mount} style={styles.disk}>
              <View style={styles.diskTop}>
                <Text style={styles.rowTitle}>
                  {d.pi} <Text style={{ color: c.muted }}>{d.mount}</Text>
                </Text>
                <Text style={{ color: c.muted }}>
                  {size(d.free_bytes)} free of {size(d.size_bytes)}
                </Text>
              </View>
              <View style={[styles.bar, { backgroundColor: c.soft }]} accessibilityLabel={`${percent(used)} used`}>
                <View style={[styles.fill, { width: `${Math.round(used * 100)}%`, backgroundColor: color }]} />
              </View>
            </View>
          );
        })}
      </View>

      {overview.pis.length > 0 && (
        <>
          <Display size={22}>Pis</Display>
          <View style={styles.pis}>
            {overview.pis.map((pi) => (
              <View key={pi.name} style={[styles.pi, box]}>
                <View style={styles.diskTop}>
                  <Text style={styles.rowTitle}>{pi.name}</Text>
                  <Tag solid={!pi.ready}>{pi.ready ? 'Ready' : 'Down'}</Tag>
                </View>
                <Text style={{ color: c.muted }}>
                  CPU {percent(pi.cpu)} · Memory {percent(pi.memory)} ·{' '}
                  {pi.temperature == null ? '—' : `${Math.round(pi.temperature)}°C`} · up {uptime(pi.uptime_seconds)}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}

      {problems.length > 0 && (
        <>
          <Display size={22}>Photo problems</Display>
          <View style={[styles.list, box]}>
            {problems.map((p) => (
              <View key={p.id} style={styles.row}>
                <Text style={styles.rowTitle}>
                  {p.name} <Text style={{ color: c.muted }}>· {p.owner}</Text>
                </Text>
                <Text style={[styles.rowDetail, { color: c.muted }]}>
                  {p.photo_status === 'failed' ? "Photo couldn't be read" : 'Cut-out failed'}
                </Text>
                {p.photo_status !== 'failed' && (
                  <Button
                    quiet
                    title="Retry"
                    onPress={() =>
                      retryCutout(p.id).then(
                        () => (toast('Cut-out queued'), setProblems(problems.filter((x) => x.id !== p.id))),
                        (e: Error) => toast(e.message),
                      )
                    }
                  />
                )}
              </View>
            ))}
          </View>
        </>
      )}

      <Display size={22}>People</Display>
      {users.map((u) => (
        <PressCard key={u.id} onPress={() => onOpen(u)} accessibilityLabel={`Open ${u.name}'s closet`}>
          <View style={styles.user}>
            <View style={styles.grow}>
              <Text style={styles.rowTitle}>{u.name}</Text>
              <Text style={{ color: c.muted }} numberOfLines={1}>
                {u.email}
                {u.city ? ` · ${u.city}` : ''} · joined {new Date(u.created_at).toLocaleDateString()}
              </Text>
            </View>
            <Text style={[styles.userStats, { color: c.muted }]}>
              {u.items} items · {u.outfits} outfits · {u.friends} friends · {size(u.photo_bytes)}
            </Text>
          </View>
        </PressCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { gap: 14, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  grow: { flex: 1 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  tileCell: { padding: 5 },
  tile: { padding: 16, gap: 2, minHeight: 92, justifyContent: 'flex-end' },
  list: { padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, flexWrap: 'wrap' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  rowTitle: { fontWeight: '600' },
  rowDetail: { flex: 1, textAlign: 'right', fontSize: 13, minWidth: 140 },
  disk: { padding: 10, gap: 8 },
  diskTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  bar: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  pis: { gap: 10 },
  pi: { padding: 16, gap: 6 },
  user: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  userStats: { fontSize: 13 },
});
