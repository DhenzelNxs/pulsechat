import { useMutation, useQueryClient } from '@tanstack/react-query';
import { editMessage } from '../../api/messages';
import { replaceMessage } from './messageCache';

export function useEditMessage(roomId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ messageId, content }: { messageId: string; content: string }) =>
      editMessage(roomId, messageId, content),
    onSuccess: ({ message }) => {
      replaceMessage(queryClient, roomId, message);
    },
  });
}
