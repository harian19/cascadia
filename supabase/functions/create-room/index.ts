import { createRoom } from '@cascadia/server';
import { serveRoomAction } from '../_shared/adapter.ts';

serveRoomAction(createRoom);
