exports.up = async function(knex) {
  return knex.schema.createTable('sync_sessions', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('user_id').references('id').inTable('users').onDelete('CASCADE');
    table.enum('source_platform', ['spotify', 'youtube']).notNullable();
    table.enum('target_platform', ['spotify', 'youtube']).notNullable();
    table.string('source_playlist_id').notNullable();
    table.string('source_playlist_name');
    table.string('target_playlist_id');
    table.string('target_playlist_name');
    table.enum('sync_type', ['preview', 'sync', 'update']).defaultTo('sync');
    table.enum('status', ['pending', 'in_progress', 'completed', 'failed', 'cancelled']).defaultTo('pending');
    table.integer('total_tracks').defaultTo(0);
    table.integer('processed_tracks').defaultTo(0);
    table.integer('successful_matches').defaultTo(0);
    table.integer('failed_matches').defaultTo(0);
    table.integer('skipped_tracks').defaultTo(0);
    table.integer('manual_review_needed').defaultTo(0);
    table.float('progress_percentage').defaultTo(0);
    table.text('error_message');
    table.jsonb('settings').defaultTo('{}');
    table.jsonb('statistics');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    table.timestamp('started_at');
    table.timestamp('completed_at');
    
    table.index(['user_id']);
    table.index(['status']);
    table.index(['source_platform', 'target_platform']);
    table.index(['created_at']);
  });
};

exports.down = async function(knex) {
  return knex.schema.dropTable('sync_sessions');
};