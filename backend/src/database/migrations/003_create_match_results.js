exports.up = async function(knex) {
  return knex.schema.createTable('match_results', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('session_id').references('id').inTable('sync_sessions').onDelete('CASCADE');
    table.jsonb('source_track_data').notNullable();
    table.jsonb('matched_track_data');
    table.enum('confidence_level', ['perfect', 'good', 'partial', 'poor']).notNullable();
    table.float('confidence_score').defaultTo(0);
    table.boolean('is_approved').defaultTo(false);
    table.boolean('is_manual').defaultTo(false);
    table.enum('status', ['pending', 'synced', 'failed', 'skipped']).defaultTo('pending');
    table.text('error_message');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    table.timestamp('processed_at');
    
    table.index(['session_id']);
    table.index(['confidence_level']);
    table.index(['status']);
    table.index(['is_approved']);
    table.index(['created_at']);
    table.index(['confidence_score']);
  });
};

exports.down = async function(knex) {
  return knex.schema.dropTable('match_results');
};