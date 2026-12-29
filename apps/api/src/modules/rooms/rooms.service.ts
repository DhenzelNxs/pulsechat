import mongoose from 'mongoose';
import { Room, type RoomDocument } from '../../models/Room';
import { User } from '../../models/User';
import { Message } from '../../models/Message';
import { pusher } from '../../config/pusher';
import { logger } from '../../config/logger';
import { AppError } from '../../errors/AppError';
import type { CreateRoomInput } from './rooms.validation';

export async function createRoom(creatorId: string, input: CreateRoomInput): Promise<RoomDocument> {
  const memberIds = Array.from(new Set([creatorId, ...input.memberIds]));

  if (input.type === 'dm' && memberIds.length !== 2) {
    throw new AppError(400, 'VALIDATION_ERROR', 'A DM must have exactly two members');
  }

  if (input.type === 'group' && memberIds.length < 2) {
    throw new AppError(400, 'VALIDATION_ERROR', 'A group must have at least two members');
  }

  const existingMemberCount = await User.countDocuments({ _id: { $in: memberIds } });

  if (existingMemberCount !== memberIds.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'One or more members do not exist');
  }

  return Room.create({
    type: input.type,
    name: input.type === 'group' ? input.name : undefined,
    memberIds,
    createdBy: creatorId,
  });
}

export async function listRoomsForUser(userId: string) {
  const rooms = await Room.find({ memberIds: userId })
    .sort({ lastMessageAt: -1 })
    .populate('memberIds', 'firstName lastName username avatarUrl status')
    .lean();

  if (rooms.length === 0) {
    return rooms.map((room) => ({ ...room, unreadCount: 0 }));
  }

  const unreadCounts = await Message.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
    {
      $match: {
        roomId: { $in: rooms.map((room) => room._id) },
        senderId: { $ne: new mongoose.Types.ObjectId(userId) },
        readBy: { $ne: new mongoose.Types.ObjectId(userId) },
      },
    },
    { $group: { _id: '$roomId', count: { $sum: 1 } } },
  ]);

  const unreadCountByRoomId = new Map(
    unreadCounts.map((entry) => [entry._id.toString(), entry.count]),
  );

  return rooms.map((room) => ({
    ...room,
    unreadCount: unreadCountByRoomId.get(room._id.toString()) ?? 0,
  }));
}

export async function getRoomForUser(userId: string, roomId: string): Promise<RoomDocument> {
  const room = await Room.findById(roomId);

  if (!room) {
    throw new AppError(404, 'NOT_FOUND', 'Room not found');
  }

  if (!room.memberIds.some((memberId) => memberId.toString() === userId)) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a member of this room');
  }

  return room;
}

export async function markRoomRead(userId: string, roomId: string): Promise<void> {
  await getRoomForUser(userId, roomId);

  await Message.updateMany(
    { roomId, senderId: { $ne: userId } },
    { $addToSet: { readBy: userId } },
  );
}

export async function leaveRoom(userId: string, roomId: string): Promise<void> {
  const room = await getRoomForUser(userId, roomId);

  if (room.type !== 'group') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Only group chats can be left');
  }

  const formerMemberIds = room.memberIds.map((memberId) => memberId.toString());
  const remainingMemberIds = formerMemberIds.filter((memberId) => memberId !== userId);

  if (remainingMemberIds.length === 0) {
    await Message.deleteMany({ roomId: room._id });
    await room.deleteOne();
  } else {
    room.memberIds = remainingMemberIds as unknown as typeof room.memberIds;
    await room.save();
  }

  try {
    await pusher.trigger(
      formerMemberIds.map((memberId) => `private-user-${memberId}`),
      'room:updated',
      { roomId },
    );
  } catch (error) {
    logger.error({ err: error, roomId }, 'Failed to publish room:updated to Pusher');
  }
}
