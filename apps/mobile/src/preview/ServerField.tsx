import type { Me } from '@ride/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { getAppDeps } from '../AppContext';
import { reconcileSession, useSession } from '../session/session';
import { BigButton, Card, ErrorText, Field, Note, Txt } from '../ui';
import { PreviewMark } from './PreviewMark';
import { checkServer, isPreview, parseServer } from './server';

/**
 * «آدرس سرور», in a preview build only. Also in the profile: a computer gets a new address now and
 * then, and signing out to type it would delete the rides on the phone.
 */
export function ServerField({ live = false }: { live?: boolean }) {
  return isPreview() ? <Editor live={live} /> : null;
}

/** `live`: what is typed counts at once, for riders who go straight on to the code. */
function Editor({ live }: { live: boolean }) {
  const { api, server } = getAppDeps();
  const qc = useQueryClient();
  const [typed, setTyped] = useState(server.url);
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'invalid' | 'silent'>('idle');

  const save = async () => {
    const url = parseServer(typed);
    if (!url) return setState('invalid');
    server.set(url);
    setTyped(url);
    setState('busy');
    const ok = await checkServer(url);
    setState(ok ? 'ok' : 'silent');
    if (ok && useSession.getState().status === 'offline')
      await reconcileSession(api, (me: Me) => qc.setQueryData(['me'], me));
  };
  return (
    <Card>
      <PreviewMark />
      <Field
        label="آدرس سرور"
        value={typed}
        onChangeText={(text) => {
          setTyped(text);
          setState('idle');
          const url = live && parseServer(text);
          if (url) server.set(url);
        }}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        style={{ writingDirection: 'ltr', textAlign: 'left' }}
        testID="server-input"
      />
      {state === 'ok' && <Note kind="success">وصل شد.</Note>}
      <ErrorText testID="server-error">
        {state === 'invalid'
          ? 'آدرس درست نیست. مثلاً 192.168.1.5'
          : state === 'silent'
            ? 'سروری جواب نداد. گوشی و کامپیوتر روی یک وای‌فای باشند و فایروال راه بدهد.'
            : null}
      </ErrorText>
      {live && (
        // made by `pnpm preview:serve` (apps/api/src/preview/demo.ts)
        <Txt tone="muted">حساب نمایشی: شماره‌ی ۰۹۰۰۰۰۰۰۰۰۰. هر شماره‌ی دیگری هم می‌شود.</Txt>
      )}
      <BigButton
        variant="secondary"
        label={state === 'busy' ? 'در حال امتحان…' : 'ذخیره و امتحان اتصال'}
        onPress={state === 'busy' ? () => {} : save}
        testID="server-save"
      />
    </Card>
  );
}
