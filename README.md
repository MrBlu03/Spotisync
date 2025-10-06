# 🎵 Spotisync

A sophisticated web-based playlist synchronization tool between Spotify and YouTube Music, featuring advanced song matching algorithms and seamless authentication.

## ✨ Features

- **🔄 Bidirectional Sync**: Sync playlists from Spotify to YouTube Music and vice versa
- **🎯 Smart Matching**: Advanced confidence scoring system with 4-tier accuracy levels
- **🔐 Secure Authentication**: OAuth for Spotify, guided setup for YouTube Music
- **📱 Modern Web UI**: Responsive React interface with real-time progress tracking
- **⚡ Real-time Updates**: WebSocket integration for live sync progress
- **🎛️ Manual Review**: Interactive interface for uncertain matches
- **📊 Detailed Analytics**: Comprehensive sync statistics and history

## 🏗️ Architecture

- **Frontend**: React.js with modern hooks and responsive design
- **Backend**: Node.js/Express REST API with JWT authentication
- **Python Service**: Flask microservice for YouTube Music integration
- **Database**: PostgreSQL with Redis for caching
- **Real-time**: WebSocket connections for live updates

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ and npm
- Python 3.9+
- Docker and Docker Compose (recommended)
- Spotify Developer Account

### Environment Setup

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd Spotisync
   ```

2. **Create environment file**
   ```bash
   cp .env.example .env
   ```

3. **Configure Spotify API**
   - Visit [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
   - Create a new app
   - Add `http://localhost:3000/auth/spotify/callback` to redirect URIs
   - Copy Client ID and Secret to `.env` file

### Development with Docker (Recommended)

```bash
# Install dependencies
npm run install:all

# Start all services
npm run docker:dev
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000
- Python Service: http://localhost:8000

### Manual Development Setup

1. **Install dependencies**
   ```bash
   npm run install:all
   ```

2. **Start PostgreSQL and Redis**
   ```bash
   # Using Docker
   docker run -d --name spotisync-postgres -e POSTGRES_DB=spotisync_dev -e POSTGRES_USER=spotisync_user -e POSTGRES_PASSWORD=spotisync_pass -p 5432:5432 postgres:14
   docker run -d --name spotisync-redis -p 6379:6379 redis:7-alpine
   ```

3. **Start all services**
   ```bash
   npm run dev
   ```

## 🎯 How It Works

### Song Matching Algorithm

Spotisync uses a sophisticated 4-tier matching system:

1. **Perfect Match** (100% confidence): Exact title and artist match
2. **Good Match** (80-99% confidence): Strong similarity with minor variations
3. **Partial Match** (50-79% confidence): Some similarity, requires review
4. **Poor Match** (<50% confidence): Little to no similarity

### Search Strategy

For each track, Spotisync performs multiple search queries:
1. Exact quoted search: `track:"Song Title" artist:"Artist Name"`
2. Field-specific search: `track:Song Title artist:Artist Name`
3. Quoted terms: `"Song Title" "Artist Name"`
4. Basic search: `Song Title Artist Name`

### Special Version Handling

The system intelligently filters out unwanted versions (live, remix, instrumental) unless they exist in the original track.

## 🔐 Authentication

### Spotify
Standard OAuth 2.0 flow with PKCE for secure authentication.

### YouTube Music
Due to API limitations, YouTube Music requires manual cookie extraction. Spotisync provides a comprehensive step-by-step wizard to guide users through this process:

1. **Browser Detection**: Automatic detection with browser-specific instructions
2. **Video Guides**: Interactive tutorials for cookie extraction
3. **Real-time Validation**: Immediate testing of extracted credentials
4. **Fallback Options**: Browser extension and alternative methods

## 📖 API Documentation

### Authentication Endpoints
- `POST /api/auth/spotify/login` - Initiate Spotify OAuth
- `POST /api/auth/youtube/validate` - Validate YouTube Music credentials
- `POST /api/auth/refresh` - Refresh access tokens

### Playlist Endpoints
- `GET /api/playlists/spotify` - Get Spotify playlists
- `GET /api/playlists/youtube` - Get YouTube Music playlists
- `GET /api/playlists/:platform/:id/tracks` - Get playlist tracks

### Sync Endpoints
- `POST /api/sync/preview` - Generate sync preview
- `POST /api/sync/execute` - Execute approved sync
- `GET /api/sync/status/:sessionId` - Get real-time progress

## 🔧 Configuration

### Environment Variables

Key configuration options in `.env`:

```env
# Spotify API
SPOTIFY_CLIENT_ID=your_client_id
SPOTIFY_CLIENT_SECRET=your_client_secret

# Database
DATABASE_URL=postgresql://user:pass@localhost:5432/spotisync

# Rate Limiting
RATE_LIMIT_SEARCH=100  # searches per minute
SPOTIFY_SEARCH_DELAY=100  # ms between requests
```

### User Settings

Users can configure:
- Auto-approval thresholds
- Search result limits
- Rate limiting delays
- Sync preferences

## 🚀 Deployment

### Production Docker

```bash
# Build and start production containers
npm run docker:prod
```

### Cloud Deployment

Spotisync is designed for easy deployment to:
- **Vercel** (Frontend) + **Railway/Render** (Backend)
- **AWS ECS** with load balancing
- **Google Cloud Run** for serverless deployment
- **DigitalOcean App Platform**

## 📊 Monitoring

### Health Checks
- `/api/health` - API health status
- Built-in database connection monitoring
- Service dependency checks

### Logging
- Comprehensive Winston logging
- Error tracking with stack traces
- Performance monitoring
- User activity analytics

## 🔒 Security

- **JWT Authentication** with secure token handling
- **Rate Limiting** to prevent API abuse
- **Input Validation** for all user inputs
- **Encrypted Storage** for sensitive credentials
- **CORS Protection** for cross-origin requests

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [ytmusicapi](https://github.com/sigma67/ytmusicapi) for YouTube Music integration
- [Spotify Web API](https://developer.spotify.com/documentation/web-api/) for Spotify integration
- React and Node.js communities for excellent tooling

## 📞 Support

For issues and questions:
- Create an issue on GitHub
- Check the [User Guide](docs/USER_GUIDE.md)
- Review [API Documentation](docs/API.md)

---

**Made with ❤️ for music lovers who want their playlists everywhere**