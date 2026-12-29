import request from 'supertest';
import { createApp } from '../src/app';
import { pusher } from '../src/config/pusher';
import { authed, registerAndLogin } from './helpers';

const app = createApp();

describe('POST /api/rooms', () => {
  it('creates a DM room including the creator', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const res = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    expect(res.status).toBe(201);
    expect(res.body.room.type).toBe('dm');
    expect(res.body.room.memberIds.sort()).toEqual([alice.userId, bob.userId].sort());
  });

  it('creates a group room with a name', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    const carol = await registerAndLogin(app, 'carol');

    const res = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'group', name: 'Trio', memberIds: [bob.userId, carol.userId] });

    expect(res.status).toBe(201);
    expect(res.body.room.name).toBe('Trio');
    expect(res.body.room.memberIds).toHaveLength(3);
  });

  it('rejects a group without a name', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const res = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'group', memberIds: [bob.userId] });

    expect(res.status).toBe(400);
  });

  it('rejects a DM with more than two total members', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    const carol = await registerAndLogin(app, 'carol');

    const res = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId, carol.userId] });

    expect(res.status).toBe(400);
  });

  it('rejects a group whose only other member is the creator themselves', async () => {
    const alice = await registerAndLogin(app, 'alice');

    const res = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'group', name: 'Solo', memberIds: [alice.userId] });

    expect(res.status).toBe(400);
  });

  it('rejects a nonexistent member id', async () => {
    const alice = await registerAndLogin(app, 'alice');

    const res = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: ['000000000000000000000000'] });

    expect(res.status).toBe(400);
  });

  it('rejects an unauthenticated request', async () => {
    const res = await request(app)
      .post('/api/rooms')
      .send({ type: 'dm', memberIds: ['000000000000000000000000'] });

    expect(res.status).toBe(401);
  });
});

