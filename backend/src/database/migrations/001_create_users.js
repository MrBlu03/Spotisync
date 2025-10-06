exports.up = async function(knex) {
  return knex.schema.createTable('users', function(table) {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('spotify_user_id').unique();
    table.string('spotify_display_name');
    table.string('spotify_email');
    table.text('spotify_tokens');
    table.boolean('spotify_connected').defaultTo(false);
    table.string('youtube_user_id');
    table.text('youtube_credentials');
    table.boolean('youtube_connected').defaultTo(false);
    table.jsonb('youtube_user_info');
    table.jsonb('settings').defaultTo('{}');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    table.timestamp('last_login');
    table.timestamp('last_activity');
    table.timestamp('last_logout');
    table.enum('status', ['active', 'inactive', 'banned']).defaultTo('active');
    
    table.index(['spotify_user_id']);
    table.index(['spotify_email']);
    table.index(['status']);
    table.index(['last_activity']);
  });
};

exports.down = async function(knex) {
  return knex.schema.dropTable('users');
};