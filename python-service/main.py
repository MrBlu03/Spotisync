import os
import logging
from typing import Dict, List, Optional
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, ValidationError
import uvicorn
from dotenv import load_dotenv

from src.ytmusic_service import YouTubeMusicService
from src.auth_helper import AuthHelper
from src.config import settings

# Load environment variables
load_dotenv()

# Configure logging
logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper()),
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Initialize FastAPI app
app = FastAPI(
    title="Spotisync YouTube Music Service",
    description="Microservice for YouTube Music integration using ytmusicapi",
    version="1.0.0",
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)

# Security
security = HTTPBearer()

# Global services
ytmusic_service = YouTubeMusicService()
auth_helper = AuthHelper()

# Pydantic models
class CredentialsRequest(BaseModel):
    cookies: str
    user_agent: Optional[str] = None

class CredentialsResponse(BaseModel):
    success: bool
    user_info: Optional[Dict] = None
    error: Optional[str] = None

class SearchRequest(BaseModel):
    query: str
    limit: Optional[int] = 10
    credentials: Optional[str] = None

class SearchResponse(BaseModel):
    success: bool
    results: List[Dict] = []
    error: Optional[str] = None

class PlaylistRequest(BaseModel):
    playlist_id: str
    credentials: str
    limit: Optional[int] = None

class PlaylistResponse(BaseModel):
    success: bool
    playlist: Optional[Dict] = None
    tracks: List[Dict] = []
    error: Optional[str] = None

class UserPlaylistsRequest(BaseModel):
    credentials: str
    limit: Optional[int] = 25

class UserPlaylistsResponse(BaseModel):
    success: bool
    playlists: List[Dict] = []
    error: Optional[str] = None

# Dependency to extract credentials from request
async def get_credentials(credentials: HTTPAuthorizationCredentials = Depends(security)):
    return credentials.credentials

# Health check
@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "youtube-music",
        "version": "1.0.0",
        "timestamp": settings.get_current_timestamp()
    }

# Validate credentials
@app.post("/validate-credentials", response_model=CredentialsResponse)
async def validate_credentials(request: CredentialsRequest):
    """Validate YouTube Music credentials"""
    try:
        logger.info("Validating YouTube Music credentials")
        
        # Validate credential format
        validation_result = auth_helper.validate_credential_format(request.cookies)
        if not validation_result["valid"]:
            return CredentialsResponse(
                success=False,
                error=validation_result["error"]
            )
        
        # Test credentials with YouTube Music API
        test_result = await ytmusic_service.test_credentials(request.cookies, request.user_agent)
        
        if test_result["success"]:
            logger.info("Credentials validated successfully")
            return CredentialsResponse(
                success=True,
                user_info=test_result.get("user_info")
            )
        else:
            logger.warning(f"Credential validation failed: {test_result['error']}")
            return CredentialsResponse(
                success=False,
                error=test_result["error"]
            )
            
    except ValidationError as e:
        logger.error(f"Validation error: {e}")
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error validating credentials: {e}")
        return CredentialsResponse(
            success=False,
            error="Internal server error"
        )

# Search songs
@app.post("/search", response_model=SearchResponse)
async def search_songs(request: SearchRequest):
    """Search for songs on YouTube Music"""
    try:
        logger.info(f"Searching for: {request.query}")
        
        # Perform search
        search_result = await ytmusic_service.search_songs(
            query=request.query,
            credentials=request.credentials,
            limit=request.limit
        )
        
        if search_result["success"]:
            logger.info(f"Search completed: {len(search_result['results'])} results")
            return SearchResponse(
                success=True,
                results=search_result["results"]
            )
        else:
            logger.warning(f"Search failed: {search_result['error']}")
            return SearchResponse(
                success=False,
                error=search_result["error"]
            )
            
    except ValidationError as e:
        logger.error(f"Validation error: {e}")
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error during search: {e}")
        return SearchResponse(
            success=False,
            error="Internal server error"
        )

