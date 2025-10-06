const { generateRandomString } = require('../../utils/encryption');

exports.seed = async function(knex) {
  // Only seed in development environment
  if (process.env.NODE_ENV !== 'development') {
    console.log('Skipping seeds in non-development environment');
    return;
  }

  console.log('🌱 Seeding sample data...');

  // Clear existing entries (in reverse order due to foreign keys)
  await knex('match_results').del();
  await knex('sync_sessions').del();
  await knex('users').del();

  // Create sample users
  const sampleUsers = [
    {
      id: '550e8400-e29b-41d4-a716-446655440001',
      spotify_user_id: 'spotify_user_123',
      spotify_display_name: 'John Doe',
      spotify_email: 'john.doe@example.com',
      spotify_tokens: JSON.stringify({
        access_token: 'sample_access_token_' + generateRandomString(32),
        refresh_token: 'sample_refresh_token_' + generateRandomString(32),
        expires_at: Date.now() + 3600000
      }),
      spotify_connected: true,
      youtube_user_id: 'youtube_user_123',
      youtube_credentials: 'sample_youtube_credentials_' + generateRandomString(32),
      youtube_connected: true,
      youtube_user_info: JSON.stringify({
        name: 'John Doe',
        email: 'john.doe@gmail.com',
        picture: 'https://example.com/avatar.jpg'
      }),
      settings: JSON.stringify({
        auto_sync: true,
        duplicate_handling: 'skip',
        confidence_threshold: 'good',
        notifications: {
          email: true,
          browser: true
        }
      }),
      created_at: new Date('2024-01-01T10:00:00Z'),
      last_login: new Date(),
      last_activity: new Date(),
      status: 'active'
    },
    {
      id: '550e8400-e29b-41d4-a716-446655440002',
      spotify_user_id: 'spotify_user_456',
      spotify_display_name: 'Jane Smith',
      spotify_email: 'jane.smith@example.com',
      spotify_tokens: JSON.stringify({
        access_token: 'sample_access_token_' + generateRandomString(32),
        refresh_token: 'sample_refresh_token_' + generateRandomString(32),
        expires_at: Date.now() + 3600000
      }),
      spotify_connected: true,
      youtube_connected: false,
      settings: JSON.stringify({
        auto_sync: false,
        duplicate_handling: 'replace',
        confidence_threshold: 'perfect',
        notifications: {
          email: false,
          browser: true
        }
      }),
      created_at: new Date('2024-01-15T14:30:00Z'),
      last_login: new Date(Date.now() - 86400000), // Yesterday
      last_activity: new Date(Date.now() - 3600000), // 1 hour ago
      status: 'active'
    }
  ];

  await knex('users').insert(sampleUsers);
  console.log('✅ Sample users created');

  // Create sample sync sessions
  const sampleSessions = [
    {
      id: '660e8400-e29b-41d4-a716-446655440001',
      user_id: '550e8400-e29b-41d4-a716-446655440001',
      source_platform: 'spotify',
      target_platform: 'youtube',
      source_playlist_id: 'spotify_playlist_123',
      source_playlist_name: 'My Favorite Songs',
      target_playlist_id: 'youtube_playlist_456',
      target_playlist_name: 'My Favorite Songs (from Spotify)',
      sync_type: 'sync',
      status: 'completed',
      total_tracks: 25,
      processed_tracks: 25,
      successful_matches: 22,
      failed_matches: 1,
      skipped_tracks: 0,
      manual_review_needed: 2,
      progress_percentage: 100,
      settings: JSON.stringify({
        duplicate_handling: 'skip',
        confidence_threshold: 'good'
      }),
      statistics: JSON.stringify({
        perfect_matches: 15,
        good_matches: 7,
        partial_matches: 2,
        poor_matches: 1,
        processing_time: 45000,
        avg_confidence_score: 0.87
      }),
      created_at: new Date(Date.now() - 86400000 * 2), // 2 days ago
      started_at: new Date(Date.now() - 86400000 * 2 + 60000), // 1 minute after creation
      completed_at: new Date(Date.now() - 86400000 * 2 + 105000) // 45 seconds later
    },
    {
      id: '660e8400-e29b-41d4-a716-446655440002',
      user_id: '550e8400-e29b-41d4-a716-446655440001',
      source_platform: 'youtube',
      target_platform: 'spotify',
      source_playlist_id: 'youtube_playlist_789',
      source_playlist_name: 'Chill Vibes',
      sync_type: 'preview',
      status: 'completed',
      total_tracks: 15,
      processed_tracks: 15,
      successful_matches: 13,
      failed_matches: 2,
      skipped_tracks: 0,
      manual_review_needed: 0,
      progress_percentage: 100,
      settings: JSON.stringify({
        duplicate_handling: 'skip',
        confidence_threshold: 'partial'
      }),
      statistics: JSON.stringify({
        perfect_matches: 10,
        good_matches: 3,
        partial_matches: 0,
        poor_matches: 2,
        processing_time: 28000,
        avg_confidence_score: 0.92
      }),
      created_at: new Date(Date.now() - 3600000), // 1 hour ago
      started_at: new Date(Date.now() - 3600000 + 30000),
      completed_at: new Date(Date.now() - 3600000 + 58000)
    },
    {
      id: '660e8400-e29b-41d4-a716-446655440003',
      user_id: '550e8400-e29b-41d4-a716-446655440002',
      source_platform: 'spotify',
      target_platform: 'youtube',
      source_playlist_id: 'spotify_playlist_999',
      source_playlist_name: 'Road Trip Mix',
      sync_type: 'sync',
      status: 'in_progress',
      total_tracks: 30,
      processed_tracks: 18,
      successful_matches: 16,
      failed_matches: 1,
      skipped_tracks: 0,
      manual_review_needed: 1,
      progress_percentage: 60,
      settings: JSON.stringify({
        duplicate_handling: 'replace',
        confidence_threshold: 'good'
      }),
      created_at: new Date(Date.now() - 600000), // 10 minutes ago
      started_at: new Date(Date.now() - 540000) // 9 minutes ago
    }
  ];

  await knex('sync_sessions').insert(sampleSessions);
  console.log('✅ Sample sync sessions created');

  // Create sample match results
  const sampleMatches = [
    // Perfect matches
    {
      id: '770e8400-e29b-41d4-a716-446655440001',
      session_id: '660e8400-e29b-41d4-a716-446655440001',
      source_track_data: JSON.stringify({
        title: 'Bohemian Rhapsody',
        artist: 'Queen',
        album: 'A Night at the Opera',
        duration: 355,
        id: 'spotify_track_123'
      }),
      matched_track_data: JSON.stringify({
        name: 'Bohemian Rhapsody',
        artists: [{ name: 'Queen' }],
        album: { name: 'A Night at the Opera' },
        duration_ms: 355000,
        id: 'youtube_track_456',
        videoId: 'fJ9rUzIMcZQ'
      }),
      confidence_level: 'perfect',
      confidence_score: 0.98,
      is_approved: true,
      is_manual: false,
      status: 'synced',
      created_at: new Date(Date.now() - 86400000 * 2 + 60000),
      processed_at: new Date(Date.now() - 86400000 * 2 + 75000)
    },
    {
      id: '770e8400-e29b-41d4-a716-446655440002',
      session_id: '660e8400-e29b-41d4-a716-446655440001',
      source_track_data: JSON.stringify({
        title: 'Hotel California',
        artist: 'Eagles',
        album: 'Hotel California',
        duration: 391,
        id: 'spotify_track_124'
      }),
      matched_track_data: JSON.stringify({
        name: 'Hotel California',
        artists: [{ name: 'Eagles' }],
        album: { name: 'Hotel California' },
        duration_ms: 391000,
        id: 'youtube_track_457',
        videoId: '09839DpTMb0'
      }),
      confidence_level: 'perfect',
      confidence_score: 0.96,
      is_approved: true,
      is_manual: false,
      status: 'synced',
      created_at: new Date(Date.now() - 86400000 * 2 + 65000),
      processed_at: new Date(Date.now() - 86400000 * 2 + 80000)
    },
    // Good matches
    {
      id: '770e8400-e29b-41d4-a716-446655440003',
      session_id: '660e8400-e29b-41d4-a716-446655440001',
      source_track_data: JSON.stringify({
        title: 'Stairway to Heaven',
        artist: 'Led Zeppelin',
        album: 'Led Zeppelin IV',
        duration: 482,
        id: 'spotify_track_125'
      }),
      matched_track_data: JSON.stringify({
        name: 'Stairway To Heaven',
        artists: [{ name: 'Led Zeppelin' }],
        album: { name: 'Led Zeppelin IV (Deluxe Edition)' },
        duration_ms: 482000,
        id: 'youtube_track_458',
        videoId: 'QkF3oxziUI4'
      }),
      confidence_level: 'good',
      confidence_score: 0.89,
      is_approved: true,
      is_manual: false,
      status: 'synced',
      created_at: new Date(Date.now() - 86400000 * 2 + 70000),
      processed_at: new Date(Date.now() - 86400000 * 2 + 85000)
    },
    // Partial match requiring manual review
    {
      id: '770e8400-e29b-41d4-a716-446655440004',
      session_id: '660e8400-e29b-41d4-a716-446655440001',
      source_track_data: JSON.stringify({
        title: 'Imagine',
        artist: 'John Lennon',
        album: 'Imagine',
        duration: 183,
        id: 'spotify_track_126'
      }),
      matched_track_data: JSON.stringify({
        name: 'Imagine (Remastered)',
        artists: [{ name: 'John Lennon' }],
        album: { name: 'Imagine (Deluxe Edition)' },
        duration_ms: 183000,
        id: 'youtube_track_459',
        videoId: 'YkgkThdzX-8'
      }),
      confidence_level: 'partial',
      confidence_score: 0.72,
      is_approved: false,
      is_manual: true,
      status: 'pending',
      created_at: new Date(Date.now() - 86400000 * 2 + 75000)
    },
    // Failed match
    {
      id: '770e8400-e29b-41d4-a716-446655440005',
      session_id: '660e8400-e29b-41d4-a716-446655440001',
      source_track_data: JSON.stringify({
        title: 'Very Obscure Song',
        artist: 'Unknown Artist',
        album: 'Rare Album',
        duration: 240,
        id: 'spotify_track_127'
      }),
      matched_track_data: null,
      confidence_level: 'poor',
      confidence_score: 0.15,
      is_approved: false,
      is_manual: false,
      status: 'failed',
      error_message: 'No suitable matches found',
      created_at: new Date(Date.now() - 86400000 * 2 + 80000),
      processed_at: new Date(Date.now() - 86400000 * 2 + 90000)
    }
  ];

  await knex('match_results').insert(sampleMatches);
  console.log('✅ Sample match results created');

  console.log('\n🎉 Sample data seeding completed!');
  console.log('\nSample data includes:');
  console.log('- 2 users (one with both services connected, one with only Spotify)');
  console.log('- 3 sync sessions (completed, preview, and in-progress)');
  console.log('- 5 match results (various confidence levels and statuses)');
  console.log('\nYou can now test the API with this sample data.');
};