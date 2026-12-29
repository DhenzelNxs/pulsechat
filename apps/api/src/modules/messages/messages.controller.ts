import type { Response } from 'express';
import type { AuthenticatedRequest } from '../../middleware/requireAuth';
import type { ValidatedQueryRequest } from '../../middleware/validate';
import * as messagesService from './messages.service';
import type {
  EditMessageInput,
  ListMessagesQuery,
  SearchMessagesQuery,
  SendMessageInput,
} from './messages.validation';

export async function list(
  req: AuthenticatedRequest & ValidatedQueryRequest<ListMessagesQuery>,
  res: Response,
) {
  const page = await messagesService.listMessages(
    req.userId as string,
    req.params.id as string,
    req.validatedQuery as ListMessagesQuery,
  );
  res.status(200).json(page);
}

export async function send(req: AuthenticatedRequest & { body: SendMessageInput }, res: Response) {
  const message = await messagesService.sendMessage(
    req.userId as string,
    req.params.id as string,
    req.body.content,
  );
  res.status(201).json({ message });
}

export async function search(
  req: AuthenticatedRequest & ValidatedQueryRequest<SearchMessagesQuery>,
  res: Response,
) {
  const messages = await messagesService.searchMessages(
    req.userId as string,
    req.params.id as string,
    (req.validatedQuery as SearchMessagesQuery).q,
  );
  res.status(200).json({ messages });
}

export async function edit(req: AuthenticatedRequest & { body: EditMessageInput }, res: Response) {
  const message = await messagesService.editMessage(
    req.userId as string,
    req.params.id as string,
    req.params.messageId as string,
    req.body.content,
  );
  res.status(200).json({ message });
}

export async function remove(req: AuthenticatedRequest, res: Response) {
  const message = await messagesService.deleteMessage(
    req.userId as string,
    req.params.id as string,
    req.params.messageId as string,
  );
  res.status(200).json({ message });
}