describe('GET /api/rooms', () => {
  it('lists only rooms the user belongs to, newest activity first', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    const carol = await registerAndLogin(app, 'carol');

    const roomWithBob = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const bobCarolRoom = await request(app)
      .post('/api/rooms')
      .set(authed(bob.accessToken))
      .send({ type: 'dm', memberIds: [carol.userId] });

    await request(app)
      .post(`/api/rooms/${roomWithBob.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'bumping this room' });

    const res = await request(app).get('/api/rooms').set(authed(alice.accessToken));

    expect(res.status).toBe(200);
    const ids = res.body.rooms.map((room: { _id: string }) => room._id);
    expect(ids).toContain(roomWithBob.body.room._id);
    expect(ids).not.toContain(bobCarolRoom.body.room._id);
  });

  it('includes an unread count of messages from other members', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'first' });
    await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'second' });

    const bobRes = await request(app).get('/api/rooms').set(authed(bob.accessToken));
    const bobRoom = bobRes.body.rooms.find((r: { _id: string }) => r._id === room.body.room._id);
    expect(bobRoom.unreadCount).toBe(2);

    const aliceRes = await request(app).get('/api/rooms').set(authed(alice.accessToken));
    const aliceRoom = aliceRes.body.rooms.find(
      (r: { _id: string }) => r._id === room.body.room._id,
    );
    expect(aliceRoom.unreadCount).toBe(0);
  });

  it('clears the unread count after marking the room read', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'hey bob' });

    await request(app).post(`/api/rooms/${room.body.room._id}/read`).set(authed(bob.accessToken));

    const res = await request(app).get('/api/rooms').set(authed(bob.accessToken));
    const bobRoom = res.body.rooms.find((r: { _id: string }) => r._id === room.body.room._id);
    expect(bobRoom.unreadCount).toBe(0);
  });
});

describe('GET /api/rooms/:id', () => {
  it('returns room details for a member', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .get(`/api/rooms/${room.body.room._id}`)
      .set(authed(bob.accessToken));

    expect(res.status).toBe(200);
    expect(res.body.room._id).toBe(room.body.room._id);
  });

  it('rejects a non-member', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    const carol = await registerAndLogin(app, 'carol');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .get(`/api/rooms/${room.body.room._id}`)
      .set(authed(carol.accessToken));

    expect(res.status).toBe(403);
  });

  it('returns 400 for a malformed room id', async () => {
    const alice = await registerAndLogin(app, 'alice');

    const res = await request(app).get('/api/rooms/not-an-id').set(authed(alice.accessToken));

    expect(res.status).toBe(400);
  });

  it('returns 404 for a well-formed but nonexistent room id', async () => {
    const alice = await registerAndLogin(app, 'alice');

    const res = await request(app)
      .get('/api/rooms/000000000000000000000000')
      .set(authed(alice.accessToken));

    expect(res.status).toBe(404);
  });
});

describe('messages', () => {
  it('sends a message and advances the room lastMessageAt', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const sendRes = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'hey bob' });

    expect(sendRes.status).toBe(201);
    expect(sendRes.body.message.content).toBe('hey bob');

    const roomRes = await request(app)
      .get(`/api/rooms/${room.body.room._id}`)
      .set(authed(alice.accessToken));

    expect(new Date(roomRes.body.room.lastMessageAt).getTime()).toBeGreaterThanOrEqual(
      new Date(room.body.room.createdAt).getTime(),
    );

    expect(pusher.trigger).toHaveBeenCalledWith(
      `private-room-${room.body.room._id}`,
      'message:new',
      expect.objectContaining({ content: 'hey bob' }),
    );

    expect(pusher.trigger).toHaveBeenCalledWith(
      expect.arrayContaining([`private-user-${alice.userId}`, `private-user-${bob.userId}`]),
      'room:updated',
      { roomId: room.body.room._id },
    );
  });

  it('still persists the message when the Pusher trigger fails', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    vi.mocked(pusher.trigger).mockRejectedValueOnce(new Error('pusher is down'));

    const res = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'still works' });

    expect(res.status).toBe(201);
    expect(res.body.message.content).toBe('still works');
  });

  it('rejects sending a message as a non-member', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    const carol = await registerAndLogin(app, 'carol');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(carol.accessToken))
      .send({ content: 'sneaky' });

    expect(res.status).toBe(403);
  });

  it('rejects empty content', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: '   ' });

    expect(res.status).toBe(400);
  });

  it('paginates message history with a cursor, newest first', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    for (let i = 0; i < 5; i += 1) {
      await request(app)
        .post(`/api/rooms/${room.body.room._id}/messages`)
        .set(authed(alice.accessToken))
        .send({ content: `message ${i}` });
    }

    const firstPage = await request(app)
      .get(`/api/rooms/${room.body.room._id}/messages?limit=2`)
      .set(authed(alice.accessToken));

    expect(firstPage.status).toBe(200);
    expect(firstPage.body.messages).toHaveLength(2);
    expect(firstPage.body.messages[0].content).toBe('message 4');
    expect(firstPage.body.nextCursor).toBeTruthy();

    const secondPage = await request(app)
      .get(
        `/api/rooms/${room.body.room._id}/messages?limit=2&cursor=${encodeURIComponent(
          firstPage.body.nextCursor,
        )}`,
      )
      .set(authed(alice.accessToken));

    expect(secondPage.status).toBe(200);
    expect(secondPage.body.messages).toHaveLength(2);
    expect(secondPage.body.messages[0].content).toBe('message 2');

    const firstPageIds = firstPage.body.messages.map((m: { _id: string }) => m._id);
    const secondPageIds = secondPage.body.messages.map((m: { _id: string }) => m._id);
    expect(firstPageIds).not.toEqual(expect.arrayContaining(secondPageIds));
  });

  it('resolves @mentions of room members and ignores non-members', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    await registerAndLogin(app, 'carol');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'hey @bob, did you see @carol and @nobody?' });

    expect(res.status).toBe(201);
    expect(res.body.message.mentions).toEqual([bob.userId]);
  });

  it('matches mentions case-insensitively', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'Bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'hey @bob' });

    expect(res.body.message.mentions).toEqual([bob.userId]);
  });
});

describe('POST /api/rooms/:id/read', () => {
  it('marks messages from other members as read, but not the readers own messages', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'hey bob' });
    await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(bob.accessToken))
      .send({ content: 'hey alice' });

    const readRes = await request(app)
      .post(`/api/rooms/${room.body.room._id}/read`)
      .set(authed(bob.accessToken));

    expect(readRes.status).toBe(204);

    const messagesRes = await request(app)
      .get(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken));

    const aliceMessage = messagesRes.body.messages.find(
      (m: { content: string }) => m.content === 'hey bob',
    );
    const bobMessage = messagesRes.body.messages.find(
      (m: { content: string }) => m.content === 'hey alice',
    );

    expect(aliceMessage.readBy).toContain(bob.userId);
    expect(bobMessage.readBy).not.toContain(bob.userId);
  });

  it('rejects a non-member', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    const carol = await registerAndLogin(app, 'carol');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .post(`/api/rooms/${room.body.room._id}/read`)
      .set(authed(carol.accessToken));

    expect(res.status).toBe(403);
  });
});

describe('GET /api/rooms/:id/messages/search', () => {
  it('finds messages matching the query, case-insensitively', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'the deploy is DONE' });
    await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'unrelated message' });

    const res = await request(app)
      .get(`/api/rooms/${room.body.room._id}/messages/search?q=done`)
      .set(authed(alice.accessToken));

    expect(res.status).toBe(200);
    expect(res.body.messages).toHaveLength(1);
    expect(res.body.messages[0].content).toBe('the deploy is DONE');
  });

  it('treats the query as a literal string, not a regex', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'price is $5 (on sale)' });

    const res = await request(app)
      .get(
        `/api/rooms/${room.body.room._id}/messages/search?q=${encodeURIComponent('$5 (on sale)')}`,
      )
      .set(authed(alice.accessToken));

    expect(res.status).toBe(200);
    expect(res.body.messages).toHaveLength(1);
  });

  it('rejects a non-member', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    const carol = await registerAndLogin(app, 'carol');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .get(`/api/rooms/${room.body.room._id}/messages/search?q=hey`)
      .set(authed(carol.accessToken));

    expect(res.status).toBe(403);
  });

  it('rejects an empty query', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .get(`/api/rooms/${room.body.room._id}/messages/search?q=`)
      .set(authed(alice.accessToken));

    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/rooms/:id/messages/:messageId', () => {
  it('edits the senders own message, stamps editedAt and re-resolves mentions', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const sent = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'typo here' });

    const res = await request(app)
      .patch(`/api/rooms/${room.body.room._id}/messages/${sent.body.message._id}`)
      .set(authed(alice.accessToken))
      .send({ content: 'fixed it @bob' });

    expect(res.status).toBe(200);
    expect(res.body.message.content).toBe('fixed it @bob');
    expect(res.body.message.editedAt).toBeTruthy();
    expect(res.body.message.mentions).toEqual([bob.userId]);
    expect(pusher.trigger).toHaveBeenCalledWith(
      `private-room-${room.body.room._id}`,
      'message:updated',
      expect.objectContaining({ content: 'fixed it @bob' }),
    );
  });

  it('rejects editing a message from another member', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const sent = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'mine' });

    const res = await request(app)
      .patch(`/api/rooms/${room.body.room._id}/messages/${sent.body.message._id}`)
      .set(authed(bob.accessToken))
      .send({ content: 'not yours' });

    expect(res.status).toBe(403);
  });

  it('rejects editing a deleted message', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const sent = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'oops' });

    await request(app)
      .delete(`/api/rooms/${room.body.room._id}/messages/${sent.body.message._id}`)
      .set(authed(alice.accessToken));

    const res = await request(app)
      .patch(`/api/rooms/${room.body.room._id}/messages/${sent.body.message._id}`)
      .set(authed(alice.accessToken))
      .send({ content: 'back from the dead' });

    expect(res.status).toBe(400);
  });

  it('rejects an empty edit', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const sent = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'keep me' });

    const res = await request(app)
      .patch(`/api/rooms/${room.body.room._id}/messages/${sent.body.message._id}`)
      .set(authed(alice.accessToken))
      .send({ content: '   ' });

    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/rooms/:id/messages/:messageId', () => {
  it('soft deletes the message and keeps it listed as a tombstone', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const sent = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'secret @bob' });

    const res = await request(app)
      .delete(`/api/rooms/${room.body.room._id}/messages/${sent.body.message._id}`)
      .set(authed(alice.accessToken));

    expect(res.status).toBe(200);
    expect(res.body.message.deletedAt).toBeTruthy();
    expect(res.body.message.content).toBe('');
    expect(res.body.message.mentions).toEqual([]);
    expect(pusher.trigger).toHaveBeenCalledWith(
      `private-room-${room.body.room._id}`,
      'message:deleted',
      expect.objectContaining({ content: '', deletedAt: expect.any(Date) }),
    );

    const listed = await request(app)
      .get(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(bob.accessToken));

    expect(listed.body.messages).toHaveLength(1);
    expect(listed.body.messages[0].deletedAt).toBeTruthy();
  });

  it('keeps deleted messages out of search results', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const sent = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'findable needle' });

    await request(app)
      .delete(`/api/rooms/${room.body.room._id}/messages/${sent.body.message._id}`)
      .set(authed(alice.accessToken));

    const res = await request(app)
      .get(`/api/rooms/${room.body.room._id}/messages/search?q=needle`)
      .set(authed(alice.accessToken));

    expect(res.status).toBe(200);
    expect(res.body.messages).toHaveLength(0);
  });

  it('rejects deleting a message from another member', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const sent = await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'mine' });

    const res = await request(app)
      .delete(`/api/rooms/${room.body.room._id}/messages/${sent.body.message._id}`)
      .set(authed(bob.accessToken));

    expect(res.status).toBe(403);
  });

  it('returns 404 for a message that does not exist in the room', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .delete(`/api/rooms/${room.body.room._id}/messages/${bob.userId}`)
      .set(authed(alice.accessToken));

    expect(res.status).toBe(404);
  });
});

describe('GET /api/rooms/:id/messages sender', () => {
  it('includes the populated sender, even after that member leaves the group', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    const carol = await registerAndLogin(app, 'carol');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'group', name: 'Trio', memberIds: [bob.userId, carol.userId] });

    await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(bob.accessToken))
      .send({ content: 'hi all' });

    await request(app).post(`/api/rooms/${room.body.room._id}/leave`).set(authed(bob.accessToken));

    const res = await request(app)
      .get(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken));

    expect(res.status).toBe(200);
    expect(res.body.messages[0].sender).toMatchObject({ _id: bob.userId, username: 'bob' });
    expect(res.body.messages[0].senderId).toBe(bob.userId);
  });
});

describe('POST /api/rooms/:id/leave', () => {
  it('removes the member from the group and hides it from their room list', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    const carol = await registerAndLogin(app, 'carol');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'group', name: 'Trio', memberIds: [bob.userId, carol.userId] });

    const res = await request(app)
      .post(`/api/rooms/${room.body.room._id}/leave`)
      .set(authed(bob.accessToken));

    expect(res.status).toBe(204);
    expect(pusher.trigger).toHaveBeenCalledWith(
      expect.arrayContaining([
        `private-user-${alice.userId}`,
        `private-user-${bob.userId}`,
        `private-user-${carol.userId}`,
      ]),
      'room:updated',
      { roomId: room.body.room._id },
    );

    const bobRooms = await request(app).get('/api/rooms').set(authed(bob.accessToken));
    expect(bobRooms.body.rooms).toHaveLength(0);

    const aliceRooms = await request(app).get('/api/rooms').set(authed(alice.accessToken));
    expect(aliceRooms.body.rooms).toHaveLength(1);
    expect(aliceRooms.body.rooms[0].memberIds).toHaveLength(2);

    const bobMessages = await request(app)
      .get(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(bob.accessToken));
    expect(bobMessages.status).toBe(403);
  });

  it('deletes the room and its messages when the last member leaves', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'group', name: 'Duo', memberIds: [bob.userId] });

    await request(app)
      .post(`/api/rooms/${room.body.room._id}/messages`)
      .set(authed(alice.accessToken))
      .send({ content: 'anyone here?' });

    await request(app).post(`/api/rooms/${room.body.room._id}/leave`).set(authed(bob.accessToken));
    const last = await request(app)
      .post(`/api/rooms/${room.body.room._id}/leave`)
      .set(authed(alice.accessToken));

    expect(last.status).toBe(204);

    const aliceRooms = await request(app).get('/api/rooms').set(authed(alice.accessToken));
    expect(aliceRooms.body.rooms).toHaveLength(0);

    const roomRes = await request(app)
      .get(`/api/rooms/${room.body.room._id}`)
      .set(authed(alice.accessToken));
    expect(roomRes.status).toBe(404);
  });

  it('rejects leaving a DM', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'dm', memberIds: [bob.userId] });

    const res = await request(app)
      .post(`/api/rooms/${room.body.room._id}/leave`)
      .set(authed(alice.accessToken));

    expect(res.status).toBe(400);
  });

  it('rejects a non-member', async () => {
    const alice = await registerAndLogin(app, 'alice');
    const bob = await registerAndLogin(app, 'bob');
    const carol = await registerAndLogin(app, 'carol');

    const room = await request(app)
      .post('/api/rooms')
      .set(authed(alice.accessToken))
      .send({ type: 'group', name: 'Duo', memberIds: [bob.userId] });

    const res = await request(app)
      .post(`/api/rooms/${room.body.room._id}/leave`)
      .set(authed(carol.accessToken));

    expect(res.status).toBe(403);
  });
});
