import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';

const BASE_FONT_SIZE_PX = 14;
const MIN_FONT_SIZE_PX = 4;
const LINE_HEIGHT = 1.1;

const artTypography = {
  m: 0,
  whiteSpace: 'pre',
  fontFamily:
    '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", ui-monospace, SFMono-Regular, Menlo, monospace',
  lineHeight: LINE_HEIGHT,
  letterSpacing: 0,
} as const;

interface ArtContentProps {
  content: string;
}

export function ArtContent({ content }: ArtContentProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLPreElement>(null);
  const [isScaledDown, setIsScaledDown] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [isZoomOpen, setIsZoomOpen] = useState(false);

  const fitToContainer = useCallback(() => {
    const container = containerRef.current;
    const art = artRef.current;
    if (!container || !art) {
      return;
    }

    art.style.fontSize = `${BASE_FONT_SIZE_PX}px`;
    const naturalWidth = art.scrollWidth;
    const availableWidth = container.clientWidth;
    if (!naturalWidth || !availableWidth) {
      return;
    }

    const fittedSize = Math.min(
      BASE_FONT_SIZE_PX,
      Math.max(MIN_FONT_SIZE_PX, (BASE_FONT_SIZE_PX * availableWidth) / naturalWidth),
    );

    art.style.fontSize = `${fittedSize}px`;
    setIsScaledDown(fittedSize < BASE_FONT_SIZE_PX);
    setIsOverflowing(art.scrollWidth > availableWidth + 1);
  }, []);

  useLayoutEffect(fitToContainer, [fitToContainer, content]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(fitToContainer);
    observer.observe(container);
    return () => observer.disconnect();
  }, [fitToContainer]);

  return (
    <>
      <Box
        ref={containerRef}
        sx={{ position: 'relative', width: '100%', overflowX: isOverflowing ? 'auto' : 'hidden' }}
      >
        <Box
          ref={artRef}
          component="pre"
          onClick={() => setIsZoomOpen(true)}
          role="img"
          aria-label={t('chat.textArt')}
          title={isScaledDown ? t('chat.expandArt') : undefined}
          sx={{
            ...artTypography,
            display: 'inline-block',
            cursor: 'zoom-in',
            fontSize: `${BASE_FONT_SIZE_PX}px`,
          }}
        >
          {content}
        </Box>
      </Box>

      <Dialog open={isZoomOpen} onClose={() => setIsZoomOpen(false)} fullWidth maxWidth="lg">
        <IconButton
          aria-label={t('chat.close')}
          onClick={() => setIsZoomOpen(false)}
          size="small"
          sx={{ position: 'absolute', top: 8, right: 8, zIndex: 1 }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
        <DialogContent sx={{ overflow: 'auto' }}>
          <Box component="pre" sx={{ ...artTypography, fontSize: `${BASE_FONT_SIZE_PX}px` }}>
            {content}
          </Box>
        </DialogContent>
      </Dialog>
    </>
  );
}
