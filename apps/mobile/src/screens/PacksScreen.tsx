import { formatJalaliDate, type OfflinePack } from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { space } from '@ride/ui';
import { Alert, View } from 'react-native';
import { useStore } from 'zustand';
import { useApi, usePacks } from '../AppContext';
import { formatBytesFa, packErrorFa } from '../packs/format';
import type { PackJob } from '../packs/store';
import { themed } from '../design/theme';
import { BigButton, Card, EmptyState, ErrorText, Note, Screen, Txt } from '../ui';

export function PacksScreen() {
  const api = useApi();
  const router = useRouter();
  const store = usePacks();
  const { installed, jobs, freeBytes, download, pause, remove, show, reload, unfinishedBytes } =
    useStore(store);
  const list = useQuery({ queryKey: ['packs'], queryFn: () => api.packs() });

  useEffect(reload, [reload]);

  // offline the server list is empty-handed, but what's on the phone is still listed and usable
  const available = list.data ?? [];
  const onlyOnPhone = installed
    .map((i) => i.pack)
    .filter((p) => !available.some((a) => a.regionKey === p.regionKey));
  const used = installed.reduce((n, i) => n + i.pack.bytes, 0);

  const confirmRemove = (p: OfflinePack) =>
    Alert.alert(`حذف نقشه‌ی ${p.nameFa}؟`, 'بدون اینترنت دیگر این نقشه را نمی‌بینی.', [
      { text: 'نه', style: 'cancel' },
      { text: 'حذف', style: 'destructive', onPress: () => remove(p.regionKey) },
    ]);

  return (
    <Screen title="نقشه‌های آفلاین" testID="packs-screen">
      <Txt tone="muted" testID="storage">
        {formatBytesFa(used)} نقشه روی گوشی · {formatBytesFa(freeBytes)} جای خالی
      </Txt>
      {list.isError && (
        <ErrorText>فهرست نقشه‌ها نیامد. نقشه‌های روی گوشی بدون اینترنت کار می‌کنند.</ErrorText>
      )}
      {list.isSuccess && available.length === 0 && installed.length === 0 && (
        <EmptyState art="noPack">
          <Txt>هنوز نقشه‌ای برای دانلود آماده نشده.</Txt>
        </EmptyState>
      )}
      {[...available, ...onlyOnPhone].map((p) => (
        <PackCard
          key={p.regionKey}
          pack={p}
          installedVersion={
            installed.find((i) => i.pack.regionKey === p.regionKey)?.pack.version ?? null
          }
          job={jobs[p.regionKey]}
          unfinished={unfinishedBytes(p)}
          onDownload={() => void download(p)}
          onPause={() => pause(p.regionKey)}
          onRemove={() => confirmRemove(p)}
          onShow={() => {
            show(p.regionKey);
            router.push('/map');
          }}
        />
      ))}
      <BigButton
        label="به‌روز کردن فهرست"
        variant="secondary"
        onPress={() => void list.refetch()}
        testID="refresh-packs"
      />
    </Screen>
  );
}

function PackCard({
  pack,
  installedVersion,
  job,
  unfinished,
  onDownload,
  onPause,
  onRemove,
  onShow,
}: {
  pack: OfflinePack;
  installedVersion: string | null;
  job: PackJob | undefined;
  unfinished: number;
  onDownload: () => void;
  onPause: () => void;
  onRemove: () => void;
  onShow: () => void;
}) {
  const s = useStyles();
  const key = pack.regionKey;
  const current = installedVersion === pack.version;
  const share = job ? Math.min(1, job.bytes / pack.bytes) : 0;
  const downloadLabel =
    unfinished > 0 ? 'ادامه‌ی دانلود' : installedVersion ? 'به‌روز کردن' : 'دانلود';
  return (
    <Card style={{ gap: space[2] }} testID={`pack-${key}`}>
      <Txt as="h2">{pack.nameFa}</Txt>
      <Txt tone="muted">
        {formatBytesFa(pack.bytes)}
        {pack.osmDataAt ? ` · داده‌ی ${formatJalaliDate(new Date(pack.osmDataAt))}` : ''}
      </Txt>
      {pack.coverage.kind === 'area' ? (
        <Note testID={`coverage-${key}`}>{pack.coverage.noteFa}</Note>
      ) : (
        <Txt testID={`coverage-${key}`}>{pack.coverage.noteFa}</Txt>
      )}
      <Txt tone="muted" testID={`source-${key}`}>
        {pack.coverage.sourceFa}
      </Txt>
      {job && (
        <>
          <View
            style={s.bar}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.floor(share * 100) }}
          >
            <View style={[s.fill, { width: `${share * 100}%` }]} />
          </View>
          <Txt testID={`progress-${key}`}>
            {job.bytes >= pack.bytes && job.state === 'downloading'
              ? 'در حال بررسی سالم بودن فایل…'
              : `${formatBytesFa(job.bytes)} از ${formatBytesFa(pack.bytes)}`}
          </Txt>
          {job.error && <ErrorText>{packErrorFa[job.error]}</ErrorText>}
        </>
      )}
      {job?.state === 'downloading' ? (
        <BigButton label="توقف" variant="secondary" onPress={onPause} testID={`pause-${key}`} />
      ) : (
        !current && (
          <BigButton label={downloadLabel} onPress={onDownload} testID={`download-${key}`} />
        )
      )}
      {installedVersion && (
        <BigButton label="دیدن روی نقشه" onPress={onShow} testID={`show-${key}`} />
      )}
      {(installedVersion || job || unfinished > 0) && (
        <BigButton label="حذف" variant="secondary" onPress={onRemove} testID={`remove-${key}`} />
      )}
    </Card>
  );
}

const useStyles = themed((c) => ({
  bar: { height: 8, borderRadius: 4, backgroundColor: c.line, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: c.accent },
}));
