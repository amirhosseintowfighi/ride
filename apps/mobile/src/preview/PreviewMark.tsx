import { radius, space } from '@ride/ui';
import { t } from '@ride/shared';
import { themed, Txt } from '../design/theme';
import { isPreview } from './server';

/** Beside everything made up, in a preview build. The sentences that say what is made up stay. */
export function PreviewMark() {
  const s = useStyles();
  return isPreview() ? (
    <Txt as="caption" style={s.mark} testID="preview-mark">
      {t('preview.mark')}
    </Txt>
  ) : null;
}

const useStyles = themed((c) => ({
  mark: {
    alignSelf: 'flex-start',
    paddingHorizontal: space[2],
    paddingVertical: space[1],
    borderWidth: 1,
    borderRadius: radius.control,
    borderColor: c.warning,
    backgroundColor: c.surface,
  },
}));
