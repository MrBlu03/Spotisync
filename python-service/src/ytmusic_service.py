import logging
import json
import asyncio
from typing import Dict, List, Optional, Any
from ytmusicapi import YTMusic
from ytmusicapi.exceptions import YTMusicError
import httpx
from .config import settings

logger = logging.getLogger(__name__)

class YouTubeMusicService:
    def __init__(self):
        self.ytmusic_instances = {}  # Cache YTMusic instances per user
        self.request_timeout = settings.YTMUSIC_REQUEST_TIMEOUT
        self.max_retries = settings.YTMUSIC_MAX_RETRIES
    
    def get_version(self) -> str:
        """Get ytmusicapi version"""
        try:
            import ytmusicapi
            return ytmusicapi.__version__
        except:
            return "unknown"
    
    async def test_credentials(self, cookies: str, user_agent: Optional[str] = None) -> Dict[str, Any]:
        """Test YouTube Music credentials by making a basic API call"""
        try:
            # Parse and validate cookies
            parsed_cookies = self._parse_cookies(cookies)
            validation_result = self._validate_cookies(parsed_cookies)
            
            if not validation_result["valid"]:
                return {
                    "success": False,
                    "error": validation_result["error"]
                }
            
            # Create YTMusic instance
            ytmusic = self._create_ytmusic_instance(cookies, user_agent)
            
            # Test with a simple API call
            try:
                # Try to get user's library - this requires authentication
                library_playlists = ytmusic.get_library_playlists(limit=1)
                
                # If we got here, credentials work
                user_info = {
                    "authenticated": True,
                    "library_accessible": True,
                    "playlists_count": len(library_playlists) if library_playlists else 0
                }
                
                # Try to get more user info if possible
                try:
                    account_info = ytmusic.get_account_info()
                    if account_info:
                        user_info.update({
                            "account_name": account_info.get("accountName"),
                            "channel_handle": account_info.get("channelHandle")
                        })
                except:
                    # Account info not always available
                    pass
                
                return {
                    "success": True,
                    "user_info": user_info
                }
                
            except YTMusicError as e:
                logger.error(f"YTMusic API error during credential test: {e}")
                return {
                    "success": False,
                    "error": f"YouTube Music API error: {str(e)}"
                }
            except Exception as e:
                logger.error(f"Unexpected error during credential test: {e}")
                return {
                    "success": False,
                    "error": "Failed to authenticate with YouTube Music"
                }
                
        except Exception as e:
            logger.error(f"Error testing YouTube Music credentials: {e}")
            return {
                "success": False,
                "error": str(e)
            }
    
    async def search_songs(self, query: str, credentials: str, limit: int = 10) -> Dict[str, Any]:
        """Search for songs on YouTube Music"""
        try:
            ytmusic = self._create_ytmusic_instance(credentials)
            
            # Perform search
            search_results = ytmusic.search(query, filter="songs", limit=limit)
            
            # Filter and process results
            processed_results = []
            for result in search_results:
                if result.get("resultType") == "song":
                    processed_song = self._process_song_result(result)
                    if processed_song:
                        processed_results.append(processed_song)
            
            # Sort by artist relevance (implementing the spec from sync.md)
            sorted_results = self._sort_by_artist_relevance(processed_results, query)
            
            return {
                "success": True,
                "results": sorted_results[:limit]
            }
            
        except YTMusicError as e:
            logger.error(f"YouTube Music search error: {e}")
            return {
                "success": False,
                "error": f"Search failed: {str(e)}"
            }
        except Exception as e:
            logger.error(f"Unexpected error during YouTube Music search: {e}")
            return {
                "success": False,
                "error": "Search service temporarily unavailable"
            }
    
    async def get_user_playlists(self, credentials: str, limit: int = 25) -> Dict[str, Any]:
        """Get user's playlists from YouTube Music"""
        try:
            ytmusic = self._create_ytmusic_instance(credentials)
            
            # Get library playlists
            playlists = ytmusic.get_library_playlists(limit=limit)
            
            # Process playlist data
            processed_playlists = []
            for playlist in playlists:
                processed_playlist = self._process_playlist_result(playlist)
                if processed_playlist:
                    processed_playlists.append(processed_playlist)
            
            return {
                "success": True,
                "playlists": processed_playlists
            }
            
        except YTMusicError as e:
            logger.error(f"Error getting YouTube Music playlists: {e}")
            return {
                "success": False,
                "error": f"Failed to get playlists: {str(e)}"
            }
        except Exception as e:
            logger.error(f"Unexpected error getting playlists: {e}")
            return {
                "success": False,
                "error": "Playlist service temporarily unavailable"
            }
    
    async def get_playlist(self, playlist_id: str, credentials: str, limit: Optional[int] = None) -> Dict[str, Any]:
        """Get playlist information and tracks"""
        try:
            ytmusic = self._create_ytmusic_instance(credentials)
            
            # Get playlist with tracks
            playlist_data = ytmusic.get_playlist(playlist_id, limit=limit)
            
            # Process playlist info
            playlist_info = {
                "id": playlist_data.get("id"),
                "title": playlist_data.get("title"),
                "description": playlist_data.get("description", ""),
                "trackCount": playlist_data.get("trackCount", 0),
                "duration": playlist_data.get("duration"),
                "privacy": playlist_data.get("privacy", "PRIVATE"),
                "thumbnails": playlist_data.get("thumbnails", []),
                "author": playlist_data.get("author", {}).get("name")
            }
            
            # Process tracks
            processed_tracks = []
            tracks = playlist_data.get("tracks", [])
            
            for track in tracks:
                processed_track = self._process_song_result(track)
                if processed_track:
                    processed_tracks.append(processed_track)
            
            return {
                "success": True,
                "playlist": playlist_info,
                "tracks": processed_tracks
            }
            
        except YTMusicError as e:
            logger.error(f"Error getting YouTube Music playlist {playlist_id}: {e}")
            return {
                "success": False,
                "error": f"Failed to get playlist: {str(e)}"
            }
        except Exception as e:
            logger.error(f"Unexpected error getting playlist {playlist_id}: {e}")
            return {
                "success": False,
                "error": "Playlist service temporarily unavailable"
            }
    
    async def add_to_playlist(self, playlist_id: str, video_id: str, credentials: str) -> Dict[str, Any]:
        """Add a song to a playlist"""
        try:
            ytmusic = self._create_ytmusic_instance(credentials)
            
            # Add track to playlist
            result = ytmusic.add_playlist_items(playlist_id, [video_id])
            
            return {
                "success": True,
                "status": result.get("status"),
                "playlistEditResults": result.get("playlistEditResults", [])
            }
            
        except YTMusicError as e:
            logger.error(f"Error adding track {video_id} to playlist {playlist_id}: {e}")
            return {
                "success": False,
                "error": f"Failed to add track: {str(e)}"
            }
        except Exception as e:
            logger.error(f"Unexpected error adding track to playlist: {e}")
            return {
                "success": False,
                "error": "Add track service temporarily unavailable"
            }
    
    async def create_playlist(self, title: str, description: str, privacy_status: str, credentials: str) -> Dict[str, Any]:
        """Create a new playlist"""
        try:
            ytmusic = self._create_ytmusic_instance(credentials)
            
            # Create playlist
            playlist_id = ytmusic.create_playlist(
                title=title,
                description=description,
                privacy_status=privacy_status,
                video_ids=[]  # Empty playlist initially
            )
            
            return {
                "success": True,
                "playlist_id": playlist_id
            }
            
        except YTMusicError as e:
            logger.error(f"Error creating YouTube Music playlist '{title}': {e}")
            return {
                "success": False,
                "error": f"Failed to create playlist: {str(e)}"
            }
        except Exception as e:
            logger.error(f"Unexpected error creating playlist: {e}")
            return {
                "success": False,
                "error": "Create playlist service temporarily unavailable"
            }
    
    # Helper methods
    
    def _create_ytmusic_instance(self, cookies: str, user_agent: Optional[str] = None) -> YTMusic:
        """Create and cache YTMusic instance"""
        # Create a hash of credentials for caching
        import hashlib
        credentials_hash = hashlib.md5(cookies.encode()).hexdigest()
        
        if credentials_hash in self.ytmusic_instances:
            return self.ytmusic_instances[credentials_hash]
        
        try:
            # Convert cookies to headers format for ytmusicapi
            headers = self._cookies_to_headers(cookies, user_agent)
            
            # Create YTMusic instance
            ytmusic = YTMusic()
            ytmusic.setup(filepath=None, headers_raw=headers)
            
            # Cache the instance
            self.ytmusic_instances[credentials_hash] = ytmusic
            
            return ytmusic
            
        except Exception as e:
            logger.error(f"Failed to create YTMusic instance: {e}")
            raise Exception(f"Failed to initialize YouTube Music client: {str(e)}")
    
    def _parse_cookies(self, cookies: str) -> Dict[str, str]:
        """Parse cookie string into dictionary"""
        parsed = {}
        
        try:
            # Handle different cookie formats
            if cookies.strip().startswith('{'):
                # JSON format
                parsed = json.loads(cookies)
            else:
                # Cookie string format
                for cookie in cookies.split(';'):
                    if '=' in cookie:
                        key, value = cookie.strip().split('=', 1)
                        parsed[key] = value
            
            return parsed
            
        except Exception as e:
            logger.error(f"Failed to parse cookies: {e}")
            raise Exception("Invalid cookie format")
    
    def _validate_cookies(self, cookies: Dict[str, str]) -> Dict[str, Any]:
        """Validate that required cookies are present"""
        missing_cookies = []
        
        for required_cookie in settings.REQUIRED_COOKIES:
            if required_cookie not in cookies:
                missing_cookies.append(required_cookie)
        
        if missing_cookies:
            return {
                "valid": False,
                "error": f"Missing required cookies: {', '.join(missing_cookies)}"
            }
        
        # Check cookie values are not empty
        empty_cookies = [name for name, value in cookies.items() 
                        if name in settings.REQUIRED_COOKIES and not value.strip()]
        
        if empty_cookies:
            return {
                "valid": False,
                "error": f"Empty values for required cookies: {', '.join(empty_cookies)}"
            }
        
        return {"valid": True}
    
    def _cookies_to_headers(self, cookies: str, user_agent: Optional[str] = None) -> str:
        """Convert cookies to headers format for ytmusicapi"""
        parsed_cookies = self._parse_cookies(cookies)
        
        # Build cookie header
        cookie_header = '; '.join([f"{name}={value}" for name, value in parsed_cookies.items()])
        
        # Default user agent
        if not user_agent:
            user_agent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
        
        # Create headers in the format expected by ytmusicapi
        headers = f"""Accept: */*
Accept-Language: en-US,en;q=0.9
Cookie: {cookie_header}
User-Agent: {user_agent}
X-Goog-AuthUser: 0
x-origin: https://music.youtube.com"""
        
        return headers
    
    def _process_song_result(self, song: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Process and normalize song result from YouTube Music"""
        try:
            # Extract basic info
            video_id = song.get("videoId")
            if not video_id:
                return None
            
            title = song.get("title", "Unknown Title")
            
            # Extract artists
            artists = []
            if song.get("artists"):
                for artist in song["artists"]:
                    if isinstance(artist, dict) and artist.get("name"):
                        artists.append({
                            "name": artist["name"],
                            "id": artist.get("id")
                        })
                    elif isinstance(artist, str):
                        artists.append({"name": artist, "id": None})
            
            # Get album info
            album = None
            if song.get("album") and isinstance(song["album"], dict):
                album = {
                    "name": song["album"].get("name"),
                    "id": song["album"].get("id")
                }
            
            # Get thumbnails
            thumbnails = song.get("thumbnails", [])
            
            # Extract duration
            duration_seconds = None
            if song.get("duration_seconds"):
                duration_seconds = song["duration_seconds"]
            elif song.get("duration"):
                # Try to parse duration string (e.g., "3:45")
                try:
                    duration_str = song["duration"]
                    if ":" in duration_str:
                        parts = duration_str.split(":")
                        if len(parts) == 2:
                            minutes, seconds = parts
                            duration_seconds = int(minutes) * 60 + int(seconds)
                        elif len(parts) == 3:
                            hours, minutes, seconds = parts
                            duration_seconds = int(hours) * 3600 + int(minutes) * 60 + int(seconds)
                except:
                    pass
            
            return {
                "videoId": video_id,
                "title": title,
                "artists": artists,
                "album": album,
                "duration_seconds": duration_seconds,
                "thumbnails": thumbnails,
                "isAvailable": song.get("isAvailable", True),
                "isExplicit": song.get("isExplicit", False),
                "resultType": song.get("resultType", "song"),
                "category": song.get("category")
            }
            
        except Exception as e:
            logger.error(f"Error processing song result: {e}")
            return None
    
    def _process_playlist_result(self, playlist: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Process and normalize playlist result from YouTube Music"""
        try:
            playlist_id = playlist.get("playlistId")
            if not playlist_id:
                return None
            
            return {
                "playlistId": playlist_id,
                "browseId": playlist.get("browseId"),
                "title": playlist.get("title", "Unknown Playlist"),
                "description": playlist.get("description", ""),
                "count": playlist.get("count", 0),
                "thumbnails": playlist.get("thumbnails", []),
                "author": playlist.get("author", "Unknown"),
                "privacy": playlist.get("privacy", "PRIVATE"),
                "year": playlist.get("year")
            }
            
        except Exception as e:
            logger.error(f"Error processing playlist result: {e}")
            return None
    
    def _sort_by_artist_relevance(self, songs: List[Dict[str, Any]], search_query: str) -> List[Dict[str, Any]]:
        """Sort songs by artist relevance as specified in sync.md"""
        # Extract potential artist from search query (rough heuristic)
        query_lower = search_query.lower()
        
        def get_relevance_score(song: Dict[str, Any]) -> int:
            if not song.get("artists"):
                return 0
            
            song_artist = song["artists"][0]["name"].lower()
            
            # Simple relevance scoring
            if song_artist in query_lower or query_lower in song_artist:
                if song_artist == query_lower:
                    return 3  # Exact match
                elif song_artist in query_lower:
                    return 2  # Artist name in query
                elif query_lower in song_artist:
                    return 1  # Query in artist name
            
            return 0
        
        # Sort by relevance score (highest first)
        return sorted(songs, key=get_relevance_score, reverse=True)