# Get playlist tracks
@app.post("/playlist", response_model=PlaylistResponse)
async def get_playlist(request: PlaylistRequest):
    """Get playlist information and tracks"""
    try:
        logger.info(f"Getting playlist: {request.playlist_id}")
        
        # Get playlist data
        playlist_result = await ytmusic_service.get_playlist(
            playlist_id=request.playlist_id,
            credentials=request.credentials,
            limit=request.limit
        )
        
        if playlist_result["success"]:
            logger.info(f"Playlist retrieved: {len(playlist_result['tracks'])} tracks")
            return PlaylistResponse(
                success=True,
                playlist=playlist_result["playlist"],
                tracks=playlist_result["tracks"]
            )
        else:
            logger.warning(f"Failed to get playlist: {playlist_result['error']}")
            return PlaylistResponse(
                success=False,
                error=playlist_result["error"]
            )
            
    except ValidationError as e:
        logger.error(f"Validation error: {e}")
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error getting playlist: {e}")
        return PlaylistResponse(
            success=False,
            error="Internal server error"
        )

# Get user playlists
@app.post("/user-playlists", response_model=UserPlaylistsResponse)
async def get_user_playlists(request: UserPlaylistsRequest):
    """Get user's playlists"""
    try:
        logger.info("Getting user playlists")
        
        # Get user playlists
        playlists_result = await ytmusic_service.get_user_playlists(
            credentials=request.credentials,
            limit=request.limit
        )
        
        if playlists_result["success"]:
            logger.info(f"Retrieved {len(playlists_result['playlists'])} playlists")
            return UserPlaylistsResponse(
                success=True,
                playlists=playlists_result["playlists"]
            )
        else:
            logger.warning(f"Failed to get user playlists: {playlists_result['error']}")
            return UserPlaylistsResponse(
                success=False,
                error=playlists_result["error"]
            )
            
    except ValidationError as e:
        logger.error(f"Validation error: {e}")
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"Unexpected error getting user playlists: {e}")
        return UserPlaylistsResponse(
            success=False,
            error="Internal server error"
        )

# Add song to playlist
@app.post("/add-to-playlist")
async def add_to_playlist(
    playlist_id: str,
    video_id: str,
    credentials: str = Depends(get_credentials)
):
    """Add a song to a playlist"""
    try:
        logger.info(f"Adding song {video_id} to playlist {playlist_id}")
        
        # Add song to playlist
        result = await ytmusic_service.add_to_playlist(
            playlist_id=playlist_id,
            video_id=video_id,
            credentials=credentials
        )
        
        if result["success"]:
            logger.info("Song added to playlist successfully")
            return {"success": True, "message": "Song added to playlist"}
        else:
            logger.warning(f"Failed to add song to playlist: {result['error']}")
            return {"success": False, "error": result["error"]}
            
    except Exception as e:
        logger.error(f"Unexpected error adding song to playlist: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

# Create playlist
@app.post("/create-playlist")
async def create_playlist(
    title: str,
    description: str = "",
    privacy_status: str = "PRIVATE",
    credentials: str = Depends(get_credentials)
):
    """Create a new playlist"""
    try:
        logger.info(f"Creating playlist: {title}")
        
        # Create playlist
        result = await ytmusic_service.create_playlist(
            title=title,
            description=description,
            privacy_status=privacy_status,
            credentials=credentials
        )
        
        if result["success"]:
            logger.info(f"Playlist created successfully: {result['playlist_id']}")
            return {
                "success": True,
                "playlist_id": result["playlist_id"],
                "message": "Playlist created successfully"
            }
        else:
            logger.warning(f"Failed to create playlist: {result['error']}")
            return {"success": False, "error": result["error"]}
            
    except Exception as e:
        logger.error(f"Unexpected error creating playlist: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

# Error handlers
@app.exception_handler(404)
async def not_found_handler(request, exc):
    return {"error": "Endpoint not found", "status_code": 404}

@app.exception_handler(500)
async def internal_error_handler(request, exc):
    logger.error(f"Internal server error: {exc}")
    return {"error": "Internal server error", "status_code": 500}

# Startup event
@app.on_event("startup")
async def startup_event():
    logger.info("🐍 YouTube Music Service starting up...")
    logger.info(f"📱 Environment: {settings.ENVIRONMENT}")
    logger.info(f"🔧 Debug mode: {settings.DEBUG}")
    logger.info(f"🎵 ytmusicapi version: {ytmusic_service.get_version()}")

# Shutdown event
@app.on_event("shutdown")
async def shutdown_event():
    logger.info("🐍 YouTube Music Service shutting down...")

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.DEBUG,
        log_level=settings.LOG_LEVEL.lower()
    )