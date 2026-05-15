/**
 * Browser preload - injected into every BrowserView page BEFORE page scripts
 * Kills WebRTC completely so no IP leaks possible
 */
(function() {
  'use strict';
  
  const noop = function() { 
    throw new DOMException('WebRTC has been disabled for privacy protection', 'NotSupportedError'); 
  };
  
  const props = [
    'RTCPeerConnection',
    'webkitRTCPeerConnection', 
    'mozRTCPeerConnection',
    'RTCDataChannel',
    'RTCIceCandidate',
    'RTCSessionDescription',
    'RTCStatsReport',
    'RTCIdentityEvent',
    'RTCIdentityAssertion',
    'RTCCertificate',
    'RTCDtlsTransport',
    'RTCIceTransport',
    'RTCSctpTransport',
  ];
  
  props.forEach(prop => {
    try {
      Object.defineProperty(window, prop, {
        value: noop,
        writable: false,
        configurable: false,
        enumerable: false,
      });
    } catch(e) {}
  });

  // Also override getUserMedia to prevent camera/mic based IP detection
  try {
    if (navigator.mediaDevices) {
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        value: () => Promise.reject(new DOMException('Disabled', 'NotSupportedError')),
        writable: false,
      });
    }
  } catch(e) {}
})();
