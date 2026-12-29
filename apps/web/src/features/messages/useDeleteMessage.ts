import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteMessage } from '../../api/messages';
import { replaceMessage } from './messageCache';

export function useDeleteMessage(roomId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (messageId: string) => deleteMessage(roomId, messageId),
    onSuccess: ({ message }) => {
      replaceMessage(queryClient, roomId, message);
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}
