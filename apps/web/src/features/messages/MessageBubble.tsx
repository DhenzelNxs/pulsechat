import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import type { Message } from '../../api/messages';
import { displayName, initials } from '../../lib/displayName';
import { MessageContent } from './MessageContent';
import { isArtContent } from './isArtContent';
import { senderColor } from './senderColor';
import { useDeleteMessage } from './useDeleteMessage';
import { useEditMessage } from './useEditMessage';

interface MessageBubbleProps {
  roomId: string;
  message: Message;
  isOwn: boolean;
  isGroup: boolean;
  startsSenderRun: boolean;
}

const AVATAR_SIZE_PX = 28;

export function MessageBubble({
  roomId,
  message,
  isOwn,
  isGroup,
  startsSenderRun,
}: MessageBubbleProps) {
  const { t } = useTranslation();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const editMessage = useEditMessage(roomId);
  const deleteMessage = useDeleteMessage(roomId);

  const isDeleted = Boolean(message.deletedAt);
  const isArt = !isDeleted && isArtContent(message.content);
  const canManage = isOwn && !isDeleted;
  const showAvatar = isGroup && !isOwn;
  const showSenderName = showAvatar && startsSenderRun;
  const senderLabel = message.sender ? displayName(message.sender) : t('chat.unknownUser');

  const startEditing = () => {
    setDraft(message.content);
    setIsEditing(true);
    setMenuAnchor(null);
  };

  const saveEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === message.content || editMessage.isPending) {
      setIsEditing(false);
      return;
    }

    editMessage.mutate(
      { messageId: message._id, content: trimmed },
      { onSuccess: () => setIsEditing(false) },
    );
  };

  const confirmDelete = () => {
    deleteMessage.mutate(message._id, { onSuccess: () => setIsConfirmingDelete(false) });
  };

  return (
    <Box
      id={`message-${message._id}`}
      sx={{
        display: 'flex',
        flexDirection: isOwn ? 'row-reverse' : 'row',
        alignItems: 'flex-end',
        gap: 0.5,
        '&:hover .message-actions, & .message-actions:focus-visible': { opacity: 1 },
      }}
    >
      {showAvatar && (
        <Box sx={{ width: AVATAR_SIZE_PX, flexShrink: 0 }}>
          {startsSenderRun && message.sender && (
            <Avatar
              src={message.sender.avatarUrl}
              sx={{ width: AVATAR_SIZE_PX, height: AVATAR_SIZE_PX, fontSize: '0.7rem' }}
            >
              {initials(message.sender)}
            </Avatar>
          )}
        </Box>
      )}

      <Box
        sx={{
          minWidth: 0,
          maxWidth: isArt ? '92%' : { xs: '85%', sm: 560 },
          borderRadius: 2,
          px: 1.5,
          py: 1,
          fontSize: '0.875rem',
          wordBreak: 'break-word',
          bgcolor: isOwn ? 'primary.main' : 'action.hover',
          color: isOwn ? 'primary.contrastText' : 'text.primary',
        }}
      >
        {showSenderName && (
          <Typography
            variant="caption"
            sx={{ display: 'block', fontWeight: 700, color: senderColor(message.senderId) }}
          >
            {senderLabel}
          </Typography>
        )}

        {isDeleted && (
          <Typography variant="body2" sx={{ fontStyle: 'italic', opacity: 0.7 }}>
            {t('chat.deletedMessage')}
          </Typography>
        )}

        {!isDeleted && isEditing && (
          <Stack spacing={1} sx={{ minWidth: 220 }}>
            <TextField
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  saveEdit();
                }
                if (event.key === 'Escape') {
                  event.preventDefault();
                  setIsEditing(false);
                }
              }}
              multiline
              maxRows={10}
              size="small"
              autoFocus
              fullWidth
              sx={{ bgcolor: 'background.paper', borderRadius: 1 }}
            />
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
              <Button size="small" color="inherit" onClick={() => setIsEditing(false)}>
                {t('chat.cancelEdit')}
              </Button>
              <Button
                size="small"
                variant="contained"
                onClick={saveEdit}
                disabled={!draft.trim() || editMessage.isPending}
              >
                {t('chat.saveEdit')}
              </Button>
            </Stack>
          </Stack>
        )}

        {!isDeleted && !isEditing && <MessageContent content={message.content} />}

        {!isDeleted && !isEditing && message.editedAt && (
          <Typography component="span" variant="caption" sx={{ opacity: 0.7 }}>
            {t('chat.editedMarker')}
          </Typography>
        )}
      </Box>

      {canManage && (
        <>
          <IconButton
            className="message-actions"
            size="small"
            aria-label={t('chat.messageActions')}
            onClick={(event) => setMenuAnchor(event.currentTarget)}
            sx={{
              opacity: 0,
              transition: 'opacity 120ms',
              '@media (hover: none)': { opacity: 1 },
            }}
          >
            <MoreVertIcon fontSize="small" />
          </IconButton>
          <Menu
            open={Boolean(menuAnchor)}
            anchorEl={menuAnchor}
            onClose={() => setMenuAnchor(null)}
          >
            <MenuItem onClick={startEditing}>{t('chat.edit')}</MenuItem>
            <MenuItem
              onClick={() => {
                setMenuAnchor(null);
                setIsConfirmingDelete(true);
              }}
            >
              {t('chat.delete')}
            </MenuItem>
          </Menu>
        </>
      )}

      <Dialog open={isConfirmingDelete} onClose={() => setIsConfirmingDelete(false)}>
        <DialogTitle>{t('chat.confirmDeleteTitle')}</DialogTitle>
        <DialogContent>
          <DialogContentText>{t('chat.confirmDeleteBody')}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setIsConfirmingDelete(false)}>
            {t('chat.cancelEdit')}
          </Button>
          <Button color="error" onClick={confirmDelete} disabled={deleteMessage.isPending}>
            {t('chat.delete')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
