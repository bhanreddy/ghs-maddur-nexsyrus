import { Model } from '@nozbe/watermelondb';
import { text, field, date } from '@nozbe/watermelondb/decorators';

export default class SyncCheckpoint extends Model {
  static table = 'sync_checkpoints';

  @text('domain') domain!: string;
  @text('last_cursor') lastCursor!: string;
  @field('server_time_ms') serverTimeMs!: number;
  @date('updated_at') updatedAt!: Date;
}
