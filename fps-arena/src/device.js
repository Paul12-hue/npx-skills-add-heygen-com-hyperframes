// Device class: phones and tablets (iPadOS reports itself as a Mac, so also check for touch points)
// get a lighter render budget. Their browsers share a few hundred MB of GPU memory with the whole page,
// and running out does not throw an error: the tab simply reloads ("a problem repeatedly occurred").
const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const MOBILE = /iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1) || (coarse && touchPoints > 0);
// phones (small screen) get an even lighter default than tablets
const shortSide = typeof screen !== 'undefined' ? Math.min(screen.width, screen.height) : 1000;
export const PHONE = MOBILE && (/iPhone|iPod/i.test(ua) || (/Android/i.test(ua) && /Mobile/i.test(ua)) || shortSide < 600);
