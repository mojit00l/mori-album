/* iMoments — lazy HEIC/HEIF decoder loader.
   Loaded as an ES module only when a HEIC/HEIF photo is uploaded on a browser without native
   HEIC decoding (desktop Chrome/Firefox/Android). Uses the CSP-safe heic-to build (no eval /
   new Function) served from jsDelivr, which is allowed in public/_headers script-src. */
import { heicTo, isHeic } from 'https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/csp/heic-to.js';

heicTo.isHeic = isHeic;
window.__imomentsHeicTo = heicTo;
window.dispatchEvent(new Event('imoments-heic-ready'));
