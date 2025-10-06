import json
import re
import logging
from typing import Dict, Any, List
from .config import settings

logger = logging.getLogger(__name__)

class AuthHelper:
    """Helper class for YouTube Music authentication validation"""
    
    def __init__(self):
        self.required_cookies = settings.REQUIRED_COOKIES
        self.optional_cookies = settings.OPTIONAL_COOKIES
        self.max_cookie_length = settings.MAX_COOKIE_LENGTH
    
    def validate_credential_format(self, credentials: str) -> Dict[str, Any]:
        """Validate the format and basic structure of credentials"""
        try:
            # Basic length check
            if not credentials or len(credentials.strip()) == 0:
                return {
                    "valid": False,
                    "error": "Credentials cannot be empty"
                }
            
            if len(credentials) > self.max_cookie_length:
                return {
                    "valid": False,
                    "error": f"Credentials too long (max {self.max_cookie_length} characters)"
                }
            
            # Try to parse credentials
            parsed_cookies = self._parse_credentials(credentials)
            
            if not parsed_cookies:
                return {
                    "valid": False,
                    "error": "Invalid credential format - could not parse cookies"
                }
            
            # Check for required cookies
            validation_result = self._validate_required_cookies(parsed_cookies)
            if not validation_result["valid"]:
                return validation_result
            
            # Check cookie value formats
            format_validation = self._validate_cookie_formats(parsed_cookies)
            if not format_validation["valid"]:
                return format_validation
            
            return {
                "valid": True,
                "cookie_count": len(parsed_cookies),
                "has_optional_cookies": self._check_optional_cookies(parsed_cookies)
            }
            
        except Exception as e:
            logger.error(f"Error validating credential format: {e}")
            return {
                "valid": False,
                "error": f"Validation error: {str(e)}"
            }
    
    def _parse_credentials(self, credentials: str) -> Dict[str, str]:
        """Parse credentials from various formats"""
        parsed = {}
        
        try:
            # Try JSON format first
            if credentials.strip().startswith('{'):
                try:
                    json_data = json.loads(credentials)
                    if isinstance(json_data, dict):
                        parsed = json_data
                    else:
                        return {}
                except json.JSONDecodeError:
                    return {}
            
            # Try cookie string format
            elif ';' in credentials or '=' in credentials:
                parsed = self._parse_cookie_string(credentials)
            
            # Try newline-separated format
            elif '\n' in credentials:
                parsed = self._parse_newline_format(credentials)
            
            # Try header format
            elif 'Cookie:' in credentials:
                parsed = self._parse_header_format(credentials)
            
            else:
                # Unknown format
                return {}
                
        except Exception as e:
            logger.error(f"Error parsing credentials: {e}")
            return {}
        
        # Clean up parsed cookies
        return self._clean_cookie_values(parsed)
    
    def _parse_cookie_string(self, cookie_string: str) -> Dict[str, str]:
        """Parse standard cookie string format"""
        cookies = {}
        
        # Split by semicolon and parse each cookie
        for cookie in cookie_string.split(';'):
            cookie = cookie.strip()
            if '=' in cookie:
                key, value = cookie.split('=', 1)
                cookies[key.strip()] = value.strip()
        
        return cookies
    
    def _parse_newline_format(self, credentials: str) -> Dict[str, str]:
        """Parse newline-separated cookie format"""
        cookies = {}
        
        for line in credentials.split('\n'):
            line = line.strip()
            if '=' in line:
                key, value = line.split('=', 1)
                cookies[key.strip()] = value.strip()
        
        return cookies
    
    def _parse_header_format(self, credentials: str) -> Dict[str, str]:
        """Parse HTTP header format"""
        cookies = {}
        
        # Extract cookie header line
        for line in credentials.split('\n'):
            line = line.strip()
            if line.lower().startswith('cookie:'):
                cookie_value = line.split(':', 1)[1].strip()
                return self._parse_cookie_string(cookie_value)
        
        return cookies
    
    def _clean_cookie_values(self, cookies: Dict[str, str]) -> Dict[str, str]:
        """Clean and normalize cookie values"""
        cleaned = {}
        
        for key, value in cookies.items():
            # Remove quotes if present
            if value.startswith('"') and value.endswith('"'):
                value = value[1:-1]
            
            # Remove any extra whitespace
            key = key.strip()
            value = value.strip()
            
            # Skip empty values
            if key and value:
                cleaned[key] = value
        
        return cleaned
    
    def _validate_required_cookies(self, cookies: Dict[str, str]) -> Dict[str, Any]:
        """Check that all required cookies are present"""
        missing_cookies = []
        
        for required_cookie in self.required_cookies:
            if required_cookie not in cookies:
                missing_cookies.append(required_cookie)
        
        if missing_cookies:
            return {
                "valid": False,
                "error": f"Missing required cookies: {', '.join(missing_cookies)}",
                "missing_cookies": missing_cookies,
                "help": "Please ensure you've copied all authentication cookies from your browser"
            }
        
        # Check for empty values
        empty_cookies = []
        for cookie_name in self.required_cookies:
            if not cookies[cookie_name].strip():
                empty_cookies.append(cookie_name)
        
        if empty_cookies:
            return {
                "valid": False,
                "error": f"Empty values for required cookies: {', '.join(empty_cookies)}",
                "empty_cookies": empty_cookies
            }
        
        return {"valid": True}
    
    def _validate_cookie_formats(self, cookies: Dict[str, str]) -> Dict[str, Any]:
        """Validate the format of specific cookie values"""
        try:
            # Validate APISID format (should be alphanumeric)
            if 'APISID' in cookies:
                apisid = cookies['APISID']
                if not re.match(r'^[A-Za-z0-9_-]+$', apisid):
                    return {
                        "valid": False,
                        "error": "Invalid APISID format"
                    }
            
            # Validate SAPISID format (should be alphanumeric)
            if '__Secure-3PAPISID' in cookies:
                sapisid = cookies['__Secure-3PAPISID']
                if not re.match(r'^[A-Za-z0-9_-]+$', sapisid):
                    return {
                        "valid": False,
                        "error": "Invalid __Secure-3PAPISID format"
                    }
            
            # Validate SID format (should be alphanumeric with some special chars)
            for sid_cookie in ['SID', '__Secure-3PSID']:
                if sid_cookie in cookies:
                    sid = cookies[sid_cookie]
                    if not re.match(r'^[A-Za-z0-9._-]+$', sid):
                        return {
                            "valid": False,
                            "error": f"Invalid {sid_cookie} format"
                        }
            
            return {"valid": True}
            
        except Exception as e:
            logger.error(f"Error validating cookie formats: {e}")
            return {
                "valid": False,
                "error": "Cookie format validation failed"
            }
    
    def _check_optional_cookies(self, cookies: Dict[str, str]) -> Dict[str, bool]:
        """Check which optional cookies are present"""
        optional_status = {}
        
        for optional_cookie in self.optional_cookies:
            optional_status[optional_cookie] = optional_cookie in cookies and bool(cookies[optional_cookie].strip())
        
        return optional_status
    
    def extract_cookies_from_browser_data(self, browser_data: str) -> Dict[str, Any]:
        """Extract cookies from various browser export formats"""
        try:
            # Try to detect format and extract cookies
            
            # Netscape cookie format
            if browser_data.startswith('# Netscape HTTP Cookie File'):
                return self._parse_netscape_format(browser_data)
            
            # JSON export format
            elif browser_data.strip().startswith('['):
                return self._parse_json_export(browser_data)
            
            # Browser developer tools format
            elif 'Request Headers' in browser_data or 'Cookie:' in browser_data:
                return self._parse_dev_tools_format(browser_data)
            
            else:
                # Try as regular cookie string
                parsed = self._parse_credentials(browser_data)
                if parsed:
                    return {
                        "success": True,
                        "cookies": parsed,
                        "format": "cookie_string"
                    }
                else:
                    return {
                        "success": False,
                        "error": "Unknown format - could not parse browser data"
                    }
                    
        except Exception as e:
            logger.error(f"Error extracting cookies from browser data: {e}")
            return {
                "success": False,
                "error": f"Failed to extract cookies: {str(e)}"
            }
    
    def _parse_netscape_format(self, data: str) -> Dict[str, Any]:
        """Parse Netscape cookie file format"""
        cookies = {}
        
        for line in data.split('\n'):
            line = line.strip()
            if line and not line.startswith('#'):
                parts = line.split('\t')
                if len(parts) >= 7:
                    domain, _, path, secure, expiry, name, value = parts[:7]
                    if 'youtube.com' in domain or 'google.com' in domain:
                        cookies[name] = value
        
        return {
            "success": True,
            "cookies": cookies,
            "format": "netscape"
        }
    
    def _parse_json_export(self, data: str) -> Dict[str, Any]:
        """Parse JSON cookie export format"""
        try:
            cookie_list = json.loads(data)
            cookies = {}
            
            for cookie in cookie_list:
                if isinstance(cookie, dict):
                    domain = cookie.get('domain', '')
                    name = cookie.get('name', '')
                    value = cookie.get('value', '')
                    
                    if ('youtube.com' in domain or 'google.com' in domain) and name and value:
                        cookies[name] = value
            
            return {
                "success": True,
                "cookies": cookies,
                "format": "json"
            }
            
        except json.JSONDecodeError as e:
            return {
                "success": False,
                "error": f"Invalid JSON format: {str(e)}"
            }
    
    def _parse_dev_tools_format(self, data: str) -> Dict[str, Any]:
        """Parse browser developer tools copy format"""
        cookies = {}
        
        # Look for Cookie: header
        for line in data.split('\n'):
            line = line.strip()
            if line.lower().startswith('cookie:'):
                cookie_value = line.split(':', 1)[1].strip()
                parsed = self._parse_cookie_string(cookie_value)
                cookies.update(parsed)
        
        return {
            "success": True,
            "cookies": cookies,
            "format": "dev_tools"
        }
    
    def generate_setup_instructions(self, browser: str = "chrome") -> Dict[str, Any]:
        """Generate browser-specific setup instructions"""
        instructions = {
            "chrome": {
                "title": "Chrome Cookie Extraction",
                "steps": [
                    "Open YouTube Music (music.youtube.com) in Chrome",
                    "Make sure you're logged in to your account",
                    "Press F12 to open Developer Tools",
                    "Click the 'Application' tab",
                    "In the left sidebar, expand 'Storage' then 'Cookies'",
                    "Click on 'https://music.youtube.com'",
                    "Look for these required cookies:",
                    *[f"  - {cookie}" for cookie in self.required_cookies],
                    "Copy each cookie value (right-click → Copy Value)",
                    "Paste in format: cookie_name=cookie_value"
                ],
                "video_url": "/videos/chrome-cookie-guide.mp4"
            },
            "firefox": {
                "title": "Firefox Cookie Extraction",
                "steps": [
                    "Open YouTube Music (music.youtube.com) in Firefox",
                    "Make sure you're logged in to your account",
                    "Press F12 to open Developer Tools",
                    "Click the 'Storage' tab",
                    "In the left sidebar, expand 'Cookies'",
                    "Click on 'https://music.youtube.com'",
                    "Look for these required cookies:",
                    *[f"  - {cookie}" for cookie in self.required_cookies],
                    "Copy each cookie value",
                    "Paste in format: cookie_name=cookie_value"
                ],
                "video_url": "/videos/firefox-cookie-guide.mp4"
            },
            "safari": {
                "title": "Safari Cookie Extraction",
                "steps": [
                    "Enable Develop menu (Safari → Preferences → Advanced → Show Develop menu)",
                    "Open YouTube Music (music.youtube.com) in Safari",
                    "Make sure you're logged in to your account",
                    "Go to Develop → Show Web Inspector",
                    "Click the 'Storage' tab",
                    "Click on 'Cookies' then 'https://music.youtube.com'",
                    "Look for these required cookies:",
                    *[f"  - {cookie}" for cookie in self.required_cookies],
                    "Copy each cookie value",
                    "Paste in format: cookie_name=cookie_value"
                ],
                "video_url": "/videos/safari-cookie-guide.mp4"
            }
        }
        
        return instructions.get(browser.lower(), instructions["chrome"])
    
    def validate_and_provide_feedback(self, credentials: str) -> Dict[str, Any]:
        """Comprehensive validation with detailed feedback"""
        result = self.validate_credential_format(credentials)
        
        if result["valid"]:
            parsed_cookies = self._parse_credentials(credentials)
            optional_status = self._check_optional_cookies(parsed_cookies)
            
            feedback = {
                "status": "valid",
                "message": "Credentials are valid and ready to use",
                "details": {
                    "required_cookies": "✓ All required cookies present",
                    "cookie_count": f"✓ {len(parsed_cookies)} cookies found",
                    "optional_cookies": optional_status
                }
            }
            
            # Add tips for missing optional cookies
            missing_optional = [name for name, present in optional_status.items() if not present]
            if missing_optional:
                feedback["tips"] = [
                    f"Consider including these optional cookies for better functionality: {', '.join(missing_optional)}"
                ]
        
        else:
            feedback = {
                "status": "invalid",
                "message": result["error"],
                "suggestions": self._generate_error_suggestions(result)
            }
        
        return feedback
    
    def _generate_error_suggestions(self, validation_result: Dict[str, Any]) -> List[str]:
        """Generate helpful suggestions based on validation errors"""
        suggestions = []
        error = validation_result.get("error", "").lower()
        
        if "missing required cookies" in error:
            suggestions.extend([
                "Make sure you're logged in to YouTube Music before extracting cookies",
                "Copy cookies from the correct domain (music.youtube.com)",
                "Ensure you're copying the complete cookie values"
            ])
        
        elif "empty values" in error:
            suggestions.extend([
                "Make sure to copy the actual cookie values, not just the names",
                "Check that you didn't accidentally copy empty or truncated values"
            ])
        
        elif "invalid format" in error:
            suggestions.extend([
                "Try copying cookies in name=value format, separated by semicolons",
                "Example: cookie1=value1; cookie2=value2",
                "Remove any extra quotes or spaces around values"
            ])
        
        else:
            suggestions.extend([
                "Double-check that you're logged in to YouTube Music",
                "Try refreshing the page and extracting cookies again",
                "Make sure you're using a supported browser (Chrome, Firefox, Safari)"
            ])
        
        return suggestions