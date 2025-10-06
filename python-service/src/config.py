import os
from typing import List
from datetime import datetime

class Settings:
    # Basic settings
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    DEBUG: bool = os.getenv("DEBUG", "true").lower() == "true"
    
    # Logging
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "info")
    
    # CORS settings
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:5000",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5000"
    ]
    
    # Add production origins if specified
    if os.getenv("FRONTEND_URL"):
        ALLOWED_ORIGINS.append(os.getenv("FRONTEND_URL"))
    if os.getenv("BACKEND_URL"):
        ALLOWED_ORIGINS.append(os.getenv("BACKEND_URL"))
    
    # YouTube Music settings
    YTMUSIC_REQUEST_TIMEOUT: int = int(os.getenv("YTMUSIC_REQUEST_TIMEOUT", "30"))
    YTMUSIC_MAX_RETRIES: int = int(os.getenv("YTMUSIC_MAX_RETRIES", "3"))
    YTMUSIC_SEARCH_LIMIT: int = int(os.getenv("YTMUSIC_SEARCH_LIMIT", "10"))
    
    # Rate limiting
    RATE_LIMIT_REQUESTS: int = int(os.getenv("RATE_LIMIT_REQUESTS", "100"))
    RATE_LIMIT_WINDOW: int = int(os.getenv("RATE_LIMIT_WINDOW", "60"))
    
    # Cache settings
    CACHE_TTL: int = int(os.getenv("CACHE_TTL", "300"))  # 5 minutes
    CACHE_MAX_SIZE: int = int(os.getenv("CACHE_MAX_SIZE", "1000"))
    
    # Security
    API_KEY_LENGTH: int = 32
    MAX_COOKIE_LENGTH: int = 50000  # Max length for cookie data
    
    # YouTube Music required cookies
    REQUIRED_COOKIES: List[str] = [
        "__Secure-3PAPISID",
        "__Secure-3PSID",
        "HSID",
        "SSID",
        "APISID",
        "SID"
    ]
    
    # Optional cookies that improve functionality
    OPTIONAL_COOKIES: List[str] = [
        "__Secure-1PAPISID",
        "__Secure-1PSID",
        "LOGIN_INFO",
        "PREF",
        "VISITOR_INFO1_LIVE"
    ]
    
    @staticmethod
    def get_current_timestamp() -> str:
        """Get current timestamp in ISO format"""
        return datetime.utcnow().isoformat() + "Z"
    
    @classmethod
    def validate_environment(cls) -> bool:
        """Validate that all required environment variables are set"""
        required_vars = []
        
        if cls.ENVIRONMENT == "production":
            required_vars.extend([
                # Add any production-specific required vars here
            ])
        
        missing_vars = [var for var in required_vars if not os.getenv(var)]
        
        if missing_vars:
            print(f"Missing required environment variables: {missing_vars}")
            return False
        
        return True

# Create global settings instance
settings = Settings()

# Validate environment on import
if not settings.validate_environment():
    print("Environment validation failed!")
    if settings.ENVIRONMENT == "production":
        exit(1)