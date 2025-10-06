import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Check, AlertCircle, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

const YouTubeAuthWizard = ({ isOpen, onClose, onSuccess }) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [browserType, setBrowserType] = useState('chrome');
  const [cookieValue, setCookieValue] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const { updateUser } = useAuth();

  const totalSteps = 4;

  const browserInstructions = {
    chrome: {
      name: 'Google Chrome',
      steps: [
        'Open YouTube Music in a new tab',
        'Make sure you are logged into your account',
        'Right-click anywhere on the page and select "Inspect"',
        'Click on the "Application" tab (may be under ">>", arrow)',
        'In the left sidebar, expand "Cookies" and click on "https://music.youtube.com"',
        'Find the cookie named "__Secure-3PAPISID" or "PAPISID"',
        'Double-click the "Value" field and copy it (Ctrl+C)',
        'Paste the cookie value in the field below'
      ],
      cookieName: '__Secure-3PAPISID'
    },
    firefox: {
      name: 'Mozilla Firefox',
      steps: [
        'Open YouTube Music in a new tab',
        'Make sure you are logged into your account',
        'Right-click anywhere on the page and select "Inspect Element"',
        'Click on the "Storage" tab',
        'In the left sidebar, expand "Cookies" and click on "https://music.youtube.com"',
        'Find the cookie named "__Secure-3PAPISID" or "PAPISID"',
        'Double-click the "Value" field and copy it',
        'Paste the cookie value in the field below'
      ],
      cookieName: '__Secure-3PAPISID'
    },
    safari: {
      name: 'Safari',
      steps: [
        'First, enable the Developer menu: Safari > Preferences > Advanced > "Show Develop menu"',
        'Open YouTube Music in a new tab',
        'Make sure you are logged into your account',
        'Right-click anywhere on the page and select "Inspect Element"',
        'Click on the "Storage" tab',
        'In the left sidebar, click on "Cookies" then "https://music.youtube.com"',
        'Find the cookie named "__Secure-3PAPISID" or "PAPISID"',
        'Double-click the "Value" field and copy it',
        'Paste the cookie value in the field below'
      ],
      cookieName: '__Secure-3PAPISID'
    },
    edge: {
      name: 'Microsoft Edge',
      steps: [
        'Open YouTube Music in a new tab',
        'Make sure you are logged into your account',
        'Right-click anywhere on the page and select "Inspect"',
        'Click on the "Application" tab',
        'In the left sidebar, expand "Cookies" and click on "https://music.youtube.com"',
        'Find the cookie named "__Secure-3PAPISID" or "PAPISID"',
        'Double-click the "Value" field and copy it (Ctrl+C)',
        'Paste the cookie value in the field below'
      ],
      cookieName: '__Secure-3PAPISID'
    }
  };

  const detectBrowser = () => {
    const userAgent = navigator.userAgent;
    if (userAgent.includes('Chrome') && !userAgent.includes('Edg')) return 'chrome';
    if (userAgent.includes('Firefox')) return 'firefox';
    if (userAgent.includes('Safari') && !userAgent.includes('Chrome')) return 'safari';
    if (userAgent.includes('Edg')) return 'edge';
    return 'chrome'; // default
  };

  useEffect(() => {
    if (isOpen) {
      setBrowserType(detectBrowser());
      setCurrentStep(1);
      setCookieValue('');
      setValidationError(null);
      setIsSuccess(false);
    }
  }, [isOpen]);

  const handleCopyExample = () => {
    const exampleCookie = 'QA_example_cookie_value_this_should_be_much_longer_and_contain_random_characters_ABC123XYZ789';
    navigator.clipboard.writeText(exampleCookie);
  };

  const validateAndConnect = async () => {
    if (!cookieValue.trim()) {
      setValidationError('Please enter a cookie value');
      return;
    }

    setIsValidating(true);
    setValidationError(null);

    try {
      const response = await api.auth.connectYouTube({
        cookie_value: cookieValue.trim(),
        browser_type: browserType
      });

      if (response.success) {
        setIsSuccess(true);
        updateUser(response.user);
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 2000);
      } else {
        setValidationError(response.message || 'Failed to connect YouTube Music');
      }
    } catch (error) {
      console.error('YouTube connection error:', error);
      setValidationError(
        error.response?.data?.message || 
        'Failed to connect to YouTube Music. Please check your cookie value and try again.'
      );
    } finally {
      setIsValidating(false);
    }
  };

  const handleStepChange = (step) => {
    if (step >= 1 && step <= totalSteps) {
      setCurrentStep(step);
    }
  };

  const renderStepIndicator = () => (
    <div className="flex items-center justify-center mb-8">
      {[...Array(totalSteps)].map((_, index) => {
        const stepNumber = index + 1;
        const isActive = stepNumber === currentStep;
        const isCompleted = stepNumber < currentStep || isSuccess;
        
        return (
          <React.Fragment key={stepNumber}>
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : isCompleted
                  ? 'bg-green-600 text-white'
                  : 'bg-gray-200 text-gray-600'
              }`}
            >
              {isCompleted ? <Check size={16} /> : stepNumber}
            </div>
            {stepNumber < totalSteps && (
              <div
                className={`w-12 h-0.5 ${
                  stepNumber < currentStep || isSuccess ? 'bg-green-600' : 'bg-gray-200'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );

  const renderStep1 = () => (
    <div className="space-y-6">
      <div className="text-center">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          Why do we need cookies?
        </h3>
        <p className="text-gray-600 text-sm leading-relaxed">
          YouTube Music doesn't provide a public API that allows third-party applications 
          to access your playlists. To sync your music, we use the same method that 
          YouTube Music's website uses - through authentication cookies.
        </p>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-start space-x-3">
          <AlertCircle className="text-blue-500 mt-0.5" size={20} />
          <div>
            <h4 className="text-blue-800 font-medium mb-1">Your data is secure</h4>
            <ul className="text-blue-700 text-sm space-y-1">
              <li>• Cookies are encrypted and stored securely</li>
              <li>• We only access your music library, not personal data</li>
              <li>• You can disconnect at any time</li>
              <li>• No passwords or sensitive information required</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
        <div className="flex items-start space-x-3">
          <AlertCircle className="text-yellow-500 mt-0.5" size={20} />
          <div>
            <h4 className="text-yellow-800 font-medium mb-1">Before you start</h4>
            <p className="text-yellow-700 text-sm">
              Make sure you're logged into YouTube Music in your browser. 
              The process will take about 2-3 minutes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  const renderStep2 = () => (
    <div className="space-y-6">
      <div className="text-center">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          Select your browser
        </h3>
        <p className="text-gray-600 text-sm">
          Choose the browser you want to use for getting the cookie
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {Object.entries(browserInstructions).map(([key, browser]) => (
          <button
            key={key}
            onClick={() => setBrowserType(key)}
            className={`p-4 border-2 rounded-lg text-left transition-all ${
              browserType === key
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <div className="text-sm font-medium text-gray-900">
              {browser.name}
            </div>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-center space-x-2 text-sm text-gray-500">
        <ExternalLink size={16} />
        <span>This will open YouTube Music in a new tab</span>
      </div>
    </div>
  );

  const renderStep3 = () => {
    const browser = browserInstructions[browserType];
    
    return (
      <div className="space-y-6">
        <div className="text-center">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            Get your cookie from {browser.name}
          </h3>
          <p className="text-gray-600 text-sm">
            Follow these steps to find your authentication cookie
          </p>
        </div>

        <div className="bg-gray-50 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium text-gray-900">
              Step-by-step instructions:
            </h4>
            <a
              href="https://music.youtube.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center space-x-1 text-sm text-blue-600 hover:text-blue-700"
            >
              <ExternalLink size={14} />
              <span>Open YouTube Music</span>
            </a>
          </div>
          
          <ol className="text-sm text-gray-700 space-y-2">
            {browser.steps.map((step, index) => (
              <li key={index} className="flex items-start space-x-2">
                <span className="flex-shrink-0 w-5 h-5 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-xs font-medium">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-start space-x-3">
            <AlertCircle className="text-blue-500 mt-0.5" size={20} />
            <div>
              <h4 className="text-blue-800 font-medium mb-1">
                Looking for: {browser.cookieName}
              </h4>
              <p className="text-blue-700 text-sm">
                The cookie value should be a long string of letters, numbers, and symbols.
                It typically starts with letters and contains underscores and dashes.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderStep4 = () => (
    <div className="space-y-6">
      <div className="text-center">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          Enter your cookie value
        </h3>
        <p className="text-gray-600 text-sm">
          Paste the cookie value you copied from your browser
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Cookie Value ({browserInstructions[browserType].cookieName})
          </label>
          <textarea
            value={cookieValue}
            onChange={(e) => {
              setCookieValue(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="Paste your cookie value here..."
            className="w-full h-32 px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 text-sm font-mono"
            disabled={isValidating || isSuccess}
          />
        </div>

        {validationError && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <div className="flex items-center space-x-2">
              <AlertCircle className="text-red-500" size={16} />
              <span className="text-red-700 text-sm">{validationError}</span>
            </div>
          </div>
        )}

        {isSuccess && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-3">
            <div className="flex items-center space-x-2">
              <Check className="text-green-500" size={16} />
              <span className="text-green-700 text-sm">
                Successfully connected to YouTube Music!
              </span>
            </div>
          </div>
        )}

        <div className="bg-gray-50 rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-700">Example cookie format:</span>
            <button
              onClick={handleCopyExample}
              className="inline-flex items-center space-x-1 text-xs text-blue-600 hover:text-blue-700"
            >
              <Copy size={12} />
              <span>Copy example</span>
            </button>
          </div>
          <code className="text-xs text-gray-600 font-mono break-all">
            QA_example_cookie_value_this_should_be_much_longer...
          </code>
        </div>
      </div>
    </div>
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">
              Connect YouTube Music
            </h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
              disabled={isValidating}
            >
              ✕
            </button>
          </div>
        </div>

        <div className="p-6">
          {renderStepIndicator()}

          <div className="min-h-[400px]">
            {currentStep === 1 && renderStep1()}
            {currentStep === 2 && renderStep2()}
            {currentStep === 3 && renderStep3()}
            {currentStep === 4 && renderStep4()}
          </div>

          <div className="flex justify-between items-center mt-8 pt-6 border-t border-gray-200">
            <button
              onClick={() => handleStepChange(currentStep - 1)}
              disabled={currentStep === 1 || isValidating || isSuccess}
              className="inline-flex items-center space-x-2 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ChevronLeft size={16} />
              <span>Previous</span>
            </button>

            <div className="flex space-x-3">
              {currentStep < totalSteps ? (
                <button
                  onClick={() => handleStepChange(currentStep + 1)}
                  disabled={isValidating || isSuccess}
                  className="inline-flex items-center space-x-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span>Next</span>
                  <ChevronRight size={16} />
                </button>
              ) : (
                <button
                  onClick={validateAndConnect}
                  disabled={!cookieValue.trim() || isValidating || isSuccess}
                  className="inline-flex items-center space-x-2 px-6 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isValidating && <RefreshCw size={16} className="animate-spin" />}
                  {isSuccess && <Check size={16} />}
                  <span>
                    {isValidating ? 'Connecting...' : isSuccess ? 'Connected!' : 'Connect YouTube Music'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default YouTubeAuthWizard;